import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Student, Teacher, SchoolSchedule, AttendanceRecord, GateLocation, PairedDailyAttendance, SystemUser, Role, DailyAttendanceRecap, KioskClockAccent } from '../types';
import { AttendanceStorage, safeStorageGet, safeStorageSet, isStudentAttendance, isTeacherAttendance } from '../lib/storage';
import { 
  exportAttendanceToExcel, 
  exportAttendanceToCSV, 
  exportStudentsToExcel, 
  exportStudentsToCSV, 
  printAttendanceReport, 
  downloadStudentExcelTemplate, 
  downloadStudentCsvTemplate, 
  pairAttendanceRecords, 
  ExportFilterMeta, 
  calculateAverageTime 
} from '../lib/exportUtils';
import { hasPermission, TAB_PERMISSION_MAP, ROUTE_PERMISSION_MAP, PermissionKey } from '../lib/permissions';
import { processAndCompressImage } from '../lib/imageUtils';
import { MifareScannerModal } from './MifareScannerModal';
import { BulkImportModal } from './BulkImportModal';
import { MifareGuideModal } from './MifareGuideModal';
import { DayRolloverModal } from './DayRolloverModal';
import { TeacherManagement } from './TeacherManagement';
import { TeacherReports } from './TeacherReports';
import { StudentLateLeaderboard } from './StudentLateLeaderboard';
import { StudentEarlyLeaderboard } from './StudentEarlyLeaderboard';
import { UserManagement } from './UserManagement';
import { OfflineSyncModal } from './OfflineSyncModal';
import { StudentLateRecapReport } from './StudentLateRecapReport';
import { AcademicRolloverModal } from './AcademicRolloverModal';
import { AlumniArchiveManagement } from './AlumniArchiveManagement';
import { TablePagination } from './TablePagination';
import { ErrorBoundary } from './ErrorBoundary';
import { WeeklyAttendanceBarChart } from './WeeklyAttendanceBarChart';
import { StudentMonthlyMatrixReport } from './StudentMonthlyMatrixReport';
import { TeacherMonthlyMatrixReport } from './TeacherMonthlyMatrixReport';
import { TeacherLeaderboard } from './TeacherLeaderboard';
import { UserAvatar } from './UserAvatar';
import { checkStudentDuplicate, normalizeCode, normalizeName, DuplicateValidationResult } from '../lib/duplicateValidator';
import { formatToDDMMYYYY } from '../lib/dateUtils';
import { 
  MARQUEE_THEMES_CONFIG,
  CORE_MARQUEE_THEMES
} from '../data/holidayGreetings';
import { 
  ShieldCheck, 
  ShieldAlert,
  Users, 
  Clock, 
  Download, 
  Plus, 
  Trash2, 
  Edit3, 
  CreditCard, 
  Save, 
  Upload, 
  Search, 
  Filter, 
  Printer, 
  Calendar, 
  CheckCircle2, 
  AlertTriangle, 
  Sliders, 
  Radio,
  Activity,
  FileSpreadsheet,
  Megaphone,
  Monitor,
  RefreshCw,
  Building2,
  Scan,
  Database,
  HelpCircle,
  ArrowUpDown,
  CalendarDays,
  CalendarRange,
  RotateCcw,
  CheckSquare,
  Square,
  FileText,
  Image as ImageIcon,
  Camera,
  UploadCloud,
  Eye,
  X,
  GraduationCap,
  Archive,
  FolderPlus,
  Layers,
  School,
  BookOpen,
  AlertCircle,
  ChevronDown,
  MoreVertical,
  UserCheck,
  Menu,
  ChevronLeft,
  ChevronRight,
  Trophy,
  Award,
  AlignCenter,
  AlignLeft,
  Palette,
  Gauge,
  Type,
  Play,
  Moon,
  Sun,
  Flag,
  Check,
  ChevronUp,
  TrendingDown,
  Lock,
  Unlock,
  KeyRound,
  Wifi,
  WifiOff,
  Pin,
  PinOff,
  LogOut,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Maximize2,
  Minimize2,
  ArrowUpRight
} from 'lucide-react';
import { SchoolLogo } from './SchoolLogo';
import { Sidebar } from './Sidebar';
import { getTabFromPath, getPathFromTab, SIDEBAR_MENU_ITEMS } from '../config/sidebarMenu';

