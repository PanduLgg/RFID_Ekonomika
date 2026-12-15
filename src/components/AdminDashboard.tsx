import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Student,
  Teacher,
  SchoolSchedule,
  AttendanceRecord,
  Role,
  DailyAttendanceRecap
} from '../types';
import {
  AttendanceStorage,
  safeStorageGet,
  safeStorageSet,
  isStudentAttendance,
  isTeacherAttendance
} from '../lib/storage';
import { hasPermission, TAB_PERMISSION_MAP } from '../lib/permissions';
import { Sidebar } from './Sidebar';
import { ErrorBoundary } from './ErrorBoundary';
import { subscribeTodayEarlyCheckoutTickets } from '../services/earlyCheckoutService';
import { EarlyCheckoutTicket } from '../types';
import { useToast } from '../context/ToastContext';

// Modals (Lazy-loaded)
const DayRolloverModal = React.lazy(() => import('./DayRolloverModal').then(m => ({ default: m.DayRolloverModal })));
const OfflineSyncModal = React.lazy(() => import('./modals/OfflineSyncManager').then(m => ({ default: m.OfflineSyncModal })));
const AcademicRolloverModal = React.lazy(() => import('./AcademicRolloverModal').then(m => ({ default: m.AcademicRolloverModal })));
const EarlyCheckoutModal = React.lazy(() => import('./modals/EarlyCheckoutModal').then(m => ({ default: m.EarlyCheckoutModal })));

// Tab Components (Lazy-loaded to eliminate upfront request flood and avoid 429)
const OverviewTab = React.lazy(() => import('./reports/OverviewTab').then(m => ({ default: m.OverviewTab })));
const StudentManagement = React.lazy(() => import('./students/StudentManagement').then(m => ({ default: m.StudentManagement })));
const TeacherManagement = React.lazy(() => import('./TeacherManagement').then(m => ({ default: m.TeacherManagement })));
const ClassManagement = React.lazy(() => import('./students/ClassManagement').then(m => ({ default: m.ClassManagement })));
const StudentAttendanceRecap = React.lazy(() => import('./reports/StudentAttendanceRecap').then(m => ({ default: m.StudentAttendanceRecap })));
const StudentLateRecapReport = React.lazy(() => import('./StudentLateRecapReport').then(m => ({ default: m.StudentLateRecapReport })));
const TeacherReports = React.lazy(() => import('./TeacherReports').then(m => ({ default: m.TeacherReports })));
const StudentLeaderboard = React.lazy(() => import('./reports/StudentLeaderboard').then(m => ({ default: m.StudentLeaderboard })));
const TeacherLeaderboard = React.lazy(() => import('./TeacherLeaderboard').then(m => ({ default: m.TeacherLeaderboard })));
const UserManagement = React.lazy(() => import('./UserManagement').then(m => ({ default: m.UserManagement })));
const AlumniArchiveManagement = React.lazy(() => import('./AlumniArchiveManagement').then(m => ({ default: m.AlumniArchiveManagement })));
const StudentMonthlyMatrixReport = React.lazy(() => import('./StudentMonthlyMatrixReport').then(m => ({ default: m.StudentMonthlyMatrixReport })));
const TeacherMonthlyMatrixReport = React.lazy(() => import('./TeacherMonthlyMatrixReport').then(m => ({ default: m.TeacherMonthlyMatrixReport })));
const EarlyCheckoutPage = React.lazy(() => import('./reports/EarlyCheckoutPage').then(m => ({ default: m.EarlyCheckoutPage })));

// Settings Components (Lazy-loaded)
const KioskScheduleSettings = React.lazy(() => import('./settings/KioskScheduleSettings').then(m => ({ default: m.KioskScheduleSettings })));
const KioskAppearanceSettings = React.lazy(() => import('./settings/KioskAppearanceSettings').then(m => ({ default: m.KioskAppearanceSettings })));
const CloudBackupTab = React.lazy(() => import('./settings/CloudBackupTab').then(m => ({ default: m.CloudBackupTab })));
const RfidSimulatorTab = React.lazy(() => import('./settings/RfidSimulatorTab').then(m => ({ default: m.RfidSimulatorTab })));

function AdminTabFallback() {
  return (
    <div className="flex items-center justify-center min-h-[300px] w-full p-12">
      <div className="w-8 h-8 rounded-full border-2 border-slate-300 dark:border-slate-700 border-t-blue-600 animate-spin" />
    </div>
  );
}

