import React, { useState, useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { Role, GateLocation, SchoolSchedule, Student, AuthUser, DailyAttendanceRecap } from './types';
import { AttendanceStorage } from './lib/storage';
import { hasPermission, getDefaultPermissionsForRole } from './lib/permissions';
import { formatToDDMMYYYY } from './lib/dateUtils';
import { Navbar } from './components/Navbar';
import { KioskMonitor } from './components/KioskMonitor';
import { GuruPiketDashboard } from './components/GuruPiketDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { ManualCheckinModal } from './components/ManualCheckinModal';
import { CardPairingModal } from './components/CardPairingModal';
import { LoginModal } from './components/LoginModal';
import { LoginPage } from './components/LoginPage';
import { DayRolloverModal } from './components/DayRolloverModal';
import { OfflineSyncModal } from './components/OfflineSyncModal';
import { OfflineSyncPromptModal } from './components/OfflineSyncPromptModal';
import { LogoutConfirmModal } from './components/LogoutConfirmModal';
import { DeviceGatekeeperScreen } from './components/DeviceGatekeeperScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CalendarCheck2, Database, X, ArrowRight, ShieldCheck, WifiOff } from 'lucide-react';

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => {
    return AttendanceStorage.getActiveAuthUser();
  });
  const [currentRole, setCurrentRole] = useState<Role>(() => {
    const active = AttendanceStorage.getActiveAuthUser();
    return active ? active.role : 'kiosk';
  });
  const [selectedGate, setSelectedGate] = useState<GateLocation>('pintu_depan');
  const [schedule, setSchedule] = useState<SchoolSchedule>(initialScheduleState());
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // Device Gatekeeper state (Daily 6-digit Secret PIN authorization)
  const [isDeviceAuthorized, setIsDeviceAuthorized] = useState<boolean>(() => AttendanceStorage.isDeviceVerifiedToday());

  // Modals state
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);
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

  useEffect(() => {
    // Initialize real-time Cloud Firestore synchronization across all devices
    AttendanceStorage.initCloudSync();
    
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

    const handleFocusOrVisibility = () => {
      setIsDeviceAuthorized(AttendanceStorage.isDeviceVerifiedToday());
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
      if (evt.type === 'DAY_CHANGED' || evt.type === 'DEVICE_AUTH_CHANGED') {
        setIsDeviceAuthorized(AttendanceStorage.isDeviceVerifiedToday());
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
      if (evt.type === 'OFFLINE_QUEUE_UPDATED' || evt.type === 'OFFLINE_SYNC_COMPLETED' || evt.type === 'NETWORK_STATUS_CHANGED' || evt.type === 'SIMULATE_OFFLINE_CHANGED') {
        setSyncSummary(AttendanceStorage.getSyncSummary());
      }
      if (evt.type === 'USERS_UPDATED') {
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

  const [globalRfidBuffer, setGlobalRfidBuffer] = useState<string>('');
  const globalBufferTimerRef = React.useRef<NodeJS.Timeout | null>(null);

  // Global hardware RFID scanner listener when not in Kiosk mode
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Don't capture when explicitly typing in inputs/textareas/selects
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }

      if (e.key === 'Enter') {
        if (globalRfidBuffer.trim().length > 0) {
          e.preventDefault();
          e.stopPropagation();
          const uid = globalRfidBuffer.trim();
          setGlobalRfidBuffer('');
          
          // Switch to Kiosk Monitor and close modals
          setCurrentRole('kiosk');
          setIsLoginModalOpen(false);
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
        setGlobalRfidBuffer(prev => prev + e.key);

        if (globalBufferTimerRef.current) clearTimeout(globalBufferTimerRef.current);
        globalBufferTimerRef.current = setTimeout(() => {
          setGlobalRfidBuffer('');
        }, 1500);
      }
    };

    if (location.pathname !== '/kiosk') {
      window.addEventListener('keydown', handleGlobalKeyDown);
    }

    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [location.pathname, globalRfidBuffer, selectedGate, navigate]);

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

    // Allow logged in user
    if (currentUser.role === 'admin') {
      setCurrentRole(targetRole);
      navigate('/dashboard');
    } else if (currentUser.role === 'guru_piket') {
      if (targetRole === 'admin') {
        alert('Akses Ditolak: Fitur Super Admin hanya dapat diakses oleh Administrator Utama.');
      } else {
        setCurrentRole('guru_piket');
        navigate('/dashboard');
      }
    }
  };

  const handleLockDevice = () => {
    AttendanceStorage.deauthorizeDevice();
    setIsDeviceAuthorized(false);
    setCurrentRole('kiosk');
    setCurrentUser(null);
    navigate('/login');
  };

  const handleLoginSuccess = (user: AuthUser) => {
    setCurrentUser(user);
    setCurrentRole(user.role);
    setIsDeviceAuthorized(true);
    setIsLoginModalOpen(false);
    navigate('/dashboard');
  };

  const handleRequestLogout = () => {
    setIsLogoutModalOpen(true);
  };

  const handleConfirmLogout = () => {
    AttendanceStorage.logoutCurrentUser();
    setCurrentUser(null);
    setCurrentRole('kiosk');
    setIsLogoutModalOpen(false);
    navigate('/login');
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#121214] font-sans text-zinc-100 selection:bg-emerald-600 selection:text-white flex flex-col">
      
      {/* Top Navigation Bar (Hidden in Kiosk mode, Admin, and Guru Piket; both dashboards have their own unified topbar and sidebar layouts) */}
      {isDeviceAuthorized && location.pathname !== '/login' && location.pathname !== '/kiosk' && (!currentUser || (currentUser.role !== 'admin' && currentUser.role !== 'guru_piket' && currentUser.role !== 'kesiswaan')) && (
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
      )}

      {/* Offline Status Alert Banner */}
      {isDeviceAuthorized && (!syncSummary.isOnline || syncSummary.pendingQueueCount > 0) && (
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
          {!isDeviceAuthorized ? (
            <div key="gatekeeper" className="h-full w-full overflow-hidden animate-view-fade">
              <DeviceGatekeeperScreen
                schoolName={schedule.schoolName || 'Sistem Presensi Sekolah'}
                onVerified={() => {
                  setIsDeviceAuthorized(true);
                  navigate('/kiosk');
                }}
                onOpenLoginModal={() => navigate('/login')}
              />
            </div>
          ) : (
            <Routes>
              {/* Root Navigation: Directs to /kiosk when opening default app URL */}
              <Route
                path="/"
                element={<Navigate to="/kiosk" replace />}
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

              {/* Kiosk RFID Scanner Terminal Route */}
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
                      onLogout={handleRequestLogout}
                      onOpenDashboard={() => navigate('/dashboard')}
                    />
                  </div>
                }
              />

              {/* Protected Routes for Dashboards & Sub-Pages */}
              {[
                '/dashboard',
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
                '/simulator'
              ].map(routePath => (
                <Route
                  key={routePath}
                  path={routePath}
                  element={
                    !currentUser ? (
                      <Navigate to="/login" replace />
                    ) : (currentUser.role === 'admin' || currentUser.role === 'kesiswaan' || hasPermission(currentUser, 'manage_students') || hasPermission(currentUser, 'manage_teachers') || hasPermission(currentUser, 'manage_classes') || hasPermission(currentUser, 'manage_users') || hasPermission(currentUser, 'manage_backup') || hasPermission(currentUser, 'manage_schedule') || hasPermission(currentUser, 'manage_announcements') || hasPermission(currentUser, 'test_simulator')) ? (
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
          )}
        </ErrorBoundary>
      </main>

      {/* Day Rollover Notification Banner / Toast */}
      {dayRolloverToast?.visible && (
        <aside 
          aria-label="Notifikasi Pergantian Hari Otomatis"
          className="fixed top-20 right-4 sm:right-6 z-50 max-w-md w-[calc(100%-2rem)] bg-[#18181b] border border-zinc-700 rounded-md p-4 shadow-lg shadow-black/50 backdrop-blur-md animate-fadeIn"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <CalendarCheck2 className="w-5 h-5" />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 mb-1">
                <span className="badge-sharp text-[10px] bg-emerald-500/20 text-emerald-300 border-emerald-500/30">
                  Hari Baru
                </span>
                <span className="badge-sharp text-[10px] bg-zinc-800 text-zinc-300 border border-zinc-700 flex items-center gap-1">
                  <Database className="w-2.5 h-2.5" /> Terarsip
                </span>
              </div>
              <h4 className="text-xs font-bold text-white leading-tight">
                Absensi Hari Baru: {formatToDDMMYYYY(dayRolloverToast.newDate)}
              </h4>
              <p className="text-[11px] text-zinc-300 mt-1 leading-snug">
                Data kemarin ({formatToDDMMYYYY(dayRolloverToast.previousDate)}) otomatis tersimpan di database. Tampilan hari ini telah direset ke 0.
              </p>

              <div className="flex items-center gap-2 mt-3">
                <button
                  onClick={() => {
                    setIsDayRolloverModalOpen(true);
                    setDayRolloverToast(prev => prev ? { ...prev, visible: false } : null);
                  }}
                  className="btn-primary-sharp text-[11px] flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <span>Lihat Rincian Arsip</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
                <button
                  onClick={() => setDayRolloverToast(prev => prev ? { ...prev, visible: false } : null)}
                  className="btn-secondary-sharp text-[11px] cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>

            <button
              onClick={() => setDayRolloverToast(prev => prev ? { ...prev, visible: false } : null)}
              className="text-zinc-400 hover:text-white p-1 rounded hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </aside>
      )}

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

      {/* Single Login Modal */}
      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
        onLoginSuccess={handleLoginSuccess}
      />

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

    </div>
  );
}
