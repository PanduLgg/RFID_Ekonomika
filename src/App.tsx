import React, { useState, useEffect, Suspense } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from './lib/firebase';
import { Role, GateLocation, SchoolSchedule, Student, AuthUser, DailyAttendanceRecap, SystemUser } from './types';
import { AttendanceStorage } from './lib/storage';
import { hasPermission, getDefaultPermissionsForRole } from './lib/permissions';
import { formatToDDMMYYYY } from './lib/dateUtils';
import { KioskMonitor } from './components/kiosk/KioskMonitor';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { CalendarCheck2, Database, X, ArrowRight, ShieldCheck, WifiOff } from 'lucide-react';
import { getTabFromPath, getPathFromTab } from './config/sidebarMenu';
import { ToastProvider, useToast } from './context/ToastContext';
import { ToastContainer } from './components/ui/ToastContainer';
import { ConfirmProvider } from './context/ConfirmContext';
import { ConfirmDialog } from './components/ui/ConfirmDialog';
import { useActionLock } from './hooks/useActionLock';
import { hasOpenOverlays } from './lib/overlayStack';

// Lazy-loaded components to eliminate HTTP 429 and isolate Kiosk initial load
const Navbar = React.lazy(() => import('./components/layout/Navbar').then(m => ({ default: m.Navbar })));
const GuruPiketDashboard = React.lazy(() => import('./components/dashboard/GuruPiketDashboard').then(m => ({ default: m.GuruPiketDashboard })));
const AdminDashboard = React.lazy(() => import('./components/dashboard/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const ManualCheckinModal = React.lazy(() => import('./components/modals/ManualCheckinModal').then(m => ({ default: m.ManualCheckinModal })));
const CardPairingModal = React.lazy(() => import('./components/modals/CardPairingModal').then(m => ({ default: m.CardPairingModal })));
const LoginPage = React.lazy(() => import('./components/auth/LoginPage').then(m => ({ default: m.LoginPage })));
const DayRolloverModal = React.lazy(() => import('./components/modals/DayRolloverModal').then(m => ({ default: m.DayRolloverModal })));
const OfflineSyncModal = React.lazy(() => import('./components/modals/OfflineSyncManager').then(m => ({ default: m.OfflineSyncModal })));
const OfflineSyncPromptModal = React.lazy(() => import('./components/modals/OfflineSyncManager').then(m => ({ default: m.OfflineSyncPromptModal })));
const LogoutConfirmModal = React.lazy(() => import('./components/modals/LogoutConfirmModal').then(m => ({ default: m.LogoutConfirmModal })));

function LoadingFallback() {
  return (
    <div className="flex items-center justify-center min-h-[200px] h-full w-full p-8">
      <div className="w-8 h-8 rounded-full border-2 border-slate-300 dark:border-slate-700 border-t-blue-600 animate-spin" />
    </div>
  );
}

function startPublicKioskOrParentSync() {
  if (typeof window !== 'undefined' && window.innerWidth < 1024) {
    AttendanceStorage.initMobileParentSync();
  } else {
    AttendanceStorage.initPublicKioskSync();
  }
}

function AppInner() {
  const navigate = useNavigate();
  const navigateRef = React.useRef(navigate);
  navigateRef.current = navigate;
  const location = useLocation();
  const { toast } = useToast();

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => {
    return AttendanceStorage.getActiveAuthUser();
  });
  const currentUserRef = React.useRef(currentUser);
  currentUserRef.current = currentUser;

  const [currentRole, setCurrentRole] = useState<Role>(() => {
    const active = AttendanceStorage.getActiveAuthUser();
    return active ? active.role : 'kiosk';
  });
  const [selectedGate, setSelectedGate] = useState<GateLocation>('pintu_depan');
  const [schedule, setSchedule] = useState<SchoolSchedule>(initialScheduleState());
  const [isMuted, setIsMuted] = useState<boolean>(false);

  const [isAuthReady, setIsAuthReady] = useState<boolean>(false);
  const isIntentionalLogoutRef = React.useRef<boolean>(false);

  const enforceActiveSession = React.useCallback(() => {
    // Ignore session-displacement checks while an intentional user logout is in progress
    if (isIntentionalLogoutRef.current) {
      return;
    }

    if (currentUserRef.current?.role === 'kiosk') {
      return;
    }

    const uid = AttendanceStorage.getCurrentUserId();
    const sid = AttendanceStorage.getCurrentSessionId();

    if (!uid || !sid) {
      if (currentUserRef.current) {
        localStorage.removeItem('rfid_app_current_session_id_v1');
        localStorage.removeItem('rfid_app_current_user_id_v1');
        localStorage.removeItem('rfid_current_session_id');
        localStorage.removeItem('rfid_current_user_id');
        signOut(auth).catch(() => {});
        setCurrentUser(null);
        setCurrentRole('kiosk');
        if (window.location.pathname === '/kiosk' || window.location.pathname === '/') {
          AttendanceStorage.stopCloudSync();
          startPublicKioskOrParentSync();
        } else {
          AttendanceStorage.stopCloudSync();
          if (window.location.pathname !== '/login') {
            navigateRef.current('/login', { replace: true });
          }
        }
      }
      return;
    }

    const validation = AttendanceStorage.validateActiveSession(uid, sid);
    if (!validation.isValid) {
      const hadActiveUser = Boolean(currentUserRef.current);
      localStorage.removeItem('rfid_app_current_session_id_v1');
      localStorage.removeItem('rfid_app_current_user_id_v1');
      localStorage.removeItem('rfid_current_session_id');
      localStorage.removeItem('rfid_current_user_id');
      signOut(auth).catch(() => {});
      setCurrentUser(null);
      setCurrentRole('kiosk');
      if (hadActiveUser) {
        if (validation.isDeactivated) {
          toast.error('Akun Dinonaktifkan', validation.reason || 'Akun telah dihapus atau dinonaktifkan oleh Administrator.');
        } else if (validation.isExpired) {
          toast.info('Sesi Kedaluwarsa', validation.reason || 'Batas durasi sesi 1 jam telah berakhir. Silakan masuk kembali.');
        } else if (validation.isDisplaced) {
          toast.warning('Sesi Diputus', validation.reason || 'Sesi Anda telah berakhir karena akun ini login di perangkat baru atau diputus oleh Admin.');
        } else {
          toast.warning('Sesi Berakhir', validation.reason || 'Sesi login Anda telah berakhir.');
        }
      }
      if (window.location.pathname === '/kiosk' || window.location.pathname === '/') {
        AttendanceStorage.stopCloudSync();
        startPublicKioskOrParentSync();
      } else {
        AttendanceStorage.stopCloudSync();
        if (window.location.pathname !== '/login') {
          navigateRef.current('/login', { replace: true });
        }
      }
    }
  }, [toast]);

  const enforceActiveSessionRef = React.useRef(enforceActiveSession);
  enforceActiveSessionRef.current = enforceActiveSession;

  // Firebase Authentication Lifecycle Listener (mounted once; never re-subscribes on route change)
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        AttendanceStorage.stopCloudSync();
        localStorage.removeItem('rfid_app_current_session_id_v1');
        localStorage.removeItem('rfid_app_current_user_id_v1');
        localStorage.removeItem('rfid_current_session_id');
        localStorage.removeItem('rfid_current_user_id');
        setCurrentUser(null);
        setCurrentRole('kiosk');

        const pathname = window.location.pathname;
        if (pathname === '/' || pathname === '/kiosk') {
          // Public Kiosk (Desktop) vs Lightweight Mobile Parent Portal (Mobile < 1024px)
          startPublicKioskOrParentSync();
          if (pathname === '/') {
            navigateRef.current('/kiosk', { replace: true });
          }
        } else if (pathname !== '/login') {
          // Protected staff routes require login
          navigateRef.current('/login', { replace: true });
        }
        setIsAuthReady(true);
        return;
      }

      try {
        const uid = fbUser.uid;
        let profile = AttendanceStorage.getSystemUsers().find(u => u.id === uid);
        if (!profile) {
          const cachedActive = AttendanceStorage.getActiveAuthUser();
          if (cachedActive && cachedActive.id === uid) {
            profile = {
              id: cachedActive.id,
              username: cachedActive.username,
              name: cachedActive.name,
              role: cachedActive.role,
              isActive: true,
              permissions: cachedActive.permissions,
              allowedFeatures: cachedActive.allowedFeatures,
              createdAt: '',
              updatedAt: '',
            };
          }
        }
        if (!profile) {
          try {
            const userDoc = await getDoc(doc(db, 'system_users', uid));
            if (userDoc.exists()) {
              profile = { id: userDoc.id, ...userDoc.data() } as SystemUser;
            }
          } catch (fetchErr) {
            console.warn('Could not fetch userDoc from Firestore:', fetchErr);
          }
        }

        if (profile && profile.isActive !== false && !profile.deletedAt) {
          // For staff roles, ensure a valid active session exists before entering /dashboard
          if (profile.role !== 'kiosk') {
            const storedUid = AttendanceStorage.getCurrentUserId();
            const storedSid = AttendanceStorage.getCurrentSessionId();
            const hasMatchingSession = Boolean(storedUid && storedSid && storedUid === profile.id);
            const sessionCheck = hasMatchingSession
              ? AttendanceStorage.validateActiveSession(storedUid!, storedSid!)
              : { isValid: false };

            if (!hasMatchingSession || !sessionCheck.isValid) {
              // On /login, authenticateUser may be mid-flight writing the new sessionId.
              // NEVER call signOut(auth) here or it will wipe auth.currentUser during getDoc/updateDoc!
              if (window.location.pathname === '/login') {
                setCurrentUser(null);
                setCurrentRole('kiosk');
                return;
              }
              await signOut(auth);
              AttendanceStorage.stopCloudSync();
              localStorage.removeItem('rfid_app_current_session_id_v1');
              localStorage.removeItem('rfid_app_current_user_id_v1');
              localStorage.removeItem('rfid_current_session_id');
              localStorage.removeItem('rfid_current_user_id');
              setCurrentUser(null);
              setCurrentRole('kiosk');
              if (window.location.pathname === '/kiosk' || window.location.pathname === '/') {
                startPublicKioskOrParentSync();
              } else {
                navigateRef.current('/login', { replace: true });
              }
              return;
            }
          }

          const perms = Array.isArray(profile.permissions) && profile.permissions.length > 0
            ? profile.permissions
            : (Array.isArray(profile.allowedFeatures) && profile.allowedFeatures.length > 0
                ? profile.allowedFeatures
                : getDefaultPermissionsForRole(profile.role));

          const authUser: AuthUser = {
            id: profile.id,
            username: profile.username,
            role: profile.role,
            name: profile.name,
            permissions: perms,
            allowedFeatures: perms
          };

          setCurrentUser(authUser);
          setCurrentRole(profile.role);
          AttendanceStorage.initCloudSync(undefined, { uid: profile.id, role: profile.role });

          if (profile.role === 'kiosk') {
            if (window.location.pathname !== '/kiosk') {
              navigateRef.current('/kiosk', { replace: true });
            }
          } else if (window.location.pathname === '/login') {
            navigateRef.current('/dashboard', { replace: true });
          }
        } else {
          await signOut(auth);
          AttendanceStorage.stopCloudSync();
          setCurrentUser(null);
          setCurrentRole('kiosk');
          if (window.location.pathname === '/kiosk' || window.location.pathname === '/') {
            startPublicKioskOrParentSync();
          } else if (window.location.pathname !== '/login') {
            navigateRef.current('/login', { replace: true });
          }
        }
      } catch (err) {
        console.error('Error synchronizing auth state:', err);
      } finally {
        setIsAuthReady(true);
      }
    });

    return () => {
      unsubAuth();
    };
  }, []);

  // Modals state
  const [isManualCheckinOpen, setIsManualCheckinOpen] = useState<boolean>(false);
  const [isOfflineModalOpen, setIsOfflineModalOpen] = useState<boolean>(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState<boolean>(false);
  const [pairingStudent, setPairingStudent] = useState<Student | null>(null);
  const [syncSummary, setSyncSummary] = useState(() => AttendanceStorage.getSyncSummary());

  // Day Rollover Notification Modal & Toast state
  const [isDayRolloverModalOpen, setIsDayRolloverModalOpen] = useState<boolean>(false);
  const [dayRolloverData, setDayRolloverData] = useState<{
    previousDate: string;
    newDate: string;
    recap?: DailyAttendanceRecap | null;
  } | null>(null);
  const [dayRolloverToast, setDayRolloverToast] = useState<{
    visible: boolean;
    previousDate: string;
    newDate: string;
    message: string;
    recap?: DailyAttendanceRecap | null;
  } | null>(null);

  function initialScheduleState(): SchoolSchedule {
    return AttendanceStorage.getSchedule();
  }

  const isKioskRoute = location.pathname === '/kiosk';

  // Ensure Public Kiosk (Desktop) or Lightweight Parent Sync (Mobile) is active on /kiosk
  useEffect(() => {
    if (isAuthReady && isKioskRoute && !currentUser) {
      startPublicKioskOrParentSync();
    }
  }, [isAuthReady, isKioskRoute, currentUser]);

  // Auto-dismiss dayRolloverToast in Kiosk mode (8 seconds) or on RFID tap event
  useEffect(() => {
    if (!dayRolloverToast?.visible) return;

    let timer: NodeJS.Timeout | null = null;
    if (isKioskRoute) {
      timer = setTimeout(() => {
        setDayRolloverToast(null);
      }, 8000);
    }

    const handleRfidDismiss = () => {
      setDayRolloverToast(null);
    };

    window.addEventListener('rfid_tap_event', handleRfidDismiss);

    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('rfid_tap_event', handleRfidDismiss);
    };
  }, [dayRolloverToast?.visible, isKioskRoute]);

  useEffect(() => {
    // Apply current theme preferences to document.documentElement
    AttendanceStorage.getTheme();
    
    const rolloverRes = AttendanceStorage.checkAndProcessDayRollover();
    if (rolloverRes.rolledOver && rolloverRes.previousDate) {
      const recap = AttendanceStorage.getDailyRecapByDate(rolloverRes.previousDate);
      setDayRolloverData({
        previousDate: rolloverRes.previousDate,
        newDate: rolloverRes.newDate,
        recap
      });
      setDayRolloverToast({
        visible: true,
        previousDate: rolloverRes.previousDate,
        newDate: rolloverRes.newDate,
        message: `Sesi Baru (${rolloverRes.newDate}): Data tanggal ${rolloverRes.previousDate} telah diarsip otomatis ke database.`,
        recap
      });
    }

    setSchedule(AttendanceStorage.getSchedule());
    AttendanceStorage.autoHealAttendanceRecords();
    enforceActiveSessionRef.current();

    let lastFocusCheckAt = 0;
    const handleFocusOrVisibility = () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastFocusCheckAt < 1000) return;
      lastFocusCheckAt = now;

      enforceActiveSessionRef.current();
      const res = AttendanceStorage.checkAndProcessDayRollover();
      if (res.rolledOver && res.previousDate) {
        const recap = AttendanceStorage.getDailyRecapByDate(res.previousDate);
        setDayRolloverData({
          previousDate: res.previousDate,
          newDate: res.newDate,
          recap
        });
        setDayRolloverToast({
          visible: true,
          previousDate: res.previousDate,
          newDate: res.newDate,
          message: `Sesi Baru (${res.newDate}): Data tanggal ${res.previousDate} telah diarsip otomatis ke database.`,
          recap
        });
      }
    };

    window.addEventListener('focus', handleFocusOrVisibility);
    document.addEventListener('visibilitychange', handleFocusOrVisibility);

    const rolloverInterval = setInterval(() => {
      AttendanceStorage.checkAndProcessDayRollover();
    }, 60000);

    const unsubscribe = AttendanceStorage.subscribeToSync((evt) => {
      if (evt.type === 'SCHEDULE_UPDATED' || evt.type === 'BACKUP_RESTORED') {
        const newSched = (evt.payload as SchoolSchedule) || AttendanceStorage.getSchedule();
        setSchedule(newSched);
      }
      if (evt.type === 'DAY_CHANGED') {
        const payload = evt.payload as { previousDate?: string; newDate?: string; recap?: DailyAttendanceRecap } | undefined;
        const prev = payload?.previousDate || '';
        const cur = payload?.newDate || AttendanceStorage.getTodayDate();
        const recap = payload?.recap || (prev ? AttendanceStorage.getDailyRecapByDate(prev) : null);
        
        setDayRolloverData({
          previousDate: prev,
          newDate: cur,
          recap
        });
        setDayRolloverToast({
          visible: true,
          previousDate: prev,
          newDate: cur,
          message: `Pergantian Hari: Data ${prev} diarsip ke database. Hitungan hari ini (${cur}) dimulai dari 0.`,
          recap
        });
      }
      if (evt.type === 'ATTENDANCE_RECORD_SAVED' || evt.type === 'ATTENDANCE_UPDATED') {
        if (isKioskRoute) {
          setDayRolloverToast(null);
        }
      }
      if (evt.type === 'OFFLINE_QUEUE_UPDATED' || evt.type === 'OFFLINE_SYNC_COMPLETED' || evt.type === 'NETWORK_STATUS_CHANGED' || evt.type === 'SIMULATE_OFFLINE_CHANGED') {
        setSyncSummary(AttendanceStorage.getSyncSummary());
      }
      if (evt.type === 'USERS_UPDATED') {
        enforceActiveSessionRef.current();
        // Dynamically update active permissions if current user was modified by admin
        setCurrentUser(prev => {
          if (!prev) return null;
          const freshUsers = AttendanceStorage.getSystemUsers();
          const found = freshUsers.find(u => u.username.toLowerCase() === prev.username.toLowerCase());
          if (found) {
            const perms = Array.isArray(found.permissions) && found.permissions.length > 0
              ? found.permissions
              : (Array.isArray(found.allowedFeatures) && found.allowedFeatures.length > 0
                  ? found.allowedFeatures
                  : getDefaultPermissionsForRole(found.role));
            return {
              ...prev,
              name: found.name,
              role: found.role,
              permissions: perms,
              allowedFeatures: perms
            };
          }
          return prev;
        });
      }
    });

    const updateOfflineSync = () => {
      setSyncSummary(AttendanceStorage.getSyncSummary());
      enforceActiveSessionRef.current();
      AttendanceStorage.ensureCloudSyncHealthy();
    };
    window.addEventListener('online', updateOfflineSync);
    window.addEventListener('offline', updateOfflineSync);
    const syncCheckInterval = setInterval(updateOfflineSync, 30000);

    return () => {
      window.removeEventListener('focus', handleFocusOrVisibility);
      document.removeEventListener('visibilitychange', handleFocusOrVisibility);
      window.removeEventListener('online', updateOfflineSync);
      window.removeEventListener('offline', updateOfflineSync);
      clearInterval(rolloverInterval);
      clearInterval(syncCheckInterval);
      unsubscribe();
    };
  }, []);

  const globalRfidBufferRef = React.useRef<string>('');
  const globalBufferTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // Global hardware RFID scanner listener when not in Kiosk or Login mode
  useEffect(() => {
    if (location.pathname === '/kiosk' || location.pathname === '/login') {
      globalRfidBufferRef.current = '';
      return;
    }

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Ignore when any modal/toast/overlay is open
      if (
        hasOpenOverlays() ||
        isManualCheckinOpen ||
        isOfflineModalOpen ||
        isLogoutModalOpen ||
        isDayRolloverModalOpen ||
        Boolean(pairingStudent)
      ) {
        return;
      }

      // Don't capture when focus is on form fields or interactive controls (buttons/links)
      const targetEl = e.target as HTMLElement | null;
      const tagName = targetEl?.tagName;
      if (
        tagName &&
        (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(tagName) ||
          targetEl?.isContentEditable ||
          targetEl?.getAttribute('role') === 'button')
      ) {
        return;
      }

      if (e.key === 'Enter' || e.key === 'NumpadEnter') {
        const uid = globalRfidBufferRef.current.trim();
        globalRfidBufferRef.current = '';
        if (globalBufferTimerRef.current) {
          clearTimeout(globalBufferTimerRef.current);
          globalBufferTimerRef.current = null;
        }

        // Require at least 4 alphanumeric characters to avoid accidental stray-key + Enter redirects
        if (uid.length >= 4 && /^[a-zA-Z0-9]+$/.test(uid)) {
          e.preventDefault();
          e.stopPropagation();

          // Switch to Kiosk Monitor and close modals
          setCurrentRole('kiosk');
          setIsManualCheckinOpen(false);
          setPairingStudent(null);
          navigate('/kiosk');

          try {
            window.focus();
          } catch {
            // Ignore if restricted
          }

          setTimeout(() => {
            window.dispatchEvent(new CustomEvent('rfid_tap_event', {
              detail: { uid, gate: selectedGate }
            }));
          }, 60);
        }
      } else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        globalRfidBufferRef.current += e.key;

        if (globalBufferTimerRef.current) clearTimeout(globalBufferTimerRef.current);
        globalBufferTimerRef.current = setTimeout(() => {
          globalRfidBufferRef.current = '';
        }, 1200);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);

    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
      if (globalBufferTimerRef.current) {
        clearTimeout(globalBufferTimerRef.current);
        globalBufferTimerRef.current = null;
      }
    };
  }, [
    location.pathname,
    selectedGate,
    navigate,
    isManualCheckinOpen,
    isOfflineModalOpen,
    isLogoutModalOpen,
    isDayRolloverModalOpen,
    pairingStudent
  ]);

  const handleRoleChangeRequest = (targetRole: Role) => {
    if (targetRole === 'kiosk') {
      setCurrentRole('kiosk');
      navigate('/kiosk');
      return;
    }

    // Require logged in user for guru_piket or admin
    if (!currentUser) {
      navigate('/login');
      return;
    }

    if (currentUser.role === 'kiosk') {
      toast.info('Terminal Kiosk', 'Akun Kiosk gerbang hanya beroperasi pada layar pemindai.');
      navigate('/kiosk');
      return;
    }

    // Allow logged in user
    if (currentUser.role === 'admin') {
      setCurrentRole(targetRole);
      navigate('/dashboard');
    } else if (currentUser.role === 'guru_piket') {
      if (targetRole === 'admin') {
        toast.warning('Akses Ditolak', 'Fitur Super Admin hanya dapat diakses oleh Administrator Utama.');
      } else {
        setCurrentRole('guru_piket');
        navigate('/dashboard');
      }
    }
  };

  const handleLoginSuccess = (user: AuthUser) => {
    setCurrentUser(user);
    setCurrentRole(user.role);
    AttendanceStorage.initCloudSync(undefined, { uid: user.id, role: user.role });
    setSyncSummary(AttendanceStorage.getSyncSummary());
    if (user.role === 'kiosk') {
      navigate('/kiosk', { replace: true });
    } else {
      navigate('/dashboard', { replace: true });
    }
  };

  const { runLocked: runLogoutLocked } = useActionLock();

  const handleRequestLogout = () => {
    setIsLogoutModalOpen(true);
  };

  const handleConfirmLogout = async () => {
    await runLogoutLocked(async () => {
      isIntentionalLogoutRef.current = true;
      currentUserRef.current = null;
      try {
        await AttendanceStorage.logoutCurrentUser();
        setCurrentUser(null);
        setCurrentRole('kiosk');
        setIsLogoutModalOpen(false);
        navigate('/login', { replace: true });
        toast.success('Berhasil Keluar', 'Anda telah keluar dari sesi akun dengan aman.');
      } catch (err) {
        console.error('Gagal mengakhiri sesi:', err);
        toast.error('Gagal Mengakhiri Sesi', 'Terjadi kendala saat keluar dari akun. Silakan coba lagi.');
      } finally {
        setTimeout(() => {
          isIntentionalLogoutRef.current = false;
        }, 150);
      }
    });
  };

  if (!isAuthReady) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-slate-100 dark:bg-[#0B1120]">
        <LoadingFallback />
      </div>
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden bg-slate-100 dark:bg-[#0B1120] font-sans text-slate-900 dark:text-zinc-100 selection:bg-blue-600 selection:text-white flex flex-col">
      
      {/* Top Navigation Bar (Hidden in Kiosk mode, Admin, and Guru Piket; both dashboards have their own unified topbar and sidebar layouts) */}
      {location.pathname !== '/login' && location.pathname !== '/kiosk' && (!currentUser || (currentUser.role !== 'admin' && currentUser.role !== 'guru_piket' && currentUser.role !== 'kesiswaan')) && (
        <Suspense fallback={<div className="h-14 bg-white dark:bg-[#151F32]" />}>
          <Navbar
            currentRole={currentRole}
            setCurrentRole={handleRoleChangeRequest}
            currentUser={currentUser}
            onOpenLoginModal={() => navigate('/login')}
            onLogout={handleRequestLogout}
            selectedGate={selectedGate}
            setSelectedGate={setSelectedGate}
            onOpenManualCheckin={() => setIsManualCheckinOpen(true)}
            isMuted={isMuted}
            setIsMuted={setIsMuted}
            onOpenOfflineModal={() => setIsOfflineModalOpen(true)}
            schoolName={schedule.schoolName || 'Sistem Presensi Sekolah'}
          />
        </Suspense>
      )}

      {/* Offline Status Alert Banner */}
      {location.pathname !== '/login' && (!syncSummary.isOnline || syncSummary.pendingQueueCount > 0) && (!isKioskRoute || syncSummary.pendingQueueCount > 0) && (
        <aside
          aria-label="Status Mode Auto-Save Offline"
          className="bg-amber-950/90 border-b border-amber-500/40 px-3 sm:px-4 py-2 flex items-center justify-between text-xs text-amber-200 z-40 backdrop-blur-xs shrink-0"
        >
          <div className="flex items-center gap-2 min-w-0">
            <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="truncate">
              <strong>Auto-Save Offline Aktif:</strong> {!syncSummary.isOnline ? 'Jaringan sedang terputus.' : 'Koneksi kembali online.'} {syncSummary.pendingQueueCount > 0 ? `${syncSummary.pendingQueueCount} data tersimpan aman di perangkat menunggu diunggah.` : 'Semua data telah tersinkron.'}
            </span>
          </div>
          <button
            onClick={() => setIsOfflineModalOpen(true)}
            className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-slate-950 font-black rounded-lg text-[11px] cursor-pointer transition-all shrink-0 ml-2"
          >
            Pusat Kontrol Offline
          </button>
        </aside>
      )}

      {/* Main View Router */}
      <main className="flex-1 min-h-0 overflow-hidden">
        <ErrorBoundary fallbackTitle="Tampilan Mengalami Kendala">
          <Suspense fallback={<LoadingFallback />}>
            <Routes>
              {/* Root Navigation: Directs directly to /kiosk if unauthenticated or kiosk role, /dashboard for staff */}
              <Route
                path="/"
                element={
                  !currentUser || currentUser.role === 'kiosk' ? (
                    <Navigate to="/kiosk" replace />
                  ) : (
                    <Navigate to="/dashboard" replace />
                  )
                }
              />

              {/* Login Page Route */}
              <Route
                path="/login"
                element={
                  <LoginPage
                    currentUser={currentUser}
                    onLoginSuccess={handleLoginSuccess}
                  />
                }
              />

              {/* Public Kiosk RFID Scanner Terminal & Mobile Parent Monitor Route (No Staff Login Required) */}
              <Route
                path="/kiosk"
                element={
                  <div key="kiosk" className="h-full w-full overflow-hidden animate-view-fade">
                    <KioskMonitor
                      gateLocation={selectedGate}
                      setGateLocation={setSelectedGate}
                      schedule={schedule}
                      isMuted={isMuted}
                      setIsMuted={setIsMuted}
                      onOpenLogin={() => navigate('/login')}
                      currentUser={currentUser}
                      onOpenDashboard={() => {
                        if (!currentUser) {
                          navigate('/login');
                        } else if (currentUser.role === 'kiosk') {
                          toast.info('Terminal Kiosk', 'Akun Kiosk gerbang hanya beroperasi pada layar pemindai.');
                        } else {
                          navigate('/dashboard');
                        }
                      }}
                    />
                  </div>
                }
              />

              {/* Protected Routes for Dashboards & Sub-Pages */}
              {[
                '/dashboard',
                '/profil-sekolah',
                '/riwayat-guru',
                '/laporan',
                '/laporan/*',
                '/matriks-bulanan',
                '/matriks-guru',
                '/peringkat-siswa',
                '/peringkat-siswa/*',
                '/siswa',
                '/guru',
                '/kelas',
                '/alumni',
                '/backup',
                '/pengguna',
                '/pengaturan',
                '/pengumuman',
                '/simulator',
                '/izin-pulang-awal'
              ].map(routePath => (
                <Route
                  key={routePath}
                  path={routePath}
                  element={
                    !currentUser ? (
                      <Navigate to="/login" replace />
                    ) : currentUser.role === 'kiosk' ? (
                      <Navigate to="/kiosk" replace />
                    ) : (currentUser.role === 'admin' || currentUser.role === 'kesiswaan' || hasPermission(currentUser, 'manage_school_profile') || hasPermission(currentUser, 'manage_students') || hasPermission(currentUser, 'manage_teachers') || hasPermission(currentUser, 'manage_classes') || hasPermission(currentUser, 'manage_users') || hasPermission(currentUser, 'manage_backup') || hasPermission(currentUser, 'manage_schedule') || hasPermission(currentUser, 'manage_announcements') || hasPermission(currentUser, 'test_simulator')) ? (
                      <div key="admin" className="h-full w-full overflow-hidden animate-view-fade">
                        <AdminDashboard
                          schedule={schedule}
                          setSchedule={setSchedule}
                          onOpenCardPairing={(std) => setPairingStudent(std)}
                          onOpenKioskMode={() => navigate('/kiosk')}
                          currentUser={currentUser}
                          onLogout={handleRequestLogout}
                          onOpenManualCheckin={() => setIsManualCheckinOpen(true)}
                          onOpenOfflineModal={() => setIsOfflineModalOpen(true)}
                          isMuted={isMuted}
                          setIsMuted={setIsMuted}
                        />
                      </div>
                    ) : (
                      <div key="guru_piket" className="h-full w-full overflow-hidden animate-view-fade">
                        <GuruPiketDashboard
                          schedule={schedule}
                          currentUser={currentUser}
                          onLogout={handleRequestLogout}
                          onOpenManualCheckin={() => setIsManualCheckinOpen(true)}
                          onOpenKioskMode={() => navigate('/kiosk')}
                          onOpenOfflineModal={() => setIsOfflineModalOpen(true)}
                          isMuted={isMuted}
                          setIsMuted={setIsMuted}
                          activeTab={getTabFromPath(location.pathname, 'overview')}
                          setActiveTab={(tab) => {
                            const p = getPathFromTab(tab);
                            if (p) navigate(p);
                          }}
                        />
                      </div>
                    )
                  }
                />
              ))}

              {/* Fallback Wildcard Route */}
              <Route
                path="*"
                element={<Navigate to="/kiosk" replace />}
              />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>

      {/* Day Rollover Notification Banner / Toast */}
      {dayRolloverToast?.visible && (
        <aside 
          aria-label="Notifikasi Pergantian Hari Otomatis"
          className={`fixed top-20 right-4 sm:right-6 z-50 max-w-sm sm:max-w-md w-[calc(100%-2rem)] bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden transition-all duration-300 ${
            isKioskRoute ? '!bg-white !border-slate-200 !text-slate-900 pointer-events-none' : ''
          }`}
        >
          <div className="p-4 flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <CalendarCheck2 className="w-5 h-5" />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 mb-1">
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Hari Baru
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                  <Database className="w-2.5 h-2.5" /> Terarsip
                </span>
              </div>
              <h4 className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                Absensi Hari Baru: {formatToDDMMYYYY(dayRolloverToast.newDate)}
              </h4>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 leading-snug">
                Data kemarin ({formatToDDMMYYYY(dayRolloverToast.previousDate)}) otomatis tersimpan di database. Tampilan hari ini telah direset ke 0.
              </p>

              {!isKioskRoute && (
                <div className="flex items-center gap-2 mt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setIsDayRolloverModalOpen(true);
                      setDayRolloverToast(prev => prev ? { ...prev, visible: false } : null);
                    }}
                    className="h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
                  >
                    <span>Lihat Rincian Arsip</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>

            {!isKioskRoute && (
              <button
                type="button"
                onClick={() => setDayRolloverToast(prev => prev ? { ...prev, visible: false } : null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Passive Progress Bar Indicator in Kiosk Mode */}
          {isKioskRoute && (
            <div className="w-full bg-emerald-100 h-1 overflow-hidden">
              <div 
                className="h-1 bg-emerald-500 w-full origin-left"
                style={{
                  animation: 'toastProgress 8s linear forwards'
                }}
              />
            </div>
          )}
        </aside>
      )}

      <Suspense fallback={null}>
        {/* Day Rollover Detail Modal */}
        {dayRolloverData && (
          <DayRolloverModal
            isOpen={isDayRolloverModalOpen}
            onClose={() => setIsDayRolloverModalOpen(false)}
            previousDate={dayRolloverData.previousDate}
            newDate={dayRolloverData.newDate}
            recap={dayRolloverData.recap}
            onViewReports={() => {
              if (currentUser?.role === 'admin') {
                setCurrentRole('admin');
              } else if (currentUser?.role === 'guru_piket' || currentUser?.role === 'kesiswaan') {
                setCurrentRole('guru_piket');
              }
            }}
          />
        )}

        {/* Manual Checkin Modal */}
        <ManualCheckinModal
          isOpen={isManualCheckinOpen}
          onClose={() => setIsManualCheckinOpen(false)}
          onSuccess={() => {
            // Trigger refresh event
          }}
        />

        {/* Card Pairing Modal */}
        <CardPairingModal
          student={pairingStudent}
          onClose={() => setPairingStudent(null)}
          onSuccess={() => {
            // Card paired successfully
          }}
        />

        {/* Offline Sync & Auto-Save Center Modal */}
        <OfflineSyncModal
          isOpen={isOfflineModalOpen}
          onClose={() => setIsOfflineModalOpen(false)}
          onSyncCompleted={() => {
            setSchedule(AttendanceStorage.getSchedule());
          }}
        />

        {/* Confirmation Dialog on Network Recovery with Pending Queue */}
        <OfflineSyncPromptModal
          onSyncCompleted={() => {
            setSchedule(AttendanceStorage.getSchedule());
          }}
        />

        {/* Logout Confirmation Dialog for All Users */}
        <LogoutConfirmModal
          isOpen={isLogoutModalOpen}
          onClose={() => setIsLogoutModalOpen(false)}
          onConfirm={handleConfirmLogout}
          userName={currentUser?.name}
          userRole={currentUser?.role}
          pendingOfflineCount={syncSummary.pendingQueueCount}
        />
      </Suspense>

    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <ConfirmProvider>
        <ToastContainer />
        <ConfirmDialog />
        <AppInner />
      </ConfirmProvider>
    </ToastProvider>
  );
}
