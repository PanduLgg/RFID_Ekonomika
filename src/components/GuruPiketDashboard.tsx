import React, { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { SchoolSchedule, AuthUser, DailyAttendanceRecap, Student, Teacher, AttendanceRecord, AttendanceStats } from '../types';
import { AttendanceStorage, isStudentAttendance } from '../lib/storage';
import { hasPermission, hasUserPermission, TAB_PERMISSION_MAP } from '../lib/permissions';
import { formatLocalYYYYMMDD } from '../lib/dateUtils';
import { Sidebar } from './Sidebar';
import { getTabFromPath, getPathFromTab, SIDEBAR_MENU_ITEMS } from '../config/sidebarMenu';
import { useToast } from '../context/ToastContext';
import { subscribeTodayEarlyCheckoutTickets } from '../services/earlyCheckoutService';
import { EarlyCheckoutTicket } from '../types';

// Modals (Lazy-loaded)
const DayRolloverModal = React.lazy(() => import('./DayRolloverModal').then(m => ({ default: m.DayRolloverModal })));
const EarlyCheckoutModal = React.lazy(() => import('./modals/EarlyCheckoutModal').then(m => ({ default: m.EarlyCheckoutModal })));

// Tab Components (Lazy-loaded to eliminate upfront request flood and avoid 429)
const OverviewTab = React.lazy(() => import('./reports/OverviewTab').then(m => ({ default: m.OverviewTab })));
const StudentAttendanceRecap = React.lazy(() => import('./reports/StudentAttendanceRecap').then(m => ({ default: m.StudentAttendanceRecap })));
const StudentMonthlyMatrixReport = React.lazy(() => import('./StudentMonthlyMatrixReport').then(m => ({ default: m.StudentMonthlyMatrixReport })));
const TeacherMonthlyMatrixReport = React.lazy(() => import('./TeacherMonthlyMatrixReport').then(m => ({ default: m.TeacherMonthlyMatrixReport })));
const StudentLeaderboard = React.lazy(() => import('./reports/StudentLeaderboard').then(m => ({ default: m.StudentLeaderboard })));
const TeacherLeaderboard = React.lazy(() => import('./TeacherLeaderboard').then(m => ({ default: m.TeacherLeaderboard })));
const StudentLateRecapReport = React.lazy(() => import('./StudentLateRecapReport').then(m => ({ default: m.StudentLateRecapReport })));
const TeacherReports = React.lazy(() => import('./TeacherReports').then(m => ({ default: m.TeacherReports })));
const EarlyCheckoutPage = React.lazy(() => import('./reports/EarlyCheckoutPage').then(m => ({ default: m.EarlyCheckoutPage })));

function GuruTabFallback() {
  return (
    <div className="flex items-center justify-center min-h-[300px] w-full p-12">
      <div className="w-8 h-8 rounded-full border-2 border-slate-300 dark:border-slate-700 border-t-blue-600 animate-spin" />
    </div>
  );
}
import { 
  Menu, 
  RefreshCw, 
  Volume2, 
  VolumeX, 
  Trophy, 
  Clock, 
  Info,
  Ticket,
  ShieldAlert
} from 'lucide-react';

interface GuruPiketDashboardProps {
  schedule: SchoolSchedule;
  onOpenManualCheckin: () => void;
  currentUser?: AuthUser | null;
  onLogout?: () => void;
  onOpenKioskMode?: () => void;
  onOpenOfflineModal?: () => void;
  isMuted?: boolean;
  setIsMuted?: (muted: boolean) => void;
  activeTab?: string;
  setActiveTab?: (tab: string) => void;
}

export type GuruPiketTab = 
  | 'overview' 
  | 'reports' 
  | 'monthly_matrix' 
  | 'late_reports' 
  | 'early_checkout'
  | 'teacher_reports' 
  | 'teacher_monthly_matrix' 
  | 'leaderboard' 
  | 'teacher_leaderboard';

export const normalizeGuruTab = (tabId: string): GuruPiketTab => {
  if (tabId === 'monitoring' || tabId === 'overview') return 'overview';
  if (tabId === 'reports' || tabId === 'rekap-siswa') return 'reports';
  if (tabId === 'monthly_matrix') return 'monthly_matrix';
  if (tabId === 'late_reports') return 'late_reports';
  if (tabId === 'early_checkout' || tabId === 'izin-pulang-awal') return 'early_checkout';
  if (tabId === 'teacher_reports') return 'teacher_reports';
  if (tabId === 'teacher_monthly_matrix') return 'teacher_monthly_matrix';
  if (tabId === 'leaderboard' || tabId === 'leaderboard_early' || tabId === 'leaderboard_late') return 'leaderboard';
  if (tabId === 'teacher_leaderboard' || tabId === 'riwayat_guru') return 'teacher_leaderboard';
  return 'overview';
};

export const GuruPiketDashboard: React.FC<GuruPiketDashboardProps> = ({
  schedule,
  onOpenManualCheckin,
  currentUser,
  onLogout,
  onOpenKioskMode,
  onOpenOfflineModal,
  isMuted,
  setIsMuted,
  activeTab: activeTabProp,
  setActiveTab: setActiveTabProp
}) => {
  const navigate = useNavigate();
  const location = useLocation();

  const [internalTab, setInternalTab] = useState<GuruPiketTab>(() => {
    if (activeTabProp) return normalizeGuruTab(activeTabProp);
    if (typeof window !== 'undefined') {
      const tab = getTabFromPath(window.location.pathname, 'overview');
      return normalizeGuruTab(tab);
    }
    return 'overview';
  });

  const activeMainTab = activeTabProp ? normalizeGuruTab(activeTabProp) : internalTab;
  const setActiveMainTab = (newTab: GuruPiketTab) => {
    setInternalTab(newTab);
    if (setActiveTabProp) setActiveTabProp(newTab);
  };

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

  const [leaderboardSubTab, setLeaderboardSubTab] = useState<'early' | 'late'>('early');
  const [teachers, setTeachers] = useState<Teacher[]>(() => AttendanceStorage.getTeachers());
  const [allStudents, setAllStudents] = useState<Student[]>(() => AttendanceStorage.getStudents());
  const [allAttendanceRecords, setAllAttendanceRecords] = useState<AttendanceRecord[]>(() => AttendanceStorage.getAttendanceRecords());
  const [stats, setStats] = useState<AttendanceStats>(() => AttendanceStorage.getStatsToday());

  // Synchronize active tab with URL location
  useEffect(() => {
    const tab = getTabFromPath(location.pathname, 'overview');
    const guruTab = normalizeGuruTab(tab);
    if (guruTab !== activeMainTab) {
      setActiveMainTab(guruTab);
    }
  }, [location.pathname]);

  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [isSidebarPinned, setIsSidebarPinned] = useState<boolean>(true);

  // Dynamic schedule synchronization
  const [currentSchedule, setCurrentSchedule] = useState<SchoolSchedule>(schedule);

  useEffect(() => {
    setCurrentSchedule(schedule);
  }, [schedule]);

  // Theme state (Dark Mode / Light Mode)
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

  // Fullscreen state
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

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

  // Real-time Cloud Sync state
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

  // Global Toast Hook
  const { showToast, toast } = useToast();

  // Day Rollover / Archived Daily Recap Modal state
  const [isRecapModalOpen, setIsRecapModalOpen] = useState<boolean>(false);
  const [recapModalData, setRecapModalData] = useState<{
    previousDate: string;
    newDate: string;
    recap?: DailyAttendanceRecap | null;
  } | null>(null);

  // Permission checks
  const canManualCheckin = hasUserPermission(currentUser, 'manual_checkin');

  const refreshData = (isManual = false) => {
    AttendanceStorage.checkAndProcessDayRollover();
    setAllStudents(AttendanceStorage.getStudents());
    setTeachers(AttendanceStorage.getTeachers());
    setAllAttendanceRecords(AttendanceStorage.getAttendanceRecords());
    setStats(AttendanceStorage.getStatsToday());
    if (isManual) {
      toast.success('Data Disinkronkan', 'Data presensi berhasil diperbarui secara real-time.');
    }
  };

  useEffect(() => {
    refreshData(false);

    const unsubscribe = AttendanceStorage.subscribeToSync((evt) => {
      if (
        evt.type === 'ATTENDANCE_UPDATED' || 
        evt.type === 'STUDENTS_UPDATED' || 
        evt.type === 'TEACHERS_UPDATED' || 
        evt.type === 'CLASSES_UPDATED' ||
        evt.type === 'DAY_CHANGED' ||
        evt.type === 'DAILY_RECAP_SAVED'
      ) {
        setAllStudents(AttendanceStorage.getStudents());
        setTeachers(AttendanceStorage.getTeachers());
        setAllAttendanceRecords(AttendanceStorage.getAttendanceRecords());
        setStats(AttendanceStorage.getStatsToday());
      }
      if (evt.type === 'SCHEDULE_UPDATED' || evt.type === 'BACKUP_RESTORED') {
        const sch = (evt.payload as SchoolSchedule) || AttendanceStorage.getSchedule();
        setCurrentSchedule(sch);
      }
    });

    return () => unsubscribe();
  }, []);

  // Unique classes for filters
  const uniqueClasses = useMemo(() => {
    return Array.from(new Set([...AttendanceStorage.getClasses(), ...allStudents.map(s => s.class)])).filter(Boolean).sort();
  }, [allStudents]);

  const totalCount = stats.totalStudents || allStudents.length || 1;
  const totalPresentPercentage = Number((((stats.totalOnTime + stats.totalLate) / totalCount) * 100).toFixed(1));

  return (
    <div className={`h-screen w-full max-w-full flex relative overflow-hidden font-sans transition-colors ${
      theme === 'light' ? 'theme-light bg-slate-100 text-slate-900' : 'theme-dark dark bg-[#0B1120] text-slate-100'
    }`}>
      {/* Centralized Sidebar Panel */}
      <Sidebar
        activeTab={activeMainTab}
        onTabChange={(tabId, path) => {
          const guruTab = normalizeGuruTab(tabId);
          setActiveMainTab(guruTab);
          const targetPath = path || getPathFromTab(tabId);
          if (targetPath) navigate(targetPath);
        }}
        currentUser={currentUser}
        schoolName={currentSchedule.schoolName}
        roleTitle="Panel Guru Piket"
        isSidebarOpen={isSidebarOpen}
        setIsSidebarOpen={setIsSidebarOpen}
        isSidebarPinned={isSidebarPinned}
        setIsSidebarPinned={setIsSidebarPinned}
        theme={theme}
        toggleTheme={toggleTheme}
        isFullscreen={isFullscreen}
        toggleFullscreen={toggleFullscreen}
        onOpenKioskMode={onOpenKioskMode}
        onOpenManualCheckin={canManualCheckin ? onOpenManualCheckin : undefined}
        onOpenEarlyCheckoutModal={() => setIsTicketModalOpen(true)}
        activeTicketCount={activeTicketCount}
        onOpenOfflineModal={onOpenOfflineModal}
        onOpenRecapModal={() => {
          const prevDate = formatLocalYYYYMMDD(new Date(Date.now() - 86400000));
          const todayStr = AttendanceStorage.getTodayDate();
          const recap = AttendanceStorage.getDailyRecapByDate(prevDate) || AttendanceStorage.getDailyRecapByDate(todayStr);
          setRecapModalData({
            previousDate: prevDate,
            newDate: todayStr,
            recap
          });
          setIsRecapModalOpen(true);
        }}
        syncSummary={syncSummary}
        quickStats={{
          totalStudents: stats.totalStudents,
          totalPresentToday: stats.totalPresentToday,
          totalLate: stats.totalLate,
          presentPercentage: totalPresentPercentage
        }}
        onLogout={onLogout}
      />

      {/* Main Viewport Wrapper */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden ui-canvas">
        {/* Topbar Header */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth >= 1024) {
                  setIsSidebarPinned(!isSidebarPinned);
                  setIsSidebarOpen(!isSidebarPinned);
                } else {
                  setIsSidebarOpen(!isSidebarOpen);
                }
              }}
              title={isSidebarOpen && isSidebarPinned ? 'Collapse Menu Samping' : 'Buka Menu Samping'}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2.5 min-w-0">
              <h1 className="text-sm sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white truncate max-w-[190px] sm:max-w-none">
                {activeMainTab === 'overview' && 'Monitoring Presensi Hari Ini'}
                {activeMainTab === 'reports' && 'Rekap & Data Kehadiran Siswa'}
                {activeMainTab === 'monthly_matrix' && 'Rekap Matriks Presensi Bulanan Siswa'}
                {activeMainTab === 'late_reports' && 'Rekap Keterlambatan Siswa'}
                {activeMainTab === 'early_checkout' && 'Izin Pulang Lebih Awal'}
                {activeMainTab === 'teacher_reports' && 'Rekap & Laporan Presensi Guru & PTK'}
                {activeMainTab === 'teacher_monthly_matrix' && 'Matriks Presensi Bulanan Guru & PTK'}
                {activeMainTab === 'leaderboard' && 'Urutan & Peringkat Siswa'}
                {activeMainTab === 'teacher_leaderboard' && 'Riwayat Kehadiran & Jam Kerja Guru'}
              </h1>
              <div className="hidden md:inline-flex items-center gap-2 shrink-0 font-medium">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {currentSchedule.schoolName || 'SMK Ekonomika'}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  TA 2026/2027
                </span>
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/10 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/25">
                  Guru Piket
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {setIsMuted && (
              <button
                type="button"
                onClick={() => setIsMuted(!isMuted)}
                className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer shrink-0"
                title={isMuted ? 'Aktifkan Suara Notifikasi' : 'Senyapkan Suara Notifikasi'}
              >
                {isMuted ? <VolumeX className="w-4 h-4 text-rose-500" /> : <Volume2 className="w-4 h-4" />}
              </button>
            )}

            <button
              type="button"
              onClick={() => refreshData(true)}
              className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer shrink-0"
              title="Sinkronisasi Data Real-Time"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Scrollable Viewport Content */}
        <main key={activeMainTab} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto w-full animate-view-fade">
          {!hasPermission(currentUser, TAB_PERMISSION_MAP[activeMainTab]) ? (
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
                tidak memiliki izin untuk membuka modul ini. Silakan hubungi Administrator untuk meminta hak akses fitur ini.
              </p>
              <button
                type="button"
                onClick={() => {
                  const permittedItem = SIDEBAR_MENU_ITEMS.find(
                    (item) => !item.requiredPermission || hasPermission(currentUser, item.requiredPermission)
                  );
                  if (permittedItem) {
                    const gt = normalizeGuruTab(permittedItem.id);
                    setActiveMainTab(gt);
                    navigate(permittedItem.path);
                  }
                }}
                className="h-10 px-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg shadow-sm transition-colors cursor-pointer"
              >
                Beralih ke Menu yang Diizinkan
              </button>
            </div>
          ) : (
            <Suspense fallback={<GuruTabFallback />}>
              {/* TAB 1: OVERVIEW / MONITORING */}
              {activeMainTab === 'overview' && (
            <OverviewTab
              role="guru_piket"
              schedule={currentSchedule}
              onOpenManualCheckin={canManualCheckin ? onOpenManualCheckin : undefined}
              onNavigateTab={(tab) => {
                const gt = normalizeGuruTab(tab);
                setActiveMainTab(gt);
                navigate(getPathFromTab(tab));
              }}
            />
          )}

          {/* TAB 2: REKAP SISWA */}
          {activeMainTab === 'reports' && (
            <StudentAttendanceRecap
              schedule={currentSchedule}
              onManualCheckin={canManualCheckin ? onOpenManualCheckin : undefined}
              showToast={showToast}
            />
          )}

          {/* TAB 3: MATRIKS BULANAN SISWA */}
          {activeMainTab === 'monthly_matrix' && (
            <div className="ui-card p-5 shadow-xs animate-view-fade">
              <StudentMonthlyMatrixReport
                students={allStudents}
                records={allAttendanceRecords}
                classes={uniqueClasses}
                schedule={currentSchedule}
              />
            </div>
          )}

          {/* TAB 4: REKAP KETERLAMBATAN SISWA */}
          {activeMainTab === 'late_reports' && (
            <div className="w-full animate-view-fade">
              <StudentLateRecapReport
                students={allStudents}
                records={allAttendanceRecords}
                classes={uniqueClasses}
                schedule={currentSchedule}
                onNavigateTab={(tab) => {
                  const gt = normalizeGuruTab(tab);
                  setActiveMainTab(gt);
                  navigate(getPathFromTab(tab));
                }}
              />
            </div>
          )}

          {/* TAB: IZIN PULANG LEBIH AWAL */}
          {activeMainTab === 'early_checkout' && (
            <div className="w-full animate-view-fade">
              <EarlyCheckoutPage currentUser={currentUser} />
            </div>
          )}

          {/* TAB 5: REKAP & LAPORAN PRESENSI GURU & PTK */}
          {activeMainTab === 'teacher_reports' && (
            <div className="w-full animate-view-fade">
              <TeacherReports
                schedule={currentSchedule}
                showToast={showToast}
                onNavigateTab={(tab) => {
                  const gt = normalizeGuruTab(tab);
                  setActiveMainTab(gt);
                  navigate(getPathFromTab(tab));
                }}
              />
            </div>
          )}

          {/* TAB 6: MATRIKS BULANAN GURU & PTK */}
          {activeMainTab === 'teacher_monthly_matrix' && (
            <div className="ui-card p-5 shadow-xs animate-view-fade">
              <TeacherMonthlyMatrixReport
                teachers={teachers}
                records={allAttendanceRecords}
                schedule={currentSchedule}
              />
            </div>
          )}

          {/* TAB 7: URUTAN & PERINGKAT SISWA */}
          {activeMainTab === 'leaderboard' && (
            <div className="space-y-5 animate-view-fade">
              <div className="flex items-center bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200 dark:border-slate-700/80 w-fit">
                <button
                  type="button"
                  onClick={() => setLeaderboardSubTab('early')}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 ${
                    leaderboardSubTab === 'early'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Trophy className="w-3.5 h-3.5 text-amber-500" />
                  <span>Top Siswa Terpagi & Disiplin</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLeaderboardSubTab('late')}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 ${
                    leaderboardSubTab === 'late'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 text-rose-500" />
                  <span>Top Siswa Sering Terlambat</span>
                </button>
              </div>

              {leaderboardSubTab === 'early' ? (
                <StudentLeaderboard schedule={currentSchedule} defaultMode="early" showModeSwitcher={false} />
              ) : (
                <StudentLeaderboard schedule={currentSchedule} defaultMode="late" showModeSwitcher={false} />
              )}
            </div>
          )}

          {/* TAB 8: RIWAYAT KEHADIRAN & JAM KERJA GURU */}
          {activeMainTab === 'teacher_leaderboard' && (
            <div className="w-full animate-view-fade">
              <TeacherLeaderboard
                teachers={teachers}
                onNavigateTab={(tab) => {
                  const gt = normalizeGuruTab(tab);
                  setActiveMainTab(gt);
                  navigate(getPathFromTab(tab));
                }}
              />
            </div>
          )}
          </Suspense>
        )}
        </main>
      </div>

      {/* Global Modals */}
      <Suspense fallback={null}>
        {/* Day Rollover / Daily Archive Recap Modal */}
        {recapModalData && (
          <DayRolloverModal
            isOpen={isRecapModalOpen}
            onClose={() => setIsRecapModalOpen(false)}
            previousDate={recapModalData.previousDate}
            newDate={recapModalData.newDate}
            recap={recapModalData.recap}
          />
        )}

        {/* Early Checkout Modal (Pre-Approval Tiket dari HP Guru Piket) */}
        <EarlyCheckoutModal
          isOpen={isTicketModalOpen}
          onClose={() => setIsTicketModalOpen(false)}
          currentUser={currentUser}
          onSuccess={(msg) => {
            showToast(msg, 'success');
            refreshData(true);
          }}
        />
      </Suspense>
    </div>
  );
};