import { getTabFromPath, getPathFromTab, SIDEBAR_MENU_ITEMS } from '../config/sidebarMenu';
import {
  Menu,
  Monitor,
  ArrowUpRight,
  ShieldAlert,
  Clock,
  Trophy,
  AlertTriangle,
  CheckCircle2,
  Ticket
} from 'lucide-react';

interface AdminDashboardProps {
  schedule: SchoolSchedule;
  setSchedule: (sch: SchoolSchedule) => void;
  onOpenCardPairing: (student: Student) => void;
  onOpenKioskMode?: () => void;
  currentUser?: { username: string; role: Role; name: string; permissions?: string[]; allowedFeatures?: string[] } | null;
  onLogout?: () => void;
  onOpenManualCheckin?: () => void;
  onOpenOfflineModal?: () => void;
  isMuted?: boolean;
  setIsMuted?: (muted: boolean) => void;
}

type AdminTab =
  | 'overview'
  | 'students'
  | 'teachers'
  | 'classes'
  | 'schedule'
  | 'reports'
  | 'late_reports'
  | 'early_checkout'
  | 'teacher_reports'
  | 'teacher_monthly_matrix'
  | 'alumni_archive'
  | 'leaderboard'
  | 'announcements'
  | 'backup'
  | 'users'
  | 'monthly_matrix'
  | 'teacher_leaderboard'
  | 'rfid_simulator';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  schedule,
  setSchedule,
  onOpenCardPairing,
  onOpenKioskMode,
  currentUser,
  onLogout,
  onOpenManualCheckin,
  onOpenOfflineModal,
  isMuted: _isMuted,
  setIsMuted: _setIsMuted
}) => {
  const navigate = useNavigate();
  const location = useLocation();

  const [activeTab, setActiveTab] = useState<AdminTab>(() => {
    if (typeof window !== 'undefined') {
      return getTabFromPath(window.location.pathname, 'overview') as AdminTab;
    }
    return 'overview';
  });

  // Synchronize active tab with URL changes
  useEffect(() => {
    const tab = getTabFromPath(location.pathname, 'overview') as AdminTab;
    if (tab !== activeTab) {
      setActiveTab(tab);
    }
  }, [location.pathname]);

  // Master Data State
  const [students, setStudents] = useState<Student[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [classes, setClasses] = useState<string[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);

  // Strict separation of student and teacher attendance records to avoid data leakage
  const studentAttendanceRecords = useMemo(() => {
    return attendanceRecords.filter((r) => isStudentAttendance(r, students));
  }, [attendanceRecords, students]);

  const teacherAttendanceRecords = useMemo(() => {
    return attendanceRecords.filter((r) => isTeacherAttendance(r, teachers));
  }, [attendanceRecords, teachers]);

  // Modal & Notification State
  const [isOfflineModalOpen, setIsOfflineModalOpen] = useState<boolean>(false);
  const [offlinePendingCount, setOfflinePendingCount] = useState<number>(() =>
    AttendanceStorage.getPendingSyncQueue().length
  );
  const [isAcademicRolloverModalOpen, setIsAcademicRolloverModalOpen] = useState<boolean>(false);
  const [isTicketModalOpen, setIsTicketModalOpen] = useState<boolean>(false);
  const [todayTickets, setTodayTickets] = useState<EarlyCheckoutTicket[]>([]);
  const todayDateStr = AttendanceStorage.getTodayDate();

  useEffect(() => {
    const unsub = subscribeTodayEarlyCheckoutTickets(todayDateStr, (tickets) => {
      setTodayTickets(tickets);
    });
    return () => unsub();
  }, [todayDateStr]);

  const activeTicketCount = useMemo(() => {
    const now = Date.now();
    return todayTickets.filter(t => t.status === 'active' && (!t.expiresAt || now < t.expiresAt)).length;
  }, [todayTickets]);
  const [isArchiveRecapModalOpen, setIsArchiveRecapModalOpen] = useState<boolean>(false);
  const [activeRecapData, setActiveRecapData] = useState<{
    previousDate: string;
    newDate: string;
    recap?: DailyAttendanceRecap | null;
  } | null>(null);

  // Leaderboard Hub Sub-Tab State
  const [leaderboardSubTab, setLeaderboardSubTab] = useState<'today_arrival' | 'early_rank' | 'late_rank'>('today_arrival');

  // Global Toast Hook
  const { showToast, toast } = useToast();

  // Left Sidebar State
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const saved = safeStorageGet('admin_sidebar_open');
      return saved !== null ? saved === 'true' : true;
    }
    return true;
  });

  const [isSidebarPinned, setIsSidebarPinned] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const saved = safeStorageGet('admin_sidebar_pinned');
      return saved !== null ? saved === 'true' : true;
    }
    return true;
  });

  const toggleSidebarOpen = () => {
    setIsSidebarOpen((prev) => {
      const next = !prev;
      safeStorageSet('admin_sidebar_open', String(next));
      return next;
    });
  };

  const toggleSidebarPinned = () => {
    setIsSidebarPinned((prev) => {
      const next = !prev;
      safeStorageSet('admin_sidebar_pinned', String(next));
      return next;
    });
  };

  // Theme State
  const [theme, setTheme] = useState<'dark' | 'light'>(() => AttendanceStorage.getTheme());
  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    AttendanceStorage.setTheme(nextTheme);
    setTheme(nextTheme);
  };

  useEffect(() => {
    const handleSync = (e: any) => {
      if (e.detail?.type === 'THEME_CHANGED' && e.detail?.data) {
        setTheme(e.detail.data);
      }
    };
    window.addEventListener('rfid_storage_sync', handleSync);
    return () => window.removeEventListener('rfid_storage_sync', handleSync);
  }, []);

  // Fullscreen State
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [syncSummary, setSyncSummary] = useState(() => AttendanceStorage.getSyncSummary());

  useEffect(() => {
    const updateSync = () => {
      setSyncSummary(AttendanceStorage.getSyncSummary());
    };
    updateSync();
    window.addEventListener('online', updateSync);
    window.addEventListener('offline', updateSync);
    const interval = setInterval(updateSync, 3000);
    return () => {
      window.removeEventListener('online', updateSync);
      window.removeEventListener('offline', updateSync);
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
        setIsFullscreen(false);
      }
    }
  };

  // Centralized Master Data Refresher
  const refreshAllData = () => {
    setStudents(AttendanceStorage.getStudents());
    setTeachers(AttendanceStorage.getTeachers());
    setClasses(AttendanceStorage.getClasses());
    setAttendanceRecords(AttendanceStorage.getAttendanceRecords());
    const currentSchedule = AttendanceStorage.getSchedule();
    setSchedule(currentSchedule);
  };

  useEffect(() => {
    refreshAllData();

    const updateOffline = () => {
      setOfflinePendingCount(AttendanceStorage.getPendingSyncQueue().length);
    };

    updateOffline();
    window.addEventListener('online', updateOffline);
    window.addEventListener('offline', updateOffline);

    const unsubscribe = AttendanceStorage.subscribeToSync((evt) => {
      if (evt.type === 'SCHEDULE_UPDATED' || evt.type === 'BACKUP_RESTORED') {
        const sch = (evt.payload as SchoolSchedule) || AttendanceStorage.getSchedule();
        setSchedule(sch);
      } else {
        refreshAllData();
      }
      if (
        evt.type === 'OFFLINE_QUEUE_UPDATED' ||
        evt.type === 'OFFLINE_SYNC_COMPLETED' ||
        evt.type === 'NETWORK_STATUS_CHANGED' ||
        evt.type === 'SIMULATE_OFFLINE_CHANGED'
      ) {
        updateOffline();
      }
    });

    return () => {
      window.removeEventListener('online', updateOffline);
      window.removeEventListener('offline', updateOffline);
      unsubscribe();
    };
  }, []);

  // Reset Today Attendance Action
  const handleResetTodayAttendance = async () => {
    const today = AttendanceStorage.getTodayDate();
    const res = await AttendanceStorage.resetTodayAttendance();
    refreshAllData();
    const recap = AttendanceStorage.getDailyRecapByDate(today);
    setActiveRecapData({
      previousDate: today,
      newDate: AttendanceStorage.getTodayDate(),
      recap
    });
    setIsArchiveRecapModalOpen(true);
    showToast(`${res.message}`);
  };

  // Manual Archive Today Action
  const handleManualArchiveToday = async () => {
    const today = AttendanceStorage.getTodayDate();
    const res = await AttendanceStorage.triggerManualArchiveAndReset(today);
    refreshAllData();
    setActiveRecapData({
      previousDate: today,
      newDate: AttendanceStorage.getTodayDate(),
      recap: res.recap
    });
    setIsArchiveRecapModalOpen(true);
    showToast(`${res.message}`);
  };

  const currentTabMeta = useMemo(() => {
    const found = SIDEBAR_MENU_ITEMS.find((i) => i.id === activeTab);
    if (found) {
      return {
        id: found.id as AdminTab,
        title: found.label,
        subtitle: found.subtitle || '',
        group: found.section,
        icon: found.icon
      };
    }
    return { id: 'overview' as const, title: 'Ringkasan', subtitle: 'Statistik & Ringkasan', group: 'Utama' };
  }, [activeTab]);

  // Leaderboard: Top Arrival Ranks Today
  const arrivalRankingToday = useMemo(() => {
    const today = AttendanceStorage.getTodayDate();
    const todayStudentCheckins = attendanceRecords
      .filter((r) => r.dateFormatted === today && r.type === 'MASUK' && isStudentAttendance(r, students))
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    const seen = new Set<string>();
    const ranked: Array<{ rank: number; record: AttendanceRecord; isLate: boolean }> = [];
    let rank = 1;
    for (const rec of todayStudentCheckins) {
      const key = rec.studentId || (rec.rfidUid ? rec.rfidUid.trim().toUpperCase() : rec.id);
      if (!seen.has(key)) {
        seen.add(key);
        ranked.push({
          rank: rank++,
          record: rec,
          isLate: rec.status === 'TERLAMBAT'
        });
      }
    }
    return ranked;
  }, [attendanceRecords, students]);

  return (
    <div
      className={`h-screen w-full max-w-full flex relative overflow-hidden transition-colors ${
        theme === 'light' ? 'theme-light bg-slate-100 text-slate-900' : 'theme-dark dark bg-[#0B1120] text-slate-100'
      }`}
    >
      {/* Centralized Sidebar Panel */}
      <Sidebar
        activeTab={activeTab}
        onTabChange={(tabId, path) => {
          setActiveTab(tabId as AdminTab);
          const targetPath = path || getPathFromTab(tabId);
          if (targetPath) navigate(targetPath);
        }}
        currentUser={currentUser}
        schoolName={schedule.schoolName}
        isSidebarOpen={isSidebarOpen}
        setIsSidebarOpen={setIsSidebarOpen}
        isSidebarPinned={isSidebarPinned}
        setIsSidebarPinned={setIsSidebarPinned}
        theme={theme}
        toggleTheme={toggleTheme}
        isFullscreen={isFullscreen}
        toggleFullscreen={toggleFullscreen}
        onOpenKioskMode={onOpenKioskMode}
        onOpenManualCheckin={onOpenManualCheckin}
        onOpenEarlyCheckoutModal={() => setIsTicketModalOpen(true)}
        activeTicketCount={activeTicketCount}
        onOpenAcademicRollover={() => setIsAcademicRolloverModalOpen(true)}
        onLogout={onLogout}
      />

      {/* Main Viewport Container */}
      <div
        className={`flex-1 min-w-0 flex flex-col h-screen overflow-y-auto ${
          theme === 'light' ? 'bg-slate-100' : 'bg-[#0B1120]'
        }`}
      >
        {/* Top Header Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={toggleSidebarOpen}
              title={isSidebarOpen && isSidebarPinned ? 'Collapse Menu Samping' : 'Buka Menu Samping'}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2.5 min-w-0">
              <h1 className="text-sm sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white truncate max-w-[190px] sm:max-w-none">
                {currentTabMeta.title}
              </h1>
              <div className="hidden md:inline-flex items-center gap-2 shrink-0">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {schedule.schoolName || 'SMK Ekonomika'}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  TA {schedule.academicYear || '2026/2027'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {onOpenKioskMode && (
              <button
                type="button"
                onClick={onOpenKioskMode}
                className="hidden md:flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                title="Buka Layar Kiosk RFID Tap"
              >
                <Monitor className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Layar Kiosk</span>
                <ArrowUpRight className="w-3 h-3 text-slate-400" />
              </button>
            )}

            <div
              onClick={() => {
                if (onOpenOfflineModal) onOpenOfflineModal();
                else setIsOfflineModalOpen(true);
              }}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border cursor-pointer transition-colors ${
                syncSummary.isOnline && syncSummary.pendingQueueCount === 0
                  ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/25'
                  : 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/25'
              }`}
              title="Pusat Sinkronisasi Database"
            >
              <span className={`w-2 h-2 rounded-full ${syncSummary.isOnline ? 'bg-emerald-500' : 'bg-amber-500'}`} />
              <span className="hidden sm:inline font-medium">
                {syncSummary.isOnline ? 'Cloud Synced' : 'Offline'}
              </span>
            </div>
          </div>
        </header>

        {/* Content Body Router */}
        <div key={activeTab} className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto w-full flex-1 animate-view-fade">
          {!hasPermission(currentUser, TAB_PERMISSION_MAP[activeTab]) ? (
            <div className="ui-card p-8 sm:p-12 flex flex-col items-center justify-center text-center shadow-lg my-8 border-rose-500/30">
              <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500 mb-4">
                <ShieldAlert className="w-8 h-8" />
              </div>
              <span className="px-2.5 py-1 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-[11px] font-mono font-bold rounded uppercase tracking-wider mb-2">
                Akses Ditolak (403 Forbidden)
              </span>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Hak Akses Modul Dibatasi</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mb-6 leading-relaxed">
                Akun Anda (<strong className="text-slate-700 dark:text-slate-200">@{currentUser?.username || 'user'}</strong>)
                tidak memiliki izin untuk membuka modul{' '}
                <strong className="text-blue-600 dark:text-blue-400">{currentTabMeta.title}</strong>. Silakan hubungi
                Administrator untuk meminta hak akses fitur ini.
              </p>
              <button
                type="button"
                onClick={() => {
                  const permittedItem = SIDEBAR_MENU_ITEMS.find(
                    (item) => !item.requiredPermission || hasPermission(currentUser, item.requiredPermission)
                  );
                  if (permittedItem) {
                    setActiveTab(permittedItem.id as AdminTab);
                    navigate(permittedItem.path);
                  }
                }}
                className="h-10 px-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg shadow-sm transition-colors cursor-pointer"
              >
                Beralih ke Menu yang Diizinkan
              </button>
            </div>
          ) : (
            <Suspense fallback={<AdminTabFallback />}>
              {/* TAB 1: OVERVIEW */}
              {activeTab === 'overview' && (
                <OverviewTab
                  role="admin"
                  schedule={schedule}
                  onOpenManualCheckin={onOpenManualCheckin}
                  onNavigateTab={(tab) => {
                    setActiveTab(tab as any);
                    navigate(getPathFromTab(tab));
                  }}
                />
              )}

              {/* TAB 2: DATA SISWA */}
              {activeTab === 'students' && (
                <StudentManagement
                  currentUser={currentUser}
                  schedule={schedule}
                  onOpenCardPairing={onOpenCardPairing}
                  onRequestAddClass={() => setActiveTab('classes')}
                  showToast={showToast}
                />
              )}

              {/* TAB 3: DATA GURU & PTK */}
              {activeTab === 'teachers' && (
                <TeacherManagement
                  showToast={showToast}
                  currentUser={currentUser}
                  onNavigateTab={(tab) => {
                    if (tab === 'students') setActiveTab('students');
                    else if (tab === 'classes') setActiveTab('classes');
                    else if (tab === 'teachers') setActiveTab('teachers');
                  }}
                />
              )}

              {/* TAB 4: MASTER KELAS */}
              {activeTab === 'classes' && (
                <ClassManagement
                  currentUser={currentUser}
                  schedule={schedule}
                  onNavigateToStudents={(_cls) => {
                    setActiveTab('students');
                  }}
                  onOpenAcademicRollover={() => setIsAcademicRolloverModalOpen(true)}
                  showToast={showToast}
                />
              )}

              {/* TAB 5: JADWAL & KUNCI KIOSK (REFACTORED 1C) */}
              {activeTab === 'schedule' && (
                <KioskScheduleSettings
                  schedule={schedule}
                  onScheduleUpdated={(updated) => {
                    setSchedule(updated);
                  }}
                  showToast={showToast}
                  onResetTodayAttendance={handleResetTodayAttendance}
                  onManualArchiveToday={handleManualArchiveToday}
                />
              )}

              {/* TAB 6: LAPORAN ABSENSI SISWA */}
              {activeTab === 'reports' && (
                <StudentAttendanceRecap
                  schedule={schedule}
                  canDelete={true}
                  canCleanData={true}
                  onManualCheckin={onOpenManualCheckin}
                  showToast={showToast}
                />
              )}

              {/* TAB 7: REKAP KETERLAMBATAN SISWA */}
              {activeTab === 'late_reports' && (
                <ErrorBoundary fallbackTitle="Rekap Keterlambatan Belum Dapat Ditampilkan">
                  <StudentLateRecapReport
                    students={students}
                    records={studentAttendanceRecords}
                    classes={classes}
                    schedule={schedule}
                    onNavigateTab={(tab) => {
                      setActiveTab(tab as any);
                    }}
                  />
                </ErrorBoundary>
              )}

              {/* TAB: IZIN PULANG LEBIH AWAL */}
              {activeTab === 'early_checkout' && (
                <div className="w-full animate-view-fade">
                  <EarlyCheckoutPage currentUser={currentUser} />
                </div>
              )}

              {/* TAB 8: LAPORAN GURU & PTK */}
              {activeTab === 'teacher_reports' && (
                <TeacherReports
                  schedule={schedule}
                  showToast={showToast}
                  onNavigateTab={(tab) => {
                    setActiveTab(tab);
                  }}
                />
              )}

              {/* TAB 9: LEADERBOARD SISWA */}
              {activeTab === 'leaderboard' && (
                <div className="space-y-6">
                  {/* Sub-Navigation Switcher for Leaderboard Hub */}
                  <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-2 flex flex-wrap items-center justify-between gap-3 shadow-sm dark:shadow-none">
                    <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-[#0B1120] p-1 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={() => setLeaderboardSubTab('today_arrival')}
                        className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-3.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                          leaderboardSubTab === 'today_arrival'
                            ? 'bg-blue-600 text-white font-semibold shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>Urutan Hari Ini (Tercepat)</span>
                        {arrivalRankingToday.length > 0 && (
                          <span className="px-1.5 py-0.2 bg-white/20 text-white text-[10px] rounded font-mono font-bold tabular-nums">
                            {arrivalRankingToday.length}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setLeaderboardSubTab('early_rank')}
                        className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-3.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                          leaderboardSubTab === 'early_rank'
                            ? 'bg-blue-600 text-white font-semibold shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Trophy className="w-3.5 h-3.5" />
                        <span>Top Siswa Terpagi</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setLeaderboardSubTab('late_rank')}
                        className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-3.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                          leaderboardSubTab === 'late_rank'
                            ? 'bg-rose-600 text-white font-semibold shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800'
                        }`}
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Top Siswa Terlambat</span>
                      </button>
                    </div>
                  </div>

                  {/* Sub-View 1: Urutan Kedatangan Hari Ini */}
                  {leaderboardSubTab === 'today_arrival' && (
                    <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-5 space-y-5 shadow-sm dark:shadow-none">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div>
                          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <span>Data Lengkap Urutan Kedatangan Hari Ini</span>
                          </h2>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            Diurutkan berdasarkan urutan waktu pertama kali tap kartu RFID saat presensi masuk hari ini (
                            {new Date().toLocaleDateString('id-ID', { dateStyle: 'full' })}).
                          </p>
                        </div>

                        <div className="flex items-center gap-2 bg-slate-50 dark:bg-[#0B1120] px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 text-xs font-semibold shrink-0">
                          <span className="w-2 h-2 rounded-full bg-emerald-500" />
                          <span className="text-slate-500 dark:text-slate-400">Total Hadir:</span>
                          <span className="text-emerald-600 dark:text-emerald-400 font-mono font-bold tabular-nums text-sm">
                            {arrivalRankingToday.length} Siswa
                          </span>
                        </div>
                      </div>

                      <div className="border border-slate-200 dark:border-slate-700/80 rounded-xl overflow-hidden w-full overflow-x-auto overscroll-x-contain">
                        <table className="w-full min-w-[640px] text-left text-xs">
                          <thead className="bg-slate-100 dark:bg-slate-800/90 text-slate-600 dark:text-slate-400 uppercase text-[11px] font-semibold border-b border-slate-200 dark:border-slate-700">
                            <tr>
                              <th className="py-2.5 px-3 sm:py-3.5 sm:px-3.5 text-center">Urutan</th>
                              <th className="py-2.5 px-3 sm:py-3.5 sm:px-3.5">Waktu Tap</th>
                              <th className="py-2.5 px-3 sm:py-3.5 sm:px-3.5">NISN / NIS</th>
                              <th className="py-2.5 px-3 sm:py-3.5 sm:px-3.5">Nama Lengkap Siswa</th>
                              <th className="py-2.5 px-3 sm:py-3.5 sm:px-3.5">Kelas</th>
                              <th className="py-2.5 px-3 sm:py-3.5 sm:px-3.5">Titik Pintu</th>
                              <th className="py-2.5 px-3 sm:py-3.5 sm:px-3.5">Status Kedatangan</th>
                              <th className="py-2.5 px-3 sm:py-3.5 sm:px-3.5">Keterangan</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-[#151F32]">
                            {arrivalRankingToday.length === 0 ? (
                              <tr>
                                <td colSpan={8} className="py-12 text-center text-slate-400">
                                  Belum ada catatan presensi masuk siswa hari ini.
                                </td>
                              </tr>
                            ) : (
                              arrivalRankingToday.map((item) => {
                                const cleanUid = (item.record.rfidUid || '').trim().toUpperCase();
                                const std = students.find(
                                  (s) =>
                                    (s.id && item.record.studentId && s.id === item.record.studentId) ||
                                    (cleanUid && s.rfidUid && s.rfidUid.trim().toUpperCase() === cleanUid) ||
                                    (item.record.nisn && s.nisn === item.record.nisn)
                                );
                                const nisnDisplay =
                                  std?.nisn || item.record.nisn || (item.record.nis ? `NIS: ${item.record.nis}` : '-');
                                const displayName = std?.name || item.record.studentName || 'Siswa';
                                const subLabel = std?.class || item.record.studentClass || '-';

                                return (
                                  <tr
                                    key={item.record.id}
                                    className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                                      item.rank === 1
                                        ? 'bg-amber-50/60 dark:bg-amber-500/5'
                                        : item.rank <= 3
                                        ? 'bg-slate-50/40 dark:bg-slate-800/20'
                                        : ''
                                    }`}
                                  >
                                    <td className="py-2.5 px-3 sm:py-3.5 sm:px-3.5 text-center whitespace-nowrap">
                                      <span
                                        className={`inline-flex items-center justify-center w-7 h-6 rounded-md font-mono font-bold text-xs whitespace-nowrap shrink-0 ${
                                          item.rank === 1
                                            ? 'bg-amber-500 text-slate-950 font-black'
                                            : item.rank === 2
                                            ? 'bg-slate-300 dark:bg-slate-600 text-slate-900 dark:text-white'
                                            : item.rank === 3
                                            ? 'bg-amber-700 text-white'
                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                                        }`}
                                      >
                                        #{item.rank}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3 sm:py-3.5 sm:px-3.5 font-mono font-bold text-blue-600 dark:text-blue-400 text-xs whitespace-nowrap tabular-nums">
                                      {item.record.timeFormatted} WIB
                                    </td>
                                    <td className="py-2.5 px-3 sm:py-3.5 sm:px-3.5 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap tabular-nums">
                                      {nisnDisplay}
                                    </td>
                                    <td className="py-2.5 px-3 sm:py-3.5 sm:px-3.5 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                                      {displayName}
                                    </td>
                                    <td className="py-2.5 px-3 sm:py-3.5 sm:px-3.5 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                      <span className="inline-flex items-center whitespace-nowrap shrink-0 px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                                        {subLabel}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3 sm:py-3.5 sm:px-3.5 whitespace-nowrap">
                                      <span className="inline-flex items-center whitespace-nowrap shrink-0 gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                                        {item.record.gateName}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3 sm:py-3.5 sm:px-3.5 whitespace-nowrap">
                                      <span
                                        className={`inline-flex items-center whitespace-nowrap shrink-0 gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                                          item.rank === 1
                                            ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30'
                                            : !item.isLate
                                            ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30'
                                            : 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30'
                                        }`}
                                      >
                                        {item.rank === 1 && '#1 TERCEPAT (SISWA)'}
                                        {item.rank > 1 && !item.isLate && 'TEPAT WAKTU'}
                                        {item.isLate && `TERLAMBAT (+${item.record.lateMinutes}m)`}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3 sm:py-3.5 sm:px-3.5 text-slate-500 dark:text-slate-400 text-[11px]">
                                      {item.record.notes || '-'}
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Sub-View 2: Top Siswa Terpagi */}
                  {leaderboardSubTab === 'early_rank' && (
                    <StudentLeaderboard schedule={schedule} defaultMode="early" showModeSwitcher={false} />
                  )}

                  {/* Sub-View 3: Top Siswa Terlambat */}
                  {leaderboardSubTab === 'late_rank' && (
                    <StudentLeaderboard schedule={schedule} defaultMode="late" showModeSwitcher={false} />
                  )}
                </div>
              )}

              {/* TAB 10: TAMPILAN KIOSK & RUNNING TEXT (REFACTORED 1C) */}
              {activeTab === 'announcements' && (
                <KioskAppearanceSettings
                  schedule={schedule}
                  onScheduleUpdated={(updated) => {
                    setSchedule(updated);
                  }}
                  showToast={showToast}
                />
              )}

              {/* TAB 11: SIMULATOR & DEBUGGING RFID (REFACTORED 1C) */}
              {activeTab === 'rfid_simulator' && (
                <RfidSimulatorTab
                  students={students}
                  teachers={teachers}
                  schedule={schedule}
                  onScheduleUpdated={(updated) => {
                    setSchedule(updated);
                  }}
                  showToast={showToast}
                  onRefreshData={refreshAllData}
                />
              )}

              {/* TAB 12: CLOUD BACKUP & DATABASE (REFACTORED 1C) */}
              {activeTab === 'backup' && (
                <CloudBackupTab
                  students={students}
                  teachers={teachers}
                  classes={classes}
                  attendanceRecords={attendanceRecords}
                  onRefreshData={refreshAllData}
                  onOpenOfflineModal={() => setIsOfflineModalOpen(true)}
                  offlinePendingCount={offlinePendingCount}
                  showToast={showToast}
                />
              )}

              {/* TAB 13: KELOLA PENGGUNA SISTEM */}
              {activeTab === 'users' && <UserManagement showToast={showToast} />}

              {/* TAB 14: ARSIP AKADEMIK & ALUMNI */}
              {activeTab === 'alumni_archive' && (
                <ErrorBoundary fallbackTitle="Arsip Akademik Belum Dapat Ditampilkan">
                  <AlumniArchiveManagement
                    showToast={showToast}
                    onOpenRolloverModal={() => setIsAcademicRolloverModalOpen(true)}
                  />
                </ErrorBoundary>
              )}

              {/* TAB 15: MATRIKS BULANAN SISWA */}
              {activeTab === 'monthly_matrix' && (
                <ErrorBoundary fallbackTitle="Rekap Matriks Bulanan Belum Dapat Ditampilkan">
                  <StudentMonthlyMatrixReport
                    students={students}
                    records={studentAttendanceRecords}
                    classes={classes}
                    schedule={schedule}
                  />
                </ErrorBoundary>
              )}

              {/* TAB 16: MATRIKS BULANAN GURU */}
              {activeTab === 'teacher_monthly_matrix' && (
                <ErrorBoundary fallbackTitle="Matriks Bulanan Guru Belum Dapat Ditampilkan">
                  <TeacherMonthlyMatrixReport
                    teachers={teachers}
                    records={teacherAttendanceRecords}
                    schedule={schedule}
                  />
                </ErrorBoundary>
              )}

              {/* TAB 17: PERINGKAT GURU */}
              {activeTab === 'teacher_leaderboard' && (
                <ErrorBoundary fallbackTitle="Peringkat Guru Belum Dapat Ditampilkan">
                  <TeacherLeaderboard teachers={teachers} onNavigateTab={(tab) => setActiveTab(tab as any)} />
                </ErrorBoundary>
              )}
            </Suspense>
          )}
        </div>
      </div>

      {/* Global Modals */}
      <Suspense fallback={null}>
        {/* Daily Archive Recap / Day Rollover Modal */}
        {activeRecapData && (
          <DayRolloverModal
            isOpen={isArchiveRecapModalOpen}
            onClose={() => setIsArchiveRecapModalOpen(false)}
            previousDate={activeRecapData.previousDate}
            newDate={activeRecapData.newDate}
            recap={activeRecapData.recap}
            onViewReports={() => setActiveTab('reports')}
          />
        )}

        {/* Offline Auto-Save & Resilience Modal */}
        <OfflineSyncModal
          isOpen={isOfflineModalOpen}
          onClose={() => setIsOfflineModalOpen(false)}
          onSyncCompleted={refreshAllData}
        />

        {/* Academic Year Rollover & Promotion Wizard Modal */}
        <AcademicRolloverModal
          isOpen={isAcademicRolloverModalOpen}
          onClose={() => setIsAcademicRolloverModalOpen(false)}
          onRolloverSuccess={(msg) => {
            refreshAllData();
            showToast(msg);
          }}
          currentSchedule={schedule}
          adminName={currentUser?.name || 'Super Administrator'}
          onNavigateToStudents={() => setActiveTab('students')}
          onNavigateToAlumni={() => setActiveTab('alumni_archive')}
        />

        {/* Early Checkout Modal */}
        <EarlyCheckoutModal
          isOpen={isTicketModalOpen}
          onClose={() => setIsTicketModalOpen(false)}
          currentUser={currentUser}
          onSuccess={(msg) => {
            showToast(msg);
            refreshAllData();
          }}
        />
      </Suspense>
    </div>
  );
};
