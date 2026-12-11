import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { AttendanceRecord, AttendanceStats, SchoolSchedule, Student, Teacher, AuthUser, DailyAttendanceRecap } from '../types';
import { AttendanceStorage, isStudentAttendance } from '../lib/storage';
import { 
  exportAttendanceToExcel, 
  exportAttendanceToCSV, 
  printAttendanceReport, 
  printAbsentStudentsReport, 
  printArrivalRankingReport,
  ExportFilterMeta
} from '../lib/exportUtils';
import { hasUserPermission } from '../lib/permissions';
import { DayRolloverModal } from './DayRolloverModal';
import { WeeklyAttendanceBarChart } from './WeeklyAttendanceBarChart';
import { StudentMonthlyMatrixReport } from './StudentMonthlyMatrixReport';
import { TeacherMonthlyMatrixReport } from './TeacherMonthlyMatrixReport';
import { StudentEarlyLeaderboard } from './StudentEarlyLeaderboard';
import { StudentLateLeaderboard } from './StudentLateLeaderboard';
import { TeacherLeaderboard } from './TeacherLeaderboard';
import { StudentLateRecapReport } from './StudentLateRecapReport';
import { TeacherReports } from './TeacherReports';
import { ErrorBoundary } from './ErrorBoundary';
import { SchoolLogo } from './SchoolLogo';
import { Sidebar } from './Sidebar';
import { getTabFromPath, getPathFromTab } from '../config/sidebarMenu';
import { formatToDDMMYYYY, formatToIndonesianDate } from '../lib/dateUtils';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell
} from 'recharts';
import { 
  UserCheck, 
  Clock, 
  AlertTriangle, 
  Search, 
  Sliders, 
  Users, 
  CheckCircle2, 
  MapPin, 
  RefreshCw,
  LogOut,
  FileSpreadsheet,
  Download,
  Printer,
  UserX,
  BarChart3,
  ShieldAlert,
  Award,
  Trophy,
  Database,
  Calendar,
  Menu,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Activity,
  Check,
  X,
  SlidersHorizontal,
  Info,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Maximize2,
  Minimize2,
  Monitor,
  Wifi,
  WifiOff,
  ArrowUpRight,
  Sun,
  Moon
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
  | 'teacher_reports' 
  | 'teacher_monthly_matrix' 
  | 'leaderboard' 
  | 'teacher_leaderboard';

export const normalizeGuruTab = (tabId: string): GuruPiketTab => {
  if (tabId === 'monitoring' || tabId === 'overview') return 'overview';
  if (tabId === 'reports' || tabId === 'rekap-siswa') return 'reports';
  if (tabId === 'monthly_matrix') return 'monthly_matrix';
  if (tabId === 'late_reports') return 'late_reports';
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

  // Main Sidebar Navigation Tabs (Termasuk Rekap Siswa, Matriks, Guru, & Leaderboard)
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

  const [leaderboardSubTab, setLeaderboardSubTab] = useState<'early' | 'late'>('early');

  const [teachers, setTeachers] = useState<Teacher[]>(() => AttendanceStorage.getTeachers());

  // Real-time synchronization of teachers list
  useEffect(() => {
    const unsub = AttendanceStorage.subscribeToSync(() => {
      setTeachers(AttendanceStorage.getTeachers());
    });
    return () => unsub();
  }, []);

  // Synchronize active tab with URL location
  useEffect(() => {
    const tab = getTabFromPath(location.pathname, 'overview');
    const guruTab = normalizeGuruTab(tab);
    if (guruTab !== activeMainTab) {
      setActiveMainTab(guruTab);
    }
  }, [location.pathname]);

  const [isLeaderboardMenuOpen, setIsLeaderboardMenuOpen] = useState<boolean>(true);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [isSidebarPinned, setIsSidebarPinned] = useState<boolean>(true);

  // Sub Tab in Monitoring View: 3 Sub-Menu (Statistik, Data Kehadiran, Siswa Belum Hadir)
  const [monitoringSubTab, setMonitoringSubTab] = useState<'statistik' | 'kehadiran' | 'belum_absen'>('statistik');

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

  // Fullscreen state with auto-sync to browser fullscreen changes (e.g. Esc key)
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

  // Sub Tab in Monitoring View
  const [activeSubTab, setActiveSubTab] = useState<'sudah_absen' | 'belum_absen' | 'urutan_kedatangan'>('sudah_absen');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<'ALL' | 'MASUK' | 'PULANG'>('ALL');
  
  // Data State
  const [allStudents, setAllStudents] = useState<Student[]>([]);
  const [todayRecords, setTodayRecords] = useState<AttendanceRecord[]>([]);
  const [allAttendanceRecords, setAllAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [stats, setStats] = useState<AttendanceStats>({
    totalStudents: 0,
    totalPresentToday: 0,
    totalOnTime: 0,
    totalLate: 0,
    totalCheckoutsToday: 0,
    totalAlpha: 0,
    frontGateCount: 0,
    backGateCount: 0
  });

  // Filter State
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedGateFilter, setSelectedGateFilter] = useState<string>('ALL');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('ALL');
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('ALL');
  const [chartViewMode, setChartViewMode] = useState<'overall' | 'by_class'>('overall');

  // Toast Notification State
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<NodeJS.Timeout | null>(null);

  const showToast = (msg: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage(msg);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  // Day Rollover / Archived Daily Recap Modal state
  const [isRecapModalOpen, setIsRecapModalOpen] = useState<boolean>(false);
  const [recapModalData, setRecapModalData] = useState<{
    previousDate: string;
    newDate: string;
    recap?: DailyAttendanceRecap | null;
  } | null>(null);

  // Permission checks
  const canManualCheckin = hasUserPermission(currentUser, 'manual_checkin');
  const canExportRecap = hasUserPermission(currentUser, 'export_recap');
  const canViewRanks = hasUserPermission(currentUser, 'student_ranks');

  const refreshData = () => {
    AttendanceStorage.checkAndProcessDayRollover();
    const students = AttendanceStorage.getStudents();
    const allRecords = AttendanceStorage.getAttendanceRecords();
    const todayStr = AttendanceStorage.getTodayDate();
    const studentRecords = allRecords.filter(r => isStudentAttendance(r, students));
    const todays = studentRecords.filter(r => r.dateFormatted === todayStr);

    setAllStudents(students);
    setTodayRecords(todays);
    setAllAttendanceRecords(studentRecords);
    setStats(AttendanceStorage.getStatsToday());
    showToast('Data presensi berhasil disinkronkan');
  };

  useEffect(() => {
    refreshData();

    // Subscribe to realtime changes
    const unsubscribe = AttendanceStorage.subscribeToSync((evt) => {
      if (
        evt.type === 'ATTENDANCE_UPDATED' || 
        evt.type === 'STUDENTS_UPDATED' || 
        evt.type === 'CLASSES_UPDATED' ||
        evt.type === 'DAY_CHANGED' ||
        evt.type === 'DAILY_RECAP_SAVED'
      ) {
        refreshData();
      }
      if (evt.type === 'SCHEDULE_UPDATED' || evt.type === 'BACKUP_RESTORED') {
        const sch = (evt.payload as SchoolSchedule) || AttendanceStorage.getSchedule();
        setCurrentSchedule(sch);
      }
    });

    return () => unsubscribe();
  }, []);

  // Set of student IDs who have checked in today (MASUK)
  const checkedInStudentIds = useMemo(() => {
    return new Set(todayRecords.filter(r => r.type === 'MASUK' && r.studentId).map(r => r.studentId));
  }, [todayRecords]);

  // Filtered List of Students who HAVE checked in today
  const filteredPresentRecords = useMemo(() => {
    const q = (searchTerm || '').trim().toLowerCase();
    return todayRecords.filter(rec => {
      const studentName = rec.studentName || '';
      const studentClass = rec.studentClass || '';
      const nisn = rec.nisn || '';

      const matchesSearch = !q ||
                            studentName.toLowerCase().includes(q) ||
                            nisn.toLowerCase().includes(q) ||
                            studentClass.toLowerCase().includes(q);

      const matchesType = selectedTypeFilter === 'ALL' || rec.type === selectedTypeFilter;
      const matchesGate = selectedGateFilter === 'ALL' || rec.gateLocation === selectedGateFilter;
      const matchesStatus = selectedStatusFilter === 'ALL' || rec.status === selectedStatusFilter;
      const matchesClass = selectedClassFilter === 'ALL' || rec.studentClass === selectedClassFilter;

      return matchesSearch && matchesType && matchesGate && matchesStatus && matchesClass;
    });
  }, [todayRecords, searchTerm, selectedTypeFilter, selectedGateFilter, selectedStatusFilter, selectedClassFilter]);

  // Chronological arrival ranking list (Datang Pertama ke Paling Telat)
  const arrivalRanking = useMemo(() => {
    const q = (searchTerm || '').trim().toLowerCase();
    return AttendanceStorage.getArrivalRankingToday('STUDENT').filter(item => {
      const rec = item?.record;
      if (!rec) return false;
      const studentName = rec.studentName || '';
      const studentClass = rec.studentClass || '';

      const matchesSearch = !q ||
                            studentName.toLowerCase().includes(q) ||
                            studentClass.toLowerCase().includes(q);
      const matchesClass = selectedClassFilter === 'ALL' || rec.studentClass === selectedClassFilter;
      return matchesSearch && matchesClass;
    });
  }, [searchTerm, selectedClassFilter, todayRecords]);

  // List of Students who HAVE NOT checked in today
  const absentStudents = useMemo(() => {
    return allStudents.filter(std => !checkedInStudentIds.has(std.id));
  }, [allStudents, checkedInStudentIds]);

  const filteredAbsentStudents = useMemo(() => {
    const q = (searchTerm || '').trim().toLowerCase();
    return absentStudents.filter(std => {
      const name = std?.name || '';
      const nis = std?.nis || '';
      const nisn = std?.nisn || '';
      const rfidUid = std?.rfidUid || '';
      const sClass = std?.class || '';

      const matchesSearch = !q ||
                            name.toLowerCase().includes(q) ||
                            nis.toLowerCase().includes(q) ||
                            nisn.toLowerCase().includes(q) ||
                            rfidUid.toLowerCase().includes(q) ||
                            sClass.toLowerCase().includes(q);
      const matchesClass = selectedClassFilter === 'ALL' || sClass === selectedClassFilter;
      return matchesSearch && matchesClass;
    });
  }, [absentStudents, searchTerm, selectedClassFilter]);

  // Dynamic classes for filter dropdown
  const uniqueClasses = useMemo(() => {
    return Array.from(new Set([...AttendanceStorage.getClasses(), ...allStudents.map(s => s.class)])).filter(Boolean).sort();
  }, [allStudents]);

  // Late students list today
  const lateStudentsToday = useMemo(() => {
    return todayRecords.filter(r => r.status === 'TERLAMBAT' && r.type === 'MASUK');
  }, [todayRecords]);

  // Percentage Calculations for Recharts
  const totalCount = stats.totalStudents || 1;
  const onTimePercentage = Number(((stats.totalOnTime / totalCount) * 100).toFixed(1));
  const latePercentage = Number(((stats.totalLate / totalCount) * 100).toFixed(1));
  const alphaPercentage = Number(((stats.totalAlpha / totalCount) * 100).toFixed(1));
  const totalPresentPercentage = Number((((stats.totalOnTime + stats.totalLate) / totalCount) * 100).toFixed(1));

  // Data for Overall Percentage Bar Chart
  const overallPercentageChartData = useMemo(() => {
    return [
      {
        kategori: 'Tepat Waktu',
        persentase: onTimePercentage,
        jumlah: stats.totalOnTime,
        color: '#10b981', // emerald
        deskripsi: `Hadir sebelum ${schedule.entryDeadlineTime}`
      },
      {
        kategori: 'Terlambat',
        persentase: latePercentage,
        jumlah: stats.totalLate,
        color: '#f59e0b', // amber
        deskripsi: `Lewat ${schedule.entryDeadlineTime} WIB`
      },
      {
        kategori: 'Belum Hadir',
        persentase: alphaPercentage,
        jumlah: stats.totalAlpha,
        color: '#f43f5e', // rose
        deskripsi: 'Belum memindai kartu RFID'
      }
    ];
  }, [onTimePercentage, latePercentage, alphaPercentage, stats, schedule.entryDeadlineTime]);

  // Data for Class-by-Class Attendance Percentage
  const classPercentageChartData = useMemo(() => {
    return uniqueClasses.map(clsName => {
      const classStudents = allStudents.filter(s => s.class === clsName);
      const totalInClass = classStudents.length;
      const presentInClass = classStudents.filter(s => checkedInStudentIds.has(s.id)).length;
      const lateInClass = todayRecords.filter(r => r.studentClass === clsName && r.status === 'TERLAMBAT' && r.type === 'MASUK').length;
      const onTimeInClass = presentInClass - lateInClass;
      const pct = totalInClass > 0 ? Number(((presentInClass / totalInClass) * 100).toFixed(1)) : 0;
      
      return {
        kelas: clsName,
        persentaseHadir: pct,
        hadir: presentInClass,
        tepatWaktu: onTimeInClass,
        terlambat: lateInClass,
        totalSiswa: totalInClass
      };
    });
  }, [uniqueClasses, allStudents, checkedInStudentIds, todayRecords]);

  // SMART DYNAMIC PRINT FUNCTION (FULLY FILTER-AWARE FOR GURU PIKET)
  const handlePrintCurrentContext = () => {
    const printDateStr = formatToIndonesianDate(new Date());
    const classSubtitle = selectedClassFilter === 'ALL' ? 'Semua Kelas' : `Kelas: ${selectedClassFilter}`;

    if (activeSubTab === 'sudah_absen') {
      if (filteredPresentRecords.length === 0) {
        showToast('Tidak ada data siswa sudah absen yang sesuai filter untuk dicetak');
        return;
      }

      const filterMeta: ExportFilterMeta = {
        schoolName: schedule.schoolName,
        className: selectedClassFilter,
        periodLabel: `Hari Ini (${formatToDDMMYYYY(new Date())})`,
        statusFilter: selectedStatusFilter,
        gateFilter: selectedGateFilter,
        typeFilter: selectedTypeFilter,
        searchTerm: searchTerm,
        totalRecords: filteredPresentRecords.length,
        onTimeCount: filteredPresentRecords.filter(r => r.status === 'TEPAT_WAKTU').length,
        lateCount: filteredPresentRecords.filter(r => r.status === 'TERLAMBAT').length,
        isPeriodMode: false,
        customStudents: allStudents
      };

      printAttendanceReport(
        filteredPresentRecords,
        schedule.schoolName,
        'Laporan Presensi Siswa Hadir Hari Ini',
        `Tanggal: ${printDateStr} | ${classSubtitle}`,
        filterMeta
      );
      showToast('Membuka dialog cetak presensi siswa hadir...');
    } else if (activeSubTab === 'belum_absen') {
      if (filteredAbsentStudents.length === 0) {
        showToast('Tidak ada siswa belum hadir untuk dicetak (Semua siswa telah hadir)');
        return;
      }

      printAbsentStudentsReport(
        filteredAbsentStudents,
        schedule.schoolName,
        'Laporan Siswa Belum Hadir Hari Ini',
        `Tanggal: ${printDateStr} | ${classSubtitle}${searchTerm ? ` | Cari: "${searchTerm}"` : ''}`
      );
      showToast('Membuka dialog cetak daftar siswa belum hadir...');
    } else if (activeSubTab === 'urutan_kedatangan') {
      if (arrivalRanking.length === 0) {
        showToast('Belum ada data kedatangan siswa untuk dicetak');
        return;
      }

      printArrivalRankingReport(
        arrivalRanking,
        schedule.schoolName,
        'Laporan Urutan Kedatangan Siswa Hari Ini',
        `Tanggal: ${printDateStr} | ${classSubtitle}${searchTerm ? ` | Cari: "${searchTerm}"` : ''}`
      );
      showToast('Membuka dialog cetak urutan kedatangan siswa...');
    }
  };

  // SMART DYNAMIC EXCEL EXPORT
  const handleExportExcelContext = () => {
    const classTag = selectedClassFilter === 'ALL' ? 'Semua_Kelas' : selectedClassFilter.replace(/[^a-zA-Z0-9]/g, '_');
    const statusTag = selectedStatusFilter !== 'ALL' ? `_${selectedStatusFilter}` : '';
    const typeTag = selectedTypeFilter !== 'ALL' ? `_${selectedTypeFilter}` : '';
    const filterMeta: ExportFilterMeta = {
      schoolName: schedule.schoolName,
      className: selectedClassFilter,
      periodLabel: `Hari Ini (${formatToDDMMYYYY(new Date())})`,
      statusFilter: selectedStatusFilter,
      gateFilter: selectedGateFilter,
      typeFilter: selectedTypeFilter,
      searchTerm: searchTerm,
      isPeriodMode: false,
      customStudents: allStudents
    };

    if (activeSubTab === 'sudah_absen') {
      if (filteredPresentRecords.length === 0) {
        showToast('Tidak ada data siswa hadir yang sesuai filter untuk diekspor');
        return;
      }
      exportAttendanceToExcel(
        filteredPresentRecords,
        `Presensi_Piket_${classTag}${statusTag}${typeTag}`,
        'Laporan Hadir Hari Ini',
        filterMeta
      );
      showToast('Berhasil mengunduh Excel presensi hadir');
    } else if (activeSubTab === 'urutan_kedatangan') {
      if (arrivalRanking.length === 0) {
        showToast('Tidak ada data urutan kedatangan yang sesuai filter untuk diekspor');
        return;
      }
      exportAttendanceToExcel(
        arrivalRanking.map(i => i.record),
        `Urutan_Kedatangan_Piket_${classTag}`,
        'Urutan Kedatangan Hari Ini',
        filterMeta
      );
      showToast('Berhasil mengunduh Excel urutan kedatangan');
    } else {
      if (todayRecords.length === 0) {
        showToast('Tidak ada data presensi hari ini untuk diekspor');
        return;
      }
      exportAttendanceToExcel(
        todayRecords,
        'Presensi_Piket_Hari_Ini',
        'Laporan Hari Ini',
        filterMeta
      );
      showToast('Berhasil mengunduh Excel presensi hari ini');
    }
  };

  // SMART DYNAMIC CSV EXPORT
  const handleExportCSVContext = () => {
    const classTag = selectedClassFilter === 'ALL' ? 'Semua_Kelas' : selectedClassFilter.replace(/[^a-zA-Z0-9]/g, '_');
    const statusTag = selectedStatusFilter !== 'ALL' ? `_${selectedStatusFilter}` : '';
    const typeTag = selectedTypeFilter !== 'ALL' ? `_${selectedTypeFilter}` : '';
    const filterMeta: ExportFilterMeta = {
      schoolName: schedule.schoolName,
      className: selectedClassFilter,
      periodLabel: `Hari Ini (${formatToDDMMYYYY(new Date())})`,
      statusFilter: selectedStatusFilter,
      gateFilter: selectedGateFilter,
      typeFilter: selectedTypeFilter,
      searchTerm: searchTerm,
      isPeriodMode: false,
      customStudents: allStudents
    };

    if (activeSubTab === 'sudah_absen') {
      if (filteredPresentRecords.length === 0) {
        showToast('Tidak ada data siswa hadir yang sesuai filter untuk diekspor');
        return;
      }
      exportAttendanceToCSV(
        filteredPresentRecords,
        `Presensi_Piket_${classTag}${statusTag}${typeTag}`,
        filterMeta
      );
      showToast('Berhasil mengunduh CSV presensi');
    } else if (activeSubTab === 'urutan_kedatangan') {
      if (arrivalRanking.length === 0) {
        showToast('Tidak ada data urutan kedatangan yang sesuai filter untuk diekspor');
        return;
      }
      exportAttendanceToCSV(
        arrivalRanking.map(i => i.record),
        `Urutan_Kedatangan_Piket_${classTag}`,
        filterMeta
      );
      showToast('Berhasil mengunduh CSV urutan kedatangan');
    } else {
      exportAttendanceToCSV(
        todayRecords,
        'Presensi_Piket_Hari_Ini',
        filterMeta
      );
      showToast('Berhasil mengunduh CSV presensi');
    }
  };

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
        onOpenOfflineModal={onOpenOfflineModal}
        onOpenRecapModal={() => {
          const prevDate = new Date(Date.now() - 86400000).toISOString().split('T')[0];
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

      {/* ========================================================================= */}
      {/* MAIN VIEWPORT WRAPPER (TOPBAR + SCROLLABLE CONTENT)                       */}
      {/* ========================================================================= */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden ui-canvas">
        
        {/* TOPBAR HEADER: STANDARDIZED (PERSIS LAYOUT ADMIN) */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0">
          
          {/* Left: Sidebar Toggle & Large Bold Page Title with Inline Status Pill */}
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

          {/* Right: Clean minimal action buttons */}
          <div className="flex items-center gap-2.5 shrink-0">
            {/* Audio Mute/Unmute toggle */}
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

            {/* Refresh / Sinkronisasi Real-time */}
            <button
              type="button"
              onClick={refreshData}
              className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer shrink-0"
              title="Sinkronisasi Data Real-Time"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* SCROLLABLE VIEWPORT CONTENT */}
        <main key={activeMainTab} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto w-full animate-view-fade">
          
          {/* ========================================================================= */}
          {/* TAB 1: MONITORING HARI INI                                                */}
          {/* ========================================================================= */}
          {activeMainTab === 'overview' && (
            <div key="overview" className="space-y-5 animate-view-fade">
              {/* Page Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200/60 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                    <Activity className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                      Monitoring Presensi Hari Ini
                    </h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                      Ringkasan kehadiran real-time, tren mingguan, dan rasio kehadiran per kelas hari ini ({formatToDDMMYYYY(new Date())}).
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const tab = normalizeGuruTab('reports');
                      setActiveMainTab(tab);
                      navigate(getPathFromTab('reports'));
                    }}
                    className="h-10 px-4 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>Buka Rekap Siswa</span>
                  </button>
                </div>
              </div>

              {/* 5 KPI SUMMARY STATS CARDS */}
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                    
                    {/* Total Siswa */}
                    <div className="ui-card p-4 sm:p-5 flex flex-col justify-between">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total Siswa</span>
                        <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                          <Users className="w-4 h-4" />
                        </div>
                      </div>
                      <div className="mt-2">
                        <span className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">{stats.totalStudents}</span>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Siswa Terdaftar</p>
                      </div>
                    </div>

                    {/* Hadir Tepat Waktu */}
                    <div className="ui-card p-4 sm:p-5 flex flex-col justify-between">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Tepat Waktu</span>
                        <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                          <CheckCircle2 className="w-4 h-4" />
                        </div>
                      </div>
                      <div className="mt-2">
                        <div className="flex items-baseline gap-2 font-mono tabular-nums">
                          <span className="text-2xl sm:text-3xl font-bold text-emerald-600 dark:text-emerald-400">{stats.totalOnTime}</span>
                          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">({onTimePercentage}%)</span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Sebelum {schedule.entryDeadlineTime}</p>
                      </div>
                    </div>

                    {/* Hadir Terlambat */}
                    <div className="ui-card p-4 sm:p-5 flex flex-col justify-between">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Terlambat</span>
                        <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                          <AlertTriangle className="w-4 h-4" />
                        </div>
                      </div>
                      <div className="mt-2">
                        <div className="flex items-baseline gap-2 font-mono tabular-nums">
                          <span className="text-2xl sm:text-3xl font-bold text-amber-600 dark:text-amber-400">{stats.totalLate}</span>
                          <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">({latePercentage}%)</span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Lewat {schedule.entryDeadlineTime} WIB</p>
                      </div>
                    </div>

                    {/* Belum Absen / Alpha */}
                    <div className="ui-card p-4 sm:p-5 flex flex-col justify-between">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Belum Absen</span>
                        <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                          <UserX className="w-4 h-4" />
                        </div>
                      </div>
                      <div className="mt-2">
                        <div className="flex items-baseline gap-2 font-mono tabular-nums">
                          <span className="text-2xl sm:text-3xl font-bold text-rose-600 dark:text-rose-400">{stats.totalAlpha}</span>
                          <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">({alphaPercentage}%)</span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Belum Tap Kartu</p>
                      </div>
                    </div>

                    {/* Sudah Pulang */}
                    <div className="ui-card p-4 sm:p-5 flex flex-col justify-between col-span-2 lg:col-span-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Sudah Pulang</span>
                        <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                          <LogOut className="w-4 h-4" />
                        </div>
                      </div>
                      <div className="mt-2">
                        <span className="text-2xl sm:text-3xl font-bold text-blue-600 dark:text-blue-400 font-mono tabular-nums">{stats.totalCheckoutsToday}</span>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Tap Absen Keluar</p>
                      </div>
                    </div>

                  </div>

                  {/* 7-DAY ATTENDANCE TREND CHART */}
                  <div className="ui-card p-5">
                    <WeeklyAttendanceBarChart records={allAttendanceRecords} students={allStudents} theme={theme} />
                  </div>

                  {/* RECHARTS ATTENDANCE PERCENTAGE BAR CHART SECTION */}
                  <div className="ui-card p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                          <BarChart3 className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
                            Grafik Persentase Kehadiran Siswa Hari Ini
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Visualisasi persentase kehadiran keseluruhan dan perbandingan rasio per rombel kelas hari ini.
                          </p>
                        </div>
                      </div>

                      {/* Toggle Mode: Overall vs By Class */}
                      <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs self-start sm:self-auto">
                        <button
                          onClick={() => setChartViewMode('overall')}
                          className={`px-3 py-1.5 rounded-md font-bold transition-all cursor-pointer ${
                            chartViewMode === 'overall'
                              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          Distribusi Keseluruhan
                        </button>
                        <button
                          onClick={() => setChartViewMode('by_class')}
                          className={`px-3 py-1.5 rounded-md font-bold transition-all cursor-pointer ${
                            chartViewMode === 'by_class'
                              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          Persentase Per Kelas
                        </button>
                      </div>
                    </div>

                    {/* Overall Percentage Overview Banner */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 flex items-center justify-between">
                        <div>
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Tingkat Kehadiran</span>
                          <p className="text-lg font-bold text-slate-900 dark:text-white mt-0.5 font-mono tabular-nums">{totalPresentPercentage}%</p>
                        </div>
                        <div className="px-2 py-0.5 rounded-md text-xs font-semibold font-mono tabular-nums bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60">
                          {stats.totalOnTime + stats.totalLate} / {stats.totalStudents} Siswa
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 flex items-center justify-between">
                        <div>
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Tingkat Ketepatan Waktu</span>
                          <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 font-mono tabular-nums">{onTimePercentage}%</p>
                        </div>
                        <div className="px-2 py-0.5 rounded-md text-xs font-semibold font-mono tabular-nums bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60">
                          {stats.totalOnTime} Siswa
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 flex items-center justify-between">
                        <div>
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Tingkat Keterlambatan</span>
                          <p className="text-lg font-bold text-amber-600 dark:text-amber-400 mt-0.5 font-mono tabular-nums">{latePercentage}%</p>
                        </div>
                        <div className="px-2 py-0.5 rounded-md text-xs font-semibold font-mono tabular-nums bg-amber-50 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                          {stats.totalLate} Siswa
                        </div>
                      </div>
                    </div>

                    {/* THE RECHARTS BAR CHART */}
                    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/30 dark:bg-slate-800/20">
                      {chartViewMode === 'overall' ? (
                        <div className="h-64 sm:h-72 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                              data={overallPercentageChartData}
                              margin={{ top: 20, right: 30, left: 10, bottom: 10 }}
                            >
                              <CartesianGrid strokeDasharray="3 3" stroke={theme === 'light' ? '#e2e8f0' : '#334155'} vertical={false} />
                              <XAxis
                                dataKey="kategori"
                                stroke={theme === 'light' ? '#94a3b8' : '#64748b'}
                                tick={{ fill: theme === 'light' ? '#475569' : '#94a3b8', fontSize: 12, fontWeight: 600 }}
                                axisLine={{ stroke: theme === 'light' ? '#cbd5e1' : '#475569' }}
                              />
                              <YAxis
                                stroke={theme === 'light' ? '#94a3b8' : '#64748b'}
                                tick={{ fill: theme === 'light' ? '#475569' : '#94a3b8', fontSize: 11 }}
                                unit="%"
                                domain={[0, 100]}
                                axisLine={{ stroke: theme === 'light' ? '#cbd5e1' : '#475569' }}
                              />
                              <Tooltip
                                content={({ active, payload }) => {
                                  if (active && payload && payload.length) {
                                    const data = payload[0].payload;
                                    return (
                                      <div className="ui-card p-3 shadow-xl text-xs space-y-1">
                                        <p className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: data.color }} />
                                          {data.kategori}
                                        </p>
                                        <p className="text-slate-700 dark:text-slate-300 font-bold text-sm font-mono tabular-nums">
                                          {data.jumlah} Siswa ({data.persentase}%)
                                        </p>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{data.deskripsi}</p>
                                      </div>
                                    );
                                  }
                                  return null;
                                }}
                              />
                              <Bar
                                dataKey="persentase"
                                radius={[6, 6, 0, 0]}
                                barSize={48}
                                label={{
                                  position: 'top',
                                  fill: theme === 'light' ? '#334155' : '#f1f5f9',
                                  fontSize: 12,
                                  fontWeight: 700,
                                  formatter: (val: any) => `${val}%`
                                }}
                              >
                                {overallPercentageChartData.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={entry.color} />
                                ))}
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      ) : (
                        <div className="h-64 sm:h-72 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                              data={classPercentageChartData}
                              margin={{ top: 20, right: 20, left: 10, bottom: 25 }}
                            >
                              <CartesianGrid strokeDasharray="3 3" stroke={theme === 'light' ? '#e2e8f0' : '#334155'} vertical={false} />
                              <XAxis
                                dataKey="kelas"
                                stroke={theme === 'light' ? '#94a3b8' : '#64748b'}
                                tick={{ fill: theme === 'light' ? '#475569' : '#94a3b8', fontSize: 11, fontWeight: 600 }}
                                interval={0}
                                angle={-20}
                                textAnchor="end"
                                axisLine={{ stroke: theme === 'light' ? '#cbd5e1' : '#475569' }}
                              />
                              <YAxis
                                stroke={theme === 'light' ? '#94a3b8' : '#64748b'}
                                tick={{ fill: theme === 'light' ? '#475569' : '#94a3b8', fontSize: 11 }}
                                unit="%"
                                domain={[0, 100]}
                                axisLine={{ stroke: theme === 'light' ? '#cbd5e1' : '#475569' }}
                              />
                              <Tooltip
                                content={({ active, payload }) => {
                                  if (active && payload && payload.length) {
                                    const data = payload[0].payload;
                                    return (
                                      <div className="ui-card p-3 shadow-xl text-xs space-y-1">
                                        <p className="font-bold text-slate-900 dark:text-white">Kelas {data.kelas}</p>
                                        <p className="text-blue-600 dark:text-blue-400 font-bold text-sm font-mono tabular-nums">
                                          Tingkat Kehadiran: {data.persentaseHadir}%
                                        </p>
                                        <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5 pt-1 border-t border-slate-200 dark:border-slate-700">
                                          <p>• Total Hadir: <span className="text-slate-900 dark:text-white font-bold">{data.hadir}</span> / {data.totalSiswa} Siswa</p>
                                          <p>• Tepat Waktu: <span className="text-emerald-600 dark:text-emerald-400 font-bold">{data.tepatWaktu}</span></p>
                                          <p>• Terlambat: <span className="text-amber-600 dark:text-amber-400 font-bold">{data.terlambat}</span></p>
                                        </div>
                                      </div>
                                    );
                                  }
                                  return null;
                                }}
                              />
                              <Bar
                                dataKey="persentaseHadir"
                                fill="#2563eb"
                                radius={[6, 6, 0, 0]}
                                barSize={28}
                                label={{
                                  position: 'top',
                                  fill: theme === 'light' ? '#1d4ed8' : '#93c5fd',
                                  fontSize: 10,
                                  fontWeight: 700,
                                  formatter: (val: any) => `${val}%`
                                }}
                              />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* LATE ARRIVALS ALERT PANEL */}
                  {lateStudentsToday.length > 0 && (
                    <div className="ui-card p-5 space-y-3 border-amber-300 dark:border-amber-500/40">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 font-bold text-sm">
                          <AlertTriangle className="w-4 h-4 text-amber-500" />
                          <span>Daftar Siswa Terlambat Hari Ini ({lateStudentsToday.length} Siswa)</span>
                        </div>
                        <span className="text-xs text-amber-700 dark:text-amber-300/90 font-medium">Batas Masuk: {schedule.entryDeadlineTime} WIB</span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {lateStudentsToday.map(student => (
                          <div key={student.id} className="p-3 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/30 dark:bg-amber-950/20 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 dark:text-white text-xs truncate">{student.studentName}</p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">{student.studentClass} · {student.gateName}</p>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="px-2 py-0.5 rounded text-[11px] font-bold font-mono tabular-nums bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800/60">
                                +{student.lateMinutes || 0}m
                              </span>
                              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">{student.timeFormatted}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

          {/* ========================================================================= */}
          {/* TAB 2: REKAP SISWA (DATA KEHADIRAN & SISWA BELUM HADIR)                   */}
          {/* ========================================================================= */}
          {activeMainTab === 'reports' && (
            <div key="reports" className="space-y-5 animate-view-fade">
              {/* Page Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200/60 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                    <FileSpreadsheet className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                      Rekap & Data Kehadiran Siswa
                    </h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                      Daftar lengkap log presensi siswa hari ini, status kedatangan, dan data siswa belum hadir.
                    </p>
                  </div>
                </div>

                {/* Export & Print Action Buttons */}
                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={handleExportCSVContext}
                    className="h-10 px-3.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium transition-colors shadow-sm cursor-pointer flex items-center gap-1.5"
                    title="Ekspor data kehadiran saat ini ke CSV"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                    <span>CSV</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportExcelContext}
                    className="h-10 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-medium transition-colors shadow-sm cursor-pointer flex items-center gap-1.5"
                    title="Ekspor data kehadiran saat ini ke Excel"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-white" />
                    <span>Excel</span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePrintCurrentContext}
                    className="h-10 px-4 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg text-xs transition-colors shadow-sm cursor-pointer flex items-center gap-1.5"
                    title="Cetak Laporan Presensi Sesuai Filter"
                  >
                    <Printer className="w-3.5 h-3.5 text-white" />
                    <span>Cetak Laporan</span>
                  </button>
                </div>
              </div>

              {/* Segmented Sub-Tab Switcher: Sudah Absen vs Belum Absen */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setActiveSubTab('sudah_absen')}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      activeSubTab === 'sudah_absen'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Sudah Absen ({filteredPresentRecords.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSubTab('belum_absen')}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      activeSubTab === 'belum_absen'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <UserX className="w-3.5 h-3.5 text-rose-500" />
                    <span>Belum Absen ({filteredAbsentStudents.length})</span>
                  </button>

                  {canViewRanks && (
                    <button
                      type="button"
                      onClick={() => setActiveSubTab('urutan_kedatangan')}
                      className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        activeSubTab === 'urutan_kedatangan'
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Trophy className="w-3.5 h-3.5 text-amber-500" />
                      <span>Urutan Datang ({arrivalRanking.length})</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Sub-View: Data Kehadiran Siswa */}
              {activeSubTab !== 'belum_absen' && (
                <div key="kehadiran" className="ui-card p-5 space-y-4 animate-view-fade">

                  {/* Search & Filter Controls */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    
                    {/* Search Input */}
                    <div className="relative flex-1 max-w-md">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                      <input
                        type="text"
                        placeholder="Cari nama, NISN, kelas..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="ui-input w-full pl-9 text-xs"
                      />
                    </div>

                    {/* Filter Dropdowns */}
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={selectedClassFilter}
                        onChange={(e) => setSelectedClassFilter(e.target.value)}
                        className="ui-input text-xs cursor-pointer"
                      >
                        <option value="ALL">Semua Kelas</option>
                        {uniqueClasses.map(cls => (
                          <option key={cls} value={cls}>{cls}</option>
                        ))}
                      </select>

                      {activeSubTab === 'sudah_absen' && (
                        <>
                          <select
                            value={selectedTypeFilter}
                            onChange={(e) => setSelectedTypeFilter(e.target.value as any)}
                            className="ui-input text-xs cursor-pointer"
                          >
                            <option value="ALL">Semua Tipe</option>
                            <option value="MASUK">Absen Masuk</option>
                            <option value="PULANG">Absen Pulang</option>
                          </select>

                          <select
                            value={selectedStatusFilter}
                            onChange={(e) => setSelectedStatusFilter(e.target.value)}
                            className="ui-input text-xs cursor-pointer"
                          >
                            <option value="ALL">Semua Status</option>
                            <option value="TEPAT_WAKTU">Tepat Waktu</option>
                            <option value="TERLAMBAT">Terlambat</option>
                            <option value="PULANG">Pulang</option>
                          </select>
                        </>
                      )}
                    </div>
                  </div>

                {/* VIEW 1: SISWA SUDAH ABSEN TABLE */}
                {activeSubTab === 'sudah_absen' && (
                  <div className="border border-slate-200/90 dark:border-slate-700/80 rounded-xl overflow-hidden w-full overflow-x-auto overscroll-x-contain">
                    <table className="w-full min-w-[640px] text-left text-xs text-slate-700 dark:text-slate-200">
                      <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-slate-700/80 text-[11px]">
                        <tr>
                          <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Nama Siswa</th>
                          <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Kelas</th>
                          <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center">Tipe</th>
                          <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Waktu Masuk</th>
                          <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Waktu Pulang</th>
                          <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Titik Gate</th>
                          <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Status</th>
                          <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Keterangan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-700/60 font-medium">
                        {filteredPresentRecords.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-10 text-center text-slate-400 dark:text-slate-500">
                              Tidak ada data siswa yang sudah absen untuk kriteria filter ini.
                            </td>
                          </tr>
                        ) : (
                          filteredPresentRecords.map((rec) => (
                            <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                              <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                {rec.studentName}
                              </td>

                              <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-medium text-slate-600 dark:text-slate-300">
                                <span className="inline-flex items-center whitespace-nowrap shrink-0 px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                                  {rec.studentClass}
                                </span>
                              </td>

                              <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center whitespace-nowrap">
                                <span className={`inline-flex items-center justify-center whitespace-nowrap shrink-0 px-2 py-0.5 rounded text-[10px] font-bold border ${
                                  rec.type === 'MASUK'
                                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30'
                                    : 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30'
                                }`}>
                                  {rec.type}
                                </span>
                              </td>

                              <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                                {rec.type === 'MASUK' ? rec.timeFormatted : '-'}
                              </td>

                              <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                {rec.type === 'PULANG' ? rec.timeFormatted : 'Belum Pulang'}
                              </td>

                              <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap">
                                <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                                  <MapPin className="w-3 h-3 text-slate-400" />
                                  {rec.gateName}
                                </span>
                              </td>

                              <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap">
                                <span className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 px-2.5 py-0.5 rounded text-[11px] font-bold border ${
                                  rec.status === 'TEPAT_WAKTU'
                                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30'
                                    : rec.status === 'TERLAMBAT'
                                    ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                                }`}>
                                  {rec.status === 'TEPAT_WAKTU' && <CheckCircle2 className="w-3.5 h-3.5" />}
                                  {rec.status === 'TERLAMBAT' && <AlertTriangle className="w-3.5 h-3.5" />}
                                  {rec.status === 'TEPAT_WAKTU' ? 'TEPAT WAKTU' : rec.status === 'TERLAMBAT' ? `TERLAMBAT (+${rec.lateMinutes}m)` : rec.status}
                                </span>
                              </td>

                              <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-slate-500 dark:text-slate-400 text-[11px]">
                                {rec.notes || '-'}
                                {rec.isManualOverride && (
                                  <span className="ml-1 text-[10px] text-blue-600 dark:text-blue-400 font-semibold">(Manual Guru)</span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* VIEW 3: URUTAN KEDATANGAN TABLE */}
                {activeSubTab === 'urutan_kedatangan' && canViewRanks && (
                  <div className="border border-slate-200/90 dark:border-slate-700/80 rounded-xl overflow-hidden w-full overflow-x-auto overscroll-x-contain">
                    <table className="w-full min-w-[640px] text-left text-xs text-slate-700 dark:text-slate-200">
                      <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-slate-700/80 text-[11px]">
                        <tr>
                          <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center" style={{ width: '60px' }}>Urutan</th>
                          <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Jam Masuk</th>
                          <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Nama Siswa</th>
                          <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Kelas</th>
                          <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Titik Gate</th>
                          <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Status Kedatangan</th>
                          <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Keterangan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-700/60 font-medium">
                        {arrivalRanking.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-10 text-center text-slate-400 dark:text-slate-500">
                              Belum ada siswa yang melakukan tap absen masuk hari ini.
                            </td>
                          </tr>
                        ) : (
                          arrivalRanking.map((item) => (
                            <tr key={item.record.id} className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${
                              item.rank === 1 ? 'bg-amber-50/50 dark:bg-amber-950/20' : item.rank <= 3 ? 'bg-slate-50/60 dark:bg-slate-800/30' : ''
                            }`}>
                              
                              <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center whitespace-nowrap">
                                <span className={`inline-flex items-center justify-center whitespace-nowrap shrink-0 w-6 h-5 rounded font-mono font-bold text-xs ${
                                  item.rank === 1 ? 'bg-amber-400 text-slate-950 border border-amber-300' :
                                  item.rank === 2 ? 'bg-slate-300 text-slate-950' :
                                  item.rank === 3 ? 'bg-amber-800 text-amber-100' :
                                  'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                                }`}>
                                  #{item.rank}
                                </span>
                              </td>

                              <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono font-bold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                                {item.record.timeFormatted} WIB
                              </td>

                              <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                {item.record.studentName}
                              </td>

                              <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                <span className="inline-flex items-center whitespace-nowrap shrink-0 px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                                  {item.record.studentClass}
                                </span>
                              </td>

                              <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap">
                                <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                                  <MapPin className="w-3 h-3 text-blue-500" />
                                  {item.record.gateName}
                                </span>
                              </td>

                              <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap">
                                <span className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 px-2.5 py-0.5 rounded text-[11px] font-bold border ${
                                  item.rank === 1
                                    ? 'bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60'
                                    : !item.isLate
                                    ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/60'
                                    : 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60'
                                }`}>
                                  {item.rank === 1 && (
                                    <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                                      <Award className="w-3.5 h-3.5 text-amber-500" />
                                      #1 TERCEPAT
                                    </span>
                                  )}
                                  {item.rank > 1 && !item.isLate && (
                                    <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                                      TEPAT WAKTU
                                    </span>
                                  )}
                                  {item.isLate && (
                                    <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                                      <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
                                      TERLAMBAT (+{item.record.lateMinutes}m)
                                    </span>
                                  )}
                                </span>
                              </td>

                              <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-slate-500 dark:text-slate-400 text-[11px]">
                                {item.record.notes || '-'}
                              </td>

                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

              </div>
              )}

              {/* Sub-View: Siswa Belum Hadir */}
              {activeSubTab === 'belum_absen' && (
                <div key="belum_absen" className="ui-card p-5 space-y-4 animate-view-fade">
                  {/* Top Toolbar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-700">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
                        <UserX className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
                          <span>Daftar Siswa Belum Hadir Hari Ini</span>
                          <span className="px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60">
                            {filteredAbsentStudents.length} Siswa
                          </span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Siswa yang belum melakukan presensi kartu RFID masuk pada gerbang sekolah hari ini.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handlePrintCurrentContext}
                      className="h-10 px-4 bg-rose-600 hover:bg-rose-700 text-white font-medium rounded-lg text-xs transition-colors shadow-sm cursor-pointer flex items-center gap-1.5 self-start sm:self-auto"
                      title="Cetak Daftar Siswa Belum Hadir"
                    >
                      <Printer className="w-3.5 h-3.5 text-white" />
                      <span>Cetak Daftar Belum Hadir</span>
                    </button>
                  </div>

                  {/* Filter bar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-md">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                      <input
                        type="text"
                        placeholder="Cari nama, NIS, NISN, kelas..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="ui-input w-full pl-9 text-xs"
                      />
                    </div>

                    <select
                      value={selectedClassFilter}
                      onChange={(e) => setSelectedClassFilter(e.target.value)}
                      className="ui-input text-xs cursor-pointer"
                    >
                      <option value="ALL">Semua Kelas</option>
                      {uniqueClasses.map(cls => (
                        <option key={cls} value={cls}>{cls}</option>
                      ))}
                    </select>
                  </div>

                  {/* Absent Students Table */}
                  <div className="border border-slate-200/90 dark:border-slate-700/80 rounded-xl overflow-hidden w-full overflow-x-auto overscroll-x-contain">
                    <table className="w-full min-w-[640px] text-left text-xs text-slate-700 dark:text-slate-200">
                      <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-slate-700/80 text-[11px]">
                        <tr>
                          <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center" style={{ width: '40px' }}>No</th>
                          <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">NIS</th>
                          <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">NISN</th>
                          <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Nama Siswa</th>
                          <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Kelas</th>
                          <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">RFID UID</th>
                          <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Status Kehadiran</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-700/60 font-medium">
                        {filteredAbsentStudents.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-10 text-center text-slate-400 dark:text-slate-500">
                              Semua siswa pada kriteria filter ini sudah melakukan presensi hari ini.
                            </td>
                          </tr>
                        ) : (
                          filteredAbsentStudents.map((std, idx) => (
                            <tr key={std.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                              <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center text-slate-400 dark:text-slate-500 font-mono">{idx + 1}</td>
                              <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap">
                                <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 inline-flex items-center whitespace-nowrap shrink-0">
                                  {std.nis || '-'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap">
                                <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 inline-flex items-center whitespace-nowrap shrink-0">
                                  {std.nisn || '-'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-bold text-slate-900 dark:text-white whitespace-nowrap">{std.name}</td>
                              <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                <span className="inline-flex items-center whitespace-nowrap shrink-0 px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                                  {std.class}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap">
                                <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 inline-flex items-center whitespace-nowrap shrink-0">
                                  {std.rfidUid || '-'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap">
                                <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 px-2.5 py-0.5 rounded text-[11px] font-bold bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60">
                                  <UserX className="w-3.5 h-3.5" />
                                  <span>Belum Presensi</span>
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                </div>
              )}

            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 3: REKAP MATRIKS BULANAN SISWA                                        */}
          {/* ========================================================================= */}
          {activeMainTab === 'monthly_matrix' && (
            <div className="ui-card p-5 shadow-xs animate-view-fade">
              <StudentMonthlyMatrixReport
                students={allStudents}
                records={allAttendanceRecords}
                classes={uniqueClasses}
                schedule={schedule}
              />
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 4: REKAP KETERLAMBATAN SISWA                                          */}
          {/* ========================================================================= */}
          {activeMainTab === 'late_reports' && (
            <div className="w-full animate-view-fade">
              <StudentLateRecapReport
                students={allStudents}
                records={allAttendanceRecords}
                classes={uniqueClasses}
                schedule={schedule}
                onNavigateTab={(tab) => {
                  const gt = normalizeGuruTab(tab);
                  setActiveMainTab(gt);
                  navigate(getPathFromTab(tab));
                }}
              />
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 5: REKAP & LAPORAN PRESENSI GURU & PTK                                */}
          {/* ========================================================================= */}
          {activeMainTab === 'teacher_reports' && (
            <div className="w-full animate-view-fade">
              <TeacherReports
                schedule={schedule}
                showToast={showToast}
                onNavigateTab={(tab) => {
                  const gt = normalizeGuruTab(tab);
                  setActiveMainTab(gt);
                  navigate(getPathFromTab(tab));
                }}
              />
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 6: REKAP MATRIKS BULANAN GURU & PTK                                   */}
          {/* ========================================================================= */}
          {activeMainTab === 'teacher_monthly_matrix' && (
            <div className="ui-card p-5 shadow-xs animate-view-fade">
              <TeacherMonthlyMatrixReport
                teachers={teachers}
                records={allAttendanceRecords}
                schedule={schedule}
              />
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 7: URUTAN & PERINGKAT SISWA                                           */}
          {/* ========================================================================= */}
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
                <StudentEarlyLeaderboard schedule={schedule} />
              ) : (
                <StudentLateLeaderboard schedule={schedule} />
              )}
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 8: RIWAYAT KEHADIRAN & JAM KERJA GURU                                 */}
          {/* ========================================================================= */}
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

        </main>
      </div>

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

      {/* FLOATING TOAST FEEDBACK */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-zinc-900 border border-zinc-700 text-white text-xs font-semibold px-4 py-2.5 rounded-lg shadow-2xl flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-150">
          <Info className="w-4 h-4 text-blue-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

    </div>
  );
};