export interface PeriodicStudentSummary {
  studentId: string;
  nisn: string;
  name: string;
  className: string;
  totalPresent: number;
  daysAbsent: number;
  totalEffectiveDays: number;
  averageEntryTime: string;
  averageExitTime: string;
  onTimeCount: number;
  lateCount: number;
  totalLateMinutes: number;
  punctualityRate: number;
  disciplineGrade: 'Sangat Baik' | 'Baik' | 'Cukup' | 'Perlu Pembinaan';
  dailyLogs: PairedDailyAttendance[];
}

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

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  schedule,
  setSchedule,
  onOpenCardPairing,
  onOpenKioskMode,
  currentUser,
  onLogout,
  onOpenManualCheckin,
  onOpenOfflineModal,
  isMuted,
  setIsMuted
}) => {
  const navigate = useNavigate();
  const location = useLocation();

  type AdminTab = 'overview' | 'students' | 'teachers' | 'classes' | 'schedule' | 'reports' | 'late_reports' | 'teacher_reports' | 'teacher_monthly_matrix' | 'alumni_archive' | 'leaderboard' | 'announcements' | 'backup' | 'users' | 'monthly_matrix' | 'teacher_leaderboard' | 'rfid_simulator';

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

  // RFID Simulator & Debugging State
  const [simulatorSelectedStudentId, setSimulatorSelectedStudentId] = useState<string>('');
  const [simulatorManualUid, setSimulatorManualUid] = useState<string>('');
  const [simulatorGate, setSimulatorGate] = useState<GateLocation>('pintu_depan');
  const [simulatedResultModal, setSimulatedResultModal] = useState<any | null>(null);
  const [simulatorLogs, setSimulatorLogs] = useState<Array<{
    id: string;
    timestamp: string;
    uid: string;
    name: string;
    role: string;
    gate: string;
    status: string;
    success: boolean;
    reason?: string;
  }>>([]);
  const [isAcademicRolloverModalOpen, setIsAcademicRolloverModalOpen] = useState<boolean>(false);
  const [leaderboardSubTab, setLeaderboardSubTab] = useState<'today_arrival' | 'early_rank' | 'late_rank'>('today_arrival');
  const [openMenuDropdown, setOpenMenuDropdown] = useState<'master' | 'reports_db' | null>(null);
  const [isMobileAdminNavOpen, setIsMobileAdminNavOpen] = useState<boolean>(false);
  const [kioskPinInput, setKioskPinInput] = useState<string>(() => AttendanceStorage.getKioskPin() || '1234');
  const [studentActionDropdown, setStudentActionDropdown] = useState<'export' | 'mifare' | 'more' | null>(null);
  const [isReportExportOpen, setIsReportExportOpen] = useState<boolean>(false);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('.student-toolbar-dropdown')) return;
      setStudentActionDropdown(null);
    };
    if (studentActionDropdown) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [studentActionDropdown]);

  // Left Sidebar Navigation State (Pinnable / Collapsible)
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
    setIsSidebarOpen(prev => {
      const next = !prev;
      safeStorageSet('admin_sidebar_open', String(next));
      return next;
    });
  };

  const toggleSidebarPinned = () => {
    setIsSidebarPinned(prev => {
      const next = !prev;
      safeStorageSet('admin_sidebar_pinned', String(next));
      return next;
    });
  };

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

  // Real-time Cloud Sync & Fullscreen state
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

  // State for Collapsible Sub-Menus in Sidebar (Default collapsed into parent)
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({});

  const toggleCategory = (catName: string) => {
    setOpenCategories(prev => ({
      ...prev,
      [catName]: !prev[catName]
    }));
  };

  const [students, setStudents] = useState<Student[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [systemUsers, setSystemUsers] = useState<SystemUser[]>(() => AttendanceStorage.getSystemUsers());

  // Strict separation of student and teacher attendance records to avoid data leakage
  const studentAttendanceRecords = useMemo(() => {
    return attendanceRecords.filter(r => isStudentAttendance(r, students));
  }, [attendanceRecords, students]);

  const teacherAttendanceRecords = useMemo(() => {
    return attendanceRecords.filter(r => isTeacherAttendance(r, teachers));
  }, [attendanceRecords, teachers]);

  // Backup & Restore State
  const [isRestoring, setIsRestoring] = useState<boolean>(false);
  const [restorePreview, setRestorePreview] = useState<any | null>(null);

  // ==========================================
  // MASTER DATA KELAS STATE (CLASSES MANAGEMENT)
  // ==========================================
  const [classes, setClasses] = useState<string[]>([]);
  const [selectedClassNames, setSelectedClassNames] = useState<string[]>([]);
  const [classSearchQuery, setClassSearchQuery] = useState<string>('');
  const [classGradeFilter, setClassGradeFilter] = useState<'ALL' | 'X' | 'XI' | 'XII' | 'OTHER'>('ALL');
  const [classSortBy, setClassSortBy] = useState<'name_asc' | 'name_desc' | 'students_desc' | 'students_asc'>('name_asc');

  // Modals for Class Management
  const [isAddClassModalOpen, setIsAddClassModalOpen] = useState<boolean>(false);
  const [addClassMode, setAddClassMode] = useState<'single' | 'batch'>('single');
  const [singleClassName, setSingleClassName] = useState<string>('');
  const [singleGradeLevel, setSingleGradeLevel] = useState<string>('X');
  const [batchClassInput, setBatchClassInput] = useState<string>('');

  const [isBulkDeleteClassModalOpen, setIsBulkDeleteClassModalOpen] = useState<boolean>(false);
  const [deleteClassWithStudents, setDeleteClassWithStudents] = useState<boolean>(false);
  const [editingClassModal, setEditingClassModal] = useState<{ oldName: string; newName: string } | null>(null);

  // MIFARE Scanner, Bulk Import & Guide Modals
  const [isMifareScannerOpen, setIsMifareScannerOpen] = useState<boolean>(false);
  const [isBulkImportOpen, setIsBulkImportOpen] = useState<boolean>(false);
  const [isMifareGuideOpen, setIsMifareGuideOpen] = useState<boolean>(false);
  const [isOfflineModalOpen, setIsOfflineModalOpen] = useState<boolean>(false);
  const [offlinePendingCount, setOfflinePendingCount] = useState<number>(() => AttendanceStorage.getPendingSyncQueue().length);

  // Student Form State
  const [isStudentModalOpen, setIsStudentModalOpen] = useState<boolean>(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);

  // Bulk Selection State for Deleting Students
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [studentForm, setStudentForm] = useState<{
    name: string;
    nisn: string;
    nis: string;
    class: string;
    rfidUid: string;
    gender: 'L' | 'P';
    avatarUrl: string;
  }>({
    name: '',
    nisn: '',
    nis: '',
    class: 'X MIPA 1',
    rfidUid: '',
    gender: 'L',
    avatarUrl: ''
  });

  // Soft warning confirmation modal state for duplicate name with different NIS
  const [studentNameWarningConfirm, setStudentNameWarningConfirm] = useState<{
    isOpen: boolean;
    message: string;
    action: () => void;
  } | null>(null);

  // Real-time student duplicate validation
  const studentValidation: DuplicateValidationResult = useMemo(() => {
    if (!isStudentModalOpen) return { blocked: false, warning: false, fieldErrors: {} };
    return checkStudentDuplicate(
      studentForm,
      students,
      teachers,
      editingStudent?.id
    );
  }, [isStudentModalOpen, studentForm, students, teachers, editingStudent]);

  // Schedule Form State
  const [scheduleForm, setScheduleForm] = useState<SchoolSchedule>(schedule);
  const [isResetTodayModalOpen, setIsResetTodayModalOpen] = useState<boolean>(false);

  // ==========================================
  // SEARCH, FILTER & SORT STATE FOR STUDENTS
  // ==========================================
  const [studentSearch, setStudentSearch] = useState<string>('');
  const [studentClassFilter, setStudentClassFilter] = useState<string>('ALL');
  const [studentGenderFilter, setStudentGenderFilter] = useState<string>('ALL');
  const [studentRfidFilter, setStudentRfidFilter] = useState<string>('ALL');
  const [studentSortBy, setStudentSortBy] = useState<string>('name_asc');

  // ==========================================
  // PERIOD, FILTER & SORT STATE FOR REPORTS
  // ==========================================
  const [reportPeriodMode, setReportPeriodMode] = useState<'daily' | 'weekly' | 'monthly' | 'custom'>('daily');
  
  // Daily Mode: Single Day
  const [reportDailyDate, setReportDailyDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );

  // Weekly Mode: Reference Date for Week
  const [reportWeeklyRefDate, setReportWeeklyRefDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );

  // Monthly Mode: Month & Year
  const [reportMonth, setReportMonth] = useState<number>(new Date().getMonth() + 1);
  const [reportYear, setReportYear] = useState<number>(new Date().getFullYear());

  // Custom Range Mode
  const [reportCustomStartDate, setReportCustomStartDate] = useState<string>(
    new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [reportCustomEndDate, setReportCustomEndDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );

  // Report General Filters & Sort
  const [reportSearchTerm, setReportSearchTerm] = useState<string>('');
  const [reportClassFilter, setReportClassFilter] = useState<string>('ALL');
  const [reportGateFilter, setReportGateFilter] = useState<string>('ALL');
  const [reportStatusFilter, setReportStatusFilter] = useState<string>('ALL');
  const [reportTypeFilter, setReportTypeFilter] = useState<string>('ALL');
  const [reportSortBy, setReportSortBy] = useState<string>('time_desc');

  // Leaderboard filter (ALL, STUDENT, TEACHER)
  const [leaderboardFilter, setLeaderboardFilter] = useState<'ALL' | 'STUDENT' | 'TEACHER'>('STUDENT');

  // ==========================================
  // PAGINATION & MULTI-PERIOD RECAP STATE
  // ==========================================
  const [studentCurrentPage, setStudentCurrentPage] = useState<number>(1);
  const [studentPageSize, setStudentPageSize] = useState<number>(10);

  const [classCurrentPage, setClassCurrentPage] = useState<number>(1);
  const [classPageSize, setClassPageSize] = useState<number>(10);

  const [reportCurrentPage, setReportCurrentPage] = useState<number>(1);
  const [reportPageSize, setReportPageSize] = useState<number>(10);
  const [reportViewFormat, setReportViewFormat] = useState<'aggregated' | 'raw_logs'>('aggregated');
  const [selectedStudentPeriodicDetail, setSelectedStudentPeriodicDetail] = useState<PeriodicStudentSummary | null>(null);

  // Auto-reset pagination to page 1 on filter/search changes
  useEffect(() => {
    setStudentCurrentPage(1);
  }, [studentSearch, studentClassFilter, studentGenderFilter, studentRfidFilter, studentSortBy]);

  useEffect(() => {
    setClassCurrentPage(1);
  }, [classSearchQuery, classGradeFilter, classSortBy]);

  useEffect(() => {
    setReportCurrentPage(1);
  }, [
    reportPeriodMode,
    reportDailyDate,
    reportWeeklyRefDate,
    reportMonth,
    reportYear,
    reportCustomStartDate,
    reportCustomEndDate,
    reportSearchTerm,
    reportClassFilter,
    reportGateFilter,
    reportStatusFilter,
    reportTypeFilter,
    reportSortBy,
    reportViewFormat
  ]);

  // Running Text Preview & Edit Tab State
  const [marqueePreviewSession, setMarqueePreviewSession] = useState<'entry' | 'exit'>('entry');
  const [marqueeActiveEditTab, setMarqueeActiveEditTab] = useState<'entry' | 'exit' | 'all'>('entry');

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Day Rollover / Daily Archive Recap Modal State
  const [isArchiveRecapModalOpen, setIsArchiveRecapModalOpen] = useState<boolean>(false);
  const [activeRecapData, setActiveRecapData] = useState<{
    previousDate: string;
    newDate: string;
    recap?: DailyAttendanceRecap | null;
  } | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };


  const refreshAllData = () => {
    setStudents(AttendanceStorage.getStudents());
    setTeachers(AttendanceStorage.getTeachers());
    setClasses(AttendanceStorage.getClasses());
    setAttendanceRecords(AttendanceStorage.getAttendanceRecords());
    setSystemUsers(AttendanceStorage.getSystemUsers());
    const currentSchedule = AttendanceStorage.getSchedule();
    setScheduleForm(currentSchedule);
    setSchedule(currentSchedule);
  };

  useEffect(() => {
    setScheduleForm(schedule);
  }, [schedule]);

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
        setScheduleForm(sch);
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

  // Toggle manual gate override handler
  const handleToggleManualGateOverride = () => {
    const newStatus = !scheduleForm.manualGateOverride;
    const effectiveCooldown = Number(scheduleForm.cooldownSeconds ?? scheduleForm.antiSpamCooldownSeconds ?? 60);
    const updatedSchedule: SchoolSchedule = {
      ...scheduleForm,
      cooldownSeconds: effectiveCooldown,
      antiSpamCooldownSeconds: effectiveCooldown,
      manualGateOverride: newStatus
    };
    AttendanceStorage.saveSchedule(updatedSchedule);
    setSchedule(updatedSchedule);
    setScheduleForm(updatedSchedule);
    if (newStatus) {
      showToast('Mode Buka Gerbang Manual AKTIF: Kiosk dapat menerima tap kartu di luar jam operasional untuk testing & cek bug.');
    } else {
      showToast('Mode Buka Gerbang Manual NONAKTIF: Gerbang kembali mengikuti jadwal normal.');
    }
  };

  // Update schedule handler
  const handleSaveSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveCooldown = Number(scheduleForm.cooldownSeconds ?? scheduleForm.antiSpamCooldownSeconds ?? 60);
    const updatedSchedule: SchoolSchedule = {
      ...scheduleForm,
      lateToleranceMinutes: 0,
      entryEndTime: scheduleForm.entryEndTime || '08:30',
      cooldownSeconds: effectiveCooldown,
      antiSpamCooldownSeconds: effectiveCooldown
    };
    AttendanceStorage.saveSchedule(updatedSchedule);
    setSchedule(updatedSchedule);
    setScheduleForm(updatedSchedule);
    showToast('Pengaturan Waktu & Teks Berjalan Berhasil Disimpan & Diperbarui Secara Waktu Nyata!');
  };

  // =========================================================================
  // CLASS MANAGEMENT LOGIC & ACTION HANDLERS
  // =========================================================================
  const classStudentCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of students) {
      if (s.class) {
        counts[s.class] = (counts[s.class] || 0) + 1;
      }
    }
    return counts;
  }, [students]);

  const filteredAndSortedClasses = useMemo(() => {
    const query = classSearchQuery.trim().toLowerCase();

    const filtered = classes.filter(cls => {
      const matchesSearch = !query || cls.toLowerCase().includes(query);

      let matchesGrade = true;
      if (classGradeFilter === 'X') {
        matchesGrade = cls.startsWith('X ') || cls.startsWith('X-') || cls.startsWith('10 ') || cls.startsWith('10-');
      } else if (classGradeFilter === 'XI') {
        matchesGrade = cls.startsWith('XI ') || cls.startsWith('XI-') || cls.startsWith('11 ') || cls.startsWith('11-');
      } else if (classGradeFilter === 'XII') {
        matchesGrade = cls.startsWith('XII ') || cls.startsWith('XII-') || cls.startsWith('12 ') || cls.startsWith('12-');
      } else if (classGradeFilter === 'OTHER') {
        matchesGrade = !cls.startsWith('X ') && !cls.startsWith('XI ') && !cls.startsWith('XII ') && !cls.startsWith('10') && !cls.startsWith('11') && !cls.startsWith('12');
      }

      return matchesSearch && matchesGrade;
    });

    return [...filtered].sort((a, b) => {
      if (classSortBy === 'name_asc') return a.localeCompare(b, undefined, { numeric: true });
      if (classSortBy === 'name_desc') return b.localeCompare(a, undefined, { numeric: true });
      if (classSortBy === 'students_desc') return (classStudentCounts[b] || 0) - (classStudentCounts[a] || 0);
      if (classSortBy === 'students_asc') return (classStudentCounts[a] || 0) - (classStudentCounts[b] || 0);
      return 0;
    });
  }, [classes, classSearchQuery, classGradeFilter, classSortBy, classStudentCounts]);

  const paginatedClasses = useMemo(() => {
    const start = (classCurrentPage - 1) * classPageSize;
    return filteredAndSortedClasses.slice(start, start + classPageSize);
  }, [filteredAndSortedClasses, classCurrentPage, classPageSize]);

  const handleAddSingleClass = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = singleClassName.trim();
    if (!clean) {
      alert('Nama kelas tidak boleh kosong!');
      return;
    }

    const res = AttendanceStorage.addClass(clean);
    if (!res.success) {
      alert(res.message);
      return;
    }

    setSingleClassName('');
    setIsAddClassModalOpen(false);
    refreshAllData();
    showToast(`${res.message}`);
  };

  const handleAddBatchClasses = (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchClassInput.trim()) {
      alert('Masukkan setidaknya satu nama kelas!');
      return;
    }

    // Split by comma or newline
    const names = batchClassInput
      .split(/[\n,]+/)
      .map(s => s.trim())
      .filter(Boolean);

    const res = AttendanceStorage.addClasses(names);
    if (!res.success) {
      alert(res.message);
      return;
    }

    setBatchClassInput('');
    setIsAddClassModalOpen(false);
    refreshAllData();
    showToast(`${res.message}`);
  };


  const handleSelectAllClasses = (checked: boolean) => {
    if (checked) {
      setSelectedClassNames(filteredAndSortedClasses);
    } else {
      setSelectedClassNames([]);
    }
  };

  const handleToggleSelectClass = (className: string) => {
    if (selectedClassNames.includes(className)) {
      setSelectedClassNames(selectedClassNames.filter(c => c !== className));
    } else {
      setSelectedClassNames([...selectedClassNames, className]);
    }
  };

  const handleSingleDeleteClass = (className: string) => {
    const clean = className.trim();
    const studentCount = classStudentCounts[clean] || classStudentCounts[className] || 0;
    let confirmMsg = `Apakah Anda yakin ingin menghapus kelas "${clean}"?`;
    if (studentCount > 0) {
      confirmMsg += `\n\nPeringatan: Terdapat ${studentCount} siswa yang saat ini terdaftar di kelas ini.`;
    }

    if (confirm(confirmMsg)) {
      const res = AttendanceStorage.deleteClass(clean);
      setClasses(res.classes);
      setSelectedClassNames(prev => prev.filter(c => c.trim().toLowerCase() !== clean.toLowerCase()));
      refreshAllData();
      showToast(`${res.message}`);
    }
  };

  const handleConfirmBulkDeleteClasses = () => {
    if (selectedClassNames.length === 0) return;

    const res = AttendanceStorage.bulkDeleteClasses(selectedClassNames, {
      deleteStudents: deleteClassWithStudents
    });

    setClasses(res.classes);
    setSelectedClassNames([]);
    setIsBulkDeleteClassModalOpen(false);
    setDeleteClassWithStudents(false);
    refreshAllData();
    showToast(`${res.message}`);
  };

  const handleSaveRenameClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClassModal || !editingClassModal.newName.trim()) return;

    const res = AttendanceStorage.updateClass(editingClassModal.oldName, editingClassModal.newName);
    if (!res.success) {
      alert(res.message);
      return;
    }

    setEditingClassModal(null);
    refreshAllData();
    showToast(`${res.message}`);
  };

  // Open modal to add or edit student
  const openAddStudentModal = () => {
    setEditingStudent(null);
    const defaultClass = classes.length > 0 ? classes[0] : 'X MIPA 1';
    setStudentForm({
      name: '',
      nisn: `00${Math.floor(10000000 + Math.random() * 90000000)}`,
      nis: '',
      class: defaultClass,
      rfidUid: `000${Math.floor(10000000 + Math.random() * 90000000)}`,
      gender: 'L',
      avatarUrl: ''
    });
    setIsStudentModalOpen(true);
  };

  const openEditStudentModal = (student: Student) => {
    setEditingStudent(student);
    setStudentForm({
      name: student.name,
      nisn: student.nisn || '',
      nis: student.nis || '',
      class: student.class,
      rfidUid: student.rfidUid,
      gender: student.gender || 'L',
      avatarUrl: student.avatarUrl || ''
    });
    setIsStudentModalOpen(true);
  };

  const executeSaveStudent = (cleanName: string, cleanClass: string, cleanNisn: string, cleanNis: string, cleanRfid: string) => {
    try {
      if (editingStudent) {
        const updated: Student = {
          ...editingStudent,
          ...studentForm,
          name: cleanName,
          class: cleanClass,
          nisn: cleanNisn,
          nis: cleanNis || undefined,
          rfidUid: cleanRfid
        };
        AttendanceStorage.updateStudent(updated);
        setStudents(prev => prev.map(s => s.id === updated.id ? updated : s));
        showToast(`Data siswa "${updated.name}" berhasil diperbarui!`);
      } else {
        const newStudent: Student = {
          id: `std-${Date.now()}`,
          name: cleanName,
          class: cleanClass,
          nisn: cleanNisn,
          nis: cleanNis || undefined,
          rfidUid: cleanRfid,
          gender: studentForm.gender || 'L',
          avatarUrl: studentForm.avatarUrl || undefined
        };
        AttendanceStorage.addStudent(newStudent);
        setStudents(prev => [newStudent, ...prev]);
        showToast(`Siswa baru "${newStudent.name}" berhasil ditambahkan!`);
      }

      setIsStudentModalOpen(false);
      setStudentNameWarningConfirm(null);
      refreshAllData();
    } catch (err: any) {
      alert(err.message || 'Gagal menyimpan data siswa!');
    }
  };

  const handleSaveStudent = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = (studentForm.name || '').trim();
    const cleanClass = (studentForm.class || '').trim();
    const cleanNisn = normalizeCode(studentForm.nisn);
    const cleanNis = normalizeCode(studentForm.nis);
    const cleanRfid = normalizeCode(studentForm.rfidUid);

    if (!cleanName || !cleanRfid) {
      alert('Nama dan RFID UID wajib diisi!');
      return;
    }

    if (studentValidation.blocked) {
      alert(studentValidation.blockingMessage || 'Data memiliki kode unik duplikat!');
      return;
    }

    // Auto-register class if new
    if (cleanClass && !classes.some(c => c.trim().toLowerCase() === cleanClass.toLowerCase())) {
      AttendanceStorage.addClass(cleanClass);
    }

    // Soft warning: jika nama terdeteksi sama dengan siswa lain tetapi NIS & NISN berbeda
    if (studentValidation.warning) {
      setStudentNameWarningConfirm({
        isOpen: true,
        message: studentValidation.warningMessage || `Nama "${cleanName}" sudah terdaftar pada siswa lain di database. Pastikan ini bukan orang yang sama.`,
        action: () => executeSaveStudent(cleanName, cleanClass, cleanNisn, cleanNis, cleanRfid)
      });
      return;
    }

    executeSaveStudent(cleanName, cleanClass, cleanNisn, cleanNis, cleanRfid);
  };

  const handleDeleteStudent = (id: string, name: string) => {
    if (confirm(`Apakah Anda yakin ingin menghapus data siswa "${name}"?`)) {
      AttendanceStorage.deleteStudent(id);
      refreshAllData();
      showToast(`Data siswa "${name}" berhasil dihapus dari database!`);
    }
  };

  // Batch CSV Import for Students
  const handleCsvImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const content = evt.target?.result as string;
      if (!content) return;

      const lines = content.split('\n');
      let count = 0;
      const currentStudents = AttendanceStorage.getStudents();
      const newStudentsList = [...currentStudents];
      const importedClasses: string[] = [];

      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const [name, nisn, className, rfidUid, gender] = line.split(',').map(s => s?.replace(/^"|"$/g, '').trim());

        if (name && rfidUid) {
          const assignedClass = className || 'X MIPA 1';
          importedClasses.push(assignedClass);
          newStudentsList.push({
            id: `std-csv-${Date.now()}-${i}`,
            name,
            nisn: nisn || `008${Math.floor(Math.random() * 1000000)}`,
            class: assignedClass,
            rfidUid,
            gender: (gender === 'P' ? 'P' : 'L')
          });
          count++;
        }
      }

      AttendanceStorage.saveStudents(newStudentsList);
      if (importedClasses.length > 0) {
        AttendanceStorage.addClasses(importedClasses);
      }
      refreshAllData();
      showToast(`Berhasil mengimpor ${count} data siswa dari file CSV secara Realtime!`);
    };
    reader.readAsText(file);
  };

  const uniqueClasses = useMemo(() => {
    return Array.from(new Set([...classes, ...students.map(s => s.class)])).filter(Boolean).sort();
  }, [classes, students]);

  // =========================================================================
  // FILTERED & SORTED STUDENTS LIST (KELOLA DATA SISWA)
  // =========================================================================
  const filteredAndSortedStudents = useMemo(() => {
    const query = studentSearch.trim().toLowerCase();

    const filtered = students.filter(s => {
      const matchesSearch = 
        !query ||
        s.name.toLowerCase().includes(query) ||
        (s.nisn && s.nisn.toLowerCase().includes(query)) ||
        s.class.toLowerCase().includes(query) ||
        s.rfidUid.toLowerCase().includes(query);

      const matchesClass = studentClassFilter === 'ALL' || s.class === studentClassFilter;
      const matchesGender = studentGenderFilter === 'ALL' || s.gender === studentGenderFilter;
      
      const hasCard = Boolean(s.rfidUid && s.rfidUid.trim() !== '');
      const matchesRfid = 
        studentRfidFilter === 'ALL' ||
        (studentRfidFilter === 'HAS_CARD' && hasCard) ||
        (studentRfidFilter === 'NO_CARD' && !hasCard);

      return matchesSearch && matchesClass && matchesGender && matchesRfid;
    });

    // Sorting logic
    return filtered.sort((a, b) => {
      switch (studentSortBy) {
        case 'name_asc':
          return a.name.localeCompare(b.name, 'id');
        case 'name_desc':
          return b.name.localeCompare(a.name, 'id');
        case 'nisn_asc':
          return (a.nisn || '').localeCompare(b.nisn || '', undefined, { numeric: true });
        case 'nisn_desc':
          return (b.nisn || '').localeCompare(a.nisn || '', undefined, { numeric: true });
        case 'class_asc':
          return a.class.localeCompare(b.class);
        case 'class_desc':
          return b.class.localeCompare(a.class);
        case 'rfid_assigned_first':
          return (b.rfidUid ? 1 : 0) - (a.rfidUid ? 1 : 0);
        case 'rfid_unassigned_first':
          return (a.rfidUid ? 1 : 0) - (b.rfidUid ? 1 : 0);
        default:
          return 0;
      }
    });
  }, [students, studentSearch, studentClassFilter, studentGenderFilter, studentRfidFilter, studentSortBy]);

  const paginatedStudents = useMemo(() => {
    const start = (studentCurrentPage - 1) * studentPageSize;
    return filteredAndSortedStudents.slice(start, start + studentPageSize);
  }, [filteredAndSortedStudents, studentCurrentPage, studentPageSize]);

  // Bulk Selection and Deletion Helpers
  const handleToggleSelectStudent = (id: string) => {
    setSelectedStudentIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAllStudents = () => {
    if (selectedStudentIds.length === filteredAndSortedStudents.length && filteredAndSortedStudents.length > 0) {
      setSelectedStudentIds([]);
    } else {
      setSelectedStudentIds(filteredAndSortedStudents.map(s => s.id));
    }
  };

  const handleBulkDeleteSelected = () => {
    if (selectedStudentIds.length === 0) return;
    if (window.confirm(`KONFIRMASI HAPUS MASSAL:\n\nApakah Anda yakin ingin menghapus ${selectedStudentIds.length} data siswa terpilih?`)) {
      const updated = AttendanceStorage.bulkDeleteStudents(selectedStudentIds);
      setStudents(updated);
      setSelectedStudentIds([]);
      showToast(`${selectedStudentIds.length} Data siswa berhasil dihapus!`);
    }
  };

  const handleClearAllStudents = () => {
    if (students.length === 0) return;
    if (window.confirm("PERINGATAN HAPUS TOTAL DATA:\n\nApakah Anda yakin ingin MENGHAPUS SEMUA DATA SISWA? Tindakan ini cocok jika terjadi kesalahan impor massal.")) {
      if (window.confirm("Ketik KONFIRMASI: Lanjutkan menghapus SELURUH data siswa di database?")) {
        AttendanceStorage.clearAllStudents();
        setStudents([]);
        setSelectedStudentIds([]);
        showToast("Seluruh data siswa telah berhasil dikosongkan!");
      }
    }
  };

  const handleResetStudentFilters = () => {
    setStudentSearch('');
    setStudentClassFilter('ALL');
    setStudentGenderFilter('ALL');
    setStudentRfidFilter('ALL');
    setStudentSortBy('name_asc');
  };

  // =========================================================================
  // DATES & LABELS CALCULATION FOR PERIOD REPORTS (PER HARI, PER MINGGU, PER BULAN)
  // =========================================================================
  const { effectiveStartDate, effectiveEndDate, periodTitleLabel, periodFilePrefix } = useMemo(() => {
    if (reportPeriodMode === 'daily') {
      const targetDate = reportDailyDate || new Date().toISOString().split('T')[0];
      const parsed = new Date(targetDate + 'T00:00:00');
      const formattedDate = parsed.toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });

      return {
        effectiveStartDate: targetDate,
        effectiveEndDate: targetDate,
        periodTitleLabel: `Laporan Harian (${formattedDate})`,
        periodFilePrefix: `Rekap_Absensi_Harian_${formatToDDMMYYYY(targetDate)}`
      };
    }

    if (reportPeriodMode === 'weekly') {
      const refDate = new Date((reportWeeklyRefDate || new Date().toISOString().split('T')[0]) + 'T00:00:00');
      const dayOfWeek = refDate.getDay(); // 0 is Sunday, 1 is Monday...
      const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      
      const monday = new Date(refDate);
      monday.setDate(refDate.getDate() + diffToMonday);

      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);

      const startStr = monday.toISOString().split('T')[0];
      const endStr = sunday.toISOString().split('T')[0];

      const startFmt = monday.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
      const endFmt = sunday.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });

      return {
        effectiveStartDate: startStr,
        effectiveEndDate: endStr,
        periodTitleLabel: `Laporan Mingguan (${startFmt} - ${endFmt})`,
        periodFilePrefix: `Rekap_Absensi_Mingguan_${startStr}_sd_${endStr}`
      };
    }

    if (reportPeriodMode === 'monthly') {
      const year = reportYear || new Date().getFullYear();
      const month = reportMonth || (new Date().getMonth() + 1);
      
      const monthStr = month < 10 ? `0${month}` : `${month}`;
      const startStr = `${year}-${monthStr}-01`;
      
      const lastDay = new Date(year, month, 0).getDate();
      const endStr = `${year}-${monthStr}-${lastDay < 10 ? `0${lastDay}` : lastDay}`;
      const monthName = MONTH_NAMES[month - 1];

      return {
        effectiveStartDate: startStr,
        effectiveEndDate: endStr,
        periodTitleLabel: `Laporan Bulanan (${monthName} ${year})`,
        periodFilePrefix: `Rekap_Absensi_Bulanan_${monthName}_${year}`
      };
    }

    // Custom range
    const startStr = reportCustomStartDate || new Date().toISOString().split('T')[0];
    const endStr = reportCustomEndDate || new Date().toISOString().split('T')[0];

    return {
      effectiveStartDate: startStr,
      effectiveEndDate: endStr,
      periodTitleLabel: `Laporan Periode (${startStr} s/d ${endStr})`,
      periodFilePrefix: `Rekap_Absensi_Periode_${startStr}_sd_${endStr}`
    };
  }, [reportPeriodMode, reportDailyDate, reportWeeklyRefDate, reportMonth, reportYear, reportCustomStartDate, reportCustomEndDate]);

  // =========================================================================
  // FILTERED & SORTED ATTENDANCE RECORDS (REKAP REPORT - MASUK & PULANG BERSANDINGAN)
  // =========================================================================
  const filteredAndSortedReports: PairedDailyAttendance[] = useMemo(() => {
    // Group & pair all student records so each student has 1 unified row per date (strictly excludes teachers)
    const paired = pairAttendanceRecords(studentAttendanceRecords, 'STUDENT', students, teachers);
    const query = reportSearchTerm.trim().toLowerCase();

    const filtered = paired.filter(rec => {
      // Pastikan HANYA log absensi siswa yang diproses
      if (!isStudentAttendance(rec as any, students)) return false;

      const recDate = rec.dateFormatted; // YYYY-MM-DD
      const inDateRange = recDate >= effectiveStartDate && recDate <= effectiveEndDate;
      
      const displayName = rec.studentName || '';
      const displayClass = rec.studentClass || '';
      const entryGate = rec.entryGate || '';
      const exitGate = rec.exitGate || '';
      const matchesSearch = 
        !query ||
        displayName.toLowerCase().includes(query) ||
        (rec.nisn && rec.nisn.toLowerCase().includes(query)) ||
        displayClass.toLowerCase().includes(query) ||
        (rec.notes && rec.notes.toLowerCase().includes(query)) ||
        entryGate.toLowerCase().includes(query) ||
        exitGate.toLowerCase().includes(query);

      const matchesClass = reportClassFilter === 'ALL' || rec.studentClass === reportClassFilter;
      const matchesGate = reportGateFilter === 'ALL' || rec.entryGate === reportGateFilter || rec.exitGate === reportGateFilter;
      
      const matchesStatus = reportStatusFilter === 'ALL' || 
        (reportStatusFilter === 'TEPAT_WAKTU' && rec.entryStatus === 'TEPAT_WAKTU') ||
        (reportStatusFilter === 'TERLAMBAT' && rec.entryStatus === 'TERLAMBAT') ||
        (reportStatusFilter === 'PULANG' && rec.exitTime !== 'Belum Pulang');

      const matchesType = reportTypeFilter === 'ALL' ||
        (reportTypeFilter === 'MASUK' && rec.entryTime !== '-') ||
        (reportTypeFilter === 'PULANG' && rec.exitTime !== 'Belum Pulang');

      return inDateRange && matchesSearch && matchesClass && matchesGate && matchesStatus && matchesType;
    });

    // Sorting
    return filtered.sort((a, b) => {
      switch (reportSortBy) {
        case 'time_desc':
          return (b.entryTimestamp || b.exitTimestamp || '').localeCompare(a.entryTimestamp || a.exitTimestamp || '');
        case 'time_asc':
          return (a.entryTimestamp || a.exitTimestamp || '').localeCompare(b.entryTimestamp || b.exitTimestamp || '');
        case 'name_asc':
          return (a.studentName || '').localeCompare(b.studentName || '', 'id');
        case 'name_desc':
          return (b.studentName || '').localeCompare(a.studentName || '', 'id');
        case 'nisn_asc':
          return (a.nisn || '').localeCompare(b.nisn || '', undefined, { numeric: true });
        case 'nisn_desc':
          return (b.nisn || '').localeCompare(a.nisn || '', undefined, { numeric: true });
        case 'class_asc':
          return (a.studentClass || '').localeCompare(b.studentClass || '');
        case 'late_desc':
          return (b.lateMinutes || 0) - (a.lateMinutes || 0);
        default:
          return 0;
      }
    });
  }, [studentAttendanceRecords, students, teachers, effectiveStartDate, effectiveEndDate, reportSearchTerm, reportClassFilter, reportGateFilter, reportStatusFilter, reportTypeFilter, reportSortBy]);

  // Report statistics summary for current filtered view
  const reportStats = useMemo(() => {
    const total = filteredAndSortedReports.length;
    const onTime = filteredAndSortedReports.filter(r => r.entryStatus === 'TEPAT_WAKTU').length;
    const late = filteredAndSortedReports.filter(r => r.entryStatus === 'TERLAMBAT').length;
    const checkouts = filteredAndSortedReports.filter(r => r.exitTime !== 'Belum Pulang').length;
    return { total, onTime, late, checkouts };
  }, [filteredAndSortedReports]);

  // Periodic Student Summary (Agregasi per Siswa untuk Mingguan, Bulanan & Custom)
  const periodicStudentSummaries: PeriodicStudentSummary[] = useMemo(() => {
    const uniqueDates = new Set<string>();
    filteredAndSortedReports.forEach(rec => {
      if (rec.dateFormatted) uniqueDates.add(rec.dateFormatted);
    });
    const totalEffectiveDays = Math.max(1, uniqueDates.size);

    const studentMap = new Map<string, {
      studentId: string;
      nisn: string;
      name: string;
      className: string;
      logs: PairedDailyAttendance[];
    }>();

    filteredAndSortedReports.forEach(rec => {
      const key = rec.studentId || (rec.nisn ? `nisn-${rec.nisn}` : `name-${rec.studentName}-${rec.studentClass}`);
      if (!studentMap.has(key)) {
        studentMap.set(key, {
          studentId: rec.studentId || key,
          nisn: rec.nisn || '',
          name: rec.studentName || '(Tanpa Nama)',
          className: rec.studentClass || '-',
          logs: []
        });
      }
      studentMap.get(key)!.logs.push(rec);
    });

    const summaries: PeriodicStudentSummary[] = Array.from(studentMap.values()).map(item => {
      const sortedLogs = [...item.logs].sort((a, b) => b.dateFormatted.localeCompare(a.dateFormatted));
      const attendedDates = new Set<string>();
      const entryTimes: string[] = [];
      const exitTimes: string[] = [];
      sortedLogs.forEach(l => {
        if (l.dateFormatted && (l.entryTime !== '-' || l.exitTime !== 'Belum Pulang')) {
          attendedDates.add(l.dateFormatted);
        }
        if (l.entryTime && l.entryTime !== '-' && !l.entryTime.toLowerCase().includes('belum')) {
          entryTimes.push(l.entryTime);
        }
        if (l.exitTime && l.exitTime !== '-' && !l.exitTime.toLowerCase().includes('belum')) {
          exitTimes.push(l.exitTime);
        }
      });
      const totalPresent = attendedDates.size;
      const daysAbsent = Math.max(0, totalEffectiveDays - totalPresent);
      const averageEntryTime = calculateAverageTime(entryTimes);
      const averageExitTime = calculateAverageTime(exitTimes);
      const onTimeCount = sortedLogs.filter(l => l.entryStatus === 'TEPAT_WAKTU').length;
      const lateCount = sortedLogs.filter(l => l.entryStatus === 'TERLAMBAT').length;
      const totalLateMinutes = sortedLogs.reduce((acc, l) => acc + (l.lateMinutes || 0), 0);
      const punctualityRate = totalPresent > 0 ? Math.round((onTimeCount / totalPresent) * 100) : 0;

      let disciplineGrade: 'Sangat Baik' | 'Baik' | 'Cukup' | 'Perlu Pembinaan' = 'Sangat Baik';
      if (lateCount >= 5) {
        disciplineGrade = 'Perlu Pembinaan';
      } else if (lateCount >= 3) {
        disciplineGrade = 'Cukup';
      } else if (lateCount >= 1) {
        disciplineGrade = 'Baik';
      } else {
        disciplineGrade = 'Sangat Baik';
      }

      return {
        studentId: item.studentId,
        nisn: item.nisn,
        name: item.name,
        className: item.className,
        totalPresent,
        daysAbsent,
        totalEffectiveDays,
        averageEntryTime,
        averageExitTime,
        onTimeCount,
        lateCount,
        totalLateMinutes,
        punctualityRate,
        disciplineGrade,
        dailyLogs: sortedLogs
      };
    });

    return summaries.sort((a, b) => {
      switch (reportSortBy) {
        case 'name_asc':
          return a.name.localeCompare(b.name, 'id');
        case 'name_desc':
          return b.name.localeCompare(a.name, 'id');
        case 'nisn_asc':
          return (a.nisn || '').localeCompare(b.nisn || '', undefined, { numeric: true });
        case 'nisn_desc':
          return (b.nisn || '').localeCompare(a.nisn || '', undefined, { numeric: true });
        case 'late_desc':
          return b.totalLateMinutes !== a.totalLateMinutes ? b.totalLateMinutes - a.totalLateMinutes : b.lateCount - a.lateCount;
        case 'class_asc':
          return a.className.localeCompare(b.className);
        default:
          return b.totalPresent !== a.totalPresent ? b.totalPresent - a.totalPresent : a.name.localeCompare(b.name, 'id');
      }
    });
  }, [filteredAndSortedReports, reportSortBy]);

  const paginatedReports = useMemo(() => {
    const start = (reportCurrentPage - 1) * reportPageSize;
    return filteredAndSortedReports.slice(start, start + reportPageSize);
  }, [filteredAndSortedReports, reportCurrentPage, reportPageSize]);

  const paginatedSummaries = useMemo(() => {
    const start = (reportCurrentPage - 1) * reportPageSize;
    return periodicStudentSummaries.slice(start, start + reportPageSize);
  }, [periodicStudentSummaries, reportCurrentPage, reportPageSize]);

  // Today's Chronological Arrival Ranking (Leaderboard - Exclusively Students)
  const arrivalRankingToday = useMemo(() => {
    return AttendanceStorage.getArrivalRankingToday('STUDENT');
  }, [studentAttendanceRecords]);

  // Export handlers (using paired side-by-side format or period student summaries)
  const handleExportExcel = () => {
    if (filteredAndSortedReports.length === 0) {
      showToast('Tidak ada data absensi untuk diekspor');
      return;
    }
    const isPeriod = reportPeriodMode !== 'daily';
    const filterMeta: ExportFilterMeta = {
      schoolName: schedule.schoolName,
      className: reportClassFilter,
      periodLabel: periodTitleLabel,
      startDate: effectiveStartDate,
      endDate: effectiveEndDate,
      statusFilter: reportStatusFilter,
      gateFilter: reportGateFilter,
      typeFilter: reportTypeFilter,
      searchTerm: reportSearchTerm,
      totalRecords: filteredAndSortedReports.length,
      onTimeCount: filteredAndSortedReports.filter(r => r.entryStatus === 'TEPAT_WAKTU').length,
      lateCount: filteredAndSortedReports.filter(r => r.entryStatus === 'TERLAMBAT').length,
      isPeriodMode: isPeriod,
      customStudents: students
    };
    exportAttendanceToExcel(filteredAndSortedReports, periodFilePrefix, periodTitleLabel, filterMeta);
    showToast(`Berhasil mengunduh Excel: ${periodTitleLabel} (${reportClassFilter === 'ALL' ? 'Semua Kelas' : reportClassFilter})`);
  };

  const handleExportCSV = () => {
    if (filteredAndSortedReports.length === 0) {
      showToast('Tidak ada data absensi untuk diekspor');
      return;
    }
    const isPeriod = reportPeriodMode !== 'daily';
    const filterMeta: ExportFilterMeta = {
      schoolName: schedule.schoolName,
      className: reportClassFilter,
      periodLabel: periodTitleLabel,
      startDate: effectiveStartDate,
      endDate: effectiveEndDate,
      statusFilter: reportStatusFilter,
      gateFilter: reportGateFilter,
      typeFilter: reportTypeFilter,
      searchTerm: reportSearchTerm,
      totalRecords: filteredAndSortedReports.length,
      onTimeCount: filteredAndSortedReports.filter(r => r.entryStatus === 'TEPAT_WAKTU').length,
      lateCount: filteredAndSortedReports.filter(r => r.entryStatus === 'TERLAMBAT').length,
      isPeriodMode: isPeriod,
      customStudents: students
    };
    exportAttendanceToCSV(filteredAndSortedReports, periodFilePrefix, filterMeta);
    showToast(`Berhasil mengunduh CSV (Kolom Excel Terpisah): ${periodTitleLabel}`);
  };

  const handlePrintReport = () => {
    if (filteredAndSortedReports.length === 0) {
      showToast('Tidak ada data absensi untuk dicetak');
      return;
    }
    const isPeriod = reportPeriodMode !== 'daily';
    const filterMeta: ExportFilterMeta = {
      schoolName: schedule.schoolName,
      className: reportClassFilter,
      periodLabel: periodTitleLabel,
      startDate: effectiveStartDate,
      endDate: effectiveEndDate,
      statusFilter: reportStatusFilter,
      gateFilter: reportGateFilter,
      typeFilter: reportTypeFilter,
      searchTerm: reportSearchTerm,
      totalRecords: filteredAndSortedReports.length,
      onTimeCount: filteredAndSortedReports.filter(r => r.entryStatus === 'TEPAT_WAKTU').length,
      lateCount: filteredAndSortedReports.filter(r => r.entryStatus === 'TERLAMBAT').length,
      isPeriodMode: isPeriod,
      customStudents: students
    };
    printAttendanceReport(
      filteredAndSortedReports,
      schedule.schoolName,
      `Rekap Absensi Siswa - ${periodTitleLabel}`,
      `Rentang Tanggal: ${formatToDDMMYYYY(effectiveStartDate)} s/d ${formatToDDMMYYYY(effectiveEndDate)} | Filter: ${reportClassFilter === 'ALL' ? 'Semua Kelas' : reportClassFilter}`,
      filterMeta
    );
  };

  const handleResetTodayAttendance = async () => {
    const today = AttendanceStorage.getTodayDate();
    const res = await AttendanceStorage.resetTodayAttendance();
    setIsResetTodayModalOpen(false);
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

  const handleCleanOrphanRecords = () => {
    if (confirm('Bersihkan semua baris absensi yang tidak bertuan / data kosong? Riwayat absensi siswa yang valid tetap aman.')) {
      const res = AttendanceStorage.cleanOrphanAttendanceRecords();
      refreshAllData();
      showToast(`${res.message}`);
    }
  };

  const handleAutoHealRecords = () => {
    const res = AttendanceStorage.autoHealAttendanceRecords();
    refreshAllData();
    if (res.healedCount > 0) {
      showToast(`Berhasil mencocokkan & melengkapi ${res.healedCount} data absensi yang sempat kosong!`);
    } else {
      showToast('Semua data absensi sudah lengkap dan sesuai data siswa/guru!');
    }
  };

  const handleDeletePairedRecord = async (rec: PairedDailyAttendance) => {
    const nameLabel = rec.studentName || `Kartu ${rec.rfidUid}`;
    if (confirm(`Apakah Anda yakin ingin menghapus log absensi tanggal ${formatToDDMMYYYY(rec.dateFormatted)} untuk "${nameLabel}"?`)) {
      if (rec.recordIds && rec.recordIds.length > 0) {
        const res = await AttendanceStorage.deleteAttendanceRecordByIds(rec.recordIds);
        refreshAllData();
        showToast(`${res.message}`);
      } else {
        const all = AttendanceStorage.getAttendanceRecords();
        const toDelete = all.filter(r => r.dateFormatted === rec.dateFormatted && ((rec.rfidUid && r.rfidUid === rec.rfidUid) || (rec.studentId && r.studentId === rec.studentId)));
        if (toDelete.length > 0) {
          const res = await AttendanceStorage.deleteAttendanceRecordByIds(toDelete.map(r => r.id));
          refreshAllData();
          showToast(`${res.message}`);
        }
      }
    }
  };

  // RFID Simulator & Debugging Handlers

  const handleExecuteSimulatedTap = () => {
    let targetUid = simulatorManualUid.trim().toUpperCase();
    if (simulatorSelectedStudentId) {
      const std = students.find(s => s.id === simulatorSelectedStudentId);
      if (std && std.rfidUid) {
        targetUid = std.rfidUid.trim().toUpperCase();
      }
    }

    if (!targetUid) {
      showToast('Pilih siswa atau masukkan nomor UID kartu RFID terlebih dahulu!');
      return;
    }

    // Process real RFID tap logic through storage engine
    const result = AttendanceStorage.processRfidTap(targetUid, simulatorGate);
    
    // Set for visual modal presentation
    setSimulatedResultModal({
      ...result,
      scanTime: `${new Date().toLocaleTimeString('id-ID')} WIB`,
      gateName: simulatorGate === 'pintu_depan' ? 'Pintu Depan' : 'Pintu Belakang'
    });

    // Add to debugging log list
    setSimulatorLogs(prev => [
      {
        id: `sim-log-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString('id-ID'),
        uid: targetUid,
        name: result.student?.name || result.teacher?.name || 'UID Kartu Belum Terdaftar',
        role: result.userType === 'TEACHER' ? 'Guru' : result.student ? 'Siswa' : 'Anonim',
        gate: simulatorGate === 'pintu_depan' ? 'Pintu Depan' : 'Pintu Belakang',
        status: result.status || (result.success ? 'BERHASIL' : 'DITOLAK'),
        success: result.success,
        reason: result.reason || result.message
      },
      ...prev.slice(0, 14)
    ]);

    // Refresh live records & stats
    refreshAllData();
  };

  const currentTabMeta = useMemo(() => {
    const found = SIDEBAR_MENU_ITEMS.find(i => i.id === activeTab);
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

  return (
    <div className={`h-screen w-full max-w-full flex relative overflow-hidden transition-colors ${
      theme === 'light' ? 'theme-light bg-slate-100 text-slate-900' : 'theme-dark dark bg-[#0B1120] text-slate-100'
    }`}>
      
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
        onOpenAcademicRollover={() => setIsAcademicRolloverModalOpen(true)}
        onLogout={onLogout}
      />

      {/* ========================================================================= */}
      {/* MAIN VIEWPORT CONTAINER                                                  */}
      {/* ========================================================================= */}
      <div className={`flex-1 min-w-0 flex flex-col h-screen overflow-y-auto ${theme === 'light' ? 'bg-slate-100' : 'bg-[#0B1120]'}`}>
        
        {/* TOP HEADER BAR (STANDARDIZED: HAMBURGER, BOLD TITLE, BREADCRUMB, STATUS PILL) */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0">
          {/* Left: Hamburger & Large Bold Page Title with Inline Status Pill */}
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
                  TA 2026/2027
                </span>
              </div>
            </div>
          </div>

          {/* Right: Clean minimal action buttons */}
          <div className="flex items-center gap-3 shrink-0">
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

            {/* Cloud Sync Status chip */}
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

        {/* Content Body */}
        <div key={activeTab} className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto w-full flex-1 animate-view-fade">
          {!hasPermission(currentUser, TAB_PERMISSION_MAP[activeTab]) ? (
            <div className="ui-card p-8 sm:p-12 flex flex-col items-center justify-center text-center shadow-lg my-8 border-rose-500/30">
              <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500 mb-4">
                <ShieldAlert className="w-8 h-8" />
              </div>
              <span className="px-2.5 py-1 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-[11px] font-mono font-bold rounded uppercase tracking-wider mb-2">
                Akses Ditolak (403 Forbidden)
              </span>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
                Hak Akses Modul Dibatasi
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mb-6 leading-relaxed">
                Akun Anda (<strong className="text-slate-700 dark:text-slate-200">@{currentUser?.username || 'user'}</strong>) tidak memiliki izin untuk membuka modul <strong className="text-blue-600 dark:text-blue-400">{currentTabMeta.title}</strong>. Silakan hubungi Administrator untuk meminta hak akses fitur ini.
              </p>
              <button
                type="button"
                onClick={() => {
                  const permittedItem = SIDEBAR_MENU_ITEMS.find(item => 
                    !item.requiredPermission || hasPermission(currentUser, item.requiredPermission)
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
            <>
          {/* Header Admin Banner (Shown on Overview - Clean on canvas) */}
          {activeTab === 'overview' && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Panel Super Admin</h2>
                    <span className="px-2 py-0.5 bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20 rounded-md text-[10px] font-mono font-bold">
                      KONTROL UTAMA
                    </span>
                  </div>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                    Pengelolaan Data Siswa & NISN, Pengaturan Waktu & Jadwal, serta Rekap Data Absensi Sekolah.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="px-3 py-1.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-mono font-medium">
                  TA 2026/2027
                </span>
              </div>
            </div>
          )}


      {/* ========================================================================= */}
      {/* TAB 1: OVERVIEW & STATS */}
      {/* ========================================================================= */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            
            <div className="ui-card p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total Siswa</span>
                <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <Users className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums mt-1 text-slate-900 dark:text-white">{students.length}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Siswa terdaftar ({classes.length} Kelas)</p>
            </div>

            <div className="ui-card p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Guru & PTK</span>
                <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <UserCheck className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums mt-1 text-slate-900 dark:text-white">{teachers.length}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Tenaga pendidik & kependidikan</p>
            </div>

            <div className="ui-card p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Jam Masuk</span>
                <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums mt-1 text-emerald-600 dark:text-emerald-400">{schedule.entryStartTime} - {schedule.entryDeadlineTime}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Batas telat: {schedule.entryDeadlineTime} WIB</p>
            </div>

            <div className="ui-card p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Cooldown Tap</span>
                <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums mt-1 text-slate-900 dark:text-white">
                {schedule.cooldownSeconds ?? schedule.antiSpamCooldownSeconds ?? 60} dtk
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Pencegahan double absensi ({schedule.cooldownSeconds ?? schedule.antiSpamCooldownSeconds ?? 60} detik)</p>
            </div>

          </div>

          {/* 7-DAY ATTENDANCE TREND STACKED BAR CHART */}
          <WeeklyAttendanceBarChart records={studentAttendanceRecords} students={students} theme={theme} />

          {/* Quick Actions Card */}
          <div className="ui-card p-5 space-y-4">
            <h3 className="text-sm font-bold tracking-tight uppercase text-slate-900 dark:text-white">Akses Cepat Pengelolaan</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
              <button
                onClick={() => setActiveTab('students')}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40 text-left transition-all hover:border-blue-500/50 hover:bg-blue-50/30 dark:hover:bg-slate-800/80 cursor-pointer group"
              >
                <Users className="w-5 h-5 text-blue-600 dark:text-blue-400 mb-2 transition-transform group-hover:scale-110" />
                <p className="font-bold text-xs text-slate-900 dark:text-white">Data Siswa & NISN</p>
                <p className="text-[11px] mt-0.5 text-slate-500 dark:text-slate-400">Filter, tambah, & impor siswa</p>
              </button>

              <button
                onClick={() => setActiveTab('teachers')}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40 text-left transition-all hover:border-emerald-500/50 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 cursor-pointer group"
              >
                <UserCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mb-2 transition-transform group-hover:scale-110" />
                <p className="font-bold text-xs text-slate-900 dark:text-white">Data Guru & PTK</p>
                <p className="text-[11px] mt-0.5 text-slate-500 dark:text-slate-400">NIP, Jabatan, & kartu RFID</p>
              </button>

              <button
                onClick={() => setActiveTab('users')}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40 text-left transition-all hover:border-purple-500/50 hover:bg-purple-50/30 dark:hover:bg-slate-800/80 cursor-pointer group"
              >
                <KeyRound className="w-5 h-5 text-purple-600 dark:text-purple-400 mb-2 transition-transform group-hover:scale-110" />
                <p className="font-bold text-xs text-slate-900 dark:text-white">Kelola Akun Login</p>
                <p className="text-[11px] mt-0.5 text-slate-500 dark:text-slate-400">CRUD akun Admin & Guru Piket</p>
              </button>

              <button
                onClick={() => setActiveTab('reports')}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40 text-left transition-all hover:border-emerald-500/50 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 cursor-pointer group"
              >
                <FileSpreadsheet className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mb-2 transition-transform group-hover:scale-110" />
                <p className="font-bold text-xs text-slate-900 dark:text-white">Rekap Siswa</p>
                <p className="text-[11px] mt-0.5 text-slate-500 dark:text-slate-400">Laporan Harian, Mingguan, Bulanan</p>
              </button>

              <button
                onClick={() => setActiveTab('teacher_reports')}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40 text-left transition-all hover:border-blue-500/50 hover:bg-blue-50/30 dark:hover:bg-slate-800/80 cursor-pointer group"
              >
                <FileSpreadsheet className="w-5 h-5 text-blue-600 dark:text-blue-400 mb-2 transition-transform group-hover:scale-110" />
                <p className="font-bold text-xs text-slate-900 dark:text-white">Rekap Guru & PTK</p>
                <p className="text-[11px] mt-0.5 text-slate-500 dark:text-slate-400">Tap masuk & pulang Excel/CSV</p>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: KELOLA DATA SISWA (WITH ADVANCED SORT & FILTER) */}
      {/* ========================================================================= */}
      {activeTab === 'students' && (
        <div className="space-y-5">

          {/* Action Top Bar / Page Header */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200/60 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Kelola Data Siswa & RFID
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                  Total <strong className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">{students.length}</strong> siswa terdaftar. Menampilkan <strong className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">{filteredAndSortedStudents.length}</strong> siswa sesuai filter.
                </p>
              </div>
            </div>

            {/* Action Buttons: Clean, Grouped & Standardized */}
            <div className="flex flex-wrap items-center gap-2">
              {selectedStudentIds.length > 0 && hasPermission(currentUser, 'manage_students') && (
                <button
                  type="button"
                  onClick={handleBulkDeleteSelected}
                  className="h-10 px-3.5 bg-rose-600 hover:bg-rose-700 text-white font-medium text-sm rounded-lg shadow-sm transition-colors cursor-pointer flex items-center gap-1.5"
                  title="Hapus massal siswa yang dicentang"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Hapus ({selectedStudentIds.length})</span>
                </button>
              )}

              {/* 1. Primary Highlighted CTA: Siswa Baru */}
              <button
                type="button"
                onClick={openAddStudentModal}
                className="h-10 px-4 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm rounded-lg shadow-sm transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Siswa Baru</span>
              </button>

              {/* 2. Secondary CTA: Impor Massal */}
              <button
                type="button"
                onClick={() => setIsBulkImportOpen(true)}
                className="h-10 px-3.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/60 font-medium text-sm rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
                title="Impor Massal Data Siswa & Kartu RFID dari CSV/Excel"
              >
                <Database className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                <span>Impor Massal</span>
              </button>

              {/* 3. Dropdown Menu: Berkas & Ekspor */}
              <div className="relative student-toolbar-dropdown">
                <button
                  type="button"
                  onClick={() => setStudentActionDropdown(prev => prev === 'export' ? null : 'export')}
                  className={`h-10 px-3.5 rounded-lg text-sm font-medium border transition-colors cursor-pointer flex items-center gap-1.5 ${
                    studentActionDropdown === 'export'
                      ? 'bg-slate-100 dark:bg-slate-700 text-slate-900 dark:text-white border-slate-400 dark:border-slate-500'
                      : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/60 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 shadow-sm'
                  }`}
                  title="Unduh template import atau ekspor data siswa"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Berkas & Ekspor</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {studentActionDropdown === 'export' && (
                  <div className="absolute right-0 mt-1.5 w-56 ui-card bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-1.5 z-30 space-y-1">
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Unduh Template Impor
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        downloadStudentExcelTemplate();
                        showToast('Template Excel (.xlsx) berhasil diunduh.');
                        setStudentActionDropdown(null);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>Template Excel (.xlsx)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        downloadStudentCsvTemplate();
                        showToast('Template CSV Data Siswa berhasil diunduh.');
                        setStudentActionDropdown(null);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-amber-500 shrink-0" />
                      <span>Template CSV</span>
                    </button>

                    <div className="border-t border-slate-100 dark:border-slate-800 my-1" />

                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Ekspor Data Siswa
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (students.length === 0) {
                          showToast('Belum ada data siswa untuk diekspor');
                          return;
                        }
                        exportStudentsToExcel(students, schedule.schoolName || 'Sistem Presensi Sekolah');
                        showToast(`Berhasil mengekspor ${students.length} data siswa ke Excel.`);
                        setStudentActionDropdown(null);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>Ekspor ke Excel (.xlsx)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (students.length === 0) {
                          showToast('Belum ada data siswa untuk diekspor');
                          return;
                        }
                        exportStudentsToCSV(students);
                        showToast(`Berhasil mengekspor ${students.length} data siswa ke CSV.`);
                        setStudentActionDropdown(null);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>Ekspor ke CSV</span>
                    </button>
                  </div>
                )}
              </div>

              {/* 4. Dropdown Menu: Alat & Panduan MIFARE */}
              <div className="relative student-toolbar-dropdown">
                <button
                  type="button"
                  onClick={() => setStudentActionDropdown(prev => prev === 'mifare' ? null : 'mifare')}
                  className={`h-10 px-3.5 rounded-lg text-sm font-medium border transition-colors cursor-pointer flex items-center gap-1.5 ${
                    studentActionDropdown === 'mifare'
                      ? 'bg-slate-100 dark:bg-slate-700 text-slate-900 dark:text-white border-slate-400 dark:border-slate-500'
                      : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/60 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 shadow-sm'
                  }`}
                  title="Alat scan kartu dan panduan MIFARE"
                >
                  <Scan className="w-4 h-4 text-amber-500" />
                  <span>Alat MIFARE</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {studentActionDropdown === 'mifare' && (
                  <div className="absolute right-0 mt-1.5 w-60 ui-card bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-1.5 z-30 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsMifareScannerOpen(true);
                        setStudentActionDropdown(null);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <Scan className="w-4 h-4 text-amber-500 shrink-0" />
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">Mode Pengenalan MIFARE</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Live scanner kartu fisik 13.56 MHz</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMifareGuideOpen(true);
                        setStudentActionDropdown(null);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <HelpCircle className="w-4 h-4 text-slate-400 shrink-0" />
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">Panduan Kartu MIFARE</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Petunjuk linking kartu ke data siswa</div>
                      </div>
                    </button>
                  </div>
                )}
              </div>

              {/* 5. Overflow Menu: Opsi Tambahan (•••) */}
              <div className="relative student-toolbar-dropdown">
                <button
                  type="button"
                  onClick={() => setStudentActionDropdown(prev => prev === 'more' ? null : 'more')}
                  className={`h-10 w-10 rounded-lg border transition-colors cursor-pointer flex items-center justify-center ${
                    studentActionDropdown === 'more'
                      ? 'bg-slate-100 dark:bg-slate-700 text-slate-900 dark:text-white border-slate-400 dark:border-slate-500'
                      : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/60 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 shadow-sm'
                  }`}
                  title="Opsi data tambahan"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>

                {studentActionDropdown === 'more' && (
                  <div className="absolute right-0 mt-1.5 w-52 ui-card bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-1.5 z-30 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setStudentActionDropdown(null);
                        handleClearAllStudents();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-left text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                      title="Reset seluruh data siswa"
                    >
                      <Trash2 className="w-4 h-4 text-rose-500 shrink-0" />
                      <div>
                        <div className="font-semibold text-rose-600 dark:text-rose-400">Reset Total Siswa</div>
                        <div className="text-[10px] text-rose-500/80">Hapus seluruh data siswa terdaftar</div>
                      </div>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* FILTER & SORT BAR FOR STUDENTS */}
          <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-4 sm:p-5 space-y-4 shadow-sm dark:shadow-none">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <Filter className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Filter & Urutkan Data Siswa</span>
              </div>

              {(studentSearch || studentClassFilter !== 'ALL' || studentGenderFilter !== 'ALL' || studentRfidFilter !== 'ALL' || studentSortBy !== 'name_asc') && (
                <button
                  onClick={handleResetStudentFilters}
                  className="flex items-center gap-1 text-[11px] text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 font-semibold transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Filter</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
              {/* Search Bar */}
              <div className="md:col-span-2 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Cari nama, NISN, kelas, atau RFID UID..."
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  className="ui-input w-full pl-10 pr-4 text-xs font-medium"
                />
              </div>

              {/* Filter Kelas */}
              <div>
                <select
                  value={studentClassFilter}
                  onChange={(e) => setStudentClassFilter(e.target.value)}
                  className="ui-input w-full text-xs font-medium"
                >
                  <option value="ALL">Semua Kelas</option>
                  {uniqueClasses.map(cls => (
                    <option key={cls} value={cls}>{cls}</option>
                  ))}
                </select>
              </div>

              {/* Filter Gender */}
              <div>
                <select
                  value={studentGenderFilter}
                  onChange={(e) => setStudentGenderFilter(e.target.value)}
                  className="ui-input w-full text-xs font-medium"
                >
                  <option value="ALL">Semua Gender</option>
                  <option value="L">Laki-Laki (L)</option>
                  <option value="P">Perempuan (P)</option>
                </select>
              </div>

              {/* Filter Status RFID */}
              <div>
                <select
                  value={studentRfidFilter}
                  onChange={(e) => setStudentRfidFilter(e.target.value)}
                  className="ui-input w-full text-xs font-medium"
                >
                  <option value="ALL">Semua Status RFID</option>
                  <option value="HAS_CARD">Sudah Ada Kartu RFID</option>
                  <option value="NO_CARD">Belum Ada Kartu RFID</option>
                </select>
              </div>
            </div>

            {/* SORTING SELECTOR */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <ArrowUpDown className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span className="font-semibold text-slate-700 dark:text-slate-300">Urutkan Siswa:</span>
                <select
                  value={studentSortBy}
                  onChange={(e) => setStudentSortBy(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-blue-600 dark:text-blue-400 font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500 font-mono"
                >
                  <option value="name_asc">Nama Siswa (A - Z)</option>
                  <option value="name_desc">Nama Siswa (Z - A)</option>
                  <option value="nisn_asc">NISN (Terkecil - Terbesar)</option>
                  <option value="nisn_desc">NISN (Terbesar - Terkecil)</option>
                  <option value="class_asc">Kelas (A - Z)</option>
                  <option value="rfid_assigned_first">Status RFID (Sudah Pasang Dulu)</option>
                  <option value="rfid_unassigned_first">Status RFID (Belum Pasang Dulu)</option>
                </select>
              </div>

              <span className="text-xs text-slate-500 dark:text-slate-400">
                Ditemukan <strong className="text-slate-800 dark:text-slate-200 font-mono">{filteredAndSortedStudents.length}</strong> dari total <span className="font-mono">{students.length}</span> siswa
              </span>
            </div>

          </div>

          {/* Students Table */}
          <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl overflow-hidden shadow-sm dark:shadow-none">
            <div className="w-full overflow-x-auto overscroll-x-contain">
              <table className="w-full min-w-[640px] text-left text-xs text-slate-600 dark:text-slate-300">
                <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={filteredAndSortedStudents.length > 0 && selectedStudentIds.length === filteredAndSortedStudents.length}
                        onChange={handleToggleSelectAllStudents}
                        className="ui-checkbox"
                        title="Pilih semua siswa di tabel"
                      />
                    </th>
                    <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center text-[11px] font-semibold uppercase tracking-wider">No</th>
                    <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-[11px] font-semibold uppercase tracking-wider">Nama Siswa</th>
                    <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-[11px] font-semibold uppercase tracking-wider">NIS</th>
                    <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-[11px] font-semibold uppercase tracking-wider">NISN</th>
                    <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-[11px] font-semibold uppercase tracking-wider">Kelas</th>
                    <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-[11px] font-semibold uppercase tracking-wider">UID Kartu RFID</th>
                    <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center text-[11px] font-semibold uppercase tracking-wider">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {filteredAndSortedStudents.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400 dark:text-slate-500 text-sm">
                        Tidak ada data siswa yang cocok dengan filter atau pencarian Anda.
                      </td>
                    </tr>
                  ) : (
                    paginatedStudents.map((std, idx) => {
                      const rowIdx = (studentCurrentPage - 1) * studentPageSize + idx + 1;
                      return (
                        <tr 
                          key={std.id} 
                          className={`transition-colors ${
                            selectedStudentIds.includes(std.id) 
                              ? 'bg-rose-50/60 dark:bg-rose-950/20 border-l-2 border-rose-500' 
                              : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center">
                            <input
                              type="checkbox"
                              checked={selectedStudentIds.includes(std.id)}
                              onChange={() => handleToggleSelectStudent(std.id)}
                              className="ui-checkbox"
                            />
                          </td>

                          <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center font-mono text-slate-400 text-xs tabular-nums">
                            {rowIdx}
                          </td>
                          
                          <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
                            <div className="flex items-center gap-3">
                              <UserAvatar
                                name={std.name}
                                avatarUrl={std.avatarUrl}
                                gender={std.gender}
                                role="SISWA"
                                size="sm"
                                shape="passport"
                              />
                              <div>
                                <p className="font-semibold text-slate-900 dark:text-white text-sm">{std.name}</p>
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {std.gender === 'P' ? 'Perempuan (P)' : 'Laki-laki (L)'}
                                </span>
                              </div>
                            </div>
                          </td>

                          <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
                            <span className="inline-flex items-center whitespace-nowrap shrink-0 font-mono text-xs px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                              {std.nis || '-'}
                            </span>
                          </td>

                          <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
                            <span className="inline-flex items-center whitespace-nowrap shrink-0 font-mono text-xs px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                              {std.nisn || '-'}
                            </span>
                          </td>

                          <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-semibold text-slate-700 dark:text-slate-200">
                            <span className="inline-flex items-center whitespace-nowrap shrink-0 px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 font-medium">
                              {std.class}
                            </span>
                          </td>

                          <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
                            {std.rfidUid ? (
                              <span className="inline-flex items-center whitespace-nowrap shrink-0 gap-1.5 px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-md font-mono text-xs font-medium">
                                <CreditCard className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                                {std.rfidUid}
                              </span>
                            ) : (
                              <span className="inline-flex items-center whitespace-nowrap shrink-0 gap-1 px-2.5 py-1 bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30 rounded-md text-xs font-medium">
                                Belum Terpasang
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={() => onOpenCardPairing(std)}
                                className="h-8 px-2.5 rounded-lg text-xs font-medium bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 hover:bg-blue-100 dark:hover:bg-blue-500/25 transition-colors cursor-pointer"
                                title="Hubungkan Kartu RFID Baru untuk Siswa Ini"
                              >
                                Hubungkan Kartu
                              </button>
                              
                              <button
                                onClick={() => openEditStudentModal(std)}
                                className="w-8 h-8 rounded-lg inline-flex items-center justify-center bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer shadow-xs"
                                title="Edit Data Siswa & NISN"
                              >
                                <Edit3 className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                              </button>

                              {hasPermission(currentUser, 'manage_students') && (
                                <button
                                  onClick={() => handleDeleteStudent(std.id, std.name)}
                                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 transition-colors cursor-pointer"
                                  title="Hapus Siswa"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>

                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              currentPage={studentCurrentPage}
              totalItems={filteredAndSortedStudents.length}
              pageSize={studentPageSize}
              onPageChange={setStudentCurrentPage}
              onPageSizeChange={setStudentPageSize}
              itemName="siswa"
            />
          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB: KELOLA DATA GURU & TENAGA KEPENDIDIKAN (PTK) */}
      {/* ========================================================================= */}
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

      {/* ========================================================================= */}
      {/* TAB: KELOLA MASTER DATA KELAS (TAMBAH & HAPUS BULK KELAS) */}
      {/* ========================================================================= */}
      {activeTab === 'classes' && (
        <div className="space-y-5">

          {/* Header & Quick Action Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200/60 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                    Kelola Master Data Kelas
                  </h2>
                  <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 text-xs font-mono font-semibold">
                    {classes.length} KELAS
                  </span>
                </div>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                  Tambah kelas baru (satuan / massal), ubah nama kelas, dan kelola rombongan belajar sekolah.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedClassNames.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsBulkDeleteClassModalOpen(true)}
                  className="h-10 px-3.5 bg-rose-600 hover:bg-rose-700 text-white font-medium text-sm rounded-lg shadow-sm transition-colors cursor-pointer flex items-center gap-2"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Hapus ({selectedClassNames.length}) Kelas Terpilih</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setAddClassMode('batch');
                  setIsAddClassModalOpen(true);
                }}
                className="h-10 px-3.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/60 font-medium text-sm rounded-lg transition-colors cursor-pointer flex items-center gap-2 shadow-sm"
                title="Tambah Banyak Kelas Sekaligus"
              >
                <Layers className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                <span>Tambah Massal</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAddClassMode('single');
                  setIsAddClassModalOpen(true);
                }}
                className="h-10 px-4 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm rounded-lg shadow-sm transition-colors cursor-pointer flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah 1 Kelas</span>
              </button>
            </div>
          </div>

          {/* Class Summary Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-5 shadow-sm dark:shadow-none flex items-start justify-between">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total Kelas Terdaftar</span>
                <p className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">{classes.length}</p>
                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">Aktif dalam database</span>
              </div>
              <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <GraduationCap className="w-5 h-5" />
              </div>
            </div>

            <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-5 shadow-sm dark:shadow-none flex items-start justify-between">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Kelas Terpilih (Bulk)</span>
                <p className="text-2xl sm:text-3xl font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-1">{selectedClassNames.length}</p>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Siap untuk aksi massal</span>
              </div>
              <div className="w-9 h-9 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Layers className="w-5 h-5" />
              </div>
            </div>

            <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-5 shadow-sm dark:shadow-none flex items-start justify-between">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total Siswa Terdaftar</span>
                <p className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">{students.length}</p>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Di seluruh kelas</span>
              </div>
              <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
            </div>

            <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-5 shadow-sm dark:shadow-none flex items-start justify-between">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Rata-rata Siswa/Kelas</span>
                <p className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                  {classes.length > 0 ? (students.length / classes.length).toFixed(1) : 0}
                </p>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Siswa per rombel</span>
              </div>
              <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Search & Filter & Bulk Bar */}
          <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-4 sm:p-5 space-y-3.5 shadow-sm dark:shadow-none">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <Filter className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Filter & Urutkan Daftar Kelas</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              {/* Search */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
                <input
                  type="text"
                  value={classSearchQuery}
                  onChange={(e) => setClassSearchQuery(e.target.value)}
                  placeholder="Cari nama kelas..."
                  className="ui-input w-full pl-10 pr-3 text-xs font-medium"
                />
              </div>

              {/* Filter Tingkat */}
              <div>
                <select
                  value={classGradeFilter}
                  onChange={(e) => setClassGradeFilter(e.target.value as any)}
                  className="ui-input w-full text-xs font-medium"
                >
                  <option value="ALL">Semua Tingkat Kelas</option>
                  <option value="X">Kelas X (Sepuluh)</option>
                  <option value="XI">Kelas XI (Sebelas)</option>
                  <option value="XII">Kelas XII (Dua Belas)</option>
                  <option value="OTHER">Lainnya / Format Khusus</option>
                </select>
              </div>

              {/* Sort By */}
              <div>
                <select
                  value={classSortBy}
                  onChange={(e) => setClassSortBy(e.target.value as any)}
                  className="ui-input w-full text-xs font-medium"
                >
                  <option value="name_asc">Urutan Nama (A - Z)</option>
                  <option value="name_desc">Urutan Nama (Z - A)</option>
                  <option value="students_desc">Siswa Terbanyak</option>
                  <option value="students_asc">Siswa Tersedikit</option>
                </select>
              </div>

              {/* Select All / Deselect Action */}
              <div className="flex items-center justify-between px-3.5 h-10 bg-slate-50 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 rounded-lg">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={filteredAndSortedClasses.length > 0 && selectedClassNames.length === filteredAndSortedClasses.length}
                    onChange={(e) => handleSelectAllClasses(e.target.checked)}
                    className="ui-checkbox"
                  />
                  <span>Pilih Semua ({filteredAndSortedClasses.length})</span>
                </label>
                {selectedClassNames.length > 0 && (
                  <button
                    onClick={() => setSelectedClassNames([])}
                    className="text-[11px] text-rose-600 dark:text-rose-400 hover:underline font-semibold"
                  >
                    Batal ({selectedClassNames.length})
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Class List Table / Grid */}
          <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl overflow-hidden shadow-sm dark:shadow-none">
            {filteredAndSortedClasses.length === 0 ? (
              <div className="p-12 text-center text-slate-400 space-y-3">
                <GraduationCap className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-semibold">Tidak ada kelas yang sesuai dengan filter pencarian.</p>
                <button
                  onClick={() => {
                    setAddClassMode('single');
                    setIsAddClassModalOpen(true);
                  }}
                  className="h-10 px-4 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm rounded-lg shadow-sm cursor-pointer transition-colors"
                >
                  + Tambah Kelas Sekarang
                </button>
              </div>
            ) : (
              <div className="w-full overflow-x-auto overscroll-x-contain">
                <table className="w-full min-w-[640px] text-left text-xs text-slate-600 dark:text-slate-300">
                  <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 w-12 text-center">
                        <input
                          type="checkbox"
                          checked={selectedClassNames.length === filteredAndSortedClasses.length && filteredAndSortedClasses.length > 0}
                          onChange={(e) => handleSelectAllClasses(e.target.checked)}
                          className="ui-checkbox"
                        />
                      </th>
                      <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-[11px] font-semibold uppercase tracking-wider">Nama Kelas</th>
                      <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-[11px] font-semibold uppercase tracking-wider">Tingkat</th>
                      <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-[11px] font-semibold uppercase tracking-wider">Jumlah Siswa Terdaftar</th>
                      <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center text-[11px] font-semibold uppercase tracking-wider">Status Data</th>
                      <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-right text-[11px] font-semibold uppercase tracking-wider">Aksi Pengelolaan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {paginatedClasses.map((cls) => {
                      const count = classStudentCounts[cls] || 0;
                      const isSelected = selectedClassNames.includes(cls);

                      let gradeBadge = 'UMUM';
                      let gradeColor = 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700';
                      if (cls.startsWith('X ') || cls.startsWith('X-') || cls.startsWith('10')) {
                        gradeBadge = 'KELAS X';
                        gradeColor = 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
                      } else if (cls.startsWith('XI ') || cls.startsWith('XI-') || cls.startsWith('11')) {
                        gradeBadge = 'KELAS XI';
                        gradeColor = 'bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-500/30';
                      } else if (cls.startsWith('XII ') || cls.startsWith('XII-') || cls.startsWith('12')) {
                        gradeBadge = 'KELAS XII';
                        gradeColor = 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30';
                      }

                      return (
                        <tr
                          key={cls}
                          className={`transition-colors ${isSelected ? 'bg-slate-100/70 dark:bg-slate-800/60' : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'}`}
                        >
                          <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleSelectClass(cls)}
                              className="ui-checkbox"
                            />
                          </td>

                          <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/10 border border-blue-200/60 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                                <BookOpen className="w-4 h-4" />
                              </div>
                              <div>
                                <p className="font-semibold text-slate-900 dark:text-white text-sm">{cls}</p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">Rombongan Belajar</p>
                              </div>
                            </div>
                          </td>

                          <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
                            <span className={`inline-flex items-center whitespace-nowrap shrink-0 px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${gradeColor}`}>
                              {gradeBadge}
                            </span>
                          </td>

                          <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
                            <span className={`font-mono font-semibold text-sm inline-flex items-center whitespace-nowrap shrink-0 ${count > 0 ? 'text-slate-900 dark:text-white' : 'text-slate-400'}`}>
                              {count} Siswa
                            </span>
                          </td>

                          <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center">
                            {count > 0 ? (
                              <span className="inline-flex items-center whitespace-nowrap shrink-0 px-2.5 py-0.5 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30 rounded-md text-xs font-mono font-medium">
                                {count} Siswa Terdaftar
                              </span>
                            ) : (
                              <span className="inline-flex items-center whitespace-nowrap shrink-0 px-2.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 rounded-md text-xs font-mono font-medium">
                                Kelas Kosong
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setStudentClassFilter(cls);
                                  setActiveTab('students');
                                }}
                                className="w-8 h-8 rounded-lg inline-flex items-center justify-center bg-blue-50 dark:bg-blue-500/10 hover:bg-blue-100 dark:hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 transition-colors cursor-pointer"
                                title={`Detail Siswa Kelas ${cls}`}
                                aria-label={`Detail Siswa Kelas ${cls}`}
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => setEditingClassModal({ oldName: cls, newName: cls })}
                                className="w-8 h-8 rounded-lg inline-flex items-center justify-center bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer shadow-xs"
                                title="Ubah Nama Kelas"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>

                              {hasPermission(currentUser, 'manage_classes') && (
                                <button
                                  type="button"
                                  onClick={() => handleSingleDeleteClass(cls)}
                                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 transition-colors cursor-pointer"
                                  title="Hapus Kelas Ini"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <TablePagination
                  currentPage={classCurrentPage}
                  totalItems={filteredAndSortedClasses.length}
                  pageSize={classPageSize}
                  onPageChange={setClassCurrentPage}
                  onPageSizeChange={setClassPageSize}
                  itemName="kelas"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB: PENGATURAN - JAM OPERASIONAL & ATURAN TAP */}
      {/* ========================================================================= */}
      {activeTab === 'schedule' && (
        <div className="space-y-5 w-full">

          {/* Page Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200/60 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Jadwal & Kunci Kiosk
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                  Ubah jam masuk, batas waktu keterlambatan, jam pulang, kunci anti-spam malam, dan PIN Kiosk sekolah.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 px-3 py-1.5 rounded-lg text-emerald-700 dark:text-emerald-400 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Sinkron Waktu Nyata ke Kiosk</span>
            </div>
          </div>

          {/* CONTROL BOX: BUKA GERBANG MANUAL (TESTING & DEBUG DILUAR JADWAL) */}
          <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 w-full shadow-sm dark:shadow-none">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className={`px-2.5 py-0.5 rounded-md font-mono text-[11px] font-semibold uppercase tracking-wider border ${
                  scheduleForm.manualGateOverride 
                    ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30' 
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                }`}>
                  {scheduleForm.manualGateOverride ? 'OVERRIDE MANUAL AKTIF' : 'OTOMATIS SESUAI JADWAL'}
                </span>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Buka Gerbang Manual (Testing & Debugging di Luar Jam)
                </h4>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
                Aktifkan opsi ini jika Admin ingin melakukan uji coba tap kartu RFID, tes audio/TTS sambutan, dan cek bug di luar jam operasional sekolah tanpa terhalang layar standby.
              </p>
            </div>

            <button
              type="button"
              onClick={handleToggleManualGateOverride}
              className={`h-10 px-4 rounded-lg font-medium text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0 shadow-sm ${
                scheduleForm.manualGateOverride
                  ? 'bg-amber-600 hover:bg-amber-700 text-white'
                  : 'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/60'
              }`}
            >
              <span>{scheduleForm.manualGateOverride ? 'Matikan Override (Kunci Normal)' : 'Buka Gerbang Manual Sekarang'}</span>
            </button>
          </div>

          <form onSubmit={handleSaveSchedule} className="space-y-5 w-full">
            
            <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-5 sm:p-6 space-y-5 shadow-sm dark:shadow-none">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Nama Instansi / Sekolah
                  </label>
                  <input
                    type="text"
                    value={scheduleForm.schoolName}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, schoolName: e.target.value })}
                    className="ui-input w-full text-xs font-medium"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Tahun Ajaran Aktif
                  </label>
                  <input
                    type="text"
                    value={scheduleForm.academicYear || '2026/2027'}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, academicYear: e.target.value })}
                    placeholder="2026/2027"
                    className="ui-input w-full text-xs font-mono font-semibold"
                    required
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">Format: YYYY/YYYY (misal: 2026/2027)</span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Alamat Sekolah
                  </label>
                  <input
                    type="text"
                    value={scheduleForm.schoolAddress}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, schoolAddress: e.target.value })}
                    className="ui-input w-full text-xs font-medium"
                  />
                </div>
              </div>

              {/* JAM OPERASIONAL LENGKAP DENGAN PENJELASAN */}
              <div className="space-y-3 w-full pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider block">
                    Konfigurasi Jam Sesi & Toleransi Keterlambatan
                  </span>
                  <span className="text-xs text-blue-600 dark:text-blue-400 font-semibold font-mono">
                    Format 24 Jam (WIB)
                  </span>
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full items-stretch">
                  
                  {/* 1. BUKA MASUK */}
                  <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-500/20 bg-emerald-50/20 dark:bg-emerald-950/10 flex flex-col justify-between h-full">
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-2">
                        <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          SESI 01
                        </span>
                        <span className="text-[10px] bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 rounded font-mono font-semibold">
                          START
                        </span>
                      </div>
                      <label className="text-xs font-bold text-emerald-800 dark:text-emerald-400 block mb-2 leading-tight">
                        Buka Masuk
                      </label>
                      <input
                        type="time"
                        value={scheduleForm.entryStartTime}
                        onChange={(e) => setScheduleForm({ ...scheduleForm, entryStartTime: e.target.value })}
                        className="ui-input w-full text-xs font-mono font-semibold tabular-nums"
                        required
                      />
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-emerald-200/60 dark:border-emerald-500/20 min-h-[38px] flex items-center">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                        Kiosk mulai membaca kartu kedatangan siswa.
                      </span>
                    </div>
                  </div>

                  {/* 2. TERLAMBAT */}
                  <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-500/20 bg-amber-50/20 dark:bg-amber-950/10 flex flex-col justify-between h-full">
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-2">
                        <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          SESI 02
                        </span>
                        <span className="text-[10px] bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded font-mono font-semibold">
                          DEADLINE
                        </span>
                      </div>
                      <label className="text-xs font-bold text-amber-800 dark:text-amber-400 block mb-2 leading-tight">
                        Batas Tepat Waktu (Terlambat)
                      </label>
                      <input
                        type="time"
                        value={scheduleForm.entryDeadlineTime}
                        onChange={(e) => setScheduleForm({ ...scheduleForm, entryDeadlineTime: e.target.value })}
                        className="ui-input w-full text-xs font-mono font-semibold tabular-nums"
                        required
                      />
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-amber-200/60 dark:border-amber-500/20 min-h-[38px] flex items-center">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                        Lewat jam ini otomatis dicatat <strong className="text-amber-600 dark:text-amber-400 font-semibold">TERLAMBAT</strong>.
                      </span>
                    </div>
                  </div>

                  {/* 3. BUKA PULANG */}
                  <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-500/20 bg-blue-50/20 dark:bg-blue-950/10 flex flex-col justify-between h-full">
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-2">
                        <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          SESI 03
                        </span>
                        <span className="text-[10px] bg-blue-100 dark:bg-blue-500/20 text-blue-800 dark:text-blue-300 px-2 py-0.5 rounded font-mono font-semibold">
                          PULANG
                        </span>
                      </div>
                      <label className="text-xs font-bold text-blue-800 dark:text-blue-400 block mb-2 leading-tight">
                        Mulai Sesi Pulang
                      </label>
                      <input
                        type="time"
                        value={scheduleForm.exitStartTime}
                        onChange={(e) => setScheduleForm({ ...scheduleForm, exitStartTime: e.target.value })}
                        className="ui-input w-full text-xs font-mono font-semibold tabular-nums"
                        required
                      />
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-blue-200/60 dark:border-blue-500/20 min-h-[38px] flex items-center">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                        Beralih otomatis ke sesi <strong className="text-blue-600 dark:text-blue-400 font-semibold">PULANG</strong>.
                      </span>
                    </div>
                  </div>

                  {/* 4. KUNCI KEAMANAN MALAM (ANTI-SPAM RFID) */}
                  <div className="p-4 rounded-xl border border-purple-200 dark:border-purple-500/20 bg-purple-50/20 dark:bg-purple-950/10 flex flex-col justify-between h-full">
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-2">
                        <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          MALAM
                        </span>
                        <span className="text-[10px] bg-purple-100 dark:bg-purple-500/20 text-purple-800 dark:text-purple-300 px-2 py-0.5 rounded font-mono font-semibold">
                          ANTI-SPAM
                        </span>
                      </div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-xs font-bold text-purple-800 dark:text-purple-400 leading-tight">
                          Kunci Malam
                        </label>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={scheduleForm.nightLockEnabled !== false}
                            onChange={(e) => setScheduleForm({ ...scheduleForm, nightLockEnabled: e.target.checked })}
                            className="sr-only peer"
                          />
                          <div className="w-8 h-4 bg-slate-300 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[1px] after:left-[1px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-purple-600"></div>
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <div>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold block uppercase mb-1">Mulai Kunci</span>
                          <input
                            type="time"
                            value={scheduleForm.nightLockStart || '20:00'}
                            onChange={(e) => setScheduleForm({ ...scheduleForm, nightLockStart: e.target.value })}
                            disabled={scheduleForm.nightLockEnabled === false}
                            className="ui-input w-full text-xs font-mono font-semibold tabular-nums disabled:opacity-50"
                          />
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold block uppercase mb-1">Buka Pagi</span>
                          <input
                            type="time"
                            value={scheduleForm.nightLockEnd || '05:00'}
                            onChange={(e) => setScheduleForm({ ...scheduleForm, nightLockEnd: e.target.value })}
                            disabled={scheduleForm.nightLockEnabled === false}
                            className="ui-input w-full text-xs font-mono font-semibold tabular-nums disabled:opacity-50"
                          />
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-purple-200/60 dark:border-purple-500/20 min-h-[38px] flex items-center">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                        Kunci anti-spam malam ({scheduleForm.nightLockStart || '20:00'} - {scheduleForm.nightLockEnd || '05:00'}).
                      </span>
                    </div>
                  </div>

                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Batas Cooldown Anti Double-Tap (Detik)
                </label>
                <input
                  type="number"
                  min={5}
                  max={300}
                  value={scheduleForm.cooldownSeconds ?? scheduleForm.antiSpamCooldownSeconds ?? 60}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setScheduleForm({
                      ...scheduleForm,
                      cooldownSeconds: val,
                      antiSpamCooldownSeconds: val
                    });
                  }}
                  className="bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 w-full sm:w-64 text-xs font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 outline-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                  required
                />
                <span className="text-[11px] text-slate-400 block mt-1">
                  Mencegah tap kartu ganda oleh orang yang sama dalam rentang waktu ({scheduleForm.cooldownSeconds ?? 60} detik).
                </span>
              </div>
            </div>

            {/* KIOSK LOCK SCREEN & SECURITY PIN CONFIGURATION */}
            <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-5 space-y-3.5 shadow-sm dark:shadow-none">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Pengaturan Kiosk Lock Screen & PIN</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Proteksi layar Kiosk dari interaksi murid tanpa pengawasan</p>
                  </div>
                </div>
                <div className="px-2.5 py-1 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 text-xs font-semibold rounded-md border border-amber-200 dark:border-amber-500/30 font-mono tabular-nums self-start sm:self-auto">
                  PIN AKTIF: {AttendanceStorage.getKioskPin()}
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Saat mode Kiosk terkunci, tombol sensitif (ganti gerbang, buka dashboard, login admin, dan status database) akan terlindungi dan mewajibkan petugas memasukkan PIN terlebih dahulu.
              </p>

              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2.5 pt-1">
                <div className="relative flex items-center w-full sm:w-60">
                  <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                  <input
                    type="password"
                    maxLength={8}
                    value={kioskPinInput}
                    onChange={(e) => setKioskPinInput(e.target.value.replace(/\D/g, ''))}
                    placeholder="PIN 4-6 Angka"
                    className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg pl-10 pr-3.5 h-10 text-xs font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 outline-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (!kioskPinInput || kioskPinInput.length < 4) {
                      alert('PIN Keamanan Kiosk minimal harus 4 digit angka!');
                      return;
                    }
                    AttendanceStorage.setKioskPin(kioskPinInput);
                    showToast(`PIN Kiosk Lock Screen berhasil diperbarui menjadi "${kioskPinInput}"!`);
                  }}
                  className="h-10 px-4 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Update PIN Kiosk</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    AttendanceStorage.setKioskPin('1234');
                    setKioskPinInput('1234');
                    showToast('PIN Kiosk dikembalikan ke default: 1234');
                  }}
                  className="h-10 px-3.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/60 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium transition-colors cursor-pointer shadow-sm"
                >
                  Reset Default (1234)
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <button
                type="submit"
                className="h-10 px-5 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm rounded-lg shadow-sm transition-colors cursor-pointer flex items-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>Simpan Aturan Jam Operasional</span>
              </button>
            </div>
          </form>

          {/* DANGER ZONE: RESET ABSENSI HARI INI */}
          <div className="pt-2 w-full space-y-4">
            
            {/* Snapshot Archive Action Box */}
            <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 p-5 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4 w-full shadow-sm dark:shadow-none">
              <div>
                <div className="flex items-center gap-2 text-slate-900 dark:text-white font-semibold text-sm">
                  <Database className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Arsip & Snapshot Otomatis Presensi</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xl">
                  Sistem secara otomatis mengarsipkan data kemarin ke database saat pergantian hari (00:00 WIB). Anda juga dapat menyimpan snapshot rekap kehadiran hari ini secara manual kapan saja.
                </p>
              </div>
              <button
                type="button"
                onClick={handleManualArchiveToday}
                className="h-10 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs rounded-lg transition-colors cursor-pointer flex items-center gap-2 shrink-0 shadow-sm"
              >
                <Database className="w-4 h-4" />
                <span>Simpan Snapshot Hari Ini</span>
              </button>
            </div>

            {/* Reset Today Action Box */}
            <div className="ui-card bg-white dark:bg-[#151F32] border border-rose-200/80 dark:border-rose-500/20 p-5 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4 w-full shadow-sm dark:shadow-none">
              <div>
                <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-semibold text-sm">
                  <AlertTriangle className="w-4 h-4 text-rose-500" />
                  <span>Zona Reset: Bersihkan Data Presensi Hari Ini</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xl">
                  Gunakan tombol ini jika terdapat kesalahan penginputan kartu atau ingin mengulang pencatatan absensi hari ini ({new Date().toISOString().split('T')[0]}) dari awal. Data snapshot sebelum reset akan otomatis diarsipkan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsResetTodayModalOpen(true)}
                className="h-10 px-4 bg-rose-600 hover:bg-rose-700 text-white font-medium text-xs rounded-lg transition-colors cursor-pointer shrink-0 shadow-sm flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset Absensi Hari Ini</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: REKAP & DOWNLOAD REPORT (PER HARI, PER MINGGU, PER BULAN + SORT/FILTER) */}
      {/* ========================================================================= */}
      {activeTab === 'reports' && (
        <div className="space-y-5">
          {/* Header & Export Action Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200/60 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Rekap & Download Laporan Presensi
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                  Pilih periode pelaporan (Harian, Mingguan, Bulanan, atau Rentang Kustom) dan filter data untuk diunduh.
                </p>
              </div>
            </div>

            {/* Download & Print Dropdown Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsReportExportOpen(prev => !prev)}
                className="h-10 px-4 rounded-lg text-sm font-medium bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
                title={`Ekspor atau cetak rekap absensi ${periodTitleLabel}`}
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Ekspor & Cetak</span>
                <ChevronDown className="w-3.5 h-3.5 text-emerald-100" />
              </button>

              {isReportExportOpen && (
                <>
                  <div 
                    className="fixed inset-0 z-20" 
                    onClick={() => setIsReportExportOpen(false)} 
                  />
                  <div className="absolute right-0 mt-1.5 w-60 ui-card bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-1.5 z-30 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsReportExportOpen(false);
                        handleExportExcel();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <div>
                        <div className="font-semibold">Download Excel (.xlsx)</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Format resmi {periodTitleLabel}</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsReportExportOpen(false);
                        handleExportCSV();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-sky-500 shrink-0" />
                      <div>
                        <div className="font-semibold">Download CSV</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Pemisah koma / spreadsheet</div>
                      </div>
                    </button>

                    <div className="h-px bg-slate-100 dark:bg-slate-800 my-1" />

                    <button
                      type="button"
                      onClick={() => {
                        setIsReportExportOpen(false);
                        handlePrintReport();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left cursor-pointer"
                    >
                      <Printer className="w-4 h-4 text-amber-500 shrink-0" />
                      <div>
                        <div className="font-semibold">Cetak / Simpan PDF</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Tampilan cetak siap print</div>
                      </div>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* UNIFIED CONTROL HUB: PERIODE, TANGGAL & FILTER DATA ABSENSI */}
          <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-4 sm:p-5 space-y-4 shadow-sm dark:shadow-none">
            
            {/* BARIS 1: MODE PERIODE & PEMILIH TANGGAL */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                {/* Segmented Mode Buttons */}
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/90 p-1 rounded-lg border border-slate-200/80 dark:border-slate-700/80">
                  <button
                    type="button"
                    onClick={() => setReportPeriodMode('daily')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer ${
                      reportPeriodMode === 'daily'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium'
                    }`}
                  >
                    <CalendarDays className="w-3.5 h-3.5" />
                    <span>Harian</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportPeriodMode('weekly')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer ${
                      reportPeriodMode === 'weekly'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium'
                    }`}
                  >
                    <CalendarRange className="w-3.5 h-3.5" />
                    <span>Mingguan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportPeriodMode('monthly')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer ${
                      reportPeriodMode === 'monthly'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium'
                    }`}
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Bulanan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportPeriodMode('custom')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer ${
                      reportPeriodMode === 'custom'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium'
                    }`}
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Rentang Kustom</span>
                  </button>
                </div>

                {/* Kontrol Tanggal Dinamis Sesuai Mode Terpilih */}
                {reportPeriodMode === 'daily' && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <input
                      type="date"
                      value={reportDailyDate}
                      onChange={(e) => setReportDailyDate(e.target.value)}
                      className="ui-input text-xs font-medium font-mono tabular-nums cursor-pointer"
                    />
                  </div>
                )}

                {reportPeriodMode === 'weekly' && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <input
                      type="date"
                      value={reportWeeklyRefDate}
                      onChange={(e) => setReportWeeklyRefDate(e.target.value)}
                      className="ui-input text-xs font-medium font-mono tabular-nums cursor-pointer"
                    />
                  </div>
                )}

                {reportPeriodMode === 'monthly' && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <select
                      value={reportMonth}
                      onChange={(e) => setReportMonth(Number(e.target.value))}
                      className="ui-input text-xs font-medium cursor-pointer"
                    >
                      {MONTH_NAMES.map((m, idx) => (
                        <option key={idx} value={idx + 1}>{m}</option>
                      ))}
                    </select>
                    <select
                      value={reportYear}
                      onChange={(e) => setReportYear(Number(e.target.value))}
                      className="ui-input text-xs font-medium font-mono tabular-nums cursor-pointer"
                    >
                      {[2024, 2025, 2026, 2027, 2028].map(y => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                  </div>
                )}

                {reportPeriodMode === 'custom' && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs text-slate-500 dark:text-slate-400">Dari:</span>
                    <input
                      type="date"
                      value={reportCustomStartDate}
                      onChange={(e) => setReportCustomStartDate(e.target.value)}
                      className="ui-input text-xs font-mono font-medium tabular-nums cursor-pointer"
                    />
                    <span className="text-xs text-slate-500 dark:text-slate-400">s/d</span>
                    <input
                      type="date"
                      value={reportCustomEndDate}
                      onChange={(e) => setReportCustomEndDate(e.target.value)}
                      className="ui-input text-xs font-mono font-medium tabular-nums cursor-pointer"
                    />
                  </div>
                )}
              </div>

              {/* Lencana Periode Aktif Ringkas */}
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs text-slate-500 dark:text-slate-400">Periode:</span>
                <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-md text-xs font-semibold">
                  {periodTitleLabel}
                </span>
              </div>
            </div>

            {/* GARIS PEMBATAS HALUS */}
            <div className="h-px bg-slate-100 dark:border-slate-800" />

            {/* BARIS 2: 5 FILTER TERPADU (CARI, KELAS, TITIK PINTU, TIPE TAP, STATUS) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
              {/* Cari Data Siswa */}
              <div className="lg:col-span-4 relative">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Cari Data Siswa</label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Cari nama, NISN, atau kelas..."
                    value={reportSearchTerm}
                    onChange={(e) => setReportSearchTerm(e.target.value)}
                    className="ui-input w-full pl-9 pr-3 text-xs font-medium"
                  />
                </div>
              </div>

              {/* Filter Kelas */}
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Filter Kelas</label>
                <select
                  value={reportClassFilter}
                  onChange={(e) => setReportClassFilter(e.target.value)}
                  className="ui-input w-full text-xs font-medium cursor-pointer"
                >
                  <option value="ALL">Semua Kelas</option>
                  {uniqueClasses.map(cls => (
                    <option key={cls} value={cls}>{cls}</option>
                  ))}
                </select>
              </div>

              {/* Filter Titik Pintu */}
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Filter Titik Pintu</label>
                <select
                  value={reportGateFilter}
                  onChange={(e) => setReportGateFilter(e.target.value)}
                  className="ui-input w-full text-xs font-medium cursor-pointer"
                >
                  <option value="ALL">Semua Titik</option>
                  <option value="pintu_depan">Pintu Depan</option>
                  <option value="pintu_belakang">Pintu Belakang</option>
                </select>
              </div>

              {/* Filter Tipe Tap */}
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Filter Tipe Tap</label>
                <select
                  value={reportTypeFilter}
                  onChange={(e) => setReportTypeFilter(e.target.value)}
                  className="ui-input w-full text-xs font-medium cursor-pointer"
                >
                  <option value="ALL">Semua Tipe (Masuk & Pulang)</option>
                  <option value="MASUK">Absen Masuk Pagi</option>
                  <option value="PULANG">Absen Pulang Sore</option>
                </select>
              </div>

              {/* Filter Status */}
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Filter Status</label>
                <select
                  value={reportStatusFilter}
                  onChange={(e) => setReportStatusFilter(e.target.value)}
                  className="ui-input w-full text-xs font-medium cursor-pointer"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="TEPAT_WAKTU">Tepat Waktu</option>
                  <option value="TERLAMBAT">Terlambat</option>
                  <option value="PULANG">Pulang</option>
                </select>
              </div>
            </div>
          </div>

          {/* STRIP RINGKASAN DATA ABSENSI SATU BARIS */}
          <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl px-5 py-3 shadow-sm dark:shadow-none flex flex-wrap items-center justify-between sm:justify-start gap-4 sm:gap-6 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Total Rekam:</span>
              <span className="text-slate-900 dark:text-white font-bold font-mono tabular-nums text-sm">{reportStats.total}</span>
            </div>
            <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">•</span>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              <span className="text-slate-500 dark:text-slate-400 font-medium">Tepat Waktu:</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-bold font-mono tabular-nums text-sm">{reportStats.onTime}</span>
            </div>
            <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">•</span>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500"></span>
              <span className="text-slate-500 dark:text-slate-400 font-medium">Terlambat:</span>
              <span className="text-amber-600 dark:text-amber-400 font-bold font-mono tabular-nums text-sm">{reportStats.late}</span>
            </div>
            <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">•</span>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-blue-500"></span>
              <span className="text-slate-500 dark:text-slate-400 font-medium">Absen Pulang:</span>
              <span className="text-blue-600 dark:text-blue-400 font-bold font-mono tabular-nums text-sm">{reportStats.checkouts}</span>
            </div>
          </div>

          {/* PENGURUTAN DATA & TOMBOL AKSI BERSANDINGAN (SATU BARIS TERPADU) */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2 flex-wrap">
              {/* Dropdown Pengurutan */}
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-[#151F32] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm dark:shadow-none">
                <ArrowUpDown className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span className="font-semibold text-slate-700 dark:text-slate-300">Urutkan:</span>
                <select
                  value={reportSortBy}
                  onChange={(e) => setReportSortBy(e.target.value)}
                  className="bg-transparent text-xs text-slate-800 dark:text-slate-200 font-semibold focus:outline-none cursor-pointer"
                >
                  <option value="time_desc">Waktu Absen (Terbaru)</option>
                  <option value="time_asc">Waktu Absen (Terlama)</option>
                  <option value="name_asc">Nama Siswa (A - Z)</option>
                  <option value="name_desc">Nama Siswa (Z - A)</option>
                  <option value="nisn_asc">NISN (Terkecil)</option>
                  <option value="nisn_desc">NISN (Terbesar)</option>
                  <option value="late_desc">Keterlambatan</option>
                  <option value="class_asc">Kelas (A - Z)</option>
                </select>
              </div>

              {/* Tombol Aksi Bersandingan dengan Urutkan */}
              <button
                type="button"
                onClick={handleAutoHealRecords}
                className="h-9 px-3 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/60 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                title="Cocokkan kembali data siswa jika nama sempat hilang atau kosong"
              >
                <RefreshCw className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>Perbaiki & Sinkron Data</span>
              </button>
              <button
                type="button"
                onClick={handleCleanOrphanRecords}
                className="h-9 px-3 bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/30 border border-slate-300 dark:border-slate-700 text-rose-600 dark:text-rose-400 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                title="Hapus baris absensi yang tidak bertuan / data siswa kosong"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                <span>Bersihkan Data Kosong</span>
              </button>

              {/* FORMAT VIEW TOGGLE (Hanya jika bukan harian: Mingguan, Bulanan, Custom) */}
              {reportPeriodMode !== 'daily' && (
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/90 p-1 rounded-lg border border-slate-200/80 dark:border-slate-700/80">
                  <button
                    type="button"
                    onClick={() => {
                      setReportViewFormat('aggregated');
                      setReportCurrentPage(1);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      reportViewFormat === 'aggregated'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Rekap Siswa</span>
                    <span className="ml-1 px-1.5 py-0.2 text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded font-mono tabular-nums">
                      {periodicStudentSummaries.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReportViewFormat('raw_logs');
                      setReportCurrentPage(1);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      reportViewFormat === 'raw_logs'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Log Mentah</span>
                    <span className="ml-1 px-1.5 py-0.2 text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded font-mono tabular-nums">
                      {filteredAndSortedReports.length}
                    </span>
                  </button>
                </div>
              )}
            </div>

            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {reportPeriodMode !== 'daily' && reportViewFormat === 'aggregated'
                ? `Total: ${periodicStudentSummaries.length} siswa`
                : `Total: ${filteredAndSortedReports.length} baris`}
            </span>
          </div>

          {/* VIEW MODE 1: AGGREGATED STUDENT SUMMARY (PERIODIC: WEEKLY, MONTHLY, CUSTOM) */}
          {reportPeriodMode !== 'daily' && reportViewFormat === 'aggregated' ? (
            <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl overflow-hidden shadow-sm dark:shadow-none">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
                  <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-3 px-4 text-center w-12 text-[11px] font-semibold uppercase tracking-wider">No</th>
                      <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider">Nama Siswa</th>
                      <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider">NISN</th>
                      <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider">Kelas</th>
                      <th className="py-3 px-4 text-center text-[11px] font-semibold uppercase tracking-wider">Hadir</th>
                      <th className="py-3 px-4 text-center text-[11px] font-semibold uppercase tracking-wider">Tidak Hadir</th>
                      <th className="py-3 px-4 text-center text-[11px] font-semibold uppercase tracking-wider">Total Hari</th>
                      <th className="py-3 px-4 text-center text-[11px] font-semibold uppercase tracking-wider">Rata-rata Masuk</th>
                      <th className="py-3 px-4 text-center text-[11px] font-semibold uppercase tracking-wider">Tepat Waktu</th>
                      <th className="py-3 px-4 text-center text-[11px] font-semibold uppercase tracking-wider">Terlambat</th>
                      <th className="py-3 px-4 text-center text-[11px] font-semibold uppercase tracking-wider">Predikat Disiplin</th>
                      <th className="py-3 px-4 text-center w-28 text-[11px] font-semibold uppercase tracking-wider">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {periodicStudentSummaries.length === 0 ? (
                      <tr>
                        <td colSpan={12} className="py-12 text-center text-slate-400 dark:text-slate-500 text-sm">
                          Tidak ada data presensi siswa yang cocok pada periode ini.
                        </td>
                      </tr>
                    ) : (
                      paginatedSummaries.map((summary, idx) => {
                        const rowIdx = (reportCurrentPage - 1) * reportPageSize + idx + 1;
                        return (
                          <tr key={summary.studentId} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                            <td className="py-3.5 px-4 text-center text-slate-400 font-mono tabular-nums">{rowIdx}</td>
                            <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                              {summary.name}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span className="font-mono text-xs px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                                {summary.nisn || '-'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium">
                                {summary.className}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-center whitespace-nowrap">
                              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-sm tabular-nums">
                                {summary.totalPresent}
                              </span>
                              <span className="text-[10px] text-slate-400 ml-1">Hari</span>
                            </td>
                            <td className="py-3.5 px-4 text-center whitespace-nowrap">
                              <span className={`font-mono font-bold text-sm tabular-nums ${summary.daysAbsent > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}`}>
                                {summary.daysAbsent}
                              </span>
                              <span className="text-[10px] text-slate-400 ml-1">Hari</span>
                            </td>
                            <td className="py-3.5 px-4 text-center whitespace-nowrap font-mono text-slate-500 dark:text-slate-400 text-xs tabular-nums">
                              {summary.totalEffectiveDays} Hari
                            </td>
                            <td className="py-3.5 px-4 text-center whitespace-nowrap font-mono font-semibold text-slate-800 dark:text-slate-200 text-xs tabular-nums">
                              {summary.averageEntryTime}
                            </td>
                            <td className="py-3.5 px-4 text-center whitespace-nowrap">
                              <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                {summary.onTimeCount} Hari
                              </span>
                              <span className="text-[10px] text-slate-400 block font-mono tabular-nums">
                                ({summary.punctualityRate}%)
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-center whitespace-nowrap">
                              {summary.lateCount > 0 ? (
                                <div>
                                  <span className="font-mono font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                                    {summary.lateCount} Hari
                                  </span>
                                  <span className="text-[10px] text-amber-600 dark:text-amber-400/90 block font-mono tabular-nums">
                                    +{summary.totalLateMinutes} Menit
                                  </span>
                                </div>
                              ) : (
                                <span className="text-slate-400 font-mono">0 Hari</span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-center whitespace-nowrap">
                              <span className={`px-2.5 py-0.5 rounded-md text-xs font-semibold border ${
                                summary.disciplineGrade === 'Sangat Baik'
                                  ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30'
                                  : summary.disciplineGrade === 'Baik'
                                  ? 'bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30'
                                  : summary.disciplineGrade === 'Cukup'
                                  ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30'
                                  : 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30'
                              }`}>
                                {summary.disciplineGrade}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-center whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setSelectedStudentPeriodicDetail(summary)}
                                className="h-8 px-2.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-medium transition-colors border border-slate-300 dark:border-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                                title="Lihat Log Riwayat Harian Siswa Ini"
                              >
                                <Eye className="w-3.5 h-3.5 text-slate-400" />
                                <span>Detail</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <TablePagination
                currentPage={reportCurrentPage}
                totalItems={periodicStudentSummaries.length}
                pageSize={reportPageSize}
                onPageChange={setReportCurrentPage}
                onPageSizeChange={setReportPageSize}
                itemName="siswa"
              />
            </div>
          ) : (
            /* VIEW MODE 2: RAW DAILY ATTENDANCE LOGS (HARIAN ATAU MODE RAW LOGS) */
            <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl overflow-hidden shadow-sm dark:shadow-none">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
                  <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-3 px-4 text-center text-[11px] font-semibold uppercase tracking-wider">No</th>
                      <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider">Tanggal (DD-MM-YYYY)</th>
                      <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider">NISN</th>
                      <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider">Nama Siswa</th>
                      <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider">Kelas</th>
                      <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider">Tap Masuk</th>
                      <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider">Tap Pulang</th>
                      <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider">Status Kehadiran</th>
                      <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider">Keterangan</th>
                      <th className="py-3 px-4 text-center text-[11px] font-semibold uppercase tracking-wider">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {filteredAndSortedReports.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="py-12 text-center text-slate-400 dark:text-slate-500 text-sm">
                          Tidak ada data absensi untuk periode atau filter yang dipilih.
                        </td>
                      </tr>
                    ) : (
                      paginatedReports.map((rec, idx) => {
                        const rowIdx = (reportCurrentPage - 1) * reportPageSize + idx + 1;
                        return (
                          <tr key={rec.id} className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${rec.isOrphan ? 'bg-amber-50/40 dark:bg-amber-950/20' : ''}`}>
                            <td className="py-3.5 px-4 text-center text-slate-400 font-mono tabular-nums">{rowIdx}</td>
                            <td className="py-3.5 px-4 font-mono whitespace-nowrap text-slate-600 dark:text-slate-300 tabular-nums">{formatToDDMMYYYY(rec.dateFormatted)}</td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span className="font-mono text-xs px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                                {rec.nisn || '-'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 font-semibold whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <span className={rec.studentName ? 'text-slate-900 dark:text-white' : 'text-slate-400 italic'}>
                                  {rec.studentName || '(Data Siswa Kosong / Terhapus)'}
                                </span>
                                {rec.isOrphan && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30">
                                    UID: {rec.rfidUid}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">{rec.studentClass || '-'}</td>
                            
                            {/* Tap Masuk Column */}
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-1.5">
                                  <span className={`font-mono font-semibold text-xs tabular-nums ${rec.entryStatus === 'TERLAMBAT' ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                                    {rec.entryTime !== '-' ? `${rec.entryTime} WIB` : '-'}
                                  </span>
                                  {rec.entryStatus !== 'BELUM_HADIR' && (
                                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                      rec.entryStatus === 'TEPAT_WAKTU' 
                                        ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30'
                                        : rec.entryStatus === 'TERLAMBAT'
                                        ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                                    }`}>
                                      {rec.entryStatus === 'TEPAT_WAKTU' ? 'TEPAT' : rec.entryStatus === 'TERLAMBAT' ? `+${rec.lateMinutes || 0}m` : rec.entryStatus}
                                    </span>
                                  )}
                                </div>
                                {rec.entryGate && rec.entryGate !== '-' && (
                                  <span className="text-[10px] text-slate-400 block">{rec.entryGate}</span>
                                )}
                              </div>
                            </td>

                            {/* Tap Pulang Column */}
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-1.5">
                                  {rec.exitTime !== 'Belum Pulang' ? (
                                    <span className="font-mono font-semibold text-blue-600 dark:text-blue-400 text-xs tabular-nums">
                                      {rec.exitTime} WIB
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                                      Belum Pulang
                                    </span>
                                  )}
                                </div>
                                {rec.exitGate && rec.exitGate !== '-' && (
                                  <span className="text-[10px] text-slate-400 block">{rec.exitGate}</span>
                                )}
                              </div>
                            </td>

                            {/* Status Kehadiran Column */}
                            <td className="py-3.5 px-4 font-semibold whitespace-nowrap">
                              <span className={`px-2.5 py-0.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 ${
                                rec.entryStatus === 'TEPAT_WAKTU'
                                  ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30'
                                  : rec.entryStatus === 'TERLAMBAT'
                                  ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                              }`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${
                                  rec.entryStatus === 'TEPAT_WAKTU' ? 'bg-emerald-500' : rec.entryStatus === 'TERLAMBAT' ? 'bg-amber-500' : 'bg-slate-400'
                                }`} />
                                {rec.summaryStatus}
                              </span>
                            </td>

                            <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 text-[11px] max-w-xs truncate">{rec.notes || '-'}</td>

                            {/* Actions Column */}
                            <td className="py-3.5 px-4 text-center">
                              <button
                                type="button"
                                onClick={() => handleDeletePairedRecord(rec)}
                                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                                title="Hapus baris absensi ini"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <TablePagination
                currentPage={reportCurrentPage}
                totalItems={filteredAndSortedReports.length}
                pageSize={reportPageSize}
                onPageChange={setReportCurrentPage}
                onPageSizeChange={setReportPageSize}
                itemName="catatan absensi"
              />
            </div>
          )}

        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB: REKAP KETERLAMBATAN MINGGUAN & BULANAN SISWA */}
      {/* ========================================================================= */}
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
      </>
      )}


      {/* ========================================================================= */}
      {/* TAB: REKAP & LAPORAN PRESENSI GURU & PTK */}
      {/* ========================================================================= */}
      {activeTab === 'teacher_reports' && (
        <TeacherReports
          schedule={schedule}
          showToast={showToast}
          onNavigateTab={(tab) => {
            setActiveTab(tab);
          }}
        />
      )}

      {/* ========================================================================= */}
      {/* TAB 5: LEADERBOARD & PERINGKAT KEDATANGAN HUB */}
      {/* (Data Tercepat Hari Ini, Top Terpagi Siswa, & Top Terlambat Siswa) */}
      {/* ========================================================================= */}
      {activeTab === 'leaderboard' && (
        <div className="space-y-6">
          
          {/* Sub-Navigation Switcher for Leaderboard Hub */}
          {/* Sub-Navigation Switcher for Leaderboard Hub */}
          <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-2 flex flex-wrap items-center justify-between gap-3 shadow-sm dark:shadow-none">
            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-[#0B1120] p-1 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold w-full sm:w-auto">
              
              {/* Sub-Tab 1: Urutan Kedatangan Hari Ini */}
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

              {/* Sub-Tab 2: Top Siswa Terpagi & Rajin */}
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

              {/* Sub-Tab 3: Top Siswa Sering Terlambat */}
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

          {/* SUB-VIEW 1: URUTAN LIVE KEDATANGAN HARI INI */}
          {leaderboardSubTab === 'today_arrival' && (
            <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-5 space-y-5 shadow-sm dark:shadow-none">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Data Lengkap Urutan Kedatangan Hari Ini</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Diurutkan berdasarkan urutan waktu pertama kali tap kartu RFID saat presensi masuk hari ini ({new Date().toLocaleDateString('id-ID', { dateStyle: 'full' })}).
                  </p>
                </div>

                {/* Siswa Arrival Status Badge */}
                <div className="flex items-center gap-2 bg-slate-50 dark:bg-[#0B1120] px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 text-xs font-semibold shrink-0">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span className="text-slate-500 dark:text-slate-400">Total Hadir:</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-mono font-bold tabular-nums text-sm">{arrivalRankingToday.length} Siswa</span>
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
                        const std = students.find(s => (s.id && item.record.studentId && s.id === item.record.studentId) || (cleanUid && s.rfidUid && s.rfidUid.trim().toUpperCase() === cleanUid) || (item.record.nisn && s.nisn === item.record.nisn));
                        const nisnDisplay = std?.nisn || item.record.nisn || (item.record.nis ? `NIS: ${item.record.nis}` : '-');
                        const displayName = std?.name || item.record.studentName || 'Siswa';
                        const subLabel = std?.class || item.record.studentClass || '-';

                        return (
                          <tr key={item.record.id} className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                            item.rank === 1 ? 'bg-amber-50/60 dark:bg-amber-500/5' : item.rank <= 3 ? 'bg-slate-50/40 dark:bg-slate-800/20' : ''
                          }`}>
                            <td className="py-2.5 px-3 sm:py-3.5 sm:px-3.5 text-center whitespace-nowrap">
                              <span className={`inline-flex items-center justify-center w-7 h-6 rounded-md font-mono font-bold text-xs whitespace-nowrap shrink-0 ${
                                item.rank === 1 ? 'bg-amber-500 text-slate-950 font-black' :
                                item.rank === 2 ? 'bg-slate-300 dark:bg-slate-600 text-slate-900 dark:text-white' :
                                item.rank === 3 ? 'bg-amber-700 text-white' :
                                'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                              }`}>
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
                              <span className={`inline-flex items-center whitespace-nowrap shrink-0 gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                                item.rank === 1
                                  ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30'
                                  : !item.isLate
                                  ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30'
                                  : 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30'
                              }`}>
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

          {/* SUB-VIEW 2: TOP SISWA TERPAGI & DISIPLIN (PER MINGGU / BULAN / SEMESTER / ALL-TIME) */}
          {leaderboardSubTab === 'early_rank' && (
            <StudentEarlyLeaderboard schedule={schedule} />
          )}

          {/* SUB-VIEW 3: TOP SISWA PALING SERING TERLAMBAT (PER MINGGU / BULAN / SEMESTER / ALL-TIME) */}
          {leaderboardSubTab === 'late_rank' && (
            <StudentLateLeaderboard schedule={schedule} />
          )}

        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB: PENGATURAN - KUSTOMISASI TAMPILAN KIOSK */}
      {/* ========================================================================= */}
      {activeTab === 'announcements' && (
        <div className="space-y-5 w-full">
          {/* Header Card / Page Header on canvas */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 w-full">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200/60 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                <Palette className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Tampilan Kiosk & Running Text
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                  Atur identitas sekolah, logo instansi, warna aksen jam digital standby, dan kalimat running text kiosk.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.open('/kiosk', '_blank')}
                className="h-10 px-3.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/60 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
                title="Buka monitor Kiosk di tab baru untuk melihat perubahan langsung"
              >
                <Monitor className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Buka Layar Kiosk</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirm('Kembalikan pengaturan tampilan Kiosk ke standar Daylight Anti-Silau?')) {
                    setScheduleForm(prev => ({
                      ...prev,
                      kioskClockAccent: 'emerald',
                      marqueeTheme: 'emerald',
                      marqueeDisplayMode: 'marquee_scroll',
                      marqueeSpeed: 'normal',
                      marqueeFontSize: 'base',
                      marqueeBadgeIcon: 'PENGUMUMAN',
                      marqueeBadgeText: 'PENGUMUMAN',
                      schoolSubtitle: 'SMART SYSTEM RFID ATTENDANCE'
                    }));
                    showToast('Pengaturan tampilan dikembalikan ke standar Daylight! Klik Simpan untuk menyiarkan.');
                  }
                }}
                className="h-10 px-3.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/60 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
                title="Kembalikan warna jam dan banner ke preset hijau zamrud daylight"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-500" />
                <span>Reset Daylight</span>
              </button>
              <div className="flex items-center gap-2 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 px-3 py-2 rounded-lg text-emerald-700 dark:text-emerald-400 text-xs font-semibold shrink-0">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>SINKRONISASI 2 ARAH</span>
              </div>
            </div>
          </div>

          {/* 1. REALTIME KIOSK MINI PREVIEW SIMULATOR (HEADER + CLOCK + FOOTER BANNER) */}
          {(() => {
            const currentTheme = scheduleForm.marqueeTheme || 'emerald';
            const themeConfig = MARQUEE_THEMES_CONFIG[currentTheme] || MARQUEE_THEMES_CONFIG.emerald;
            const displayMode = scheduleForm.marqueeDisplayMode || 'marquee_scroll';
            const isCentered = displayMode === 'center_pulse' || displayMode === 'center_static';
            const isPulsing = displayMode === 'center_pulse';
            
            const speedClass = scheduleForm.marqueeSpeed === 'slow'
              ? 'animate-marquee-slow'
              : scheduleForm.marqueeSpeed === 'fast'
              ? 'animate-marquee-fast'
              : scheduleForm.marqueeSpeed === 'ultra_fast'
              ? 'animate-marquee-ultra-fast'
              : 'animate-marquee-normal';

            const fontSizeClass = scheduleForm.marqueeFontSize === 'sm'
              ? 'text-xs sm:text-sm font-bold'
              : scheduleForm.marqueeFontSize === 'lg'
              ? 'text-base sm:text-lg font-black'
              : scheduleForm.marqueeFontSize === 'xl'
              ? 'text-lg sm:text-xl font-black'
              : 'text-sm sm:text-base font-extrabold';

            const badgeIcon = scheduleForm.marqueeBadgeIcon || '';
            const badgeText = scheduleForm.marqueeBadgeText || (marqueePreviewSession === 'exit' ? 'SESI PULANG' : 'PENGUMUMAN');
            
            const mainText = marqueePreviewSession === 'exit'
              ? (scheduleForm.announcementTextExit || scheduleForm.announcementText || `Selamat Pulang Siswa-Siswi & Guru ${scheduleForm.schoolName || 'Sistem Presensi Sekolah'}! Hati-hati di perjalanan pulang.`)
              : (scheduleForm.announcementTextEntry || scheduleForm.announcementText || `Selamat Datang di ${scheduleForm.schoolName || 'Sistem Presensi Sekolah'}! Harap selalu melakukan Tap Kartu RFID.`);

            return (
              <div className="ui-card p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Monitor className="w-3.5 h-3.5" />
                      <span>Simulator Tampilan Layar Kiosk (Live WYSIWYG):</span>
                    </span>
                    {/* Preview Session Switcher */}
                    <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setMarqueePreviewSession('entry')}
                        className={`px-2.5 py-0.5 rounded font-bold transition-all cursor-pointer ${
                          marqueePreviewSession === 'entry'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Sesi Masuk (Pagi)
                      </button>
                      <button
                        type="button"
                        onClick={() => setMarqueePreviewSession('exit')}
                        className={`px-2.5 py-0.5 rounded font-bold transition-all cursor-pointer ${
                          marqueePreviewSession === 'exit'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Sesi Pulang (Sore)
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">Tema Banner: <strong className="text-slate-900 dark:text-white capitalize">{themeConfig.name}</strong></span>
                    <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">Mode: <strong className="text-slate-900 dark:text-white">{isCentered ? (isPulsing ? 'Center Pulse' : 'Center Static') : 'Marquee Scroll'}</strong></span>
                  </div>
                </div>

                {/* Kiosk Monitor Miniature Canvas (High-Contrast Daylight Background) */}
                <div className="bg-slate-200/90 border-2 border-slate-300 rounded-xl p-3 sm:p-4 space-y-2.5 shadow-inner">
                  {/* Mini Kiosk Header */}
                  <div className="bg-white border border-slate-300 rounded-lg px-3 py-2 flex items-center justify-between gap-3 shadow-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 bg-white p-1 rounded-lg border border-slate-300 shadow-2xs shrink-0 flex items-center justify-center overflow-hidden">
                        <SchoolLogo size="xs" customUrl={scheduleForm.schoolLogo} className="w-full h-full max-w-full max-h-full" />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs sm:text-sm font-black text-slate-900 uppercase tracking-tight truncate">
                          {scheduleForm.schoolName || 'SMK EKONOMIKA DEPOK'}
                        </span>
                        <span className="text-[9px] sm:text-[10px] font-bold text-emerald-700 uppercase tracking-wider truncate">
                          {scheduleForm.schoolSubtitle || 'SMART SYSTEM RFID ATTENDANCE'}
                        </span>
                      </div>
                    </div>

                    <div className="hidden md:flex items-center text-center">
                      <span className="text-xs font-black text-slate-800 uppercase tracking-wide">
                        Rabu, 9 Desember 2026
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-300 px-2 py-0.5 rounded text-[10px] font-bold text-emerald-800">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                        <span>ONLINE LIVE</span>
                      </div>
                    </div>
                  </div>

                  {/* Mini Kiosk Standby Clock Center */}
                  <div className="bg-gradient-to-b from-white via-slate-50 to-slate-100 rounded-xl border border-slate-300 py-3 px-4 text-center flex flex-col items-center justify-center shadow-xs">
                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                      JAM DIGITAL STANDBY KIOSK
                    </div>
                    {/* Segmented Clock Digits in Daylight High-Contrast */}
                    <div className="inline-flex items-center justify-center gap-1.5 font-mono font-black tabular-nums">
                      <div className="bg-white border-2 border-emerald-600/35 rounded-lg px-2.5 py-1 shadow-xs">
                        <span className="text-xl sm:text-2xl font-black text-emerald-700">07</span>
                      </div>
                      <span className="text-lg font-black animate-pulse text-emerald-600/80">:</span>
                      <div className="bg-white border-2 border-emerald-600/35 rounded-lg px-2.5 py-1 shadow-xs">
                        <span className="text-xl sm:text-2xl font-black text-emerald-700">15</span>
                      </div>
                      <span className="text-lg font-black animate-pulse text-emerald-600/80">:</span>
                      <div className="bg-emerald-50 border-2 border-emerald-600/40 rounded-lg px-2 py-1 shadow-xs">
                        <span className="text-lg sm:text-xl font-black text-emerald-800">28</span>
                      </div>
                      <span className="text-[11px] font-black text-slate-600 ml-1">WIB</span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2 text-[10px] font-bold text-slate-600">
                      <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded border border-emerald-300">OPERASIONAL BUKA</span>
                      <span>SENIN - JUMAT | SESI MASUK AKTIF</span>
                    </div>
                  </div>

                  {/* Banner Simulator Canvas (Footer Running Text) */}
                  <div className={`${themeConfig.bgClass} border-2 ${themeConfig.borderClass} ${themeConfig.accentGlowClass} rounded-lg h-12 sm:h-13 flex items-center px-3 sm:px-4 overflow-hidden shadow-xs w-full relative transition-all duration-300`}>
                    {/* Badge */}
                    <div className={`flex items-center gap-1.5 ${themeConfig.badgeBgClass} px-2.5 py-1 rounded text-xs font-black shrink-0 shadow-xs z-10 mr-2.5 select-none`}>
                      {badgeIcon && <span className="text-xs leading-none">{badgeIcon}</span>}
                      <span className={`uppercase tracking-wider text-[10px] sm:text-xs ${themeConfig.badgeTextClass} font-black`}>
                        {badgeText}
                      </span>
                    </div>

                    {/* Mode Content */}
                    {isCentered ? (
                      <div className="flex-1 flex items-center justify-center text-center overflow-hidden px-2">
                        <div className={`flex items-center justify-center gap-2 max-w-full ${isPulsing ? 'animate-pulse-glow' : ''}`}>
                          <span className={`${fontSizeClass} ${themeConfig.textClass} uppercase tracking-wide truncate block`}>
                            {mainText}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="overflow-hidden whitespace-nowrap flex-1 flex items-center">
                        <div
                          key={`admin-marquee-${scheduleForm.marqueeSpeed || 'normal'}-${displayMode}`}
                          className={`${speedClass} gap-12 flex items-center`}
                          style={{
                            animationDuration:
                              scheduleForm.marqueeSpeed === 'slow' ? '38s' :
                              scheduleForm.marqueeSpeed === 'fast' ? '16s' :
                              scheduleForm.marqueeSpeed === 'ultra_fast' ? '10s' : '24s'
                          }}
                        >
                          <span className={`shrink-0 ${fontSizeClass} ${themeConfig.textClass} uppercase tracking-wide`}>
                            {mainText} &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
                          </span>
                          <span className={`shrink-0 ${fontSizeClass} ${themeConfig.textClass} uppercase tracking-wide`}>
                            {mainText} &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Live Status Indicator */}
                    <div className="hidden sm:flex items-center gap-1.5 ml-3 shrink-0 z-10">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      <span className="text-[9px] font-mono font-bold uppercase text-slate-400 tracking-wider">LIVE</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* PENGATURAN KUSTOMISASI DETAIL (STYLE, POSISI, SPEED & FONT) */}
          <div className="ui-card p-5 space-y-6">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sliders className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Pengaturan Kustomisasi Komponen Kiosk Terpadu</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Sesuaikan identitas sekolah, logo, palet tema running text, posisi animasi, kecepatan gerak, dan badge info yang terhubung langsung ke monitor.
              </p>
            </div>

            <form onSubmit={handleSaveSchedule} className="space-y-6">
              
              {/* OPSI 1: IDENTITAS SEKOLAH & LOGO KIOSK */}
              <div className="space-y-3 pb-5 border-b border-slate-200 dark:border-slate-700/80">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>1. Identitas Sekolah & Logo Kiosk</span>
                </label>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Nama Sekolah */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Nama Instansi / Sekolah (Tampil di Navbar & Kiosk)
                    </label>
                    <input
                      type="text"
                      value={scheduleForm.schoolName}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, schoolName: e.target.value })}
                      className="ui-input w-full font-bold uppercase"
                      placeholder="Contoh: SMK EKONOMIKA DEPOK"
                      required
                    />
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 block">
                      Nama utama yang terbaca oleh siswa/guru saat tap kartu di monitor.
                    </span>
                  </div>

                  {/* Sub-judul / Slogan */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Sub-Judul / Jenjang Sekolah (Keterangan di Bawah Nama)
                    </label>
                    <input
                      type="text"
                      value={scheduleForm.schoolSubtitle || ''}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, schoolSubtitle: e.target.value })}
                      className="ui-input w-full font-medium"
                      placeholder="Contoh: SMART SYSTEM RFID ATTENDANCE / Sistem Presensi Terpadu"
                    />
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 block">
                      Sub-teks penjelas di bawah nama sekolah pada header monitor Kiosk.
                    </span>
                  </div>
                </div>

                {/* Logo Sekolah */}
                <div className="space-y-3 mt-2 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/80 rounded-xl p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-16 h-16 rounded-xl bg-white p-1.5 border border-slate-300 dark:border-slate-600 shadow-xs flex items-center justify-center shrink-0 overflow-hidden relative">
                        <SchoolLogo size="xs" customUrl={scheduleForm.schoolLogo} className="w-full h-full max-w-full max-h-full" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <ImageIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                          <span>Logo Identitas Kiosk</span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {scheduleForm.schoolLogo?.trim() 
                            ? 'Logo kustom aktif (tersimpan di cloud).'
                            : 'Menggunakan logo default aplikasi.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="h-10 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium cursor-pointer transition-colors flex items-center gap-1.5 shadow-sm">
                        <UploadCloud className="w-4 h-4" />
                        <span>Unggah Logo (PNG/JPG)</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              try {
                                const compressedBase64 = await processAndCompressImage(file, 256, 256, 0.88);
                                setScheduleForm(prev => ({ ...prev, schoolLogo: compressedBase64 }));
                                showToast('Logo sekolah berhasil diunggah! Klik Simpan untuk menyiarkan ke Kiosk.');
                              } catch (err: any) {
                                alert(err.message || 'Gagal memproses gambar logo');
                              }
                            }
                          }}
                        />
                      </label>

                      {scheduleForm.schoolLogo && (
                        <button
                          type="button"
                          onClick={() => {
                            setScheduleForm(prev => ({ ...prev, schoolLogo: '' }));
                            showToast('Logo kustom dihapus, kembali ke logo default.');
                          }}
                          className="h-10 px-3 bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-700 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                          title="Hapus logo kustom & kembali ke logo default"
                        >
                          Reset Logo
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Optional Direct URL Input */}
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Atau Masukkan URL Logo Eksternal (Opsional):
                    </label>
                    <input
                      type="url"
                      value={scheduleForm.schoolLogo || ''}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, schoolLogo: e.target.value })}
                      placeholder="https://contoh-sekolah.sch.id/logo.png"
                      className="ui-input w-full font-mono text-[11px]"
                    />
                  </div>
                </div>
              </div>

              {/* OPSI 2: MODE TAMPILAN POSISI */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                  2. Mode Posisi & Animasi Teks
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  
                  <button
                    type="button"
                    onClick={() => setScheduleForm({ ...scheduleForm, marqueeDisplayMode: 'center_pulse' })}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                      (scheduleForm.marqueeDisplayMode || 'marquee_scroll') === 'center_pulse'
                        ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500 text-slate-900 dark:text-white shadow-xs'
                        : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/60'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-xs text-amber-600 dark:text-amber-400">
                      <AlignCenter className="w-4 h-4" />
                      <span>Tengah Bercahaya (Pulse Glow)</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                      Teks berada persis di <strong>tengah (Center)</strong> dengan efek nafas bercahaya lembut. Sangat pas untuk ucapan hari raya khidmat.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setScheduleForm({ ...scheduleForm, marqueeDisplayMode: 'center_static' })}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                      scheduleForm.marqueeDisplayMode === 'center_static'
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500 text-slate-900 dark:text-white shadow-xs'
                        : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/60'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-xs text-emerald-600 dark:text-emerald-400">
                      <AlignCenter className="w-4 h-4" />
                      <span>Tengah Statis (Center Clean)</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                      Teks di posisi <strong>tengah</strong> tanpa animasi bergulir. Tampilan bersih, mantap, dan mudah dibaca dari kejauhan.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setScheduleForm({ ...scheduleForm, marqueeDisplayMode: 'marquee_scroll' })}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                      (scheduleForm.marqueeDisplayMode || 'marquee_scroll') === 'marquee_scroll'
                        ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-300 dark:border-blue-500 text-slate-900 dark:text-white shadow-xs'
                        : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/60'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-xs text-blue-600 dark:text-blue-400">
                      <AlignLeft className="w-4 h-4" />
                      <span>Marquee Meluncur (Scrolling)</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                      Teks bergerak meluncur tanpa henti dari kanan ke kiri. Ideal untuk pengumuman panjang sekolah & tata tertib.
                    </p>
                  </button>

                </div>
              </div>

              {/* OPSI 3: PILIHAN TEMA WARNA (4 TEMA INTI PROFESIONAL) */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>3. Pilihan Tema Warna Banner (4 Warna Inti Profesional)</span>
                </label>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {CORE_MARQUEE_THEMES.map(themeKey => {
                    const theme = MARQUEE_THEMES_CONFIG[themeKey] || MARQUEE_THEMES_CONFIG.emerald;
                    const isSelected = (scheduleForm.marqueeTheme || 'emerald') === themeKey;
                    return (
                      <button
                        key={themeKey}
                        type="button"
                        onClick={() => setScheduleForm({ ...scheduleForm, marqueeTheme: themeKey })}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer relative overflow-hidden flex flex-col justify-between h-24 shadow-xs ${
                          isSelected
                            ? 'ring-2 ring-blue-500 border-blue-500 bg-blue-50/40 dark:bg-slate-800'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-700/60'
                        }`}
                        title={theme.description}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-slate-900 dark:text-white leading-tight truncate">{theme.shortName || theme.name}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />}
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">{theme.description}</p>
                        
                        {/* Mini Solid Color Swatch */}
                        <div className={`h-3.5 w-full rounded ${theme.previewGradient} flex items-center px-1.5 shadow-2xs mt-2`}>
                          <span className={`w-2 h-2 rounded-full ${theme.badgeBgClass}`} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* OPSI 4: KECEPATAN MARQUEE & UKURAN HURUF */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* Kecepatan */}
                <div className="space-y-2 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Gauge className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Kecepatan Animasi Marquee</span>
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { id: 'slow', label: 'Lambat (38s)' },
                      { id: 'normal', label: 'Standar (24s)' },
                      { id: 'fast', label: 'Cepat (16s)' },
                      { id: 'ultra_fast', label: 'Kilat (10s)' }
                    ].map(spd => (
                      <button
                        key={spd.id}
                        type="button"
                        onClick={() => setScheduleForm({ ...scheduleForm, marqueeSpeed: spd.id as any })}
                        className={`p-2 rounded-lg text-center border text-[11px] font-bold transition-all cursor-pointer shadow-xs ${
                          (scheduleForm.marqueeSpeed || 'normal') === spd.id
                            ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        <div className="text-[10px] font-bold">{spd.label}</div>
                      </button>
                    ))}
                  </div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                    Hanya berlaku saat mode Marquee Meluncur aktif.
                  </span>
                </div>

                {/* Ukuran Font */}
                <div className="space-y-2 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Type className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Ukuran Huruf Teks Utama</span>
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { id: 'sm', label: 'Sedang (SM)' },
                      { id: 'base', label: 'Standar (MD)' },
                      { id: 'lg', label: 'Besar (LG)' },
                      { id: 'xl', label: 'Ekstra (XL)' }
                    ].map(fnt => (
                      <button
                        key={fnt.id}
                        type="button"
                        onClick={() => setScheduleForm({ ...scheduleForm, marqueeFontSize: fnt.id as any })}
                        className={`p-2 rounded-lg text-center border text-[11px] font-bold transition-all cursor-pointer ${
                          (scheduleForm.marqueeFontSize || 'lg') === fnt.id
                            ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        <div className="text-[10px] font-bold">{fnt.label}</div>
                      </button>
                    ))}
                  </div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                    Pilih ukuran huruf agar proporsional dengan panjang kalimat Anda.
                  </span>
                </div>

              </div>

              {/* OPSI 5: KATEGORI & LABEL BADGE */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* Badge Category / Tag */}
                <div className="space-y-2 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                    Kategori / Tag Badge
                  </label>
                  <input
                    type="text"
                    value={scheduleForm.marqueeBadgeIcon || ''}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, marqueeBadgeIcon: e.target.value })}
                    className="ui-input w-full font-bold"
                    placeholder="Contoh: PENGUMUMAN, INFO, AGENDA, DISIPLIN..."
                  />
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                    Kategori singkat yang muncul di samping teks pengumuman.
                  </span>
                </div>

                {/* Badge Text */}
                <div className="space-y-2 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                    Teks Label Badge
                  </label>
                  <input
                    type="text"
                    value={scheduleForm.marqueeBadgeText || 'PENGUMUMAN'}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, marqueeBadgeText: e.target.value })}
                    className="ui-input w-full font-bold uppercase"
                    placeholder="Contoh: PENGUMUMAN, HARI RAYA..."
                  />
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                    Teks lencana utama yang ditampilkan pada banner.
                  </span>
                </div>

              </div>

              {/* OPSI 6: EDIT ISI TEKS BERJALAN SESI MASUK & SESI PULANG */}
              <div className="space-y-4 pt-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                      6. Isi Kalimat Running Text (Sesi Masuk & Sesi Pulang)
                    </label>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Tentukan pesan yang tampil di layar saat jam kedatangan pagi vs saat jam kepulangan siang/sore.
                    </p>
                  </div>

                  {/* Switcher Edit Tab */}
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => setMarqueeActiveEditTab('entry')}
                      className={`px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        marqueeActiveEditTab === 'entry'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <span>Sesi Masuk</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMarqueeActiveEditTab('exit')}
                      className={`px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        marqueeActiveEditTab === 'exit'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <span>Sesi Pulang</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMarqueeActiveEditTab('all')}
                      className={`px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        marqueeActiveEditTab === 'all'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <span>Umum / Cadangan</span>
                    </button>
                  </div>
                </div>

                {/* 1. Teks Sesi Masuk */}
                {(marqueeActiveEditTab === 'entry' || marqueeActiveEditTab === 'all') && (
                  <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-50/20 dark:bg-emerald-950/20 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                        <span>Teks Berjalan Sesi Masuk (Pagi)</span>
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setScheduleForm({ ...scheduleForm, announcementTextEntry: (scheduleForm.announcementTextEntry || scheduleForm.announcementText || '').toUpperCase() })}
                          className="px-2 py-0.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded text-[10px] text-emerald-700 dark:text-emerald-300 font-bold cursor-pointer"
                        >
                          HURUF BESAR
                        </button>
                        <button
                          type="button"
                          onClick={() => setScheduleForm({ ...scheduleForm, announcementTextEntry: `${scheduleForm.announcementTextEntry || scheduleForm.announcementText || ''} • ` })}
                          className="px-2 py-0.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded text-[10px] text-amber-700 dark:text-amber-300 font-bold cursor-pointer"
                        >
                          + Titik (•)
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={3}
                      value={scheduleForm.announcementTextEntry ?? scheduleForm.announcementText}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, announcementTextEntry: e.target.value })}
                      className="w-full bg-white dark:bg-slate-900 border border-emerald-500/40 rounded-lg p-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 font-sans shadow-inner"
                      placeholder="Tuliskan ucapan selamat pagi dan instruksi tap kartu saat siswa/guru datang..."
                      required
                    />
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>Panjang Teks Masuk: <strong className="font-mono tabular-nums">{(scheduleForm.announcementTextEntry ?? scheduleForm.announcementText)?.length || 0}</strong> karakter</span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold font-mono tabular-nums">Tampil pada jam {scheduleForm.entryStartTime} - {scheduleForm.exitStartTime} WIB</span>
                    </div>
                  </div>
                )}

                {/* 2. Teks Sesi Pulang */}
                {(marqueeActiveEditTab === 'exit' || marqueeActiveEditTab === 'all') && (
                  <div className="p-4 rounded-xl border border-blue-500/30 bg-blue-50/20 dark:bg-blue-950/20 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                        <span>Teks Berjalan Sesi Pulang (Siang / Sore)</span>
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setScheduleForm({ ...scheduleForm, announcementTextExit: (scheduleForm.announcementTextExit || scheduleForm.announcementText || '').toUpperCase() })}
                          className="px-2 py-0.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded text-[10px] text-slate-700 dark:text-slate-300 font-bold cursor-pointer"
                        >
                          HURUF BESAR
                        </button>
                        <button
                          type="button"
                          onClick={() => setScheduleForm({ ...scheduleForm, announcementTextExit: `${scheduleForm.announcementTextExit || scheduleForm.announcementText || ''} • ` })}
                          className="px-2 py-0.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded text-[10px] text-amber-700 dark:text-amber-300 font-bold cursor-pointer"
                        >
                          + Titik (•)
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={3}
                      value={scheduleForm.announcementTextExit ?? scheduleForm.announcementText}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, announcementTextExit: e.target.value })}
                      className="w-full bg-white dark:bg-slate-900 border border-blue-500/40 rounded-lg p-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 font-sans shadow-inner"
                      placeholder="Tuliskan ucapan selamat jalan / hati-hati di perjalanan saat kepulangan..."
                      required
                    />
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>Panjang Teks Pulang: <strong className="font-mono tabular-nums">{(scheduleForm.announcementTextExit ?? scheduleForm.announcementText)?.length || 0}</strong> karakter</span>
                      <span className="text-blue-600 dark:text-blue-400 font-semibold font-mono tabular-nums">Tampil pada jam {scheduleForm.exitStartTime} - {scheduleForm.exitEndTime || '17:00'} WIB</span>
                    </div>
                  </div>
                )}

                {/* 3. Teks Cadangan / Fallback Umum */}
                {marqueeActiveEditTab === 'all' && (
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 space-y-2">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <span>Teks Pengumuman Cadangan (Fallback General)</span>
                    </label>
                    <textarea
                      rows={2}
                      value={scheduleForm.announcementText}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, announcementText: e.target.value })}
                      className="ui-input w-full h-auto p-3 font-sans placeholder-slate-400"
                      placeholder="Teks umum default jika teks sesi masuk atau pulang kosong..."
                    />
                  </div>
                )}
              </div>

              {/* SAVE BUTTON & ACTION BAR */}
              <div className="pt-3 flex items-center">
                <button
                  type="submit"
                  className="h-10 px-6 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Simpan & Siarkan ke Monitor</span>
                </button>
              </div>
            </form>
          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB: PENGATURAN - SIMULATOR & DEBUGGING RFID */}
      {/* ========================================================================= */}
      {activeTab === 'rfid_simulator' && (
        <div className="space-y-5 w-full">
          {/* Header directly on canvas */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200/60 dark:border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Radio className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Simulator & Debugging RFID Kiosk
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Uji coba virtual tap kartu RFID, evaluasi respon modal, dan pengujian gerbang
                </p>
              </div>
            </div>
            <div>
              {scheduleForm.manualGateOverride ? (
                <div className="flex items-center gap-2 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/40 px-3 py-1.5 rounded-lg text-amber-800 dark:text-amber-300 text-xs font-bold font-mono">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                  <span>OVERRIDE AKTIF: BEBAS TAP 24/7</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 px-3 py-1.5 rounded-lg text-emerald-800 dark:text-emerald-300 text-xs font-bold font-mono">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>STATUS NORMAL: SESUAI JADWAL</span>
                </div>
              )}
            </div>
          </div>

          {/* 1. KONTROL MANUAL OVERRIDE GERBANG */}
          <div className="ui-card p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Unlock className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                  <span>Buka Kunci Sesi Gerbang (Manual Override Uji Coba)</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
                  Di luar jam operasional (lewat batas jam tap pulang), monitor Kiosk beralih ke layar Standby jam digital & pengumuman sekolah tanpa tombol tap kartu. Aktifkan opsi ini untuk mengabaikan batasan jam agar kartu RFID fisik atau simulator dapat diuji coba kapan saja.
                </p>
              </div>
              <button
                type="button"
                onClick={handleToggleManualGateOverride}
                className={`h-10 px-4 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center gap-2 shrink-0 shadow-sm ${
                  scheduleForm.manualGateOverride
                    ? 'bg-amber-600 hover:bg-amber-700 text-white'
                    : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700'
                }`}
              >
                {scheduleForm.manualGateOverride ? (
                  <>
                    <Lock className="w-4 h-4 text-white" />
                    <span>Kunci Kembali (Ikuti Jadwal Normal)</span>
                  </>
                ) : (
                  <>
                    <Unlock className="w-4 h-4 text-amber-500" />
                    <span>Buka Kunci Sesi Gerbang Sekarang</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 2. FORM SIMULATOR TAP KARTU */}
          <div className="ui-card p-5 space-y-5">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Panel Eksekusi Uji Coba Tap Kartu</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Pilih siswa dari database atau masukkan nomor UID kartu untuk menguji validasi kehadiran, perhitungan keterlambatan, dan melihat pop-up hasil yang muncul di Kiosk.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Target Siswa */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Pilih Siswa Terdaftar:
                </label>
                <select
                  value={simulatorSelectedStudentId}
                  onChange={(e) => {
                    setSimulatorSelectedStudentId(e.target.value);
                    if (e.target.value) {
                      const std = students.find(s => s.id === e.target.value);
                      if (std?.rfidUid) setSimulatorManualUid(std.rfidUid);
                    }
                  }}
                  className="ui-input w-full text-xs cursor-pointer"
                >
                  <option value="">-- Atau Input Manual UID Di Bawah --</option>
                  {students.map(std => (
                    <option key={std.id} value={std.id}>
                      {std.name} ({std.class}) - UID: {std.rfidUid || 'Belum Terdaftar'}
                    </option>
                  ))}
                </select>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                  Memilih siswa akan otomatis menyalin nomor UID RFID miliknya.
                </span>
              </div>

              {/* Manual UID Input */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nomor UID Kartu RFID (Hex / Dec):
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={simulatorManualUid}
                    onChange={(e) => {
                      setSimulatorManualUid(e.target.value);
                      setSimulatorSelectedStudentId('');
                    }}
                    placeholder="Contoh: 0014283941 atau A1B2C3D4"
                    className="ui-input w-full font-mono text-xs"
                  />
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      const registered = students.find(s => s.rfidUid);
                      if (registered) {
                        setSimulatorSelectedStudentId(registered.id);
                        setSimulatorManualUid(registered.rfidUid);
                      } else {
                        setSimulatorManualUid('0014283941');
                      }
                    }}
                    className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded text-[10px] font-medium cursor-pointer"
                  >
                    Sampel Siswa Terdaftar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSimulatorSelectedStudentId('');
                      setSimulatorManualUid('9999999999');
                    }}
                    className="px-2 py-0.5 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 rounded text-[10px] font-medium cursor-pointer"
                  >
                    Sampel Kartu Baru (Non-Reg)
                  </button>
                </div>
              </div>

              {/* Lokasi Gerbang */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Lokasi Gerbang Kiosk:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSimulatorGate('pintu_depan')}
                    className={`h-10 rounded-lg text-center border text-xs font-medium transition-colors cursor-pointer ${
                      simulatorGate === 'pintu_depan'
                        ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    Pintu Depan
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimulatorGate('pintu_belakang')}
                    className={`h-10 rounded-lg text-center border text-xs font-medium transition-colors cursor-pointer ${
                      simulatorGate === 'pintu_belakang'
                        ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    Pintu Belakang
                  </button>
                </div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                  Simulasikan perangkat scanner RFID yang menerima sinyal kartu.
                </span>
              </div>
            </div>

            <div className="pt-2 flex justify-start">
              <button
                type="button"
                onClick={handleExecuteSimulatedTap}
                className="h-10 px-5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium flex items-center gap-2 cursor-pointer shadow-sm transition-colors"
              >
                <Radio className="w-4 h-4 animate-pulse" />
                <span>Eksekusi Tap Kartu & Tinjau Modal Hasil</span>
              </button>
            </div>
          </div>

          {/* 3. LOG HASIL SIMULASI SESI INI */}
          <div className="ui-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                  <span>Log Riwayat Uji Coba Tap ({simulatorLogs.length} Catatan)</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Daftar eksekusi pengujian tap kartu RFID yang telah dicoba pada sesi admin saat ini.
                </p>
              </div>
              {simulatorLogs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSimulatorLogs([])}
                  className="h-8 px-3 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium cursor-pointer transition-colors"
                >
                  Bersihkan Log
                </button>
              )}
            </div>

            <div className="border border-slate-200/90 dark:border-slate-700/80 rounded-xl overflow-hidden overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700 dark:text-slate-200">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-slate-700/80 text-[11px]">
                  <tr>
                    <th className="py-2.5 px-3">Waktu</th>
                    <th className="py-2.5 px-3">UID Kartu</th>
                    <th className="py-2.5 px-3">Nama Target</th>
                    <th className="py-2.5 px-3">Peran</th>
                    <th className="py-2.5 px-3">Gerbang</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Respon Sistem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700/60 font-medium">
                  {simulatorLogs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400 dark:text-slate-500">
                        Belum ada pengujian tap kartu. Pilih siswa atau masukkan nomor UID di atas lalu klik &ldquo;Eksekusi Tap Kartu&rdquo;.
                      </td>
                    </tr>
                  ) : (
                    simulatorLogs.map(log => (
                      <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-3 font-mono font-bold whitespace-nowrap">
                          {log.timestamp} WIB
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                            {log.uid}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                          {log.name}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                            {log.role}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 dark:text-slate-400">
                          {log.gate}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold border ${
                            log.success
                              ? log.status === 'TERLAMBAT'
                                ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30'
                                : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30'
                              : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/30'
                          }`}>
                            {log.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 text-[11px] max-w-xs truncate">
                          {log.reason || '-'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 8: BACKUP & DATABASE CLOUD (MULTI-DEVICE FIRESTORE PERSISTENCE) */}
      {/* ========================================================================= */}
      {activeTab === 'backup' && (
        <div className="space-y-5">
          {/* Page Header directly on canvas */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200/60 dark:border-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Database Cloud & Cadangan
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Multi-device Google Cloud Firestore persistence dan manajemen backup data
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsOfflineModalOpen(true)}
                className={`h-10 px-3.5 rounded-lg text-xs font-medium border flex items-center gap-2 cursor-pointer transition-colors shadow-sm ${
                  offlinePendingCount > 0
                    ? 'bg-amber-50 dark:bg-amber-500/20 hover:bg-amber-100 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-500/40 ring-1 ring-amber-400/50'
                    : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                }`}
              >
                <WifiOff className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                <span>Auto-Save Offline</span>
                {offlinePendingCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-black font-mono tabular-nums">
                    {offlinePendingCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={refreshAllData}
                className="h-10 px-3.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/60 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 flex items-center gap-2 cursor-pointer transition-colors shadow-sm"
              >
                <RefreshCw className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                <span>Sinkronisasi Ulang</span>
              </button>
            </div>
          </div>

          {/* Cloud Database Status Card */}
          <div className="ui-card p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">Database Cloud Real-Time (Firestore)</h3>
                    <span className="px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/40 text-[10px] font-mono font-bold rounded-md flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      AKTIF & TERHUBUNG
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Data tidak lagi hanya tersimpan di browser lokal. Seluruh perangkat dapat membaca dan menulis data secara bersamaan.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40">
                <span className="text-slate-500 dark:text-slate-400 block text-[10px] uppercase font-semibold">Akses Multi-Perangkat</span>
                <strong className="text-slate-900 dark:text-white font-bold block mt-0.5">Laptop, Tablet, HP & Kiosk</strong>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Data sinkron waktu nyata saat kartu dipindai</p>
              </div>
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40">
                <span className="text-slate-500 dark:text-slate-400 block text-[10px] uppercase font-semibold">Penyimpanan Terpusat</span>
                <strong className="text-blue-600 dark:text-blue-400 font-bold block mt-0.5 font-mono tabular-nums">{students.length} Siswa • {classes.length} Kelas</strong>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Tersimpan aman di Google Cloud Firestore</p>
              </div>
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40">
                <span className="text-slate-500 dark:text-slate-400 block text-[10px] uppercase font-semibold">Offline Resilience</span>
                <strong className="text-slate-900 dark:text-white font-bold block mt-0.5">Cache Lokal Otomatis</strong>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Kiosk tetap bisa tap jika koneksi internet terputus</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            
            {/* Download Backup Section */}
            <div className="ui-card p-5 space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Download className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">Cadangkan Database (Backup JSON)</h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Unduh seluruh snapshot database ke komputer/laptop</p>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Fitur ini akan menghasilkan berkas cadangan terenkripsi berformat <code className="text-emerald-600 dark:text-emerald-400 font-mono">.json</code> yang berisi seluruh data siswa, NISN, UID kartu RFID, daftar kelas, jadwal sekolah, dan seluruh riwayat absensi.
                </p>

                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40 space-y-1.5 text-xs">
                  <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">Ringkasan Data yang Akan Dicadangkan:</span>
                  <div className="grid grid-cols-3 gap-2 font-mono pt-1">
                    <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center">
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Siswa</span>
                      <strong className="text-sm text-blue-600 dark:text-blue-400 font-mono tabular-nums">{students.length}</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center">
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Kelas</span>
                      <strong className="text-sm text-blue-600 dark:text-blue-400 font-mono tabular-nums">{classes.length}</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center">
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Log Absen</span>
                      <strong className="text-sm text-amber-600 dark:text-amber-400 font-mono tabular-nums">{attendanceRecords.length}</strong>
                    </div>
                  </div>
                </div>
              </div>

              <button
                onClick={() => {
                  AttendanceStorage.downloadBackupFile();
                  showToast('Berkas cadangan database berhasil diunduh!');
                }}
                className="h-10 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-medium flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer w-full"
              >
                <Download className="w-4 h-4" />
                <span>Unduh File Cadangan Database (.JSON)</span>
              </button>
            </div>

            {/* Restore Database Section */}
            <div className="ui-card p-5 space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <UploadCloud className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">Pulihkan Database (Restore JSON)</h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Unggah berkas cadangan untuk memulihkan seluruh data</p>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Pilih file cadangan <code className="text-amber-600 dark:text-amber-400 font-mono">.json</code> yang sebelumnya pernah Anda unduh. Sistem akan memvalidasi struktur data dan memperbarui database Cloud serta perangkat lokal.
                </p>

                {/* Upload File Input */}
                <div className="p-4 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500/60 text-center space-y-2 transition-colors">
                  <input
                    type="file"
                    id="restore-file-input"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = (loadEvt) => {
                        try {
                          const parsed = JSON.parse(loadEvt.target?.result as string);
                          if (!parsed || !parsed.data || !Array.isArray(parsed.data.students)) {
                            alert('Format file cadangan tidak valid!');
                            return;
                          }
                          setRestorePreview(parsed);
                        } catch (err) {
                          alert('Gagal membaca file JSON: Format rusak!');
                        }
                      };
                      reader.readAsText(file);
                    }}
                  />
                  <label
                    htmlFor="restore-file-input"
                    className="flex flex-col items-center justify-center cursor-pointer py-1"
                  >
                    <Upload className="w-7 h-7 text-slate-400 mb-1.5" />
                    <span className="text-xs font-bold text-slate-800 dark:text-white">Pilih File Cadangan (.JSON)</span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">atau seret file ke area ini</span>
                  </label>
                </div>

                {/* Preview Box if file selected */}
                {restorePreview && (
                  <div className="border border-emerald-500/40 bg-emerald-50/20 dark:bg-emerald-950/20 rounded-xl p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-300">
                      <span className="font-bold uppercase text-[10px]">Ringkasan File Cadangan:</span>
                      <button
                        onClick={() => setRestorePreview(null)}
                        className="text-[10px] text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                    <div className="text-[11px] text-slate-700 dark:text-slate-300 space-y-1">
                      <p><strong>Sekolah:</strong> {restorePreview.schoolName || restorePreview.data?.schedule?.schoolName || '-'}</p>
                      <p><strong>Waktu Ekspor:</strong> {new Date(restorePreview.exportDate).toLocaleString('id-ID')}</p>
                      <p><strong>Isi Data:</strong> <span className="font-mono tabular-nums">{restorePreview.data?.students?.length || 0}</span> Siswa, <span className="font-mono tabular-nums">{restorePreview.data?.classes?.length || 0}</span> Kelas, <span className="font-mono tabular-nums">{restorePreview.data?.attendanceRecords?.length || 0}</span> Log Absensi</p>
                    </div>
                  </div>
                )}
              </div>

              {restorePreview ? (
                <button
                  disabled={isRestoring}
                  onClick={async () => {
                    if (!confirm(`Konfirmasi: Pulihkan database sekarang? Seluruh data (${restorePreview.data?.students?.length || 0} siswa) akan dimuat ke Cloud Firestore.`)) {
                      return;
                    }
                    setIsRestoring(true);
                    const res = await AttendanceStorage.restoreBackupData(restorePreview);
                    setIsRestoring(false);
                    if (res.success) {
                      setRestorePreview(null);
                      refreshAllData();
                      showToast(res.message);
                    } else {
                      alert(res.message);
                    }
                  }}
                  className="h-10 w-full bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs rounded-lg shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${isRestoring ? 'animate-spin' : ''}`} />
                  <span>{isRestoring ? 'Memulihkan Data ke Cloud...' : 'Konfirmasi & Pulihkan Database'}</span>
                </button>
              ) : (
                <button
                  disabled
                  className="h-10 w-full bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 font-medium text-xs rounded-lg flex items-center justify-center gap-2 cursor-not-allowed"
                >
                  <UploadCloud className="w-4 h-4" />
                  <span>Pilih File Terlebih Dahulu</span>
                </button>
              )}
            </div>
          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB: KELOLA AKUN PENGGUNA SISTEM & HAK AKSES (CRUD SYSTEM USERS) */}
      {/* ========================================================================= */}
      {activeTab === 'users' && (
        <UserManagement
          showToast={showToast}
          currentUsername={currentUser?.username}
        />
      )}

      {/* ========================================================================= */}
      {/* TAB: ARSIP AKADEMIK & ALUMNI LULUS (TAHUN AJARAN ROLLOVER & REKAP TAHUNAN) */}
      {/* ========================================================================= */}
      {activeTab === 'alumni_archive' && (
        <ErrorBoundary fallbackTitle="Arsip Akademik Belum Dapat Ditampilkan">
          <AlumniArchiveManagement
            showToast={showToast}
            onOpenRolloverModal={() => setIsAcademicRolloverModalOpen(true)}
          />
        </ErrorBoundary>
      )}

      {/* ========================================================================= */}
      {/* TAB: REKAP MATRIKS BULANAN PER KELAS (BLANGKO ABSENSI TANGGAL 1 - 31)    */}
      {/* ========================================================================= */}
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

      {/* ========================================================================= */}
      {/* TAB: REKAP MATRIKS BULANAN GURU & PTK (BLANGKO ABSENSI TANGGAL 1 - 31)   */}
      {/* ========================================================================= */}
      {activeTab === 'teacher_monthly_matrix' && (
        <ErrorBoundary fallbackTitle="Matriks Bulanan Guru Belum Dapat Ditampilkan">
          <TeacherMonthlyMatrixReport
            teachers={teachers}
            records={teacherAttendanceRecords}
            schedule={schedule}
          />
        </ErrorBoundary>
      )}

      {/* ========================================================================= */}
      {/* TAB: URUTAN & PERINGKAT GURU / KARYAWAN (TOP TERPAGI & TERLAMBAT)       */}
      {/* ========================================================================= */}
      {activeTab === 'teacher_leaderboard' && (
        <ErrorBoundary fallbackTitle="Peringkat Guru Belum Dapat Ditampilkan">
          <TeacherLeaderboard
            teachers={teachers}
            onNavigateTab={(tab) => setActiveTab(tab as any)}
          />
        </ErrorBoundary>
      )}

      {/* ========================================================================= */}
      {/* STUDENT ADD/EDIT MODAL */}
      {/* ========================================================================= */}
      {isStudentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-4 text-left">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                {editingStudent ? 'Edit Biodata & Kartu Siswa' : 'Tambah Siswa Baru'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Lengkapi identitas siswa dan nomor kartu RFID presensi resmi sekolah.
              </p>
            </div>

            <form onSubmit={handleSaveStudent} className="space-y-4">
              
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Nama Lengkap Siswa *</label>
                <input
                  type="text"
                  value={studentForm.name}
                  onChange={(e) => setStudentForm({ ...studentForm, name: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                  placeholder="e.g. Ahmad Rizky Pratama"
                  required
                />
                {studentValidation.fieldErrors.name && (
                  <p className="text-amber-500 text-[11px] font-medium mt-1.5 flex items-start gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{studentValidation.fieldErrors.name}</span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">NIS (Nomor Induk)</label>
                  <input
                    type="text"
                    value={studentForm.nis}
                    onChange={(e) => setStudentForm({ ...studentForm, nis: normalizeCode(e.target.value) })}
                    className={`w-full bg-slate-50 dark:bg-[#0B1120] border rounded-lg px-3.5 h-10 text-xs font-mono font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40 ${
                      studentValidation.fieldErrors.nis 
                        ? 'border-rose-500 text-rose-600 dark:text-rose-400 focus:border-rose-500' 
                        : 'border-slate-300 dark:border-slate-700 focus:border-blue-500'
                    }`}
                    placeholder="e.g. 26270115"
                  />
                  {studentValidation.fieldErrors.nis && (
                    <p className="text-rose-500 text-[11px] font-medium mt-1 flex items-start gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{studentValidation.fieldErrors.nis}</span>
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">NISN (Nasional)</label>
                  <input
                    type="text"
                    value={studentForm.nisn}
                    onChange={(e) => setStudentForm({ ...studentForm, nisn: normalizeCode(e.target.value) })}
                    className={`w-full bg-slate-50 dark:bg-[#0B1120] border rounded-lg px-3.5 h-10 text-xs font-mono font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40 ${
                      studentValidation.fieldErrors.nisn 
                        ? 'border-rose-500 text-rose-600 dark:text-rose-400 focus:border-rose-500' 
                        : 'border-slate-300 dark:border-slate-700 focus:border-blue-500'
                    }`}
                    placeholder="e.g. 0068492011"
                  />
                  {studentValidation.fieldErrors.nisn && (
                    <p className="text-rose-500 text-[11px] font-medium mt-1 flex items-start gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{studentValidation.fieldErrors.nisn}</span>
                    </p>
                  )}
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Kelas *</label>
                    <button
                      type="button"
                      onClick={() => {
                        setAddClassMode('single');
                        setIsAddClassModalOpen(true);
                      }}
                      className="text-[11px] text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 font-semibold cursor-pointer"
                    >
                      + Tambah Kelas
                    </button>
                  </div>
                  <select
                    value={studentForm.class}
                    onChange={(e) => setStudentForm({ ...studentForm, class: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 font-medium cursor-pointer"
                    required
                  >
                    {uniqueClasses.map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Jenis Kelamin</label>
                  <select
                    value={studentForm.gender}
                    onChange={(e) => setStudentForm({ ...studentForm, gender: e.target.value as 'L' | 'P' })}
                    className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 cursor-pointer"
                  >
                    <option value="L">Laki-laki (L)</option>
                    <option value="P">Perempuan (P)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">RFID Tag UID *</label>
                  <input
                    type="text"
                    value={studentForm.rfidUid}
                    onChange={(e) => setStudentForm({ ...studentForm, rfidUid: normalizeCode(e.target.value) })}
                    className={`w-full bg-slate-50 dark:bg-[#0B1120] border rounded-lg px-3.5 h-10 text-xs font-mono font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40 ${
                      studentValidation.fieldErrors.rfidUid 
                        ? 'border-rose-500 text-rose-600 dark:text-rose-400 focus:border-rose-500' 
                        : 'border-slate-300 dark:border-slate-700 focus:border-blue-500'
                    }`}
                    placeholder="e.g. 0008451293 atau A34F221C"
                    required
                  />
                  {studentValidation.fieldErrors.rfidUid && (
                    <p className="text-rose-500 text-[11px] font-medium mt-1 flex items-start gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{studentValidation.fieldErrors.rfidUid}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* FOTO PROFIL SECTION WITH FILE UPLOAD & PREVIEW */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Foto Profil Siswa (Pasfoto 3x4)</label>
                
                <div className="flex items-center gap-4">
                  {/* Photo Preview - Pasfoto 3x4 Ratio */}
                  <div className="relative group shrink-0">
                    <UserAvatar
                      name={studentForm.name || 'Siswa'}
                      avatarUrl={studentForm.avatarUrl}
                      gender={studentForm.gender}
                      role="SISWA"
                      size="lg"
                      shape="passport"
                    />
                    {studentForm.avatarUrl && (
                      <button
                        type="button"
                        onClick={() => setStudentForm({ ...studentForm, avatarUrl: '' })}
                        className="absolute -top-1.5 -right-1.5 p-1 bg-rose-600 hover:bg-rose-500 text-white rounded shadow transition-colors cursor-pointer"
                        title="Hapus foto"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  {/* Upload Actions */}
                  <div className="flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="flex items-center gap-1.5 px-3.5 h-9 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer transition-colors shadow-sm">
                        <UploadCloud className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Upload File Foto (JPG/PNG)</span>
                        <input
                          type="file"
                          accept="image/png, image/jpeg, image/jpg, image/webp"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              try {
                                const compressedBase64 = await processAndCompressImage(file, 256, 256, 0.82);
                                setStudentForm(prev => ({ ...prev, avatarUrl: compressedBase64 }));
                                showToast('Foto siswa berhasil diunggah & siap disimpan ke database!');
                              } catch (err: any) {
                                alert(err.message || 'Gagal memproses file foto');
                              }
                            }
                          }}
                        />
                      </label>
                    </div>

                    {/* URL Input */}
                    <div className="relative">
                      <input
                        type="text"
                        value={studentForm.avatarUrl}
                        onChange={(e) => setStudentForm({ ...studentForm, avatarUrl: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3 h-9 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                        placeholder="Atau tempel URL foto lokal/CDN (https://...)"
                      />
                    </div>
                  </div>
                </div>

                {/* Quick Avatar Presets */}
                <div className="flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-700/80 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Format Pasfoto:</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300 font-medium">Rasio 3:4 Resmi</span>
                  <span className="text-slate-300 dark:text-slate-600">/</span>
                  <button
                    type="button"
                    onClick={() => setStudentForm({ ...studentForm, avatarUrl: '' })}
                    className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700 text-[10px] cursor-pointer transition-colors"
                  >
                    Gunakan Monogram Inisial
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsStudentModalOpen(false)}
                  className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer transition-colors"
                >
                  Batal
                </button>
                
                <button
                  type="submit"
                  disabled={studentValidation.blocked}
                  className={`h-10 px-5 rounded-lg text-xs font-medium transition-colors shadow-sm cursor-pointer ${
                    studentValidation.blocked 
                      ? 'opacity-50 cursor-not-allowed bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-600 border border-slate-300 dark:border-slate-700' 
                      : 'bg-blue-600 hover:bg-blue-700 text-white'
                  }`}
                >
                  Simpan Siswa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL KONFIRMASI NAMA DUPLIKAT (SOFT WARNING) */}
      {/* ========================================================================= */}
      {studentNameWarningConfirm && studentNameWarningConfirm.isOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#151F32] border border-amber-300 dark:border-amber-500/40 rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 text-left text-slate-900 dark:text-slate-100">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center shrink-0 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Konfirmasi Duplikasi Nama Siswa</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {studentNameWarningConfirm.message}
                </p>
              </div>
            </div>

            <div className="p-3 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 rounded-xl text-xs text-amber-800 dark:text-amber-300 leading-normal">
              Sistem mendeteksi siswa lain memiliki nama yang sama dengan nomor NIS/NISN yang berbeda. Apakah Anda yakin ingin tetap menyimpan siswa ini?
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setStudentNameWarningConfirm(null)}
                className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  studentNameWarningConfirm.action();
                }}
                className="h-10 px-5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-medium shadow-sm cursor-pointer transition-colors"
              >
                Tetap Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: TAMBAH KELAS (SATUAN / MASSAL) */}
      {/* ========================================================================= */}
      {isAddClassModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-4 text-left text-slate-900 dark:text-slate-100">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200/60 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">Tambah Data Kelas Baru</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Pilih metode input satuan atau sekaligus banyak (massal)</p>
                </div>
              </div>
              <button
                onClick={() => setIsAddClassModalOpen(false)}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-2 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setAddClassMode('single')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  addClassMode === 'single'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                + Tambah 1 Kelas
              </button>
              <button
                type="button"
                onClick={() => setAddClassMode('batch')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  addClassMode === 'batch'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                + Tambah Banyak (Massal)
              </button>
            </div>

            {addClassMode === 'single' ? (
              <form onSubmit={handleAddSingleClass} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Nama Kelas *
                  </label>
                  <input
                    type="text"
                    value={singleClassName}
                    onChange={(e) => setSingleClassName(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 text-xs font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                    placeholder="Contoh: X RPL 1, XI MIPA 2, XII OTKP 3"
                    autoFocus
                    required
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Format disarankan: [Tingkat] [Jurusan] [Nomor], contoh: <span className="text-blue-600 dark:text-blue-400 font-mono font-semibold">X RPL 1</span>
                  </p>
                </div>

                {/* Quick chip suggestions */}
                <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Contoh format cepat:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {['X RPL 1', 'XI TKJ 1', 'XII OTKP 1', 'X MIPA 1', 'XI IPS 2'].map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setSingleClassName(chip)}
                        className="px-2.5 py-1 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-md text-[11px] font-mono cursor-pointer transition-colors"
                      >
                        + {chip}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setIsAddClassModalOpen(false)}
                    className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer transition-colors"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="h-10 px-5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium shadow-sm transition-colors cursor-pointer"
                  >
                    Simpan Kelas
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleAddBatchClasses} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Daftar Nama Kelas (Pisahkan dengan Baris Baru atau Koma) *
                  </label>
                  <textarea
                    rows={6}
                    value={batchClassInput}
                    onChange={(e) => setBatchClassInput(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg p-3 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 leading-relaxed"
                    placeholder={`X RPL 1\nX RPL 2\nXI TKJ 1\nXI TKJ 2\nXII AKL 1\nXII AKL 2`}
                    autoFocus
                    required
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Anda dapat menyalin daftar nama kelas langsung dari Excel, Google Sheets, atau notepad.
                  </p>
                </div>

                <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setIsAddClassModalOpen(false)}
                    className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer transition-colors"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="h-10 px-5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium shadow-sm transition-colors cursor-pointer"
                  >
                    Tambah Semua Kelas
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: BULK DELETE KELAS */}
      {/* ========================================================================= */}
      {/* ========================================================================= */}
      {/* MODAL: BULK DELETE KELAS */}
      {/* ========================================================================= */}
      {isBulkDeleteClassModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-[#151F32] border border-rose-300 dark:border-rose-500/30 rounded-2xl shadow-2xl p-6 max-w-lg w-full space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Konfirmasi Hapus Massal Kelas</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Tindakan ini akan menghapus {selectedClassNames.length} kelas terpilih</p>
              </div>
            </div>

            {/* List of classes to be deleted */}
            <div className="p-3.5 bg-slate-50 dark:bg-[#0B1120] rounded-xl border border-slate-200 dark:border-slate-700/80 max-h-40 overflow-y-auto space-y-2">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                Daftar Kelas yang akan dihapus:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {selectedClassNames.map((cls) => {
                  const studentCount = classStudentCounts[cls] || 0;
                  return (
                    <span
                      key={cls}
                      className="px-2.5 py-1 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-lg text-xs font-mono font-semibold flex items-center gap-1.5"
                    >
                      <span>{cls}</span>
                      {studentCount > 0 && (
                        <span className="px-1.5 py-0.5 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20 rounded text-[10px]">
                          {studentCount} siswa
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Warning if there are students in the classes */}
            {(() => {
              const totalAffectedStudents = selectedClassNames.reduce((acc, cls) => acc + (classStudentCounts[cls] || 0), 0);
              return (
                <div className="space-y-3">
                  {totalAffectedStudents > 0 ? (
                    <div className="p-3.5 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 rounded-xl text-xs space-y-2 text-amber-800 dark:text-amber-300">
                      <p className="font-semibold flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                        <span>Terdapat total {totalAffectedStudents} siswa di dalam kelas-kelas ini!</span>
                      </p>
                      <label className="flex items-start gap-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={deleteClassWithStudents}
                          onChange={(e) => setDeleteClassWithStudents(e.target.checked)}
                          className="mt-0.5 rounded border-slate-300 dark:border-slate-700 text-rose-600 focus:ring-rose-500 w-4 h-4 cursor-pointer"
                        />
                        <span>
                          <strong>Hapus juga seluruh data siswa</strong> di kelas tersebut dari database. (Jika tidak dicentang, data siswa tetap ada namun tanpa kelas).
                        </span>
                      </label>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Seluruh kelas yang dipilih kosong (0 siswa), aman untuk dihapus.
                    </p>
                  )}
                </div>
              );
            })()}

            <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setIsBulkDeleteClassModalOpen(false);
                  setDeleteClassWithStudents(false);
                }}
                className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmBulkDeleteClasses}
                className="h-10 px-5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-medium shadow-sm transition-colors cursor-pointer"
              >
                Ya, Hapus ({selectedClassNames.length}) Kelas Sekarang
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: UBAH / RENAME NAMA KELAS */}
      {/* ========================================================================= */}
      {editingClassModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl p-6 max-w-md w-full space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Ubah Nama Kelas</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Ubah nama kelas "{editingClassModal.oldName}"</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingClassModal(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRenameClass} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Nama Kelas Baru *
                </label>
                <input
                  type="text"
                  value={editingClassModal.newName}
                  onChange={(e) => setEditingClassModal({ ...editingClassModal, newName: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-colors"
                  autoFocus
                  required
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                  Seluruh siswa dan data absensi yang saat ini berada di kelas <span className="text-blue-600 dark:text-blue-400 font-bold">{editingClassModal.oldName}</span> akan otomatis ter-update ke nama kelas baru ini.
                </p>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingClassModal(null)}
                  className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="h-10 px-5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium shadow-sm transition-colors cursor-pointer"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: KONFIRMASI RESET ABSENSI HARI INI */}
      {/* ========================================================================= */}
      {isResetTodayModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-[#151F32] border border-rose-300 dark:border-rose-500/30 rounded-2xl shadow-2xl p-6 max-w-md w-full space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Reset Absensi Hari Ini</h3>
                  <p className="text-xs text-rose-600 dark:text-rose-400">Konfirmasi Pembersihan Log Hari Ini</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsResetTodayModalOpen(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 bg-rose-50 dark:bg-rose-500/10 rounded-xl border border-rose-200 dark:border-rose-500/20 text-xs text-slate-700 dark:text-slate-300 space-y-2">
              <p className="font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                Tindakan ini akan menghapus seluruh rekaman tap masuk & pulang tanggal:
              </p>
              <div className="p-2.5 bg-white dark:bg-[#0B1120] rounded-lg text-center font-mono font-bold text-slate-900 dark:text-slate-100 text-sm border border-slate-200 dark:border-slate-700">
                {new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              </div>
              <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                <li>Cocok digunakan jika ada pengujian atau kesalahan pembacaan kartu RFID.</li>
                <li><strong className="text-emerald-600 dark:text-emerald-400">Aman:</strong> Data master siswa, kelas, nomor RFID, dan riwayat hari sebelumnya <strong>TIDAK</strong> akan terhapus.</li>
              </ul>
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsResetTodayModalOpen(false)}
                className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleResetTodayAttendance}
                className="h-10 px-5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-medium shadow-sm transition-colors cursor-pointer flex items-center gap-2"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Ya, Reset Absensi Hari Ini</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MIFARE SCANNER RECOGNITION MODAL */}
      <MifareScannerModal
        isOpen={isMifareScannerOpen}
        onClose={() => setIsMifareScannerOpen(false)}
        onStudentUpdated={refreshAllData}
      />

      {/* BULK IMPORT MODAL */}
      <BulkImportModal
        isOpen={isBulkImportOpen}
        onClose={() => setIsBulkImportOpen(false)}
        onSuccess={refreshAllData}
      />

      {/* MIFARE REGISTRATION GUIDE MODAL */}
      <MifareGuideModal
        isOpen={isMifareGuideOpen}
        onClose={() => setIsMifareGuideOpen(false)}
        onOpenScanner={() => setIsMifareScannerOpen(true)}
        onOpenBulkImport={() => setIsBulkImportOpen(true)}
      />

      {/* DAILY ARCHIVE RECAP & DAY ROLLOVER MODAL */}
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

      {/* OFFLINE AUTO-SAVE & RESILIENCE MODAL */}
      <OfflineSyncModal
        isOpen={isOfflineModalOpen}
        onClose={() => setIsOfflineModalOpen(false)}
        onSyncCompleted={refreshAllData}
      />

      {/* ACADEMIC YEAR ROLLOVER & PROMOTION WIZARD MODAL */}
      <AcademicRolloverModal
        isOpen={isAcademicRolloverModalOpen}
        onClose={() => setIsAcademicRolloverModalOpen(false)}
        onRolloverSuccess={(msg) => {
          refreshAllData();
          showToast(msg);
        }}
        currentSchedule={scheduleForm}
        adminName={currentUser?.name || 'Super Administrator'}
        onNavigateToStudents={() => setActiveTab('students')}
        onNavigateToAlumni={() => setActiveTab('alumni_archive')}
      />

      {/* MODAL: DETAIL RIWAYAT ABSENSI SISWA PER PERIODE */}
      {selectedStudentPeriodicDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl p-5 sm:p-6 max-w-3xl w-full space-y-5 relative my-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 font-bold shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {selectedStudentPeriodicDetail.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    NISN: <span className="font-mono text-slate-700 dark:text-slate-300 font-semibold">{selectedStudentPeriodicDetail.nisn || '-'}</span> · Kelas: <span className="text-blue-600 dark:text-blue-400 font-semibold">{selectedStudentPeriodicDetail.className}</span> · {periodTitleLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudentPeriodicDetail(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 4 KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700/80 rounded-xl p-3.5 space-y-1">
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">Total Hadir</span>
                <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">{selectedStudentPeriodicDetail.totalPresent} Hari</p>
              </div>
              <div className="bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700/80 rounded-xl p-3.5 space-y-1">
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">Tepat Waktu</span>
                <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">{selectedStudentPeriodicDetail.onTimeCount} Hari ({selectedStudentPeriodicDetail.punctualityRate}%)</p>
              </div>
              <div className="bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700/80 rounded-xl p-3.5 space-y-1">
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">Terlambat</span>
                <p className="text-xl font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums">{selectedStudentPeriodicDetail.lateCount} Hari</p>
              </div>
              <div className="bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700/80 rounded-xl p-3.5 space-y-1">
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">Total Menit Terlambat</span>
                <p className="text-xl font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums">+{selectedStudentPeriodicDetail.totalLateMinutes} m</p>
              </div>
            </div>

            {/* Daily History Table */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Catatan Presensi Harian ({selectedStudentPeriodicDetail.dailyLogs.length} Catatan)
              </h4>
              <div className="border border-slate-200 dark:border-slate-700/80 rounded-xl overflow-hidden max-h-72 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 dark:bg-slate-800/90 text-slate-600 dark:text-slate-400 uppercase text-[11px] font-semibold border-b border-slate-200 dark:border-slate-700 sticky top-0">
                    <tr>
                      <th className="py-2.5 px-3">Tanggal</th>
                      <th className="py-2.5 px-3">Tap Masuk</th>
                      <th className="py-2.5 px-3">Tap Pulang</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-[#151F32]">
                    {selectedStudentPeriodicDetail.dailyLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-400">
                          Tidak ada catatan presensi pada periode ini.
                        </td>
                      </tr>
                    ) : (
                      selectedStudentPeriodicDetail.dailyLogs.map(log => (
                        <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                          <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {formatToDDMMYYYY(log.dateFormatted)}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                              {log.entryTime !== '-' ? `${log.entryTime} WIB` : '-'}
                            </span>
                            {log.entryGate && log.entryGate !== '-' && (
                              <span className="text-[10px] text-slate-400 block">{log.entryGate}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="font-mono text-slate-700 dark:text-slate-300 font-medium">
                              {log.exitTime !== 'Belum Pulang' ? `${log.exitTime} WIB` : 'Belum Pulang'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium font-mono tabular-nums ${
                              log.entryStatus === 'TEPAT_WAKTU'
                                ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30'
                                : log.entryStatus === 'TERLAMBAT'
                                ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                            }`}>
                              {log.entryStatus === 'TEPAT_WAKTU' ? 'Tepat Waktu' : log.entryStatus === 'TERLAMBAT' ? `Terlambat +${log.lateMinutes}m` : log.entryStatus}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 text-[11px] truncate max-w-[180px]">
                            {log.notes || '-'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Footer */}
            <div className="flex justify-end pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedStudentPeriodicDetail(null)}
                className="h-10 px-5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RFID SIMULATOR MODAL PRESENTATION */}
      {simulatedResultModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl p-6 max-w-lg w-full space-y-5 relative">
            {/* Header with Close */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20 flex items-center justify-center">
                  <Radio className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    Hasil Pratinjau Modal Kiosk
                  </h3>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Tampilan simulasi seperti yang muncul pada monitor Kiosk gerbang
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSimulatedResultModal(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Simulated Kiosk Card Display */}
            <div className={`p-6 rounded-xl border text-center space-y-4 shadow-sm ${
              simulatedResultModal.success
                ? simulatedResultModal.record?.type === 'PULANG'
                  ? 'bg-blue-50/60 dark:bg-blue-950/20 border-blue-200 dark:border-blue-500/30'
                  : simulatedResultModal.status === 'TERLAMBAT'
                  ? 'bg-amber-50/60 dark:bg-amber-950/20 border-amber-200 dark:border-amber-500/30'
                  : 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-500/30'
                : 'bg-rose-50/60 dark:bg-rose-950/20 border-rose-200 dark:border-rose-500/30'
            }`}>
              {/* Avatar / Monogram */}
              <div className="flex justify-center">
                {simulatedResultModal.student?.avatarUrl || simulatedResultModal.teacher?.avatarUrl ? (
                  <img
                    src={simulatedResultModal.student?.avatarUrl || simulatedResultModal.teacher?.avatarUrl}
                    alt={simulatedResultModal.student?.name || simulatedResultModal.teacher?.name}
                    className="w-20 h-24 rounded-lg object-cover border border-slate-300 dark:border-slate-700 shadow-sm"
                  />
                ) : (
                  <div className="w-20 h-24 rounded-lg flex flex-col items-center justify-center border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm">
                    <span className="text-2xl font-black text-slate-700 dark:text-slate-200 font-mono tracking-wider">
                      {(simulatedResultModal.student?.name || simulatedResultModal.teacher?.name || 'ID').slice(0, 2).toUpperCase()}
                    </span>
                    <span className="text-[9px] text-slate-400 mt-1 uppercase tracking-widest font-mono">
                      {simulatedResultModal.teacher ? 'GURU' : 'SISWA'}
                    </span>
                  </div>
                )}
              </div>

              {/* Status Badge */}
              <div className="inline-block">
                <span className={`px-3 py-1 rounded-md text-xs font-bold uppercase tracking-wider ${
                  simulatedResultModal.success
                    ? simulatedResultModal.record?.type === 'PULANG'
                      ? 'bg-blue-600 text-white'
                      : simulatedResultModal.status === 'TERLAMBAT'
                      ? 'bg-amber-500 text-slate-950 font-black'
                      : 'bg-emerald-600 text-white'
                    : 'bg-rose-600 text-white'
                }`}>
                  {simulatedResultModal.success
                    ? simulatedResultModal.record?.type === 'PULANG'
                      ? 'PRESENSI PULANG DITERIMA'
                      : simulatedResultModal.status === 'TERLAMBAT'
                      ? `TERLAMBAT (+${simulatedResultModal.lateMinutes || simulatedResultModal.record?.lateMinutes || 0}m)`
                      : 'PRESENSI TEPAT WAKTU'
                    : simulatedResultModal.reason === 'UNREGISTERED_CARD'
                    ? 'KARTU BELUM TERDAFTAR'
                    : 'PRESENSI DITOLAK'}
                </span>
              </div>

              {/* Name & Target */}
              <div>
                <h4 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                  {simulatedResultModal.student?.name ||
                   simulatedResultModal.teacher?.name ||
                   (simulatedResultModal.reason === 'UNREGISTERED_CARD' ? 'Kartu RFID Anonim' : 'Presensi Tidak Sah')}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {simulatedResultModal.student ? (
                    <>Kelas: <strong className="text-slate-800 dark:text-slate-200">{simulatedResultModal.student.class}</strong> &bull; NISN: <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200">{simulatedResultModal.student.nisn}</strong></>
                  ) : simulatedResultModal.teacher ? (
                    <>Guru / PTK: <strong className="text-slate-800 dark:text-slate-200">{simulatedResultModal.teacher.position}</strong> &bull; NIP: <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200">{simulatedResultModal.teacher.nip}</strong></>
                  ) : (
                    <span>UID: <strong className="font-mono text-slate-800 dark:text-slate-200">{simulatedResultModal.rfidUid || '-'}</strong></span>
                  )}
                </p>
              </div>

              {/* Information Grid */}
              <div className="grid grid-cols-2 gap-2 text-left bg-white dark:bg-[#0B1120] p-3 rounded-xl border border-slate-200 dark:border-slate-700/80 text-xs">
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-semibold uppercase tracking-wider">Waktu Tap Scanner</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">{simulatedResultModal.scanTime || `${new Date().toLocaleTimeString('id-ID')} WIB`}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-semibold uppercase tracking-wider">Lokasi Gerbang</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">{simulatedResultModal.gateName || 'Pintu Depan'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-semibold uppercase tracking-wider">Nomor UID Kartu</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">{simulatedResultModal.student?.rfidUid || simulatedResultModal.teacher?.rfidUid || simulatedResultModal.rfidUid || '-'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-semibold uppercase tracking-wider">Urutan Kedatangan</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                    {simulatedResultModal.arrivalRankText || (simulatedResultModal.arrivalRank ? `#${simulatedResultModal.arrivalRank}` : '-')}
                  </span>
                </div>
              </div>

              {/* Message / Audio Simulation Text */}
              <div className="p-2.5 rounded-xl bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700/80 text-xs text-slate-700 dark:text-slate-300 text-left">
                <span className="text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400 block">Pesan Suara / Respon Kiosk:</span>
                <p className="font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                  &ldquo;{simulatedResultModal.message}&rdquo;
                </p>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSimulatedResultModal(null)}
                className="h-10 px-5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium shadow-sm transition-colors cursor-pointer"
              >
                Tutup Pratinjau
              </button>
            </div>
          </div>
        </div>
      )}

        </div>
      </div>

      {/* REALTIME TOAST NOTIFICATION POPUP */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 bg-emerald-600 text-white font-bold px-5 py-3 rounded shadow-lg border border-emerald-400 animate-bounce">
          <CheckCircle2 className="w-5 h-5 text-amber-300 shrink-0" />
          <span className="text-xs sm:text-sm">{toastMessage}</span>
        </div>
      )}

    </div>
  );
};
