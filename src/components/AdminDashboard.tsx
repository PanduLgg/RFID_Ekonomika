import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Student, Teacher, SchoolSchedule, AttendanceRecord, GateLocation, PairedDailyAttendance, SystemUser, Role, DailyAttendanceRecap, KioskClockAccent } from '../types';
import { AttendanceStorage, safeStorageGet, safeStorageSet } from '../lib/storage';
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
  MARQUEE_THEMES_CONFIG 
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
  const [devicePinInput, setDevicePinInput] = useState<string>(() => schedule.deviceSecretPin || '789012');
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
  const [simulationTapTime, setSimulationTapTime] = useState<string>('07:10');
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
      deviceSecretPin: devicePinInput.trim() || scheduleForm.deviceSecretPin || '789012',
      cooldownSeconds: effectiveCooldown,
      antiSpamCooldownSeconds: effectiveCooldown
    };
    AttendanceStorage.saveSchedule(updatedSchedule);
    setSchedule(updatedSchedule);
    setScheduleForm(updatedSchedule);
    showToast('Pengaturan Waktu & Teks Berjalan Berhasil Disimpan & Diperbarui Secara Waktu Nyata!');
  };

  const handleUpdateDevicePin = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanPin = devicePinInput.trim().replace(/\D/g, '');
    if (!cleanPin || cleanPin.length !== 6) {
      alert('Kunci Rahasia Otorisasi Perangkat harus tepat 6 digit angka!');
      return;
    }
    const updatedSchedule: SchoolSchedule = {
      ...scheduleForm,
      deviceSecretPin: cleanPin
    };
    AttendanceStorage.saveSchedule(updatedSchedule);
    setSchedule(updatedSchedule);
    setScheduleForm(updatedSchedule);
    setDevicePinInput(cleanPin);
    showToast(`Kunci Rahasia Perangkat berhasil diperbarui ke PIN: ${cleanPin}`);
  };

  const handleResetDevicePinDefault = () => {
    const updatedSchedule: SchoolSchedule = {
      ...scheduleForm,
      deviceSecretPin: '789012'
    };
    AttendanceStorage.saveSchedule(updatedSchedule);
    setSchedule(updatedSchedule);
    setScheduleForm(updatedSchedule);
    setDevicePinInput('789012');
    showToast('Kunci Rahasia Perangkat direset ke default: 789012');
  };

  const handleLockTerminalNow = () => {
    if (confirm('Kunci terminal ini sekarang? Layar akan langsung kembali ke halaman Kunci Rahasia Perangkat (Gatekeeper).')) {
      AttendanceStorage.deauthorizeDevice();
      showToast('Terminal berhasil dikunci kembali ke layar Gatekeeper!');
    }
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

  const handleApplyPreset = (presetType: 'SMK' | 'SMA') => {
    let presetList: string[] = [];
    if (presetType === 'SMK') {
      presetList = [
        'X AKL 1', 'X AKL 2', 'X OTKP 1', 'X OTKP 2', 'X BDP 1', 'X BDP 2', 'X TKJ 1', 'X TKJ 2', 'X RPL 1', 'X RPL 2',
        'XI AKL 1', 'XI AKL 2', 'XI OTKP 1', 'XI OTKP 2', 'XI BDP 1', 'XI BDP 2', 'XI TKJ 1', 'XI TKJ 2', 'XI RPL 1', 'XI RPL 2',
        'XII AKL 1', 'XII AKL 2', 'XII OTKP 1', 'XII OTKP 2', 'XII BDP 1', 'XII BDP 2', 'XII TKJ 1', 'XII TKJ 2', 'XII RPL 1', 'XII RPL 2'
      ];
    } else {
      presetList = [
        'X MIPA 1', 'X MIPA 2', 'X MIPA 3', 'X IPS 1', 'X IPS 2', 'X IPS 3',
        'XI MIPA 1', 'XI MIPA 2', 'XI MIPA 3', 'XI IPS 1', 'XI IPS 2', 'XI IPS 3',
        'XII MIPA 1', 'XII MIPA 2', 'XII MIPA 3', 'XII IPS 1', 'XII IPS 2', 'XII IPS 3'
      ];
    }

    if (confirm(`Muat ${presetList.length} kelas standar ${presetType}? Kelas yang belum ada akan langsung didaftarkan.`)) {
      const res = AttendanceStorage.addClasses(presetList);
      refreshAllData();
      showToast(`Berhasil memuat preset ${presetType}! (${res.addedCount} kelas baru ditambahkan)`);
    }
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
    // Group & pair all raw records so each student has 1 unified row per date
    const paired = pairAttendanceRecords(attendanceRecords, undefined, students, teachers);
    const query = reportSearchTerm.trim().toLowerCase();

    const filtered = paired.filter(rec => {
      const recDate = rec.dateFormatted; // YYYY-MM-DD
      const inDateRange = recDate >= effectiveStartDate && recDate <= effectiveEndDate;
      
      const displayName = rec.studentName || rec.teacherName || '';
      const displayClass = rec.studentClass || rec.teacherPosition || '';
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
          return a.studentName.localeCompare(b.studentName, 'id');
        case 'name_desc':
          return b.studentName.localeCompare(a.studentName, 'id');
        case 'nisn_asc':
          return (a.nisn || '').localeCompare(b.nisn || '', undefined, { numeric: true });
        case 'nisn_desc':
          return (b.nisn || '').localeCompare(a.nisn || '', undefined, { numeric: true });
        case 'class_asc':
          return a.studentClass.localeCompare(b.studentClass);
        case 'late_desc':
          return (b.lateMinutes || 0) - (a.lateMinutes || 0);
        default:
          return 0;
      }
    });
  }, [attendanceRecords, students, teachers, effectiveStartDate, effectiveEndDate, reportSearchTerm, reportClassFilter, reportGateFilter, reportStatusFilter, reportTypeFilter, reportSortBy]);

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
  }, [attendanceRecords]);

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
      theme === 'light' ? 'theme-light bg-[#f8fafc] text-[#0f172a]' : 'theme-dark bg-[#121214] text-zinc-100'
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
      <div className={`flex-1 min-w-0 flex flex-col h-screen overflow-y-auto ${theme === 'light' ? 'bg-[#f8fafc]' : 'bg-[#131314]'}`}>
        
        {/* TOP HEADER BAR (GOOGLE AI STUDIO STYLE: HAMBURGER, BOLD TITLE, STATUS PILL) */}
        <header className={`sticky top-0 z-30 h-16 backdrop-blur-xs border-b px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0 ${
          theme === 'light' ? 'bg-white/95 border-slate-200' : 'bg-[#18181b]/95 border-zinc-800'
        }`}>
          {/* Left: Hamburger & Large Bold Page Title with Inline Status Pill */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={toggleSidebarOpen}
              title={isSidebarOpen && isSidebarPinned ? 'Collapse Menu Samping' : 'Buka Menu Samping'}
              className={`p-2 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                theme === 'light'
                  ? 'bg-white border-stone-200 hover:bg-stone-100 text-stone-600 hover:text-stone-900'
                  : 'bg-zinc-900 border-zinc-800 hover:bg-zinc-800 text-zinc-400 hover:text-white'
              }`}
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2.5 min-w-0">
              <h1 className={`text-xl font-bold tracking-tight truncate ${theme === 'light' ? 'text-stone-900' : 'text-white'}`}>
                {currentTabMeta.title}
              </h1>
              <div className="hidden sm:flex items-center gap-2 text-xs shrink-0 font-medium">
                <span className={`font-semibold ${theme === 'light' ? 'text-stone-900' : 'text-white'}`}>{schedule.schoolName || 'Sistem Presensi Sekolah'}</span>
                <span aria-hidden="true" className={theme === 'light' ? 'text-stone-400' : 'text-zinc-600'}>/</span>
                <span className={`font-mono ${theme === 'light' ? 'text-stone-500' : 'text-zinc-400'}`}>TA 2026/2027</span>
              </div>
            </div>
          </div>

          {/* Right: Clean minimal action buttons */}
          <div className="flex items-center gap-3 shrink-0">
            {onOpenKioskMode && (
              <button
                type="button"
                onClick={onOpenKioskMode}
                className="hidden md:flex items-center gap-1.5 px-3 py-1.5 text-xs text-zinc-300 hover:text-white font-medium hover:bg-zinc-800 rounded-sm transition-colors cursor-pointer border border-zinc-800"
                title="Buka Layar Kiosk RFID Tap"
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Layar Kiosk</span>
                <ArrowUpRight className="w-3 h-3 text-zinc-500" />
              </button>
            )}

            {/* Cloud Sync Status chip */}
            <div
              onClick={() => {
                if (onOpenOfflineModal) onOpenOfflineModal();
                else setIsOfflineModalOpen(true);
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-xs font-medium border cursor-pointer transition-colors ${
                syncSummary.isOnline && syncSummary.pendingQueueCount === 0
                  ? 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-700'
                  : 'bg-amber-950/40 text-amber-300 border-amber-500/30'
              }`}
              title="Pusat Sinkronisasi Database"
            >
              <span className={`w-1.5 h-1.5 rounded-xs ${syncSummary.isOnline ? 'bg-emerald-400' : 'bg-amber-400'}`} />
              <span className="hidden sm:inline text-[11px] text-zinc-300 font-mono">
                {syncSummary.isOnline ? 'Cloud Synced' : 'Offline'}
              </span>
            </div>
          </div>
        </header>

        {/* Content Body */}
        <div key={activeTab} className="p-3 sm:p-6 lg:p-8 space-y-5 sm:space-y-8 flex-1 animate-view-fade">
          {!hasPermission(currentUser, TAB_PERMISSION_MAP[activeTab]) ? (
            <div className="bg-[#18181b] border border-rose-500/30 rounded-xl p-8 sm:p-12 flex flex-col items-center justify-center text-center shadow-lg my-8">
              <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400 mb-4">
                <ShieldAlert className="w-8 h-8" />
              </div>
              <span className="px-2.5 py-1 bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[11px] font-mono font-bold rounded uppercase tracking-wider mb-2">
                Akses Ditolak (403 Forbidden)
              </span>
              <h3 className="text-xl font-bold text-white mb-2">
                Hak Akses Modul Dibatasi
              </h3>
              <p className="text-sm text-zinc-400 max-w-md mb-6 leading-relaxed">
                Akun Anda (<strong className="text-zinc-200">@{currentUser?.username || 'user'}</strong>) tidak memiliki izin untuk membuka modul <strong className="text-emerald-400">{currentTabMeta.title}</strong>. Silakan hubungi Administrator untuk meminta hak akses fitur ini.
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
                className="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-lg shadow-sm transition-colors cursor-pointer"
              >
                Beralih ke Menu yang Diizinkan
              </button>
            </div>
          ) : (
            <>
          {/* Header Admin Banner (Shown on Overview) */}
          {activeTab === 'overview' && (
            <div className="bg-[#18181b] border border-zinc-800/80 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 shadow-sm">
              <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight truncate">Panel Super Admin</h2>
                    <span className="px-2 py-0.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 rounded text-[10px] font-mono font-bold">
                      KONTROL UTAMA
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Pengelolaan Data Siswa & NISN, Pengaturan Waktu & Jadwal, serta Download Rekap Data Absensi Harian, Mingguan, & Bulanan.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-start md:self-auto shrink-0">
                <span className="px-2.5 py-1 bg-zinc-900 text-zinc-300 border border-zinc-800 rounded-lg text-xs font-mono">
                  TA 2026/2027
                </span>
              </div>
            </div>
          )}


      {/* ========================================================================= */}
      {/* TAB 1: OVERVIEW & STATS */}
      {/* ========================================================================= */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            
            <div className="card-container">
              <div className={`mb-1.5 ${theme === 'light' ? 'text-stone-600' : 'text-slate-400'}`}>
                <span className="text-[11px] font-bold uppercase tracking-wider">Total Siswa</span>
              </div>
              <p className={`text-3xl font-bold font-mono tabular-nums ${theme === 'light' ? 'text-stone-900' : 'text-white'}`}>{students.length}</p>
              <p className={`text-xs mt-1 ${theme === 'light' ? 'text-stone-500' : 'text-slate-400'}`}>Siswa terdaftar ({classes.length} Kelas)</p>
            </div>

            <div className="card-container">
              <div className={`mb-1.5 ${theme === 'light' ? 'text-stone-600' : 'text-slate-400'}`}>
                <span className="text-[11px] font-bold uppercase tracking-wider">Guru & PTK</span>
              </div>
              <p className={`text-3xl font-bold font-mono tabular-nums ${theme === 'light' ? 'text-stone-900' : 'text-white'}`}>{teachers.length}</p>
              <p className={`text-xs mt-1 ${theme === 'light' ? 'text-stone-500' : 'text-slate-400'}`}>Tenaga pendidik & kependidikan</p>
            </div>

            <div className={`card-container ${theme === 'light' ? 'border-emerald-500/40 bg-emerald-50/30' : 'border-emerald-500/30'}`}>
              <div className="text-emerald-500 mb-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider">Jam Masuk</span>
              </div>
              <p className="text-2xl font-bold font-mono tabular-nums text-emerald-500">{schedule.entryStartTime} - {schedule.entryDeadlineTime}</p>
              <p className={`text-xs mt-1 ${theme === 'light' ? 'text-stone-500' : 'text-slate-400'}`}>Batas telat: {schedule.entryDeadlineTime} WIB</p>
            </div>

            <div className="card-container">
              <div className={`mb-1.5 ${theme === 'light' ? 'text-stone-600' : 'text-slate-400'}`}>
                <span className="text-[11px] font-bold uppercase tracking-wider">Cooldown Tap</span>
              </div>
              <p className={`text-3xl font-bold font-mono tabular-nums ${theme === 'light' ? 'text-stone-900' : 'text-white'}`}>
                {schedule.cooldownSeconds ?? schedule.antiSpamCooldownSeconds ?? 60} dtk
              </p>
              <p className={`text-xs mt-1 ${theme === 'light' ? 'text-stone-500' : 'text-slate-400'}`}>Pencegahan double absensi ({schedule.cooldownSeconds ?? schedule.antiSpamCooldownSeconds ?? 60} detik)</p>
            </div>

          </div>

          {/* 7-DAY ATTENDANCE TREND STACKED BAR CHART */}
          <WeeklyAttendanceBarChart records={attendanceRecords} students={students} theme={theme} />

          {/* Quick Actions Card */}
          <div className="card-container space-y-4">
            <h3 className={`text-sm font-bold tracking-tight uppercase ${theme === 'light' ? 'text-stone-900' : 'text-white'}`}>Akses Cepat Pengelolaan</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
              <button
                onClick={() => setActiveTab('students')}
                className={`card-container-compact text-left transition-all group cursor-pointer ${theme === 'light' ? 'hover:border-stone-400 hover:bg-stone-50' : 'hover:border-slate-600'}`}
              >
                <Users className="w-5 h-5 text-emerald-500 mb-2" />
                <p className={`font-bold text-xs ${theme === 'light' ? 'text-stone-900' : 'text-white'}`}>Data Siswa & NISN</p>
                <p className={`text-[11px] mt-0.5 ${theme === 'light' ? 'text-stone-500' : 'text-slate-400'}`}>Filter, tambah, & bulk import siswa</p>
              </button>

              <button
                onClick={() => setActiveTab('teachers')}
                className={`card-container-compact text-left transition-all group cursor-pointer ${theme === 'light' ? 'hover:border-stone-400 hover:bg-stone-50' : 'hover:border-slate-600'}`}
              >
                <UserCheck className="w-5 h-5 text-emerald-500 mb-2" />
                <p className={`font-bold text-xs ${theme === 'light' ? 'text-stone-900' : 'text-white'}`}>Data Guru & PTK</p>
                <p className={`text-[11px] mt-0.5 ${theme === 'light' ? 'text-stone-500' : 'text-slate-400'}`}>NIP, Jabatan, & kartu RFID</p>
              </button>

              <button
                onClick={() => setActiveTab('users')}
                className={`card-container-compact text-left transition-all group cursor-pointer ${theme === 'light' ? 'hover:border-stone-400 hover:bg-stone-50' : 'hover:border-slate-600'}`}
              >
                <KeyRound className="w-5 h-5 text-emerald-500 mb-2" />
                <p className={`font-bold text-xs ${theme === 'light' ? 'text-stone-900' : 'text-white'}`}>Kelola Akun Login</p>
                <p className={`text-[11px] mt-0.5 ${theme === 'light' ? 'text-stone-500' : 'text-slate-400'}`}>CRUD akun Admin & Guru Piket</p>
              </button>

              <button
                onClick={() => setActiveTab('reports')}
                className={`card-container-compact text-left transition-all group cursor-pointer ${theme === 'light' ? 'hover:border-stone-400 hover:bg-stone-50' : 'hover:border-slate-600'}`}
              >
                <FileSpreadsheet className="w-5 h-5 text-emerald-500 mb-2" />
                <p className={`font-bold text-xs ${theme === 'light' ? 'text-stone-900' : 'text-white'}`}>Rekap Siswa</p>
                <p className={`text-[11px] mt-0.5 ${theme === 'light' ? 'text-stone-500' : 'text-slate-400'}`}>Laporan Harian, Mingguan, Bulanan</p>
              </button>

              <button
                onClick={() => setActiveTab('teacher_reports')}
                className={`card-container-compact text-left transition-all group cursor-pointer ${theme === 'light' ? 'hover:border-stone-400 hover:bg-stone-50' : 'hover:border-slate-600'}`}
              >
                <FileSpreadsheet className="w-5 h-5 text-emerald-500 mb-2" />
                <p className={`font-bold text-xs ${theme === 'light' ? 'text-stone-900' : 'text-white'}`}>Rekap Guru & PTK</p>
                <p className={`text-[11px] mt-0.5 ${theme === 'light' ? 'text-stone-500' : 'text-slate-400'}`}>Tap masuk & pulang Excel/CSV</p>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: KELOLA DATA SISWA (WITH ADVANCED SORT & FILTER) */}
      {/* ========================================================================= */}
      {activeTab === 'students' && (
        <div className="bg-[#18181b] border border-zinc-800/80 rounded-xl p-5 sm:p-6 space-y-6 shadow-lg">

          {/* Action Top Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-zinc-800 pb-4">
            <div>
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-emerald-400" />
                <span>Kelola Data Siswa & RFID</span>
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Total <strong className="text-emerald-400 font-mono">{students.length}</strong> siswa terdaftar. Menampilkan <strong className="text-white font-mono">{filteredAndSortedStudents.length}</strong> siswa sesuai filter.
              </p>
            </div>

            {/* Action Buttons: Clean, Grouped & Charcoal Aesthetic */}
            <div className="flex flex-wrap items-center gap-2">
              {selectedStudentIds.length > 0 && hasPermission(currentUser, 'manage_students') && (
                <button
                  type="button"
                  onClick={handleBulkDeleteSelected}
                  className="flex items-center gap-1.5 px-3 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-lg shadow-sm transition-all cursor-pointer border border-rose-500/40"
                  title="Hapus massal siswa yang dicentang"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus ({selectedStudentIds.length})</span>
                </button>
              )}

              {/* 1. Primary Highlighted CTA: + Siswa Baru */}
              <button
                type="button"
                onClick={openAddStudentModal}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-lg shadow-sm transition-all cursor-pointer border border-emerald-500/50"
              >
                <Plus className="w-4 h-4" />
                <span>+ Siswa Baru</span>
              </button>

              {/* 2. Secondary CTA: Bulk Import & RFID */}
              <button
                type="button"
                onClick={() => setIsBulkImportOpen(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-semibold text-xs rounded-lg border border-zinc-700/80 transition-all cursor-pointer shadow-xs"
                title="Import Massal Data Siswa & Kartu RFID dari CSV/Excel"
              >
                <Database className="w-3.5 h-3.5 text-zinc-400" />
                <span>Bulk Import & RFID</span>
              </button>

              {/* 3. Dropdown Menu: Berkas & Ekspor */}
              <div className="relative student-toolbar-dropdown">
                <button
                  type="button"
                  onClick={() => setStudentActionDropdown(prev => prev === 'export' ? null : 'export')}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                    studentActionDropdown === 'export'
                      ? 'bg-zinc-700 text-white border-zinc-500'
                      : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border-zinc-700/80'
                  }`}
                  title="Unduh template import atau ekspor data siswa"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Berkas & Ekspor</span>
                  <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
                </button>

                {studentActionDropdown === 'export' && (
                  <div className="absolute right-0 mt-1.5 w-56 bg-zinc-900 border border-zinc-700/80 rounded-xl shadow-2xl p-1.5 z-30 space-y-1">
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      Unduh Template Impor
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        downloadStudentExcelTemplate();
                        showToast('Template Excel (.xlsx) berhasil diunduh.');
                        setStudentActionDropdown(null);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-left text-zinc-200 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>Template Excel (.xlsx)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        downloadStudentCsvTemplate();
                        showToast('Template CSV Data Siswa berhasil diunduh.');
                        setStudentActionDropdown(null);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-left text-zinc-200 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>Template CSV</span>
                    </button>

                    <div className="border-t border-zinc-800 my-1" />

                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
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
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-left text-zinc-200 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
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
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-left text-zinc-200 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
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
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                    studentActionDropdown === 'mifare'
                      ? 'bg-zinc-700 text-white border-zinc-500'
                      : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border-zinc-700/80'
                  }`}
                  title="Alat scan kartu dan panduan MIFARE"
                >
                  <Scan className="w-3.5 h-3.5 text-amber-400" />
                  <span>Alat MIFARE</span>
                  <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
                </button>

                {studentActionDropdown === 'mifare' && (
                  <div className="absolute right-0 mt-1.5 w-60 bg-zinc-900 border border-zinc-700/80 rounded-xl shadow-2xl p-1.5 z-30 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsMifareScannerOpen(true);
                        setStudentActionDropdown(null);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-left text-zinc-200 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <Scan className="w-4 h-4 text-amber-400 shrink-0" />
                      <div>
                        <div className="font-semibold text-white">Mode Pengenalan MIFARE</div>
                        <div className="text-[10px] text-zinc-400">Live scanner kartu fisik 13.56 MHz</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMifareGuideOpen(true);
                        setStudentActionDropdown(null);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-left text-zinc-200 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <HelpCircle className="w-4 h-4 text-zinc-400 shrink-0" />
                      <div>
                        <div className="font-semibold text-white">Panduan Kartu MIFARE</div>
                        <div className="text-[10px] text-zinc-400">Petunjuk linking kartu ke data siswa</div>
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
                  className={`p-2 rounded-lg border transition-all cursor-pointer ${
                    studentActionDropdown === 'more'
                      ? 'bg-zinc-700 text-white border-zinc-500'
                      : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border-zinc-700/80'
                  }`}
                  title="Opsi data tambahan"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>

                {studentActionDropdown === 'more' && (
                  <div className="absolute right-0 mt-1.5 w-52 bg-zinc-900 border border-zinc-700/80 rounded-xl shadow-2xl p-1.5 z-30 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setStudentActionDropdown(null);
                        handleClearAllStudents();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-left text-rose-400 hover:text-rose-300 hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                      title="Reset seluruh data siswa"
                    >
                      <Trash2 className="w-4 h-4 text-rose-400 shrink-0" />
                      <div>
                        <div className="font-semibold text-rose-300">Reset Total Siswa</div>
                        <div className="text-[10px] text-rose-400/80">Hapus seluruh data siswa terdaftar</div>
                      </div>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* FILTER & SORT BAR FOR STUDENTS */}
          <div className="card-container-compact space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
                <Filter className="w-4 h-4 text-emerald-400" />
                <span>Filter & Urutkan Data Siswa</span>
              </div>

              {(studentSearch || studentClassFilter !== 'ALL' || studentGenderFilter !== 'ALL' || studentRfidFilter !== 'ALL' || studentSortBy !== 'name_asc') && (
                <button
                  onClick={handleResetStudentFilters}
                  className="flex items-center gap-1 text-[11px] text-rose-400 hover:text-rose-300 font-semibold transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Filter</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
              {/* Search Bar */}
              <div className="md:col-span-2 relative">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Cari nama, NISN, kelas, atau RFID UID..."
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-700/80 rounded-lg pl-9 pr-4 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500 font-medium"
                />
              </div>

              {/* Filter Kelas */}
              <div>
                <select
                  value={studentClassFilter}
                  onChange={(e) => setStudentClassFilter(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-700/80 rounded-lg px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-emerald-500"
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
                  className="w-full bg-zinc-900 border border-zinc-700/80 rounded-lg px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-emerald-500"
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
                  className="w-full bg-zinc-900 border border-zinc-700/80 rounded-lg px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-emerald-500"
                >
                  <option value="ALL">Semua Status RFID</option>
                  <option value="HAS_CARD">Sudah Ada Kartu RFID</option>
                  <option value="NO_CARD">Belum Ada Kartu RFID</option>
                </select>
              </div>
            </div>

            {/* SORTING SELECTOR */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-800">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <ArrowUpDown className="w-3.5 h-3.5 text-emerald-400" />
                <span className="font-semibold text-zinc-300">Urutkan Siswa:</span>
                <select
                  value={studentSortBy}
                  onChange={(e) => setStudentSortBy(e.target.value)}
                  className="bg-zinc-900 border border-zinc-700/80 rounded px-2.5 py-1 text-xs text-emerald-400 font-bold focus:outline-none focus:border-emerald-500 font-mono"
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

              <span className="text-[11px] text-zinc-400 font-medium">
                Ditemukan <strong className="text-white font-mono">{filteredAndSortedStudents.length}</strong> dari total <span className="font-mono">{students.length}</span> siswa
              </span>
            </div>

          </div>

          {/* Students Table */}
          <div className="table-container-sharp overflow-hidden">
            <table className="w-full text-left text-xs text-zinc-300">
              <thead className="bg-zinc-900 text-zinc-400 uppercase font-semibold border-b border-zinc-800">
                <tr>
                  <th className="py-3.5 px-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={filteredAndSortedStudents.length > 0 && selectedStudentIds.length === filteredAndSortedStudents.length}
                      onChange={handleToggleSelectAllStudents}
                      className="rounded border-zinc-700 bg-zinc-900 text-rose-500 focus:ring-0 cursor-pointer"
                      title="Pilih semua siswa di tabel"
                    >
                    </input>
                  </th>
                  <th className="py-3.5 px-3 text-center">No</th>
                  <th className="py-3.5 px-4">Nama Siswa</th>
                  <th className="py-3.5 px-4">NIS</th>
                  <th className="py-3.5 px-4">NISN</th>
                  <th className="py-3.5 px-4">Kelas</th>
                  <th className="py-3.5 px-4">UID Kartu RFID</th>
                  <th className="py-3.5 px-4 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80 bg-zinc-900/30">
                {filteredAndSortedStudents.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-zinc-500">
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
                          selectedStudentIds.includes(std.id) ? 'bg-rose-950/30 border-l-2 border-rose-500' : 'hover:bg-zinc-800/50'
                        }`}
                      >
                        <td className="py-3 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={selectedStudentIds.includes(std.id)}
                            onChange={() => handleToggleSelectStudent(std.id)}
                            className="rounded border-zinc-700 bg-zinc-900 text-rose-500 focus:ring-0 cursor-pointer"
                          />
                        </td>

                        <td className="py-3 px-3 text-center font-mono text-zinc-500 text-[11px] tabular-nums">
                          {rowIdx}
                        </td>
                        
                        <td className="py-3 px-4">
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
                              <p className="font-bold text-white text-sm">{std.name}</p>
                              <span className="text-[10px] font-semibold text-zinc-400">
                                {std.gender === 'P' ? 'Perempuan (P)' : 'Laki-laki (L)'}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <span className="font-mono text-xs font-bold text-zinc-200 bg-zinc-800/80 px-2 py-0.5 rounded border border-zinc-700/80">
                            {std.nis || '-'}
                          </span>
                        </td>

                        <td className="py-3 px-4">
                          <span className="font-mono text-xs font-bold text-zinc-200 bg-zinc-800/80 px-2 py-0.5 rounded border border-zinc-700/80">
                            {std.nisn || '-'}
                          </span>
                        </td>

                        <td className="py-3 px-4 font-semibold text-zinc-200">
                          <span className="px-2.5 py-0.5 rounded-md bg-zinc-800 border border-zinc-700/80 text-xs text-emerald-400 font-bold">
                            {std.class}
                          </span>
                        </td>

                        <td className="py-3 px-4">
                          {std.rfidUid ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-500/10 text-amber-300 border border-amber-500/30 rounded-lg font-mono font-bold text-xs">
                              <CreditCard className="w-3.5 h-3.5 text-amber-400" />
                              {std.rfidUid}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500 italic">
                              Belum Ada Kartu
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => onOpenCardPairing(std)}
                              className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-lg text-[10px] font-bold transition-all cursor-pointer"
                              title="Scan Kartu RFID Baru untuk Siswa Ini"
                            >
                              Assign Card
                            </button>
                            
                            <button
                              onClick={() => openEditStudentModal(std)}
                              className="p-1.5 bg-white dark:bg-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white rounded-lg transition-colors border border-slate-300 dark:border-zinc-700/70 cursor-pointer shadow-xs"
                              title="Edit Data Siswa & NISN"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-slate-700 dark:text-zinc-300" />
                            </button>

                            {hasPermission(currentUser, 'manage_students') && (
                              <button
                                onClick={() => handleDeleteStudent(std.id, std.name)}
                                className="p-1.5 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 rounded-lg transition-colors border border-rose-500/30 cursor-pointer"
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
        <div className="space-y-6">
          

          {/* Header & Quick Action Bar */}
          <div className="card-container flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <GraduationCap className="w-6 h-6 text-emerald-400" />
                <h2 className="text-xl font-bold text-white tracking-tight">Kelola Master Data Kelas</h2>
                <span className="badge-sharp bg-emerald-500/10 text-emerald-300 border-emerald-500/30 font-mono">
                  {classes.length} KELAS
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Tambah kelas baru (satuan / massal), ubah nama kelas, dan hapus kelas secara bulk / massal dengan cepat dan aman.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedClassNames.length > 0 && (
                <button
                  onClick={() => setIsBulkDeleteClassModalOpen(true)}
                  className="flex items-center gap-2 px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded border border-rose-500 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Hapus ({selectedClassNames.length}) Kelas Terpilih</span>
                </button>
              )}

              <button
                onClick={() => {
                  setAddClassMode('batch');
                  setIsAddClassModalOpen(true);
                }}
                className="btn-secondary-sharp"
                title="Tambah Banyak Kelas Sekaligus"
              >
                <Layers className="w-4 h-4 text-emerald-400" />
                <span>+ Tambah Massal</span>
              </button>

              <button
                onClick={() => {
                  setAddClassMode('single');
                  setIsAddClassModalOpen(true);
                }}
                className="btn-primary-sharp"
              >
                <Plus className="w-4 h-4" />
                <span>+ Tambah 1 Kelas</span>
              </button>
            </div>
          </div>

          {/* Class Summary Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div className="card-container-compact">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Kelas Terdaftar</span>
              <p className="text-2xl font-bold font-mono tabular-nums text-white mt-1">{classes.length}</p>
              <span className="text-[10px] text-emerald-400 font-medium">Aktif dalam database</span>
            </div>

            <div className="card-container-compact">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Kelas Terpilih (Bulk)</span>
              <p className="text-2xl font-bold font-mono tabular-nums text-amber-400 mt-1">{selectedClassNames.length}</p>
              <span className="text-[10px] text-slate-400 font-medium">Siap untuk aksi massal</span>
            </div>

            <div className="card-container-compact">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Siswa Terdaftar</span>
              <p className="text-2xl font-bold font-mono tabular-nums text-emerald-400 mt-1">{students.length}</p>
              <span className="text-[10px] text-slate-400 font-medium">Di seluruh kelas</span>
            </div>

            <div className="card-container-compact">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Rata-rata Siswa/Kelas</span>
              <p className="text-2xl font-bold font-mono tabular-nums text-white mt-1">
                {classes.length > 0 ? (students.length / classes.length).toFixed(1) : 0}
              </p>
              <span className="text-[10px] text-slate-400 font-medium">Siswa per rombel</span>
            </div>
          </div>

          {/* Search & Filter & Bulk Bar */}
          <div className="card-container-compact space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
                <Filter className="w-4 h-4 text-emerald-400" />
                <span>Filter & Urutkan Daftar Kelas</span>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => handleApplyPreset('SMK')}
                  className="text-[11px] text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1 cursor-pointer"
                  title="Muat preset kelas jurusan SMK (AKL, OTKP, BDP, RPL, TKJ)"
                >
                  + Muat Preset SMK (AKL/OTKP/TKJ/RPL)
                </button>
                <span className="text-slate-600">•</span>
                <button
                  onClick={() => handleApplyPreset('SMA')}
                  className="text-[11px] text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1 cursor-pointer"
                  title="Muat preset kelas jurusan SMA (MIPA 1-3, IPS 1-3)"
                >
                  <School className="w-3.5 h-3.5" /> + Muat Preset SMA (MIPA/IPS)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              {/* Search */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={classSearchQuery}
                  onChange={(e) => setClassSearchQuery(e.target.value)}
                  placeholder="Cari nama kelas..."
                  className="w-full bg-[#121214] border border-zinc-700 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500"
                />
              </div>

              {/* Filter Tingkat */}
              <div>
                <select
                  value={classGradeFilter}
                  onChange={(e) => setClassGradeFilter(e.target.value as any)}
                  className="w-full bg-[#121214] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-zinc-500 font-medium"
                >
                  <option value="ALL" className="bg-[#18181b]">Semua Tingkat Kelas</option>
                  <option value="X" className="bg-[#18181b]">Kelas X (Sepuluh)</option>
                  <option value="XI" className="bg-[#18181b]">Kelas XI (Sebelas)</option>
                  <option value="XII" className="bg-[#18181b]">Kelas XII (Dua Belas)</option>
                  <option value="OTHER" className="bg-[#18181b]">Lainnya / Format Khusus</option>
                </select>
              </div>

              {/* Sort By */}
              <div>
                <select
                  value={classSortBy}
                  onChange={(e) => setClassSortBy(e.target.value as any)}
                  className="w-full bg-[#121214] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-zinc-500 font-medium"
                >
                  <option value="name_asc" className="bg-[#18181b]">Urutan Nama (A - Z)</option>
                  <option value="name_desc" className="bg-[#18181b]">Urutan Nama (Z - A)</option>
                  <option value="students_desc" className="bg-[#18181b]">Siswa Terbanyak</option>
                  <option value="students_asc" className="bg-[#18181b]">Siswa Tersedikit</option>
                </select>
              </div>

              {/* Select All / Deselect Action */}
              <div className="flex items-center justify-between px-3 py-2 bg-[#121214] border border-zinc-700 rounded-lg">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={filteredAndSortedClasses.length > 0 && selectedClassNames.length === filteredAndSortedClasses.length}
                    onChange={(e) => handleSelectAllClasses(e.target.checked)}
                    className="rounded border-slate-700 text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                  />
                  <span>Pilih Semua ({filteredAndSortedClasses.length})</span>
                </label>
                {selectedClassNames.length > 0 && (
                  <button
                    onClick={() => setSelectedClassNames([])}
                    className="text-[11px] text-rose-400 hover:text-rose-300 font-semibold"
                  >
                    Batal ({selectedClassNames.length})
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Class List Table / Grid */}
          <div className="table-container-sharp overflow-hidden">
            {filteredAndSortedClasses.length === 0 ? (
              <div className="p-12 text-center text-slate-400 space-y-3">
                <GraduationCap className="w-12 h-12 text-slate-600 mx-auto" />
                <p className="text-sm font-semibold">Tidak ada kelas yang sesuai dengan filter pencarian.</p>
                <button
                  onClick={() => {
                    setAddClassMode('single');
                    setIsAddClassModalOpen(true);
                  }}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded shadow-sm cursor-pointer transition-all"
                >
                  + Tambah Kelas Sekarang
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-900 text-zinc-400 border-b border-zinc-800 font-bold uppercase tracking-wider">
                    <tr>
                      <th className="py-3.5 px-4 w-12 text-center">
                        <input
                          type="checkbox"
                          checked={selectedClassNames.length === filteredAndSortedClasses.length && filteredAndSortedClasses.length > 0}
                          onChange={(e) => handleSelectAllClasses(e.target.checked)}
                          className="rounded border-zinc-700 bg-zinc-900 text-emerald-500 focus:ring-0 w-4 h-4 cursor-pointer"
                        />
                      </th>
                      <th className="py-3.5 px-4">Nama Kelas</th>
                      <th className="py-3.5 px-4">Tingkat</th>
                      <th className="py-3.5 px-4">Jumlah Siswa Terdaftar</th>
                      <th className="py-3.5 px-4 text-center">Status Data</th>
                      <th className="py-3.5 px-4 text-right">Aksi Pengelolaan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800">
                    {paginatedClasses.map((cls) => {
                      const count = classStudentCounts[cls] || 0;
                      const isSelected = selectedClassNames.includes(cls);

                      let gradeBadge = 'UMUM';
                      let gradeColor = 'bg-[#121214] text-zinc-400 border border-zinc-700';
                      if (cls.startsWith('X ') || cls.startsWith('X-') || cls.startsWith('10')) {
                        gradeBadge = 'KELAS X';
                        gradeColor = 'bg-zinc-800 text-zinc-300 border border-zinc-700';
                      } else if (cls.startsWith('XI ') || cls.startsWith('XI-') || cls.startsWith('11')) {
                        gradeBadge = 'KELAS XI';
                        gradeColor = 'bg-zinc-800 text-zinc-200 border border-zinc-700';
                      } else if (cls.startsWith('XII ') || cls.startsWith('XII-') || cls.startsWith('12')) {
                        gradeBadge = 'KELAS XII';
                        gradeColor = 'bg-zinc-800 text-emerald-400 border border-zinc-700';
                      }

                      return (
                        <tr
                          key={cls}
                          className={`transition-colors ${isSelected ? 'bg-zinc-800/80' : 'hover:bg-zinc-800/40'}`}
                        >
                          <td className="py-3 px-4 text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleSelectClass(cls)}
                              className="rounded border-zinc-700 text-zinc-100 focus:ring-zinc-500 w-4 h-4 cursor-pointer"
                            />
                          </td>

                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded bg-[#121214] border border-zinc-700 flex items-center justify-center text-emerald-400 font-extrabold shrink-0">
                                <BookOpen className="w-4 h-4" />
                              </div>
                              <div>
                                <p className="font-extrabold text-white text-sm">{cls}</p>
                                <p className="text-[10px] text-zinc-400">Rombongan Belajar</p>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-4">
                            <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black border ${gradeColor}`}>
                              {gradeBadge}
                            </span>
                          </td>

                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <span className={`font-mono font-extrabold text-sm ${count > 0 ? 'text-emerald-400' : 'text-zinc-500'}`}>
                                {count} Siswa
                              </span>
                            </div>
                          </td>

                          <td className="py-3 px-4 text-center">
                            {count > 0 ? (
                              <span className="px-2 py-0.5 bg-emerald-950/70 text-emerald-300 border border-emerald-500/40 rounded-sm text-[10px] font-mono font-bold">
                                {count} Siswa Terdaftar
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 bg-zinc-800 text-zinc-400 border border-zinc-700 rounded-sm text-[10px] font-mono font-medium">
                                Kelas Kosong
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setStudentClassFilter(cls);
                                  setActiveTab('students');
                                }}
                                className="p-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 rounded-lg transition-colors border border-emerald-500/30 cursor-pointer"
                                title={`Detail Siswa Kelas ${cls}`}
                                aria-label={`Detail Siswa Kelas ${cls}`}
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => setEditingClassModal({ oldName: cls, newName: cls })}
                                className="p-1.5 bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 rounded-lg transition-colors border border-indigo-500/30 cursor-pointer"
                                title="Ubah Nama Kelas"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>

                              {hasPermission(currentUser, 'manage_classes') && (
                                <button
                                  type="button"
                                  onClick={() => handleSingleDeleteClass(cls)}
                                  className="p-1.5 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 rounded-lg transition-colors border border-rose-500/30 cursor-pointer"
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
        <div className="space-y-6 w-full">

          <div className="card-container space-y-6 w-full">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-white flex items-center gap-2 tracking-tight">
                <Clock className="w-5 h-5 text-emerald-400" />
                <span>Pengaturan Waktu & Jam Operasional Kiosk</span>
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Ubah jam masuk, batas waktu keterlambatan, jam pulang, dan jam operasional kiosk sesuai kebijakan sekolah.
              </p>
            </div>
            <div className="flex items-center gap-2 bg-emerald-950/60 border border-emerald-500/40 px-2.5 py-1 rounded-sm text-emerald-300 text-xs font-mono font-bold">
              <span className="w-1.5 h-1.5 rounded-2xs bg-emerald-400" />
              <span>Sinkron Waktu Nyata ke Kiosk</span>
            </div>
          </div>

          {/* CONTROL BOX: BUKA GERBANG MANUAL (TESTING & DEBUG DILUAR JADWAL) */}
          <div className="card-container-compact p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 w-full">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className={`badge-sharp font-mono uppercase tracking-wider ${
                  scheduleForm.manualGateOverride 
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 animate-pulse' 
                    : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                }`}>
                  {scheduleForm.manualGateOverride ? 'OVERRIDE MANUAL AKTIF' : 'OTOMATIS SESUAI JADWAL'}
                </span>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Buka Gerbang Manual (Testing & Debugging di Luar Jam)
                </h4>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
                Aktifkan opsi ini jika Admin ingin melakukan uji coba tap kartu RFID, tes audio/TTS sambutan, dan cek bug di luar jam operasional sekolah (melewati batas jam 17.00 WIB) tanpa terhalang layar standby.
              </p>
            </div>

            <button
              type="button"
              onClick={handleToggleManualGateOverride}
              className={`px-4 py-2 rounded font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shrink-0 ${
                scheduleForm.manualGateOverride
                  ? 'bg-amber-600 hover:bg-amber-500 text-white border border-amber-400'
                  : 'btn-secondary-sharp'
              }`}
            >
              <span>{scheduleForm.manualGateOverride ? 'Matikan Override (Kunci Normal)' : 'Buka Gerbang Manual Sekarang'}</span>
            </button>
          </div>

          <form onSubmit={handleSaveSchedule} className="space-y-6 w-full">
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
              
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Instansi / Sekolah
                </label>
                <input
                  type="text"
                  value={scheduleForm.schoolName}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, schoolName: e.target.value })}
                  className="w-full bg-white dark:bg-[#121214] border border-slate-300 dark:border-zinc-700 rounded px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Tahun Ajaran Aktif
                </label>
                <input
                  type="text"
                  value={scheduleForm.academicYear || '2026/2027'}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, academicYear: e.target.value })}
                  placeholder="2026/2027"
                  className="w-full bg-white dark:bg-[#121214] border border-slate-300 dark:border-zinc-700 rounded px-3 py-2 text-xs text-emerald-600 dark:text-emerald-400 font-mono font-bold focus:outline-none focus:border-emerald-500"
                  required
                />
                <span className="text-[10px] text-slate-500 mt-0.5 block">Format: YYYY/YYYY (misal: 2026/2027)</span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Alamat Sekolah
                </label>
                <input
                  type="text"
                  value={scheduleForm.schoolAddress}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, schoolAddress: e.target.value })}
                  className="w-full bg-white dark:bg-[#121214] border border-slate-300 dark:border-zinc-700 rounded px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            {/* JAM OPERASIONAL LENGKAP DENGAN PENJELASAN */}
            <div className="space-y-3 w-full">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-200 uppercase tracking-wider block">
                  Konfigurasi Jam Sesi & Toleransi Keterlambatan
                </span>
                <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold font-mono">
                  Format 24 Jam (WIB)
                </span>
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 card-container-compact bg-white dark:bg-[#121214] border border-slate-200 dark:border-zinc-800 p-3.5 sm:p-4 rounded-xl w-full items-stretch">
                
                {/* 1. BUKA MASUK */}
                <div className="card-container-compact bg-white dark:bg-[#18181b] border border-emerald-500/30 hover:border-emerald-500/60 flex flex-col justify-between h-full shadow-xs transition-all">
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-500">
                        SESI 01
                      </span>
                      <span className="text-[9px] bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5 rounded font-mono font-bold shrink-0">
                        START
                      </span>
                    </div>
                    <label className="text-xs font-bold text-emerald-700 dark:text-emerald-400 block mb-2 leading-tight">
                      Buka Masuk
                    </label>
                    <input
                      type="time"
                      value={scheduleForm.entryStartTime}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, entryStartTime: e.target.value })}
                      className="h-10 w-full bg-white dark:bg-[#121214] border border-slate-300 dark:border-zinc-700 rounded-lg px-2.5 text-xs text-slate-900 dark:text-emerald-300 focus:outline-none focus:border-emerald-500 font-mono font-bold tabular-nums shadow-xs"
                      required
                    />
                    {/* Quick Presets (2x2 Uniform Grid) */}
                    <div className="grid grid-cols-2 gap-1 mt-2.5">
                      {['05:00', '05:30', '06:00', '06:30'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setScheduleForm({ ...scheduleForm, entryStartTime: preset })}
                          className={`h-6 text-[10px] px-1 rounded-md font-mono font-bold transition-all cursor-pointer flex items-center justify-center ${
                            scheduleForm.entryStartTime === preset
                              ? 'bg-emerald-600 text-white shadow-xs border border-emerald-600'
                              : 'session-preset-btn-inactive bg-white dark:bg-[#121214] text-slate-700 dark:text-zinc-400 border border-slate-200 dark:border-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-white shadow-xs'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800/80 min-h-[42px] flex items-center">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                      Kiosk mulai membaca kartu kedatangan.
                    </span>
                  </div>
                </div>

                {/* 2. TERLAMBAT */}
                <div className="card-container-compact bg-white dark:bg-[#18181b] border border-amber-500/30 hover:border-amber-500/60 flex flex-col justify-between h-full shadow-xs transition-all">
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-500">
                        SESI 02
                      </span>
                      <span className="text-[9px] bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 px-1.5 py-0.5 rounded font-mono font-bold shrink-0">
                        DEADLINE
                      </span>
                    </div>
                    <label className="text-xs font-bold text-amber-700 dark:text-amber-400 block mb-2 leading-tight">
                      Terlambat
                    </label>
                    <input
                      type="time"
                      value={scheduleForm.entryDeadlineTime}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, entryDeadlineTime: e.target.value })}
                      className="h-10 w-full bg-white dark:bg-[#121214] border border-slate-300 dark:border-zinc-700 rounded-lg px-2.5 text-xs text-slate-900 dark:text-amber-300 focus:outline-none focus:border-amber-500 font-mono font-bold tabular-nums shadow-xs"
                      required
                    />
                    {/* Quick Presets (2x2 Uniform Grid) */}
                    <div className="grid grid-cols-2 gap-1 mt-2.5">
                      {['06:45', '07:00', '07:15', '07:30'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setScheduleForm({ ...scheduleForm, entryDeadlineTime: preset })}
                          className={`h-6 text-[10px] px-1 rounded-md font-mono font-bold transition-all cursor-pointer flex items-center justify-center ${
                            scheduleForm.entryDeadlineTime === preset
                              ? 'bg-amber-600 text-white shadow-xs border border-amber-600'
                              : 'session-preset-btn-inactive bg-white dark:bg-[#121214] text-slate-700 dark:text-zinc-400 border border-slate-200 dark:border-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-white shadow-xs'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800/80 min-h-[42px] flex items-center">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                      Lewat jam ini dicatat <strong className="text-amber-600 dark:text-amber-400 font-bold">TERLAMBAT</strong>.
                    </span>
                  </div>
                </div>

                {/* 3. BUKA PULANG */}
                <div className="card-container-compact bg-white dark:bg-[#18181b] border border-blue-500/30 hover:border-blue-500/60 flex flex-col justify-between h-full shadow-xs transition-all">
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-500">
                        SESI 03
                      </span>
                      <span className="text-[9px] bg-blue-500/15 border border-blue-500/30 text-blue-700 dark:text-blue-300 px-1.5 py-0.5 rounded font-mono font-bold shrink-0">
                        PULANG
                      </span>
                    </div>
                    <label className="text-xs font-bold text-blue-700 dark:text-blue-400 block mb-2 leading-tight">
                      Buka Pulang
                    </label>
                    <input
                      type="time"
                      value={scheduleForm.exitStartTime}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, exitStartTime: e.target.value })}
                      className="h-10 w-full bg-white dark:bg-[#121214] border border-slate-300 dark:border-zinc-700 rounded-lg px-2.5 text-xs text-slate-900 dark:text-blue-300 focus:outline-none focus:border-blue-500 font-mono font-bold tabular-nums shadow-xs"
                      required
                    />
                    {/* Quick Presets (2x2 Uniform Grid) */}
                    <div className="grid grid-cols-2 gap-1 mt-2.5">
                      {['13:30', '14:00', '15:00', '15:30'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setScheduleForm({ ...scheduleForm, exitStartTime: preset })}
                          className={`h-6 text-[10px] px-1 rounded-md font-mono font-bold transition-all cursor-pointer flex items-center justify-center ${
                            scheduleForm.exitStartTime === preset
                              ? 'bg-blue-600 text-white shadow-xs border border-blue-600'
                              : 'session-preset-btn-inactive bg-white dark:bg-[#121214] text-slate-700 dark:text-zinc-400 border border-slate-200 dark:border-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-white shadow-xs'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800/80 min-h-[42px] flex items-center">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                      Beralih otomatis ke sesi <strong className="text-blue-600 dark:text-blue-400 font-bold">PULANG</strong>.
                    </span>
                  </div>
                </div>

                {/* 4. TUTUP KIOSK */}
                <div className="card-container-compact bg-white dark:bg-[#18181b] border border-rose-500/30 hover:border-rose-500/60 flex flex-col justify-between h-full shadow-xs transition-all">
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-500">
                        SESI 04
                      </span>
                      <span className="text-[9px] bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-300 px-1.5 py-0.5 rounded font-mono font-bold shrink-0">
                        CLOSED
                      </span>
                    </div>
                    <label className="text-xs font-bold text-rose-700 dark:text-rose-400 block mb-2 leading-tight">
                      Tutup Kiosk
                    </label>
                    <input
                      type="time"
                      value={scheduleForm.exitEndTime || '17:00'}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, exitEndTime: e.target.value })}
                      className="h-10 w-full bg-white dark:bg-[#121214] border border-slate-300 dark:border-rose-900/50 rounded-lg px-2.5 text-xs text-slate-900 dark:text-rose-200 focus:outline-none focus:border-rose-500 font-mono font-bold tabular-nums shadow-xs"
                      required
                    />
                    {/* Quick Presets (2x2 Uniform Grid) */}
                    <div className="grid grid-cols-2 gap-1 mt-2.5">
                      {['16:30', '17:00', '17:30', '18:00'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setScheduleForm({ ...scheduleForm, exitEndTime: preset })}
                          className={`h-6 text-[10px] px-1 rounded-md font-mono font-bold transition-all cursor-pointer flex items-center justify-center ${
                            (scheduleForm.exitEndTime || '17:00') === preset
                              ? 'bg-rose-600 text-white shadow-xs border border-rose-600'
                              : 'session-preset-btn-inactive bg-white dark:bg-[#121214] text-slate-700 dark:text-zinc-400 border border-slate-200 dark:border-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-white shadow-xs'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800/80 min-h-[42px] flex items-center">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                      Kiosk standby / istirahat malam.
                    </span>
                  </div>
                </div>

              </div>
            </div>

            {/* INTERACTIVE TIMELINE & SIMULATOR */}
            <div className="card-container space-y-4 w-full">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                  Simulator Uji Jam Tap Kartu
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-zinc-400">Coba Masukkan Jam Tap:</span>
                  <input
                    type="time"
                    value={simulationTapTime}
                    onChange={(e) => setSimulationTapTime(e.target.value)}
                    className="bg-[#121214] border border-zinc-700 text-emerald-300 font-mono font-bold text-xs px-2.5 py-1 rounded focus:outline-none focus:border-emerald-500 tabular-nums"
                  />
                </div>
              </div>

              {/* Simulation Live Result */}
              {(() => {
                const [tapH, tapM] = simulationTapTime.split(':').map(Number);
                const tapMinutes = tapH * 60 + tapM;

                const [startH, startM] = (scheduleForm.entryStartTime || '06:00').split(':').map(Number);
                const startMinutes = startH * 60 + startM;

                const [deadH, deadM] = (scheduleForm.entryDeadlineTime || '07:15').split(':').map(Number);
                const deadMinutes = deadH * 60 + deadM;

                const [entryEndH, entryEndM] = (scheduleForm.entryEndTime || '08:30').split(':').map(Number);
                const entryEndMinutes = entryEndH * 60 + entryEndM;

                const [exitH, exitM] = (scheduleForm.exitStartTime || '14:00').split(':').map(Number);
                const exitMinutes = exitH * 60 + exitM;

                const [exitEndH, exitEndM] = (scheduleForm.exitEndTime || '17:00').split(':').map(Number);
                const exitEndMinutes = exitEndH * 60 + exitEndM;

                let simStatus = 'TEPAT_WAKTU';
                let simBadge = 'HADIR TEPAT WAKTU';
                let simBoxClass = 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-300';
                let simDesc = `Siswa tap pada jam ${simulationTapTime} WIB sebelum batas Terlambat (${scheduleForm.entryDeadlineTime} WIB).`;

                if (tapMinutes < startMinutes) {
                  simStatus = 'EARLY';
                  simBadge = 'SEBELUM JAM MASUK DIBUKA';
                  simBoxClass = 'bg-slate-50 dark:bg-[#121214] border border-slate-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-300';
                  simDesc = `Kiosk belum mulai membaca kartu kedatangan (baru dibuka pukul ${scheduleForm.entryStartTime} WIB).`;
                } else if (tapMinutes <= deadMinutes) {
                  simStatus = 'TEPAT_WAKTU';
                  simBadge = 'HADIR TEPAT WAKTU';
                  simBoxClass = 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-300';
                  simDesc = `Siswa tercatat Tepat Waktu.`;
                } else if (tapMinutes <= entryEndMinutes) {
                  const lateMins = tapMinutes - deadMinutes;
                  simStatus = 'TERLAMBAT';
                  simBadge = `HADIR TERLAMBAT (+${lateMins} MENIT)`;
                  simBoxClass = 'bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/40 text-amber-900 dark:text-amber-300';
                  simDesc = `Siswa tap melewati batas jam ${scheduleForm.entryDeadlineTime} WIB dan dicatat Terlambat ${lateMins} menit.`;
                } else if (tapMinutes < exitMinutes) {
                  simStatus = 'DITOLAK';
                  simBadge = 'DITOLAK (DI LUAR JAM OPERASIONAL MASUK)';
                  simBoxClass = 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/40 text-rose-900 dark:text-rose-300';
                  simDesc = `Siswa tap setelah batas akhir kedatangan (pukul ${scheduleForm.entryEndTime || '08:30'} WIB) dan akses masuk ditutup.`;
                } else if (tapMinutes <= exitEndMinutes) {
                  simStatus = 'PULANG';
                  simBadge = 'SESI ABSEN PULANG';
                  simBoxClass = 'bg-blue-50 dark:bg-zinc-800/80 border border-blue-200 dark:border-zinc-700 text-blue-900 dark:text-zinc-200';
                  simDesc = `Siswa tap di sesi kepulangan dan status kepulangan langsung tercatat.`;
                } else {
                  simStatus = 'CLOSED';
                  simBadge = 'KIOSK SUDAH TUTUP';
                  simBoxClass = 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/40 text-rose-900 dark:text-rose-300';
                  simDesc = `Di luar jam operasional (setelah ${scheduleForm.exitEndTime || '17:00'} WIB).`;
                }

                return (
                  <div className={`p-3.5 rounded-lg border ${simBoxClass} flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full shadow-xs`}>
                    <div>
                      <div className="font-extrabold text-xs tracking-wider">{simBadge}</div>
                      <div className="text-[11px] opacity-90 mt-0.5">{simDesc}</div>
                    </div>
                    <div className="font-mono text-xs font-black shrink-0 px-3 py-1 bg-white/90 dark:bg-black/40 text-slate-900 dark:text-white rounded border border-slate-200/60 dark:border-transparent tabular-nums shadow-xs">
                      Jam Simulasi: {simulationTapTime} WIB
                    </div>
                  </div>
                );
              })()}

              {/* Visual Flow summary */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs pt-1 w-full">
                <div className="card-container-compact border border-emerald-500/30 p-2.5">
                  <div className="text-emerald-600 dark:text-emerald-400 font-bold">1. Buka Masuk</div>
                  <div className="text-slate-900 dark:text-white font-mono text-xs mt-0.5 tabular-nums">{scheduleForm.entryStartTime} - {scheduleForm.entryDeadlineTime} WIB</div>
                  <div className="text-[10px] text-slate-500 dark:text-zinc-400 mt-1">Dicatat Hadir Tepat Waktu.</div>
                </div>

                <div className="card-container-compact border border-amber-500/30 p-2.5">
                  <div className="text-amber-600 dark:text-amber-400 font-bold">2. Terlambat</div>
                  <div className="text-slate-900 dark:text-white font-mono text-xs mt-0.5 tabular-nums">{scheduleForm.entryDeadlineTime} - {scheduleForm.entryEndTime || '08:30'} WIB</div>
                  <div className="text-[10px] text-slate-500 dark:text-zinc-400 mt-1">Dicatat Hadir Terlambat (+menit).</div>
                </div>

                <div className="card-container-compact border border-blue-500/30 p-2.5">
                  <div className="text-blue-600 dark:text-blue-400 font-bold">3. Buka Pulang</div>
                  <div className="text-slate-900 dark:text-white font-mono text-xs mt-0.5 tabular-nums">{scheduleForm.exitStartTime} - {scheduleForm.exitEndTime || '17:00'} WIB</div>
                  <div className="text-[10px] text-slate-500 dark:text-zinc-400 mt-1">Sesi kepulangan siswa & guru.</div>
                </div>

                <div className="card-container-compact border border-rose-500/30 p-2.5">
                  <div className="text-rose-600 dark:text-rose-400 font-bold">4. Tutup Kiosk</div>
                  <div className="text-slate-900 dark:text-white font-mono text-xs mt-0.5 tabular-nums">Setelah {scheduleForm.exitEndTime || '17:00'} WIB</div>
                  <div className="text-[10px] text-slate-500 dark:text-zinc-400 mt-1">Kiosk standby / di luar jam KBM.</div>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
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
                className="w-full sm:w-64 bg-[#121214] border border-zinc-700 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500 font-mono font-bold tabular-nums"
                required
              />
              <span className="text-[10px] text-slate-500 block mt-1">
                Mencegah tap kartu ganda oleh orang yang sama dalam rentang detik tertentu ({scheduleForm.cooldownSeconds ?? 60} detik).
              </span>
            </div>

            {/* KIOSK LOCK SCREEN & SECURITY PIN CONFIGURATION */}
            <div className="card-container border-amber-500/30 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-amber-500/20 text-amber-400 rounded border border-amber-500/30">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-sm font-extrabold text-white">Pengaturan Kiosk Lock Screen & PIN</h4>
                    <p className="text-[11px] text-slate-400">Proteksi layar Kiosk dari interaksi murid tanpa pengawasan</p>
                  </div>
                </div>
                <div className="px-2.5 py-1 bg-amber-500/20 text-amber-300 text-[10px] font-bold rounded border border-amber-500/30 font-mono tabular-nums">
                  PIN AKTIF: {AttendanceStorage.getKioskPin()}
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                Saat mode Kiosk terkunci, tombol sensitif (ganti gerbang, buka dashboard, login admin, dan status database) akan terlindungi dan mewajibkan petugas memasukkan PIN terlebih dahulu.
              </p>

              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2.5 pt-1">
                <div className="relative w-full sm:w-60">
                  <KeyRound className="w-4 h-4 text-amber-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    maxLength={8}
                    value={kioskPinInput}
                    onChange={(e) => setKioskPinInput(e.target.value.replace(/\D/g, ''))}
                    placeholder="PIN 4-6 Angka"
                    className="w-full bg-[#121214] border border-amber-500/40 rounded pl-9 pr-3 py-2 text-xs font-mono font-bold text-amber-300 focus:outline-none focus:border-amber-400 tabular-nums"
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
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-slate-950 font-black text-xs rounded shadow-md transition-all cursor-pointer flex items-center gap-1.5"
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
                  className="px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 rounded text-xs font-bold transition-all cursor-pointer"
                >
                  Reset Default (1234)
                </button>
              </div>
            </div>

            {/* DEVICE GATEKEEPER AUTHORIZATION PIN CONFIGURATION */}
            <div className="card-container border-emerald-500/30 space-y-3">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded border border-emerald-500/30">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-sm font-extrabold text-white">Kunci Rahasia Otorisasi Perangkat Sekolah (Device Key)</h4>
                    <p className="text-[11px] text-slate-400">Proteksi terminal fisik absensi: wajib memasukkan 6-digit PIN saat terminal dibuka pertama kali setiap hari</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="badge-sharp bg-emerald-500/20 text-emerald-300 font-mono tabular-nums text-xs">
                    PIN AKTIF: {scheduleForm.deviceSecretPin || '789012'}
                  </span>
                  <span className="badge-sharp bg-zinc-800 text-zinc-300 border border-zinc-700 font-mono text-[10px]">
                    RESET HARIAN 00:00 WIB
                  </span>
                </div>
              </div>

              <div className="text-xs text-slate-300 leading-relaxed space-y-1">
                <p>
                  Kunci rahasia ini memastikan bahwa gawai/layar ini benar-benar terminal absensi fisik resmi sekolah dan mencegah siswa melakukan absensi iseng dari browser luar atau rumah.
                </p>
                <p className="text-slate-400 text-[11px]">
                  Otorisasi berlaku 1 hari kalender dan otomatis terkunci kembali ke layar otorisasi setiap tengah malam (00:00 WIB).
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2.5 pt-1">
                <div className="relative w-full sm:w-64">
                  <KeyRound className="w-4 h-4 text-emerald-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    maxLength={6}
                    value={devicePinInput}
                    onChange={(e) => setDevicePinInput(e.target.value.replace(/\D/g, ''))}
                    placeholder="PIN Rahasia 6 Angka"
                    className="w-full bg-[#121214] border border-emerald-500/40 rounded pl-9 pr-3 py-2 text-xs font-mono font-bold text-emerald-300 focus:outline-none focus:border-emerald-400 tabular-nums tracking-widest"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleUpdateDevicePin}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded shadow-md transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Update Kunci Perangkat</span>
                </button>

                <button
                  type="button"
                  onClick={handleResetDevicePinDefault}
                  className="px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 rounded text-xs font-bold transition-all cursor-pointer"
                >
                  Reset Default (789012)
                </button>

                <button
                  type="button"
                  onClick={handleLockTerminalNow}
                  className="px-3 py-2 bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 hover:text-white border border-rose-800/60 rounded text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 sm:ml-auto"
                >
                  <Lock className="w-3.5 h-3.5 text-rose-400" />
                  <span>Kunci Terminal Sekarang</span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <button
                type="submit"
                className="btn-primary-sharp px-6 py-2.5 text-xs flex items-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>Simpan Aturan Jam Operasional</span>
              </button>
            </div>
          </form>

          {/* DANGER ZONE: RESET ABSENSI HARI INI */}
          <div className="mt-8 pt-6 border-t border-slate-700/80 w-full space-y-4">
            
            {/* Snapshot Archive Action Box */}
            <div className="card-container border-emerald-500/30 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 w-full">
              <div>
                <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
                  <Database className="w-4 h-4 text-emerald-400" />
                  <span>Arsip & Snapshot Otomatis Absensi</span>
                </div>
                <p className="text-xs text-slate-300 mt-1 max-w-xl">
                  Sistem secara otomatis mengarsipkan data kemarin ke database saat pergantian hari (00:00 WIB). Anda juga dapat menyimpan snapshot rekap kehadiran hari ini secara manual kapan saja.
                </p>
              </div>
              <button
                type="button"
                onClick={handleManualArchiveToday}
                className="btn-primary-sharp px-4 py-2.5 text-xs flex items-center gap-2 shrink-0"
              >
                <Database className="w-4 h-4" />
                <span>Simpan Snapshot Hari Ini</span>
              </button>
            </div>

            {/* Reset Today Action Box */}
            <div className="card-container border-rose-500/30 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 w-full">
              <div>
                <div className="flex items-center gap-2 text-rose-400 font-bold text-sm">
                  <AlertTriangle className="w-4 h-4 text-rose-400" />
                  <span>Zona Reset: Bersihkan Data Absensi Hari Ini</span>
                </div>
                <p className="text-xs text-slate-400 mt-1 max-w-xl">
                  Gunakan tombol ini jika terdapat kesalahan penginputan kartu atau ingin mengulang pencatatan absensi hari ini ({new Date().toISOString().split('T')[0]}) dari awal. Data snapshot sebelum reset akan otomatis diarsipkan ke database.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsResetTodayModalOpen(true)}
                className="px-4 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded transition-all cursor-pointer shrink-0 shadow-lg flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset Absensi Hari Ini</span>
              </button>
            </div>
          </div>
        </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: REKAP & DOWNLOAD REPORT (PER HARI, PER MINGGU, PER BULAN + SORT/FILTER) */}
      {/* ========================================================================= */}
      {activeTab === 'reports' && (
        <div className="card-container space-y-6">
          {/* Header & Export Action Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-700/80 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-6 h-6 text-emerald-400" />
                <h2 className="text-xl font-bold text-white">Rekap & Download Laporan Absensi</h2>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Pilih periode pelaporan (Harian, Mingguan, Bulanan, atau Custom) dan filter data untuk diunduh.
              </p>
            </div>

            {/* Download & Print Dropdown Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsReportExportOpen(prev => !prev)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                  isReportExportOpen
                    ? 'bg-zinc-800 text-white border-zinc-500 shadow-sm'
                    : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border-zinc-700/80'
                }`}
                title={`Ekspor atau cetak rekap absensi ${periodTitleLabel}`}
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                <span>Ekspor & Cetak</span>
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
              </button>

              {isReportExportOpen && (
                <>
                  <div 
                    className="fixed inset-0 z-20" 
                    onClick={() => setIsReportExportOpen(false)} 
                  />
                  <div className="absolute right-0 mt-1.5 w-60 bg-zinc-900 border border-zinc-700/80 rounded-xl shadow-2xl p-1.5 z-30 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsReportExportOpen(false);
                        handleExportExcel();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-zinc-200 hover:bg-zinc-800 hover:text-white transition-colors text-left cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />
                      <div>
                        <div className="font-semibold">Download Excel (.xlsx)</div>
                        <div className="text-[10px] text-zinc-400">Format resmi {periodTitleLabel}</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsReportExportOpen(false);
                        handleExportCSV();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-zinc-200 hover:bg-zinc-800 hover:text-white transition-colors text-left cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-sky-400 shrink-0" />
                      <div>
                        <div className="font-semibold">Download CSV</div>
                        <div className="text-[10px] text-zinc-400">Pemisah koma / spreadsheet</div>
                      </div>
                    </button>

                    <div className="h-px bg-zinc-800 my-1" />

                    <button
                      type="button"
                      onClick={() => {
                        setIsReportExportOpen(false);
                        handlePrintReport();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-zinc-200 hover:bg-zinc-800 hover:text-white transition-colors text-left cursor-pointer"
                    >
                      <Printer className="w-4 h-4 text-amber-400 shrink-0" />
                      <div>
                        <div className="font-semibold">Cetak / Simpan PDF</div>
                        <div className="text-[10px] text-zinc-400">Tampilan cetak siap print</div>
                      </div>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* UNIFIED CONTROL HUB: PERIODE, TANGGAL & FILTER DATA ABSENSI */}
          <div className="bg-[#18181b] border border-zinc-800 rounded-xl p-3.5 space-y-3">
            
            {/* BARIS 1: MODE PERIODE & PEMILIH TANGGAL */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                {/* Segmented Mode Buttons */}
                <div className="flex items-center gap-1 bg-[#121214] p-1 rounded-lg border border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setReportPeriodMode('daily')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-all cursor-pointer ${
                      reportPeriodMode === 'daily'
                        ? 'bg-zinc-700 text-white shadow-xs font-semibold'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <CalendarDays className="w-3.5 h-3.5" />
                    <span>Harian</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportPeriodMode('weekly')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-all cursor-pointer ${
                      reportPeriodMode === 'weekly'
                        ? 'bg-zinc-700 text-white shadow-xs font-semibold'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <CalendarRange className="w-3.5 h-3.5" />
                    <span>Mingguan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportPeriodMode('monthly')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-all cursor-pointer ${
                      reportPeriodMode === 'monthly'
                        ? 'bg-zinc-700 text-white shadow-xs font-semibold'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Bulanan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportPeriodMode('custom')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-all cursor-pointer ${
                      reportPeriodMode === 'custom'
                        ? 'bg-zinc-700 text-white shadow-xs font-semibold'
                        : 'text-zinc-400 hover:text-zinc-200'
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
                      className="bg-[#121214] border border-zinc-700 rounded-lg px-2.5 py-1 text-xs text-zinc-100 focus:outline-none focus:border-zinc-500 font-mono font-medium tabular-nums cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => setReportDailyDate(new Date().toISOString().split('T')[0])}
                      className="px-2 py-1 rounded bg-[#121214] hover:bg-zinc-800 text-[11px] font-medium text-zinc-300 border border-zinc-700 cursor-pointer transition-colors"
                    >
                      Hari Ini
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const yest = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().split('T')[0];
                        setReportDailyDate(yest);
                      }}
                      className="px-2 py-1 rounded bg-[#121214] hover:bg-zinc-800 text-[11px] font-medium text-zinc-400 border border-zinc-700 cursor-pointer transition-colors"
                    >
                      Kemarin
                    </button>
                  </div>
                )}

                {reportPeriodMode === 'weekly' && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <input
                      type="date"
                      value={reportWeeklyRefDate}
                      onChange={(e) => setReportWeeklyRefDate(e.target.value)}
                      className="bg-[#121214] border border-zinc-700 rounded-lg px-2.5 py-1 text-xs text-zinc-100 focus:outline-none focus:border-zinc-500 font-mono font-medium tabular-nums cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => setReportWeeklyRefDate(new Date().toISOString().split('T')[0])}
                      className="px-2 py-1 rounded bg-[#121214] hover:bg-zinc-800 text-[11px] font-medium text-zinc-300 border border-zinc-700 cursor-pointer transition-colors"
                    >
                      Minggu Ini
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const lastWk = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
                        setReportWeeklyRefDate(lastWk);
                      }}
                      className="px-2 py-1 rounded bg-[#121214] hover:bg-zinc-800 text-[11px] font-medium text-zinc-400 border border-zinc-700 cursor-pointer transition-colors"
                    >
                      Minggu Lalu
                    </button>
                  </div>
                )}

                {reportPeriodMode === 'monthly' && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <select
                      value={reportMonth}
                      onChange={(e) => setReportMonth(Number(e.target.value))}
                      className="bg-[#121214] border border-zinc-700 rounded-lg px-2.5 py-1 text-xs text-zinc-200 focus:outline-none focus:border-zinc-500 font-medium cursor-pointer"
                    >
                      {MONTH_NAMES.map((m, idx) => (
                        <option key={idx} value={idx + 1} className="bg-[#18181b]">{m}</option>
                      ))}
                    </select>
                    <select
                      value={reportYear}
                      onChange={(e) => setReportYear(Number(e.target.value))}
                      className="bg-[#121214] border border-zinc-700 rounded-lg px-2.5 py-1 text-xs text-zinc-200 focus:outline-none focus:border-zinc-500 font-medium font-mono tabular-nums cursor-pointer"
                    >
                      {[2024, 2025, 2026, 2027, 2028].map(y => (
                        <option key={y} value={y} className="bg-[#18181b]">{y}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const now = new Date();
                        setReportMonth(now.getMonth() + 1);
                        setReportYear(now.getFullYear());
                      }}
                      className="px-2 py-1 rounded bg-[#121214] hover:bg-zinc-800 text-[11px] font-medium text-zinc-300 border border-zinc-700 cursor-pointer transition-colors"
                    >
                      Bulan Ini
                    </button>
                  </div>
                )}

                {reportPeriodMode === 'custom' && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] text-zinc-400">Dari:</span>
                    <input
                      type="date"
                      value={reportCustomStartDate}
                      onChange={(e) => setReportCustomStartDate(e.target.value)}
                      className="bg-[#121214] border border-zinc-700 rounded-lg px-2 py-1 text-xs text-zinc-100 font-mono font-medium tabular-nums cursor-pointer"
                    />
                    <span className="text-[11px] text-zinc-400">s/d</span>
                    <input
                      type="date"
                      value={reportCustomEndDate}
                      onChange={(e) => setReportCustomEndDate(e.target.value)}
                      className="bg-[#121214] border border-zinc-700 rounded-lg px-2 py-1 text-xs text-zinc-100 font-mono font-medium tabular-nums cursor-pointer"
                    />
                  </div>
                )}
              </div>

              {/* Lencana Periode Aktif Ringkas */}
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] text-zinc-400">Periode:</span>
                <span className="px-2.5 py-1 bg-[#121214] text-zinc-200 border border-zinc-700/80 rounded-md text-xs font-semibold">
                  {periodTitleLabel}
                </span>
              </div>
            </div>

            {/* GARIS PEMBATAS HALUS */}
            <div className="h-px bg-zinc-800/80" />

            {/* BARIS 2: 5 FILTER TERPADU (CARI, KELAS, TITIK PINTU, TIPE TAP, STATUS) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
              {/* Cari Data Siswa */}
              <div className="lg:col-span-4 relative">
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">Cari Data Siswa</label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    placeholder="Cari nama, NISN, atau kelas..."
                    value={reportSearchTerm}
                    onChange={(e) => setReportSearchTerm(e.target.value)}
                    className="w-full bg-[#121214] border border-zinc-700 rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-zinc-500"
                  />
                </div>
              </div>

              {/* Filter Kelas */}
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">Filter Kelas</label>
                <select
                  value={reportClassFilter}
                  onChange={(e) => setReportClassFilter(e.target.value)}
                  className="w-full bg-[#121214] border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-zinc-500 cursor-pointer"
                >
                  <option value="ALL" className="bg-[#18181b]">Semua Kelas</option>
                  {uniqueClasses.map(cls => (
                    <option key={cls} value={cls} className="bg-[#18181b]">{cls}</option>
                  ))}
                </select>
              </div>

              {/* Filter Titik Pintu */}
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">Filter Titik Pintu</label>
                <select
                  value={reportGateFilter}
                  onChange={(e) => setReportGateFilter(e.target.value)}
                  className="w-full bg-[#121214] border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-zinc-500 cursor-pointer"
                >
                  <option value="ALL" className="bg-[#18181b]">Semua Titik</option>
                  <option value="pintu_depan" className="bg-[#18181b]">Pintu Depan</option>
                  <option value="pintu_belakang" className="bg-[#18181b]">Pintu Belakang</option>
                </select>
              </div>

              {/* Filter Tipe Tap */}
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">Filter Tipe Tap</label>
                <select
                  value={reportTypeFilter}
                  onChange={(e) => setReportTypeFilter(e.target.value)}
                  className="w-full bg-[#121214] border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-zinc-500 cursor-pointer"
                >
                  <option value="ALL" className="bg-[#18181b]">Semua Tipe (Masuk & Pulang)</option>
                  <option value="MASUK" className="bg-[#18181b]">Absen Masuk Pagi</option>
                  <option value="PULANG" className="bg-[#18181b]">Absen Pulang Sore</option>
                </select>
              </div>

              {/* Filter Status */}
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">Filter Status</label>
                <select
                  value={reportStatusFilter}
                  onChange={(e) => setReportStatusFilter(e.target.value)}
                  className="w-full bg-[#121214] border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-zinc-500 cursor-pointer"
                >
                  <option value="ALL" className="bg-[#18181b]">Semua Status</option>
                  <option value="TEPAT_WAKTU" className="bg-[#18181b]">Tepat Waktu</option>
                  <option value="TERLAMBAT" className="bg-[#18181b]">Terlambat</option>
                  <option value="PULANG" className="bg-[#18181b]">Pulang</option>
                </select>
              </div>
            </div>
          </div>

          {/* STRIP RINGKASAN DATA ABSENSI SATU BARIS (CHARCOAL THEME) */}
          <div className="flex flex-wrap items-center justify-between sm:justify-start gap-4 sm:gap-6 px-4 py-2.5 bg-[#18181b] border border-zinc-800 rounded-xl text-xs text-zinc-400">
            <div className="flex items-center gap-1.5">
              <span className="text-zinc-400 font-medium">Total Rekam:</span>
              <span className="text-zinc-100 font-bold font-mono tabular-nums text-sm">{reportStats.total}</span>
            </div>
            <span className="text-zinc-700 hidden sm:inline">•</span>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              <span className="text-zinc-400 font-medium">Tepat Waktu:</span>
              <span className="text-emerald-300 font-bold font-mono tabular-nums text-sm">{reportStats.onTime}</span>
            </div>
            <span className="text-zinc-700 hidden sm:inline">•</span>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400"></span>
              <span className="text-zinc-400 font-medium">Terlambat:</span>
              <span className="text-amber-300 font-bold font-mono tabular-nums text-sm">{reportStats.late}</span>
            </div>
            <span className="text-zinc-700 hidden sm:inline">•</span>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-zinc-400"></span>
              <span className="text-zinc-400 font-medium">Absen Pulang:</span>
              <span className="text-zinc-200 font-bold font-mono tabular-nums text-sm">{reportStats.checkouts}</span>
            </div>
          </div>

          {/* PENGURUTAN DATA & TOMBOL AKSI BERSANDINGAN (SATU BARIS TERPADU) */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2 flex-wrap">
              {/* Dropdown Pengurutan */}
              <div className="flex items-center gap-2 text-xs text-zinc-400 bg-[#18181b] px-3 py-1.5 rounded-lg border border-zinc-800">
                <ArrowUpDown className="w-3.5 h-3.5 text-zinc-400" />
                <span className="font-medium text-zinc-400">Urutkan:</span>
                <select
                  value={reportSortBy}
                  onChange={(e) => setReportSortBy(e.target.value)}
                  className="bg-transparent text-xs text-zinc-200 font-semibold focus:outline-none cursor-pointer"
                >
                  <option value="time_desc" className="bg-[#18181b] text-zinc-200">Waktu Absen (Terbaru)</option>
                  <option value="time_asc" className="bg-[#18181b] text-zinc-200">Waktu Absen (Terlama)</option>
                  <option value="name_asc" className="bg-[#18181b] text-zinc-200">Nama Siswa (A - Z)</option>
                  <option value="name_desc" className="bg-[#18181b] text-zinc-200">Nama Siswa (Z - A)</option>
                  <option value="nisn_asc" className="bg-[#18181b] text-zinc-200">NISN (Terkecil)</option>
                  <option value="nisn_desc" className="bg-[#18181b] text-zinc-200">NISN (Terbesar)</option>
                  <option value="late_desc" className="bg-[#18181b] text-zinc-200">Keterlambatan</option>
                  <option value="class_asc" className="bg-[#18181b] text-zinc-200">Kelas (A - Z)</option>
                </select>
              </div>

              {/* Tombol Aksi Bersandingan dengan Urutkan */}
              <button
                type="button"
                onClick={handleAutoHealRecords}
                className="px-2.5 py-1.5 bg-white dark:bg-[#18181b] hover:bg-slate-50 dark:hover:bg-zinc-800 border border-slate-200 dark:border-zinc-700/80 text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                title="Cocokkan kembali data siswa jika nama sempat hilang atau kosong"
              >
                <RefreshCw className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                <span>Perbaiki & Sinkron Data</span>
              </button>
              <button
                type="button"
                onClick={handleCleanOrphanRecords}
                className="px-2.5 py-1.5 bg-white dark:bg-[#18181b] hover:bg-amber-50/50 dark:hover:bg-zinc-800 border border-amber-300/80 dark:border-zinc-700/80 text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                title="Hapus baris absensi yang tidak bertuan / data siswa kosong"
              >
                <Trash2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-500/80" />
                <span>Bersihkan Data Kosong</span>
              </button>

              {/* FORMAT VIEW TOGGLE (Hanya jika bukan harian: Mingguan, Bulanan, Custom) */}
              {reportPeriodMode !== 'daily' && (
                <div className="flex items-center gap-1 bg-[#121214] p-1 rounded-lg border border-zinc-800">
                  <button
                    type="button"
                    onClick={() => {
                      setReportViewFormat('aggregated');
                      setReportCurrentPage(1);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold transition-all cursor-pointer ${
                      reportViewFormat === 'aggregated'
                        ? 'bg-zinc-700 text-white shadow-xs'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Rekap Siswa</span>
                    <span className="ml-1 px-1.5 py-0.2 text-[10px] bg-zinc-800 text-zinc-200 rounded font-mono tabular-nums">
                      {periodicStudentSummaries.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReportViewFormat('raw_logs');
                      setReportCurrentPage(1);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold transition-all cursor-pointer ${
                      reportViewFormat === 'raw_logs'
                        ? 'bg-zinc-700 text-white shadow-xs'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Log Mentah</span>
                    <span className="ml-1 px-1.5 py-0.2 text-[10px] bg-zinc-800 text-zinc-300 rounded font-mono tabular-nums">
                      {filteredAndSortedReports.length}
                    </span>
                  </button>
                </div>
              )}
            </div>

            <span className="text-[11px] text-zinc-400 font-medium font-mono tabular-nums">
              {reportPeriodMode !== 'daily' && reportViewFormat === 'aggregated'
                ? `Total: ${periodicStudentSummaries.length} siswa`
                : `Total: ${filteredAndSortedReports.length} baris`}
            </span>
          </div>

          {/* VIEW MODE 1: AGGREGATED STUDENT SUMMARY (PERIODIC: WEEKLY, MONTHLY, CUSTOM) */}
          {reportPeriodMode !== 'daily' && reportViewFormat === 'aggregated' ? (
            <div className="table-container-sharp overflow-x-auto">
              <table className="w-full text-left text-xs text-zinc-300">
                <thead className="bg-zinc-900 text-zinc-400 uppercase font-semibold border-b border-zinc-800">
                  <tr>
                    <th className="py-3.5 px-4 text-center w-12">No</th>
                    <th className="py-3.5 px-4">Nama Siswa</th>
                    <th className="py-3.5 px-4">NISN</th>
                    <th className="py-3.5 px-4">Kelas</th>
                    <th className="py-3.5 px-4 text-center">Hadir</th>
                    <th className="py-3.5 px-4 text-center">Tidak Hadir</th>
                    <th className="py-3.5 px-4 text-center">Total Hari</th>
                    <th className="py-3.5 px-4 text-center">Rata-rata Masuk</th>
                    <th className="py-3.5 px-4 text-center">Tepat Waktu</th>
                    <th className="py-3.5 px-4 text-center">Terlambat</th>
                    <th className="py-3.5 px-4 text-center">Predikat Disiplin</th>
                    <th className="py-3.5 px-4 text-center w-28">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800 bg-zinc-900/30">
                  {periodicStudentSummaries.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-12 text-center text-slate-500">
                        Tidak ada data presensi siswa yang cocok pada periode ini.
                      </td>
                    </tr>
                  ) : (
                    paginatedSummaries.map((summary, idx) => {
                      const rowIdx = (reportCurrentPage - 1) * reportPageSize + idx + 1;
                      return (
                        <tr key={summary.studentId} className="hover:bg-zinc-800/50 transition-colors">
                          <td className="py-3.5 px-4 text-center text-zinc-500 font-mono tabular-nums">{rowIdx}</td>
                          <td className="py-3.5 px-4 font-bold text-white whitespace-nowrap">
                            {summary.name}
                          </td>
                          <td className="py-3.5 px-4 font-mono font-bold text-amber-200 whitespace-nowrap">
                            {summary.nisn || '-'}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded bg-[#121214] border border-zinc-700 text-zinc-300 font-medium">
                              {summary.className}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <span className="font-mono font-black text-emerald-400 text-sm tabular-nums">
                              {summary.totalPresent}
                            </span>
                            <span className="text-[10px] text-zinc-400 ml-1">Hari</span>
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <span className={`font-mono font-black text-sm tabular-nums ${summary.daysAbsent > 0 ? 'text-rose-400 font-bold' : 'text-zinc-400'}`}>
                              {summary.daysAbsent}
                            </span>
                            <span className="text-[10px] text-zinc-400 ml-1">Hari</span>
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap font-mono text-zinc-400 text-xs tabular-nums">
                            {summary.totalEffectiveDays} Hari
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap font-mono font-semibold text-zinc-200 text-xs tabular-nums">
                            {summary.averageEntryTime}
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <span className="font-mono font-bold text-emerald-300 tabular-nums">
                              {summary.onTimeCount} Hari
                            </span>
                            <span className="text-[10px] text-zinc-400 block font-mono tabular-nums">
                              ({summary.punctualityRate}%)
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            {summary.lateCount > 0 ? (
                              <div>
                                <span className="font-mono font-bold text-amber-400 tabular-nums">
                                  {summary.lateCount} Hari
                                </span>
                                <span className="text-[10px] text-amber-300/80 block font-mono tabular-nums">
                                  +{summary.totalLateMinutes} Menit
                                </span>
                              </div>
                            ) : (
                              <span className="text-zinc-500 font-mono font-bold">0 Hari</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <span className={`px-2.5 py-1 rounded text-[10px] font-black border ${
                              summary.disciplineGrade === 'Sangat Baik'
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                                : summary.disciplineGrade === 'Baik'
                                ? 'bg-zinc-800 text-zinc-200 border-zinc-700'
                                : summary.disciplineGrade === 'Cukup'
                                ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                                : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                            }`}>
                              {summary.disciplineGrade}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setSelectedStudentPeriodicDetail(summary)}
                              className="px-2.5 py-1.5 bg-[#121214] hover:bg-zinc-800 text-zinc-200 hover:text-white rounded-lg text-xs font-semibold transition-all border border-zinc-700 flex items-center justify-center gap-1 mx-auto cursor-pointer"
                              title="Lihat Log Riwayat Harian Siswa Ini"
                            >
                              <Eye className="w-3.5 h-3.5 text-zinc-400" />
                              <span>Detail</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>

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
            <div className="table-container-sharp overflow-x-auto">
              <table className="w-full text-left text-xs text-zinc-300">
                <thead className="bg-zinc-900 text-zinc-400 uppercase font-semibold border-b border-zinc-800">
                  <tr>
                    <th className="py-3.5 px-4 text-center">No</th>
                    <th className="py-3.5 px-4">Tanggal (DD-MM-YYYY)</th>
                    <th className="py-3.5 px-4">NISN</th>
                    <th className="py-3.5 px-4">Nama Siswa</th>
                    <th className="py-3.5 px-4">Kelas</th>
                    <th className="py-3.5 px-4">Tap Masuk</th>
                    <th className="py-3.5 px-4">Tap Pulang</th>
                    <th className="py-3.5 px-4">Status Kehadiran</th>
                    <th className="py-3.5 px-4">Keterangan</th>
                    <th className="py-3.5 px-4 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800 bg-zinc-900/30">
                  {filteredAndSortedReports.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-12 text-center text-zinc-500">
                        Tidak ada data absensi untuk periode atau filter yang dipilih.
                      </td>
                    </tr>
                  ) : (
                    paginatedReports.map((rec, idx) => {
                      const rowIdx = (reportCurrentPage - 1) * reportPageSize + idx + 1;
                      return (
                        <tr key={rec.id} className={`hover:bg-zinc-800/50 transition-colors ${rec.isOrphan ? 'bg-amber-950/10' : ''}`}>
                          <td className="py-3.5 px-4 text-center text-zinc-500 font-mono tabular-nums">{rowIdx}</td>
                          <td className="py-3.5 px-4 font-mono whitespace-nowrap text-zinc-300 tabular-nums">{formatToDDMMYYYY(rec.dateFormatted)}</td>
                          <td className="py-3.5 px-4 font-mono font-bold text-amber-200">{rec.nisn || '-'}</td>
                          <td className="py-3.5 px-4 font-bold whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span className={rec.studentName ? 'text-white' : 'text-slate-400 italic'}>
                                {rec.studentName || '(Data Siswa Kosong / Terhapus)'}
                              </span>
                              {rec.isOrphan && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                  UID: {rec.rfidUid}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-slate-300">{rec.studentClass || '-'}</td>
                          
                          {/* Tap Masuk Column */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-bold text-emerald-400 text-xs tabular-nums">
                                  {rec.entryTime !== '-' ? `${rec.entryTime} WIB` : '-'}
                                </span>
                                {rec.entryStatus !== 'BELUM_HADIR' && (
                                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                                    rec.entryStatus === 'TEPAT_WAKTU' 
                                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                      : rec.entryStatus === 'TERLAMBAT'
                                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                      : 'bg-zinc-800 text-zinc-300 border border-zinc-700'
                                  }`}>
                                    {rec.entryStatus === 'TEPAT_WAKTU' ? 'TEPAT' : rec.entryStatus === 'TERLAMBAT' ? `+${rec.lateMinutes || 0}m` : rec.entryStatus}
                                  </span>
                                )}
                              </div>
                              {rec.entryGate && rec.entryGate !== '-' && (
                                <span className="text-[10px] text-zinc-400 block">{rec.entryGate}</span>
                              )}
                            </div>
                          </td>

                          {/* Tap Pulang Column */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5">
                                {rec.exitTime !== 'Belum Pulang' ? (
                                  <span className="font-mono font-bold text-zinc-200 text-xs tabular-nums">
                                    {rec.exitTime} WIB
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#121214] text-zinc-400 border border-zinc-700">
                                    Belum Pulang
                                  </span>
                                )}
                              </div>
                              {rec.exitGate && rec.exitGate !== '-' && (
                                <span className="text-[10px] text-zinc-400 block">{rec.exitGate}</span>
                              )}
                            </div>
                          </td>

                          {/* Status Kehadiran Column */}
                          <td className="py-3.5 px-4 font-semibold whitespace-nowrap">
                            <span className={`px-2.5 py-1 rounded text-xs font-bold inline-flex items-center gap-1.5 ${
                              rec.entryStatus === 'TEPAT_WAKTU'
                                ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/20'
                                : rec.entryStatus === 'TERLAMBAT'
                                ? 'bg-amber-500/10 text-amber-300 border border-amber-500/20'
                                : 'bg-zinc-800 text-zinc-300 border border-zinc-700'
                            }`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${
                                rec.entryStatus === 'TEPAT_WAKTU' ? 'bg-emerald-400' : rec.entryStatus === 'TERLAMBAT' ? 'bg-amber-400' : 'bg-zinc-400'
                              }`} />
                              {rec.summaryStatus}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-slate-400 text-[11px] max-w-xs truncate">{rec.notes || '-'}</td>

                          {/* Actions Column */}
                          <td className="py-3.5 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleDeletePairedRecord(rec)}
                              className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded transition-colors cursor-pointer"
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
            records={attendanceRecords}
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
          <div className="card-container-compact p-2 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 bg-[#121214] p-1 rounded-lg border border-zinc-800 text-xs font-bold w-full sm:w-auto">
              
              {/* Sub-Tab 1: Urutan Kedatangan Hari Ini */}
              <button
                type="button"
                onClick={() => setLeaderboardSubTab('today_arrival')}
                className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-3.5 py-2 rounded text-xs font-semibold transition-colors cursor-pointer ${
                  leaderboardSubTab === 'today_arrival'
                    ? 'bg-emerald-600 text-white font-bold shadow-xs'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Urutan Hari Ini (Tercepat)</span>
                {arrivalRankingToday.length > 0 && (
                  <span className="px-1.5 py-0.2 bg-emerald-500/30 text-emerald-200 text-[10px] rounded font-mono font-bold tabular-nums">
                    {arrivalRankingToday.length}
                  </span>
                )}
              </button>

              {/* Sub-Tab 2: Top Siswa Terpagi & Rajin */}
              <button
                type="button"
                onClick={() => setLeaderboardSubTab('early_rank')}
                className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-3.5 py-2 rounded text-xs font-semibold transition-colors cursor-pointer ${
                  leaderboardSubTab === 'early_rank'
                    ? 'bg-emerald-600 text-white font-bold shadow-xs'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800'
                }`}
              >
                <Trophy className="w-3.5 h-3.5 text-emerald-300" />
                <span>Top Siswa Terpagi</span>
              </button>

              {/* Sub-Tab 3: Top Siswa Sering Terlambat */}
              <button
                type="button"
                onClick={() => setLeaderboardSubTab('late_rank')}
                className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-3.5 py-2 rounded text-xs font-semibold transition-colors cursor-pointer ${
                  leaderboardSubTab === 'late_rank'
                    ? 'bg-rose-600 text-white font-bold shadow-xs'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 text-rose-300" />
                <span>Top Siswa Terlambat</span>
              </button>
            </div>
          </div>

          {/* SUB-VIEW 1: URUTAN LIVE KEDATANGAN HARI INI */}
          {leaderboardSubTab === 'today_arrival' && (
            <div className="card-container space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-black text-white flex items-center gap-2">
                    <span>Data Lengkap Urutan Kedatangan Hari Ini</span>
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1">
                    Diurutkan berdasarkan urutan waktu pertama kali tap kartu RFID saat presensi masuk hari ini ({new Date().toLocaleDateString('id-ID', { dateStyle: 'full' })}).
                  </p>
                </div>

                {/* Siswa Arrival Status Badge */}
                <div className="flex items-center gap-2 bg-[#121214] px-3 py-1.5 rounded-lg border border-zinc-800 text-xs font-semibold shrink-0">
                  <span className="w-1.5 h-1.5 rounded-2xs bg-emerald-400" />
                  <span className="text-zinc-400">Total Hadir:</span>
                  <span className="text-emerald-400 font-mono font-bold tabular-nums text-sm">{arrivalRankingToday.length} Siswa</span>
                </div>
              </div>

              <div className="table-container-sharp overflow-x-auto">
                <table className="w-full text-left text-xs text-zinc-300">
                  <thead className="bg-zinc-900 text-zinc-400 uppercase font-semibold border-b border-zinc-800">
                    <tr>
                      <th className="py-3.5 px-4 text-center">Urutan</th>
                      <th className="py-3.5 px-4">Waktu Tap</th>
                      <th className="py-3.5 px-4">NISN / NIS</th>
                      <th className="py-3.5 px-4">Nama Lengkap Siswa</th>
                      <th className="py-3.5 px-4">Kelas</th>
                      <th className="py-3.5 px-4">Titik Pintu</th>
                      <th className="py-3.5 px-4">Status Kedatangan</th>
                      <th className="py-3.5 px-4">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800 bg-zinc-900/30">
                    {arrivalRankingToday.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-slate-500">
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
                          <tr key={item.record.id} className={`hover:bg-zinc-800/60 transition-colors ${
                            item.rank === 1 ? 'bg-amber-500/10' : item.rank <= 3 ? 'bg-zinc-800/30' : ''
                          }`}>
                            <td className="py-3 px-4 text-center whitespace-nowrap">
                              <span className={`inline-flex items-center justify-center w-7 h-6 rounded-sm font-mono font-bold text-xs ${
                                item.rank === 1 ? 'bg-amber-400 text-black border border-amber-300' :
                                item.rank === 2 ? 'bg-zinc-300 text-black' :
                                item.rank === 3 ? 'bg-amber-800 text-amber-100' :
                                'bg-zinc-800 text-zinc-300 border border-zinc-700'
                              }`}>
                                #{item.rank}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-mono font-extrabold text-amber-300 text-sm whitespace-nowrap tabular-nums">
                              {item.record.timeFormatted} WIB
                            </td>
                            <td className="py-3 px-4 font-mono font-semibold text-zinc-300 whitespace-nowrap tabular-nums">
                              {nisnDisplay}
                            </td>
                            <td className="py-3 px-4 font-bold text-white whitespace-nowrap">
                              {displayName}
                            </td>
                            <td className="py-3 px-4 font-semibold text-zinc-200 whitespace-nowrap">
                              {subLabel}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-[#121214] border border-zinc-700 text-zinc-200">
                                {item.record.gateName}
                              </span>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold ${
                                item.rank === 1
                                  ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40 shadow-sm'
                                  : !item.isLate
                                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                  : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                              }`}>
                                {item.rank === 1 && '#1 TERCEPAT (SISWA)'}
                                {item.rank > 1 && !item.isLate && 'TEPAT WAKTU'}
                                {item.isLate && `TERLAMBAT (+${item.record.lateMinutes}m)`}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-400 text-[11px]">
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
        <div className="space-y-6 w-full">
          {/* Header Card */}
          <div className="card-container flex flex-col md:flex-row md:items-center justify-between gap-4 w-full">
            <div>
              <div className="flex items-center gap-2">
                <span className="p-2 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded">
                  <Palette className="w-5 h-5" />
                </span>
                <h2 className="text-xl font-bold text-white">
                  Kustomisasi Tampilan Kiosk & Running Text
                </h2>
              </div>
              <p className="text-xs text-slate-400 mt-1.5 max-w-3xl leading-relaxed">
                Atur identitas sekolah, logo instansi, warna aksen jam digital standby, tema warna banner footer, dan kalimat running text yang terhubung langsung ke layar monitor Kiosk secara waktu nyata (real-time sync).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.open('/kiosk', '_blank')}
                className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                title="Buka monitor Kiosk di tab baru untuk melihat perubahan langsung"
              >
                <Monitor className="w-4 h-4 text-emerald-400" />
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
                className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                title="Kembalikan warna jam dan banner ke preset hijau zamrud daylight"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                <span>Reset Daylight</span>
              </button>
              <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 rounded-sm text-emerald-300 text-xs font-bold shrink-0 font-mono">
                <span className="w-1.5 h-1.5 rounded-xs bg-emerald-400" />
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
              <div className="card-container space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Monitor className="w-3.5 h-3.5" />
                      <span>Simulator Tampilan Layar Kiosk (Live WYSIWYG):</span>
                    </span>
                    {/* Preview Session Switcher */}
                    <div className="flex items-center gap-1 bg-[#121214] p-0.5 rounded-lg border border-zinc-700 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setMarqueePreviewSession('entry')}
                        className={`px-2.5 py-0.5 rounded font-bold transition-all cursor-pointer ${
                          marqueePreviewSession === 'entry'
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Sesi Masuk (Pagi)
                      </button>
                      <button
                        type="button"
                        onClick={() => setMarqueePreviewSession('exit')}
                        className={`px-2.5 py-0.5 rounded font-bold transition-all cursor-pointer ${
                          marqueePreviewSession === 'exit'
                            ? 'bg-zinc-700 text-white shadow-xs'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        Sesi Pulang (Sore)
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-zinc-400">
                    <span className="px-2 py-0.5 bg-zinc-800 rounded border border-zinc-700">Tema Banner: <strong className="text-white capitalize">{themeConfig.name}</strong></span>
                    <span className="px-2 py-0.5 bg-zinc-800 rounded border border-zinc-700">Mode: <strong className="text-white">{isCentered ? (isPulsing ? 'Center Pulse' : 'Center Static') : 'Marquee Scroll'}</strong></span>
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
                        <div className={`${speedClass} gap-12 flex items-center`}>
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
          <div className="card-container space-y-6">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Sliders className="w-4 h-4 text-emerald-400" />
                <span>Pengaturan Kustomisasi Komponen Kiosk Terpadu</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Sesuaikan identitas sekolah, logo, palet tema running text, posisi animasi, kecepatan gerak, dan badge info yang terhubung langsung ke monitor.
              </p>
            </div>

            <form onSubmit={handleSaveSchedule} className="space-y-6">
              
              {/* OPSI 1: IDENTITAS SEKOLAH & LOGO KIOSK */}
              <div className="space-y-3 pb-5 border-b border-zinc-800">
                <label className="block text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>1. Identitas Sekolah & Logo Kiosk</span>
                </label>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Nama Sekolah */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Nama Instansi / Sekolah (Tampil di Navbar & Kiosk)
                    </label>
                    <input
                      type="text"
                      value={scheduleForm.schoolName}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, schoolName: e.target.value })}
                      className="w-full bg-[#121214] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500 font-bold uppercase"
                      placeholder="Contoh: SMK EKONOMIKA DEPOK"
                      required
                    />
                    <span className="text-[10px] text-slate-400 mt-0.5 block">
                      Nama utama yang terbaca oleh siswa/guru saat tap kartu di monitor.
                    </span>
                  </div>

                  {/* Sub-judul / Slogan */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Sub-Judul / Jenjang Sekolah (Keterangan di Bawah Nama)
                    </label>
                    <input
                      type="text"
                      value={scheduleForm.schoolSubtitle || ''}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, schoolSubtitle: e.target.value })}
                      className="w-full bg-[#121214] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500 font-medium"
                      placeholder="Contoh: SMART SYSTEM RFID ATTENDANCE / Sistem Presensi Terpadu"
                    />
                    <span className="text-[10px] text-slate-400 mt-0.5 block">
                      Sub-teks penjelas di bawah nama sekolah pada header monitor Kiosk.
                    </span>
                  </div>
                </div>

                {/* Logo Sekolah */}
                <div className="card-container-compact space-y-3 mt-2 bg-[#121214]/60 border border-zinc-800 rounded-lg p-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-16 h-16 rounded-xl bg-white p-1.5 border border-slate-300 shadow-xs flex items-center justify-center shrink-0 overflow-hidden relative">
                        <SchoolLogo size="xs" customUrl={scheduleForm.schoolLogo} className="w-full h-full max-w-full max-h-full" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white flex items-center gap-1.5">
                          <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Logo Identitas Kiosk</span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {scheduleForm.schoolLogo?.trim() 
                            ? 'Logo kustom aktif (tersimpan di cloud).'
                            : 'Menggunakan logo default aplikasi.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold cursor-pointer transition-all flex items-center gap-1.5 shadow-xs">
                        <UploadCloud className="w-3.5 h-3.5" />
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
                          className="px-2.5 py-1.5 bg-zinc-800 hover:bg-rose-950/60 hover:text-rose-400 text-zinc-300 border border-zinc-700 rounded-lg text-xs font-semibold transition-all cursor-pointer"
                          title="Hapus logo kustom & kembali ke logo default"
                        >
                          Reset Logo
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Optional Direct URL Input */}
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Atau Masukkan URL Logo Eksternal (Opsional):
                    </label>
                    <input
                      type="url"
                      value={scheduleForm.schoolLogo || ''}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, schoolLogo: e.target.value })}
                      placeholder="https://contoh-sekolah.sch.id/logo.png"
                      className="w-full bg-[#18181b] border border-zinc-700 rounded px-2.5 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500 font-mono text-[11px]"
                    />
                  </div>
                </div>
              </div>

              {/* OPSI 2: MODE TAMPILAN POSISI */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-200 uppercase tracking-wider">
                  2. Mode Posisi & Animasi Teks
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  
                  <button
                    type="button"
                    onClick={() => setScheduleForm({ ...scheduleForm, marqueeDisplayMode: 'center_pulse' })}
                    className={`p-3.5 rounded border text-left transition-all cursor-pointer ${
                      (scheduleForm.marqueeDisplayMode || 'marquee_scroll') === 'center_pulse'
                        ? 'bg-amber-500/15 border-amber-500 text-white shadow-xs'
                        : 'bg-[#121214] border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-xs text-amber-400">
                      <AlignCenter className="w-4 h-4" />
                      <span>Tengah Bercahaya (Pulse Glow)</span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                      Teks berada persis di <strong>tengah (Center)</strong> dengan efek nafas bercahaya lembut. Sangat pas untuk ucapan hari raya khidmat.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setScheduleForm({ ...scheduleForm, marqueeDisplayMode: 'center_static' })}
                    className={`p-3.5 rounded border text-left transition-all cursor-pointer ${
                      scheduleForm.marqueeDisplayMode === 'center_static'
                        ? 'bg-emerald-500/15 border-emerald-500 text-white shadow-xs'
                        : 'bg-[#121214] border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-xs text-emerald-300">
                      <AlignCenter className="w-4 h-4" />
                      <span>Tengah Statis (Center Clean)</span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                      Teks di posisi <strong>tengah</strong> tanpa animasi bergulir. Tampilan bersih, mantap, dan mudah dibaca dari kejauhan.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setScheduleForm({ ...scheduleForm, marqueeDisplayMode: 'marquee_scroll' })}
                    className={`p-3.5 rounded border text-left transition-all cursor-pointer ${
                      (scheduleForm.marqueeDisplayMode || 'marquee_scroll') === 'marquee_scroll'
                        ? 'bg-emerald-500/15 border-emerald-500 text-white shadow-xs'
                        : 'bg-[#121214] border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-xs text-emerald-400">
                      <AlignLeft className="w-4 h-4" />
                      <span>Marquee Meluncur (Scrolling)</span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                      Teks bergerak meluncur tanpa henti dari kanan ke kiri. Ideal untuk pengumuman panjang sekolah & tata tertib.
                    </p>
                  </button>

                </div>
              </div>

              {/* OPSI 3: PILIHAN TEMA WARNA (12 TEMA SOLID EKSKLUSIF) */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>3. Pilihan Palet Tema Warna Banner ({Object.keys(MARQUEE_THEMES_CONFIG).length} Tema Solid)</span>
                </label>
                
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
                  {(Object.keys(MARQUEE_THEMES_CONFIG) as Array<keyof typeof MARQUEE_THEMES_CONFIG>).map(themeKey => {
                    const theme = MARQUEE_THEMES_CONFIG[themeKey];
                    const isSelected = (scheduleForm.marqueeTheme || 'emerald') === themeKey;
                    return (
                      <button
                        key={themeKey}
                        type="button"
                        onClick={() => setScheduleForm({ ...scheduleForm, marqueeTheme: themeKey })}
                        className={`p-3 rounded-lg border text-left transition-all cursor-pointer relative overflow-hidden flex flex-col justify-between h-22 shadow-xs ${
                          isSelected
                            ? 'ring-2 ring-emerald-500 border-emerald-500 bg-emerald-50/40 dark:bg-[#121214]'
                            : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#121214] hover:bg-slate-50 dark:hover:bg-zinc-800/80 hover:border-slate-300 dark:hover:border-zinc-700'
                        }`}
                        title={theme.description}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-slate-900 dark:text-white leading-tight truncate">{theme.shortName || theme.name}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                        </div>
                        
                        {/* Mini Solid Color Swatch (Tanpa Gradasi) */}
                        <div className={`h-4 w-full rounded ${theme.previewGradient} flex items-center px-1.5 shadow-2xs`}>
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
                <div className="card-container-compact space-y-2">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Gauge className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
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
                        className={`p-2 rounded text-center border text-[11px] font-bold transition-all cursor-pointer shadow-xs ${
                          (scheduleForm.marqueeSpeed || 'normal') === spd.id
                            ? 'bg-emerald-600 border-emerald-500 text-white shadow-xs'
                            : 'bg-white dark:bg-zinc-800 border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-700'
                        }`}
                      >
                        <div className="text-[10px] font-bold">{spd.label}</div>
                      </button>
                    ))}
                  </div>
                  <span className="text-[10px] text-slate-500 dark:text-zinc-400 block">
                    Hanya berlaku saat mode Marquee Meluncur aktif.
                  </span>
                </div>

                {/* Ukuran Font */}
                <div className="card-container-compact space-y-2">
                  <label className="block text-xs font-bold text-zinc-200 flex items-center gap-1.5">
                    <Type className="w-3.5 h-3.5 text-emerald-400" />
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
                        className={`p-2 rounded text-center border text-[11px] font-bold transition-all cursor-pointer ${
                          (scheduleForm.marqueeFontSize || 'lg') === fnt.id
                            ? 'bg-emerald-600 border-emerald-400 text-white shadow-xs'
                            : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-zinc-700'
                        }`}
                      >
                        <div className="text-[10px] font-bold">{fnt.label}</div>
                      </button>
                    ))}
                  </div>
                  <span className="text-[10px] text-zinc-400 block">
                    Pilih ukuran huruf agar proporsional dengan panjang kalimat Anda.
                  </span>
                </div>

              </div>

              {/* OPSI 5: BADGE ICON & BADGE TEXT */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* Badge Icon / Tag */}
                <div className="card-container-compact space-y-2.5">
                  <label className="block text-xs font-bold text-zinc-200">
                    Pilih Kategori Badge
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {['PENGUMUMAN', 'INFORMASI', 'AGENDA', 'DISIPLIN', 'PERINGATAN', 'HARI BESAR'].map(tag => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setScheduleForm({ ...scheduleForm, marqueeBadgeIcon: tag })}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-all cursor-pointer ${
                          scheduleForm.marqueeBadgeIcon === tag
                            ? 'bg-emerald-600 text-white'
                            : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700'
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Badge Text */}
                <div className="card-container-compact space-y-2.5">
                  <label className="block text-xs font-bold text-zinc-200">
                    Teks Label Badge
                  </label>
                  <input
                    type="text"
                    value={scheduleForm.marqueeBadgeText || 'PENGUMUMAN'}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, marqueeBadgeText: e.target.value })}
                    className="w-full bg-[#121214] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500 font-bold uppercase"
                    placeholder="Contoh: PENGUMUMAN, HARI RAYA..."
                  />
                  <div className="flex flex-wrap gap-1">
                    {['PENGUMUMAN', 'INFO TERKINI', 'HARI RAYA', 'HUT RI', 'UJIAN', 'DISIPLIN 5S'].map(quickBadge => (
                      <button
                        key={quickBadge}
                        type="button"
                        onClick={() => setScheduleForm({ ...scheduleForm, marqueeBadgeText: quickBadge })}
                        className="px-2 py-0.5 bg-zinc-800 hover:bg-zinc-700 rounded text-[10px] text-zinc-300 font-bold cursor-pointer"
                      >
                        {quickBadge}
                      </button>
                    ))}
                  </div>
                </div>

              </div>

              {/* OPSI 6: EDIT ISI TEKS BERJALAN SESI MASUK & SESI PULANG */}
              <div className="space-y-4 pt-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                  <div>
                    <label className="block text-xs font-bold text-zinc-200 uppercase tracking-wider">
                      6. Isi Kalimat Running Text (Sesi Masuk & Sesi Pulang)
                    </label>
                    <p className="text-[11px] text-zinc-400">
                      Tentukan pesan yang tampil di layar saat jam kedatangan pagi vs saat jam kepulangan siang/sore.
                    </p>
                  </div>

                  {/* Switcher Edit Tab */}
                  <div className="flex items-center gap-1 bg-[#121214] p-1 rounded border border-zinc-800">
                    <button
                      type="button"
                      onClick={() => setMarqueeActiveEditTab('entry')}
                      className={`px-3 py-1 rounded text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        marqueeActiveEditTab === 'entry'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <span>Sesi Masuk</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMarqueeActiveEditTab('exit')}
                      className={`px-3 py-1 rounded text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        marqueeActiveEditTab === 'exit'
                          ? 'bg-zinc-700 text-white shadow-xs'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <span>Sesi Pulang</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMarqueeActiveEditTab('all')}
                      className={`px-3 py-1 rounded text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        marqueeActiveEditTab === 'all'
                          ? 'bg-zinc-700 text-white shadow-xs'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <span>Umum / Cadangan</span>
                    </button>
                  </div>
                </div>

                {/* 1. Teks Sesi Masuk */}
                {(marqueeActiveEditTab === 'entry' || marqueeActiveEditTab === 'all') && (
                  <div className="card-container border-emerald-500/30 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                        <span>Teks Berjalan Sesi Masuk (Pagi)</span>
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setScheduleForm({ ...scheduleForm, announcementTextEntry: (scheduleForm.announcementTextEntry || scheduleForm.announcementText || '').toUpperCase() })}
                          className="px-2 py-0.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded text-[10px] text-emerald-300 font-bold cursor-pointer"
                        >
                          HURUF BESAR
                        </button>
                        <button
                          type="button"
                          onClick={() => setScheduleForm({ ...scheduleForm, announcementTextEntry: `${scheduleForm.announcementTextEntry || scheduleForm.announcementText || ''} • ` })}
                          className="px-2 py-0.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded text-[10px] text-amber-300 font-bold cursor-pointer"
                        >
                          + Titik (•)
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={3}
                      value={scheduleForm.announcementTextEntry ?? scheduleForm.announcementText}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, announcementTextEntry: e.target.value })}
                      className="w-full bg-[#121214] border border-emerald-500/40 rounded p-3 text-xs text-white focus:outline-none focus:border-emerald-400 font-sans shadow-inner"
                      placeholder="Tuliskan ucapan selamat pagi dan instruksi tap kartu saat siswa/guru datang..."
                      required
                    />
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Panjang Teks Masuk: <strong className="font-mono tabular-nums">{(scheduleForm.announcementTextEntry ?? scheduleForm.announcementText)?.length || 0}</strong> karakter</span>
                      <span className="text-emerald-400 font-semibold font-mono tabular-nums">Tampil pada jam {scheduleForm.entryStartTime} - {scheduleForm.exitStartTime} WIB</span>
                    </div>
                  </div>
                )}

                {/* 2. Teks Sesi Pulang */}
                {(marqueeActiveEditTab === 'exit' || marqueeActiveEditTab === 'all') && (
                  <div className="card-container border-zinc-700/80 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-zinc-200 flex items-center gap-1.5">
                        <span>Teks Berjalan Sesi Pulang (Siang / Sore)</span>
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setScheduleForm({ ...scheduleForm, announcementTextExit: (scheduleForm.announcementTextExit || scheduleForm.announcementText || '').toUpperCase() })}
                          className="px-2 py-0.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded text-[10px] text-zinc-300 font-bold cursor-pointer"
                        >
                          HURUF BESAR
                        </button>
                        <button
                          type="button"
                          onClick={() => setScheduleForm({ ...scheduleForm, announcementTextExit: `${scheduleForm.announcementTextExit || scheduleForm.announcementText || ''} • ` })}
                          className="px-2 py-0.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded text-[10px] text-amber-300 font-bold cursor-pointer"
                        >
                          + Titik (•)
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={3}
                      value={scheduleForm.announcementTextExit ?? scheduleForm.announcementText}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, announcementTextExit: e.target.value })}
                      className="w-full bg-[#121214] border border-zinc-700 rounded p-3 text-xs text-white focus:outline-none focus:border-zinc-500 font-sans shadow-inner"
                      placeholder="Tuliskan ucapan selamat jalan / hati-hati di perjalanan saat kepulangan..."
                      required
                    />
                    <div className="flex items-center justify-between text-[11px] text-zinc-400">
                      <span>Panjang Teks Pulang: <strong className="font-mono tabular-nums">{(scheduleForm.announcementTextExit ?? scheduleForm.announcementText)?.length || 0}</strong> karakter</span>
                      <span className="text-zinc-300 font-semibold font-mono tabular-nums">Tampil pada jam {scheduleForm.exitStartTime} - {scheduleForm.exitEndTime || '17:00'} WIB</span>
                    </div>
                  </div>
                )}

                {/* 3. Teks Cadangan / Fallback Umum */}
                {marqueeActiveEditTab === 'all' && (
                  <div className="card-container space-y-2">
                    <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                      <span>Teks Pengumuman Cadangan (Fallback General)</span>
                    </label>
                    <textarea
                      rows={2}
                      value={scheduleForm.announcementText}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, announcementText: e.target.value })}
                      className="w-full bg-[#121214] border border-zinc-700 rounded-lg p-3 text-xs text-white focus:outline-none focus:border-zinc-500 font-sans shadow-inner placeholder-zinc-500"
                      placeholder="Teks umum default jika teks sesi masuk atau pulang kosong..."
                    />
                  </div>
                )}
              </div>

              {/* SAVE BUTTON & ACTION BAR */}
              <div className="pt-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <button
                  type="submit"
                  className="btn-primary-sharp px-8 py-3.5 text-xs sm:text-sm flex items-center justify-center gap-2.5 shadow-md"
                >
                  <Save className="w-4 h-4" />
                  <span>Simpan & Siarkan Waktu Nyata Ke Semua Layar Monitor</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.open('/kiosk', '_blank')}
                  className="px-5 py-3.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs"
                >
                  <Monitor className="w-4 h-4 text-emerald-400" />
                  <span>Buka Monitor Kiosk</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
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
        <div className="space-y-6 w-full">
          {/* Header Card */}
          <div className="card-container flex flex-col md:flex-row md:items-center justify-between gap-4 w-full">
            <div>
              <div className="flex items-center gap-2">
                <span className="p-2 bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded">
                  <Radio className="w-5 h-5" />
                </span>
                <h2 className="text-xl font-bold text-white">
                  Simulator & Debugging RFID Kiosk
                </h2>
              </div>
              <p className="text-xs text-slate-400 mt-1.5 max-w-3xl leading-relaxed">
                Uji coba tap kartu secara virtual, buka/tutup kunci gerbang manual override untuk testing, dan tinjau modal visual kartu yang tampil sebelum digunakan di Kiosk fisik.
              </p>
            </div>
            <div>
              {scheduleForm.manualGateOverride ? (
                <div className="flex items-center gap-2 bg-amber-500/15 border border-amber-500/40 px-3 py-1.5 rounded-sm text-amber-300 text-xs font-bold font-mono">
                  <span className="w-1.5 h-1.5 rounded-xs bg-amber-400" />
                  <span>OVERRIDE AKTIF: BEBAS TAP 24/7</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 rounded-sm text-emerald-300 text-xs font-bold font-mono">
                  <span className="w-1.5 h-1.5 rounded-xs bg-emerald-400" />
                  <span>STATUS NORMAL: SESUAI JADWAL</span>
                </div>
              )}
            </div>
          </div>

          {/* 1. KONTROL MANUAL OVERRIDE GERBANG */}
          <div className="card-container border-amber-500/30 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Unlock className="w-4 h-4 text-amber-400" />
                  <span>Buka Kunci Sesi Gerbang (Manual Override Uji Coba)</span>
                </h3>
                <p className="text-xs text-zinc-400 max-w-2xl leading-relaxed">
                  Di luar jam operasional (lewat batas jam tap pulang), monitor Kiosk beralih ke layar Standby jam digital & pengumuman sekolah tanpa tombol tap kartu. Aktifkan opsi ini untuk mengabaikan batasan jam agar kartu RFID fisik atau simulator dapat diuji coba kapan saja.
                </p>
              </div>
              <button
                type="button"
                onClick={handleToggleManualGateOverride}
                className={`px-4 py-2.5 rounded text-xs font-bold transition-all cursor-pointer flex items-center gap-2 shrink-0 shadow-lg ${
                  scheduleForm.manualGateOverride
                    ? 'bg-amber-600 hover:bg-amber-500 text-white border border-amber-400'
                    : 'bg-zinc-800 hover:bg-emerald-600 text-zinc-200 hover:text-white border border-zinc-700 hover:border-emerald-500'
                }`}
              >
                {scheduleForm.manualGateOverride ? (
                  <>
                    <Lock className="w-4 h-4 text-white" />
                    <span>Kunci Kembali (Ikuti Jadwal Normal)</span>
                  </>
                ) : (
                  <>
                    <Unlock className="w-4 h-4 text-emerald-400" />
                    <span>Buka Kunci Sesi Gerbang Sekarang</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 2. FORM SIMULATOR TAP KARTU */}
          <div className="card-container space-y-6">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-emerald-400" />
                <span>Panel Eksekusi Uji Coba Tap Kartu</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Pilih siswa dari database atau masukkan nomor UID kartu untuk menguji validasi kehadiran, perhitungan keterlambatan, dan melihat pop-up hasil yang muncul di Kiosk.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Target Siswa */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-zinc-200">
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
                  className="w-full bg-[#121214] border border-zinc-700 rounded p-2.5 text-xs text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="">-- Atau Input Manual UID Di Bawah --</option>
                  {students.map(std => (
                    <option key={std.id} value={std.id}>
                      {std.name} ({std.class}) - UID: {std.rfidUid || 'Belum Terdaftar'}
                    </option>
                  ))}
                </select>
                <span className="text-[10px] text-zinc-400 block">
                  Memilih siswa akan otomatis menyalin nomor UID RFID miliknya.
                </span>
              </div>

              {/* Manual UID Input */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-zinc-200">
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
                    className="w-full bg-[#121214] border border-zinc-700 rounded p-2.5 text-xs text-white font-mono placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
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
                    className="px-2 py-0.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded text-[10px] text-emerald-300 font-bold cursor-pointer"
                  >
                    Sampel Siswa Terdaftar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSimulatorSelectedStudentId('');
                      setSimulatorManualUid('9999999999');
                    }}
                    className="px-2 py-0.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded text-[10px] text-rose-300 font-bold cursor-pointer"
                  >
                    Sampel Kartu Baru (Non-Reg)
                  </button>
                </div>
              </div>

              {/* Lokasi Gerbang */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-zinc-200">
                  Lokasi Gerbang Kiosk:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSimulatorGate('pintu_depan')}
                    className={`p-2.5 rounded text-center border text-xs font-bold transition-all cursor-pointer ${
                      simulatorGate === 'pintu_depan'
                        ? 'bg-emerald-600 border-emerald-400 text-white shadow-xs'
                        : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-zinc-700'
                    }`}
                  >
                    Pintu Depan
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimulatorGate('pintu_belakang')}
                    className={`p-2.5 rounded text-center border text-xs font-bold transition-all cursor-pointer ${
                      simulatorGate === 'pintu_belakang'
                        ? 'bg-emerald-600 border-emerald-400 text-white shadow-xs'
                        : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-zinc-700'
                    }`}
                  >
                    Pintu Belakang
                  </button>
                </div>
                <span className="text-[10px] text-zinc-400 block">
                  Simulasikan perangkat scanner RFID yang menerima sinyal kartu.
                </span>
              </div>
            </div>

            <div className="pt-2 flex justify-start">
              <button
                type="button"
                onClick={handleExecuteSimulatedTap}
                className="btn-primary-sharp px-6 py-3 text-xs sm:text-sm flex items-center gap-2 cursor-pointer shadow-lg"
              >
                <Radio className="w-4 h-4 text-emerald-200 animate-pulse" />
                <span>Eksekusi Tap Kartu & Tinjau Modal Hasil</span>
              </button>
            </div>
          </div>

          {/* 3. LOG HASIL SIMULASI SESI INI */}
          <div className="card-container space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-zinc-400" />
                  <span>Log Riwayat Uji Coba Tap ({simulatorLogs.length} Catatan)</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Daftar eksekusi pengujian tap kartu RFID yang telah dicoba pada sesi admin saat ini.
                </p>
              </div>
              {simulatorLogs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSimulatorLogs([])}
                  className="px-3 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 rounded text-xs font-bold cursor-pointer"
                >
                  Bersihkan Log
                </button>
              )}
            </div>

            <div className="table-container-sharp overflow-x-auto">
              <table className="w-full text-left text-xs text-zinc-300">
                <thead className="bg-zinc-900 text-zinc-400 uppercase font-semibold border-b border-zinc-800">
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
                <tbody className="divide-y divide-zinc-800 bg-zinc-900/30 font-medium">
                  {simulatorLogs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-zinc-500">
                        Belum ada pengujian tap kartu. Pilih siswa atau masukkan nomor UID di atas lalu klik &ldquo;Eksekusi Tap Kartu&rdquo;.
                      </td>
                    </tr>
                  ) : (
                    simulatorLogs.map(log => (
                      <tr key={log.id} className="hover:bg-zinc-800/50">
                        <td className="py-2.5 px-3 font-mono font-bold text-zinc-200 whitespace-nowrap">
                          {log.timestamp} WIB
                        </td>
                        <td className="py-2.5 px-3 font-mono text-emerald-400 whitespace-nowrap">
                          {log.uid}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-white whitespace-nowrap">
                          {log.name}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-zinc-800 border border-zinc-700 text-zinc-300">
                            {log.role}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap text-zinc-300">
                          {log.gate}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className={`badge-sharp font-bold ${
                            log.success
                              ? log.status === 'TERLAMBAT'
                                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                              : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                          }`}>
                            {log.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-400 text-[11px] max-w-xs truncate">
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
        <div className="space-y-6">
          {/* Cloud Database Status Card */}
          <div className="card-container border-emerald-500/40 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded">
                  <Database className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-black text-slate-900 dark:text-white">Database Cloud Real-Time (Firestore)</h3>
                    <span className="px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/40 text-[10px] font-mono font-bold rounded-sm flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-2xs bg-emerald-500" />
                      AKTIF & TERHUBUNG
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Data tidak lagi hanya tersimpan di browser lokal. Seluruh perangkat dapat membaca dan menulis data secara bersamaan.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsOfflineModalOpen(true)}
                  className={`px-3.5 py-2 rounded text-xs font-bold border flex items-center gap-2 cursor-pointer transition-colors shadow-xs ${
                    offlinePendingCount > 0
                      ? 'bg-amber-50 dark:bg-amber-500/20 hover:bg-amber-100 dark:hover:bg-amber-500/30 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-500/40 ring-1 ring-amber-400/50'
                      : 'bg-white dark:bg-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-200 border-slate-200 dark:border-zinc-700'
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
                  className="px-3.5 py-2 bg-white dark:bg-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-200 rounded text-xs font-bold border border-slate-200 dark:border-zinc-700 flex items-center gap-2 cursor-pointer transition-colors shadow-xs"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-slate-700 dark:text-zinc-200" />
                  <span>Sinkronisasi Ulang</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
              <div className="card-container-compact p-3">
                <span className="text-zinc-400 block text-[10px] uppercase font-bold">Akses Multi-Perangkat</span>
                <strong className="text-emerald-300 font-bold block mt-0.5">Laptop, Tablet, HP & Kiosk</strong>
                <p className="text-[10px] text-zinc-500 mt-1">Data sinkron waktu nyata saat kartu dipindai</p>
              </div>
              <div className="card-container-compact p-3">
                <span className="text-zinc-400 block text-[10px] uppercase font-bold">Penyimpanan Terpusat</span>
                <strong className="text-emerald-400 font-bold block mt-0.5 font-mono tabular-nums">{students.length} Siswa • {classes.length} Kelas</strong>
                <p className="text-[10px] text-zinc-500 mt-1">Tersimpan aman di Google Cloud Firestore</p>
              </div>
              <div className="card-container-compact p-3">
                <span className="text-zinc-400 block text-[10px] uppercase font-bold">Offline Resilience</span>
                <strong className="text-zinc-200 font-bold block mt-0.5">Cache Lokal Otomatis</strong>
                <p className="text-[10px] text-slate-500 mt-1">Kiosk tetap bisa tap jika koneksi internet terputus</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            
            {/* Download Backup Section */}
            <div className="card-container space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded">
                    <Download className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-extrabold text-white">Cadangkan Database (Backup JSON)</h4>
                    <p className="text-[11px] text-slate-400">Unduh seluruh snapshot database ke komputer/laptop</p>
                  </div>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">
                  Fitur ini akan menghasilkan berkas cadangan terenkripsi berformat <code className="text-emerald-300 font-mono">.json</code> yang berisi seluruh data siswa, NISN, UID kartu RFID, daftar kelas, jadwal sekolah, dan seluruh riwayat absensi.
                </p>

                <div className="card-container-compact p-3 space-y-1.5 text-xs">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Ringkasan Data yang Akan Dicadangkan:</span>
                  <div className="grid grid-cols-3 gap-2 font-mono pt-1">
                    <div className="card-container-compact p-2 text-center">
                      <span className="text-[10px] text-slate-400 block">Siswa</span>
                      <strong className="text-sm text-emerald-400 font-mono tabular-nums">{students.length}</strong>
                    </div>
                    <div className="card-container-compact p-2 text-center">
                      <span className="text-[10px] text-slate-400 block">Kelas</span>
                      <strong className="text-sm text-emerald-400 font-mono tabular-nums">{classes.length}</strong>
                    </div>
                    <div className="card-container-compact p-2 text-center">
                      <span className="text-[10px] text-slate-400 block">Log Absen</span>
                      <strong className="text-sm text-amber-400 font-mono tabular-nums">{attendanceRecords.length}</strong>
                    </div>
                  </div>
                </div>
              </div>

              <button
                onClick={() => {
                  AttendanceStorage.downloadBackupFile();
                  showToast('Berkas cadangan database berhasil diunduh!');
                }}
                className="btn-primary-sharp w-full py-3 text-xs flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Unduh File Cadangan Database (.JSON)</span>
              </button>
            </div>

            {/* Restore Database Section */}
            <div className="card-container space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded">
                    <UploadCloud className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-extrabold text-white">Pulihkan Database (Restore JSON)</h4>
                    <p className="text-[11px] text-slate-400">Unggah berkas cadangan untuk memulihkan seluruh data</p>
                  </div>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">
                  Pilih file cadangan <code className="text-amber-300 font-mono">.json</code> yang sebelumnya pernah Anda unduh. Sistem akan memvalidasi struktur data dan memperbarui database Cloud serta perangkat lokal.
                </p>

                {/* Upload File Input */}
                <div className="card-container-compact p-4 border-2 border-dashed border-slate-700 hover:border-emerald-500/60 text-center space-y-2 transition-colors">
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
                    <span className="text-xs font-bold text-white">Pilih File Cadangan (.JSON)</span>
                    <span className="text-[10px] text-slate-400 mt-0.5">atau seret file ke area ini</span>
                  </label>
                </div>

                {/* Preview Box if file selected */}
                {restorePreview && (
                  <div className="card-container-compact border-emerald-500/40 p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between text-emerald-300">
                      <span className="font-bold uppercase text-[10px]">Ringkasan File Cadangan:</span>
                      <button
                        onClick={() => setRestorePreview(null)}
                        className="text-[10px] text-slate-400 hover:text-white cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                    <div className="text-[11px] text-slate-300 space-y-1">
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
                  className="w-full py-3 bg-amber-600 hover:bg-amber-500 text-white font-extrabold text-xs rounded shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${isRestoring ? 'animate-spin' : ''}`} />
                  <span>{isRestoring ? 'Memulihkan Data ke Cloud...' : 'Konfirmasi & Pulihkan Database'}</span>
                </button>
              ) : (
                <button
                  disabled
                  className="w-full py-3 bg-zinc-800 text-zinc-500 font-extrabold text-xs rounded flex items-center justify-center gap-2 cursor-not-allowed"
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
            records={attendanceRecords}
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
            records={attendanceRecords}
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
      {/* STUDENT ADD/EDIT MODAL (NISN RESTORED, NIS & PARENT PHONE REMOVED) */}
      {/* ========================================================================= */}
      {isStudentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="modal-dialog-container max-w-lg w-full space-y-4">
            <h3 className="text-base font-bold text-white tracking-tight">
              {editingStudent ? 'Edit Biodata & Kartu Siswa' : 'Tambah Siswa Baru'}
            </h3>
            <form onSubmit={handleSaveStudent} className="space-y-4">
              
              <div>
                <label className="block text-xs font-bold text-zinc-300 mb-1">Nama Lengkap Siswa *</label>
                <input
                  type="text"
                  value={studentForm.name}
                  onChange={(e) => setStudentForm({ ...studentForm, name: e.target.value })}
                  className="w-full bg-[#121214] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500"
                  placeholder="e.g. Ahmad Rizky Pratama"
                  required
                />
                {studentValidation.fieldErrors.name && (
                  <p className="text-amber-400 text-[11px] font-medium mt-1.5 flex items-start gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{studentValidation.fieldErrors.name}</span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-zinc-300 mb-1">NIS (Nomor Induk)</label>
                  <input
                    type="text"
                    value={studentForm.nis}
                    onChange={(e) => setStudentForm({ ...studentForm, nis: normalizeCode(e.target.value) })}
                    className={`w-full bg-[#121214] border rounded-lg px-3 py-2 text-xs font-mono font-bold text-white placeholder-zinc-500 focus:outline-none ${
                      studentValidation.fieldErrors.nis 
                        ? 'border-rose-500 text-rose-300 focus:border-rose-500' 
                        : 'border-zinc-700 focus:border-zinc-500'
                    }`}
                    placeholder="e.g. 26270115"
                  />
                  {studentValidation.fieldErrors.nis && (
                    <p className="text-rose-400 text-[11px] font-medium mt-1 flex items-start gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{studentValidation.fieldErrors.nis}</span>
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-300 mb-1">NISN (Nasional)</label>
                  <input
                    type="text"
                    value={studentForm.nisn}
                    onChange={(e) => setStudentForm({ ...studentForm, nisn: normalizeCode(e.target.value) })}
                    className={`w-full bg-[#121214] border rounded-lg px-3 py-2 text-xs font-mono font-bold text-white placeholder-zinc-500 focus:outline-none ${
                      studentValidation.fieldErrors.nisn 
                        ? 'border-rose-500 text-rose-300 focus:border-rose-500' 
                        : 'border-zinc-700 focus:border-zinc-500'
                    }`}
                    placeholder="e.g. 0068492011"
                  />
                  {studentValidation.fieldErrors.nisn && (
                    <p className="text-rose-400 text-[11px] font-medium mt-1 flex items-start gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{studentValidation.fieldErrors.nisn}</span>
                    </p>
                  )}
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-zinc-300">Kelas *</label>
                    <button
                      type="button"
                      onClick={() => {
                        setAddClassMode('single');
                        setIsAddClassModalOpen(true);
                      }}
                      className="text-[10px] text-emerald-400 hover:text-emerald-300 font-bold cursor-pointer"
                    >
                      + Tambah Kelas
                    </button>
                  </div>
                  <select
                    value={studentForm.class}
                    onChange={(e) => setStudentForm({ ...studentForm, class: e.target.value })}
                    className="w-full bg-[#121214] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-zinc-500 font-medium cursor-pointer"
                    required
                  >
                    {uniqueClasses.map((cls) => (
                      <option key={cls} value={cls} className="bg-[#18181b]">
                        {cls}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-zinc-300 mb-1">Jenis Kelamin</label>
                  <select
                    value={studentForm.gender}
                    onChange={(e) => setStudentForm({ ...studentForm, gender: e.target.value as 'L' | 'P' })}
                    className="w-full bg-[#121214] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-zinc-500 cursor-pointer"
                  >
                    <option value="L" className="bg-[#18181b]">Laki-laki (L)</option>
                    <option value="P" className="bg-[#18181b]">Perempuan (P)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-emerald-400 mb-1">RFID Tag UID *</label>
                  <input
                    type="text"
                    value={studentForm.rfidUid}
                    onChange={(e) => setStudentForm({ ...studentForm, rfidUid: normalizeCode(e.target.value) })}
                    className={`w-full bg-[#121214] border rounded-lg px-3 py-2 text-xs font-mono font-bold focus:outline-none ${
                      studentValidation.fieldErrors.rfidUid 
                        ? 'border-rose-500 text-rose-300 focus:border-rose-500' 
                        : 'border-zinc-700 text-emerald-300 focus:border-zinc-500'
                    }`}
                    placeholder="e.g. 0008451293 atau A34F221C"
                    required
                  />
                  {studentValidation.fieldErrors.rfidUid && (
                    <p className="text-rose-400 text-[11px] font-medium mt-1 flex items-start gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{studentValidation.fieldErrors.rfidUid}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* FOTO PROFIL SECTION WITH FILE UPLOAD & PREVIEW */}
              <div className="card-container-compact space-y-3">
                <label className="block text-xs font-bold text-slate-300">Foto Profil Siswa (Pasfoto 3x4)</label>
                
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
                      <label className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold rounded border border-zinc-700 cursor-pointer transition-all">
                        <UploadCloud className="w-3.5 h-3.5 text-emerald-400" />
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
                        className="w-full bg-[#121214] border border-zinc-700 rounded px-3 py-1.5 text-[11px] text-white focus:outline-none focus:border-emerald-500 placeholder-zinc-500"
                        placeholder="Atau tempel URL foto lokal/CDN (https://...)"
                      />
                    </div>
                  </div>
                </div>

                {/* Quick Avatar Presets */}
                <div className="flex items-center gap-2 pt-1 border-t border-zinc-800 text-[11px] text-zinc-400">
                  <span>Format Pasfoto:</span>
                  <span className="font-mono text-zinc-300">Rasio 3:4 Resmi</span>
                  <span className="text-zinc-600">/</span>
                  <button
                    type="button"
                    onClick={() => setStudentForm({ ...studentForm, avatarUrl: '' })}
                    className="px-2 py-0.5 rounded bg-[#121214] hover:bg-zinc-800 text-zinc-300 border border-zinc-700 text-[10px] cursor-pointer"
                  >
                    Gunakan Monogram Inisial
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsStudentModalOpen(false)}
                  className="btn-secondary-sharp"
                >
                  Batal
                </button>
                
                <button
                  type="submit"
                  disabled={studentValidation.blocked}
                  className={`btn-primary-sharp ${
                    studentValidation.blocked 
                      ? 'opacity-50 cursor-not-allowed bg-zinc-800 text-zinc-500 border border-zinc-700 hover:bg-zinc-800' 
                      : ''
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
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="modal-dialog-container max-w-md w-full p-6 space-y-4 bg-[#18181b] border border-amber-500/40 rounded-lg shadow-2xl text-left">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center shrink-0 text-amber-400">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-white">Konfirmasi Duplikasi Nama Siswa</h3>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  {studentNameWarningConfirm.message}
                </p>
              </div>
            </div>

            <div className="p-3 bg-amber-500/5 border border-amber-500/20 rounded-md text-[11px] text-amber-300/90 leading-normal">
              Sistem mendeteksi siswa lain memiliki nama yang sama dengan nomor NIS/NISN yang berbeda. Apakah Anda yakin ingin tetap menyimpan siswa ini?
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStudentNameWarningConfirm(null)}
                className="px-3.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 rounded text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  studentNameWarningConfirm.action();
                }}
                className="px-4 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded text-xs font-bold shadow-xs cursor-pointer"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="modal-dialog-container max-w-lg w-full space-y-4 bg-[#18181b] border border-zinc-800 rounded-lg">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-zinc-800 text-emerald-400 rounded border border-zinc-700">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white">Tambah Data Kelas Baru</h3>
                  <p className="text-[11px] text-zinc-400">Pilih metode input satuan atau sekaligus banyak (massal)</p>
                </div>
              </div>
              <button
                onClick={() => setIsAddClassModalOpen(false)}
                className="p-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white rounded border border-zinc-700 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-2 bg-[#121214] p-1.5 rounded border border-zinc-800">
              <button
                type="button"
                onClick={() => setAddClassMode('single')}
                className={`py-2 px-3 rounded text-xs font-bold transition-all cursor-pointer ${
                  addClassMode === 'single'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                + Tambah 1 Kelas
              </button>
              <button
                type="button"
                onClick={() => setAddClassMode('batch')}
                className={`py-2 px-3 rounded text-xs font-bold transition-all cursor-pointer ${
                  addClassMode === 'batch'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                + Tambah Banyak (Massal)
              </button>
            </div>

            {addClassMode === 'single' ? (
              <form onSubmit={handleAddSingleClass} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    Nama Kelas *
                  </label>
                  <input
                    type="text"
                    value={singleClassName}
                    onChange={(e) => setSingleClassName(e.target.value)}
                    className="w-full bg-[#121214] border border-zinc-700 rounded px-3 py-2.5 text-xs text-white focus:outline-none focus:border-emerald-500 font-bold input-control-sharp"
                    placeholder="Contoh: X RPL 1, XI MIPA 2, XII OTKP 3"
                    autoFocus
                    required
                  />
                  <p className="text-[11px] text-zinc-400 mt-1">
                    Format disarankan: [Tingkat] [Jurusan] [Nomor], contoh: <span className="text-emerald-400 font-mono">X RPL 1</span>
                  </p>
                </div>

                {/* Quick chip suggestions */}
                <div className="space-y-1.5 pt-1 border-t border-zinc-800">
                  <span className="text-[11px] text-zinc-400">Contoh format cepat:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {['X RPL 1', 'XI TKJ 1', 'XII OTKP 1', 'X MIPA 1', 'XI IPS 2'].map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setSingleClassName(chip)}
                        className="px-2.5 py-1 bg-[#121214] hover:bg-zinc-800 text-zinc-300 border border-zinc-700 rounded text-[11px] font-mono cursor-pointer transition-colors"
                      >
                        + {chip}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsAddClassModalOpen(false)}
                    className="btn-secondary-sharp text-xs cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="btn-primary-sharp text-xs shadow-sm cursor-pointer"
                  >
                    Simpan Kelas
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleAddBatchClasses} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    Daftar Nama Kelas (Pisahkan dengan Baris Baru atau Koma) *
                  </label>
                  <textarea
                    rows={6}
                    value={batchClassInput}
                    onChange={(e) => setBatchClassInput(e.target.value)}
                    className="w-full bg-[#121214] border border-zinc-700 rounded p-3 text-xs font-mono text-white focus:outline-none focus:border-emerald-500 leading-relaxed"
                    placeholder={`X RPL 1\nX RPL 2\nXI TKJ 1\nXI TKJ 2\nXII AKL 1\nXII AKL 2`}
                    autoFocus
                    required
                  />
                  <p className="text-[11px] text-zinc-400 mt-1">
                    Anda dapat menyalin daftar nama kelas langsung dari Excel, Google Sheets, atau notepad.
                  </p>
                </div>

                {/* Preset Fast Buttons */}
                <div className="flex items-center gap-2 pt-1 border-t border-zinc-800">
                  <span className="text-[11px] text-zinc-400">Template Cepat:</span>
                  <button
                    type="button"
                    onClick={() => setBatchClassInput(`X RPL 1\nX RPL 2\nX TKJ 1\nX TKJ 2\nXI RPL 1\nXI RPL 2\nXI TKJ 1\nXI TKJ 2\nXII RPL 1\nXII RPL 2\nXII TKJ 1\nXII TKJ 2`)}
                    className="px-2.5 py-1 bg-[#121214] hover:bg-zinc-800 text-emerald-400 border border-emerald-500/30 rounded text-[10px] font-bold cursor-pointer"
                  >
                    Template SMK (RPL/TKJ)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBatchClassInput(`X MIPA 1\nX MIPA 2\nX IPS 1\nX IPS 2\nXI MIPA 1\nXI MIPA 2\nXI IPS 1\nXI IPS 2\nXII MIPA 1\nXII MIPA 2\nXII IPS 1\nXII IPS 2`)}
                    className="px-2.5 py-1 bg-[#121214] hover:bg-zinc-800 text-emerald-400 border border-emerald-500/30 rounded text-[10px] font-bold cursor-pointer"
                  >
                    Template SMA (MIPA/IPS)
                  </button>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsAddClassModalOpen(false)}
                    className="btn-secondary-sharp text-xs cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="btn-primary-sharp text-xs shadow-sm cursor-pointer"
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
      {isBulkDeleteClassModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="modal-dialog-container border-rose-500/40 max-w-lg w-full space-y-4 bg-[#18181b] border border-zinc-800 rounded-lg">
            <div className="flex items-center gap-3 text-rose-400">
              <div className="p-3 bg-rose-500/20 border border-rose-500/30 rounded">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-black text-white">Konfirmasi Hapus Massal Kelas</h3>
                <p className="text-xs text-zinc-400">Tindakan ini akan menghapus {selectedClassNames.length} kelas terpilih</p>
              </div>
            </div>

            {/* List of classes to be deleted */}
            <div className="p-3 bg-[#121214] rounded border border-zinc-800 max-h-40 overflow-y-auto space-y-1.5">
              <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider block">
                Daftar Kelas yang akan dihapus:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {selectedClassNames.map((cls) => {
                  const studentCount = classStudentCounts[cls] || 0;
                  return (
                    <span
                      key={cls}
                      className="px-2.5 py-1 bg-zinc-800 border border-zinc-700 text-zinc-200 rounded text-xs font-mono font-bold flex items-center gap-1.5"
                    >
                      <span>{cls}</span>
                      {studentCount > 0 && (
                        <span className="px-1.5 py-0.2 bg-amber-500/20 text-amber-300 rounded text-[10px]">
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
                    <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded text-xs space-y-2">
                      <p className="font-bold text-amber-300 flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>Terdapat total {totalAffectedStudents} siswa di dalam kelas-kelas ini!</span>
                      </p>
                      <label className="flex items-start gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={deleteClassWithStudents}
                          onChange={(e) => setDeleteClassWithStudents(e.target.checked)}
                          className="mt-0.5 rounded border-slate-700 text-rose-600 focus:ring-rose-500 w-4 h-4 cursor-pointer"
                        />
                        <span>
                          <strong>Hapus juga seluruh data siswa</strong> di kelas tersebut dari database. (Jika tidak dicentang, data siswa tetap ada namun tanpa kelas).
                        </span>
                      </label>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">
                      Seluruh kelas yang dipilih kosong (0 siswa), aman untuk dihapus.
                    </p>
                  )}
                </div>
              );
            })()}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsBulkDeleteClassModalOpen(false);
                  setDeleteClassWithStudents(false);
                }}
                className="btn-secondary-sharp text-xs cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmBulkDeleteClasses}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded text-xs font-bold shadow-lg transition-all cursor-pointer"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="modal-dialog-container max-w-md w-full space-y-4 bg-[#18181b] border border-zinc-800 rounded-lg">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-zinc-800 text-emerald-400 rounded border border-zinc-700">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white">Ubah Nama Kelas</h3>
                  <p className="text-[11px] text-zinc-400">Ubah nama kelas "{editingClassModal.oldName}"</p>
                </div>
              </div>
              <button
                onClick={() => setEditingClassModal(null)}
                className="p-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white rounded border border-zinc-700 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRenameClass} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  Nama Kelas Baru *
                </label>
                <input
                  type="text"
                  value={editingClassModal.newName}
                  onChange={(e) => setEditingClassModal({ ...editingClassModal, newName: e.target.value })}
                  className="w-full bg-[#121214] border border-zinc-700 rounded px-3 py-2 text-xs font-bold text-white focus:outline-none focus:border-emerald-500 input-control-sharp"
                  autoFocus
                  required
                />
                <p className="text-[11px] text-slate-400 mt-1.5">
                  Seluruh siswa dan data absensi yang saat ini berada di kelas <span className="text-emerald-400 font-bold">{editingClassModal.oldName}</span> akan otomatis ter-update ke nama kelas baru ini.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingClassModal(null)}
                  className="btn-secondary-sharp text-xs cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="btn-primary-sharp text-xs shadow-sm cursor-pointer"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="modal-dialog-container border-rose-500/40 max-w-md w-full space-y-4 animate-in fade-in zoom-in duration-150 bg-[#18181b] border border-zinc-800 rounded-lg">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-rose-500/20 text-rose-400 rounded border border-rose-500/30">
                  <RotateCcw className="w-5 h-5 text-rose-400" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white">Reset Absensi Hari Ini</h3>
                  <p className="text-[11px] text-rose-300/80">Konfirmasi Pembersihan Log Hari Ini</p>
                </div>
              </div>
              <button
                onClick={() => setIsResetTodayModalOpen(false)}
                className="p-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white rounded border border-zinc-700 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 bg-rose-950/30 rounded border border-rose-500/30 text-xs text-zinc-300 space-y-2">
              <p className="font-bold text-rose-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                Tindakan ini akan menghapus seluruh rekaman tap masuk & pulang tanggal:
              </p>
              <div className="p-2 bg-[#121214] rounded text-center font-mono font-bold text-amber-300 text-sm border border-zinc-800">
                {new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              </div>
              <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-400 pt-1">
                <li>Cocok digunakan jika ada pengujian atau kesalahan pembacaan kartu RFID.</li>
                <li><strong className="text-emerald-400">Aman:</strong> Data master siswa, kelas, nomor RFID, dan riwayat hari sebelumnya <strong>TIDAK</strong> akan terhapus.</li>
              </ul>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsResetTodayModalOpen(false)}
                className="btn-secondary-sharp text-xs cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleResetTodayAttendance}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded text-xs font-bold shadow-lg shadow-rose-950/50 transition-all flex items-center gap-2 cursor-pointer"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <div className="modal-dialog-container max-w-3xl w-full p-5 sm:p-6 space-y-5 relative my-auto animate-in fade-in zoom-in-95 duration-150 bg-[#18181b] border border-zinc-800 rounded-lg">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 font-black">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    {selectedStudentPeriodicDetail.name}
                  </h3>
                  <p className="text-xs text-slate-400">
                    NISN: <span className="font-mono text-amber-300 font-bold">{selectedStudentPeriodicDetail.nisn || '-'}</span> · Kelas: <span className="text-emerald-400 font-bold">{selectedStudentPeriodicDetail.className}</span> · {periodTitleLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudentPeriodicDetail(null)}
                className="p-2 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 4 KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="card-container-compact space-y-1">
                <span className="text-[10px] text-zinc-400 font-bold uppercase">Total Hadir</span>
                <p className="text-xl font-black text-emerald-400 font-mono tabular-nums">{selectedStudentPeriodicDetail.totalPresent} Hari</p>
              </div>
              <div className="card-container-compact space-y-1">
                <span className="text-[10px] text-zinc-400 font-bold uppercase">Tepat Waktu</span>
                <p className="text-xl font-black text-emerald-300 font-mono tabular-nums">{selectedStudentPeriodicDetail.onTimeCount} Hari ({selectedStudentPeriodicDetail.punctualityRate}%)</p>
              </div>
              <div className="card-container-compact space-y-1">
                <span className="text-[10px] text-zinc-400 font-bold uppercase">Terlambat</span>
                <p className="text-xl font-black text-amber-400 font-mono tabular-nums">{selectedStudentPeriodicDetail.lateCount} Hari</p>
              </div>
              <div className="card-container-compact space-y-1">
                <span className="text-[10px] text-zinc-400 font-bold uppercase">Total Menit Terlambat</span>
                <p className="text-xl font-black text-amber-300 font-mono tabular-nums">+{selectedStudentPeriodicDetail.totalLateMinutes} m</p>
              </div>
            </div>

            {/* Daily History Table */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-zinc-300 uppercase tracking-wider">
                Catatan Presensi Harian ({selectedStudentPeriodicDetail.dailyLogs.length} Catatan)
              </h4>
              <div className="table-container-sharp max-h-72 overflow-y-auto">
                <table className="w-full text-left text-xs text-zinc-300">
                  <thead className="bg-zinc-900 text-zinc-400 uppercase font-semibold border-b border-zinc-800 sticky top-0">
                    <tr>
                      <th className="py-2.5 px-3">Tanggal</th>
                      <th className="py-2.5 px-3">Tap Masuk</th>
                      <th className="py-2.5 px-3">Tap Pulang</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800 bg-zinc-900/30 font-medium">
                    {selectedStudentPeriodicDetail.dailyLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-zinc-500">
                          Tidak ada catatan presensi pada periode ini.
                        </td>
                      </tr>
                    ) : (
                      selectedStudentPeriodicDetail.dailyLogs.map(log => (
                        <tr key={log.id} className="hover:bg-zinc-800/50">
                          <td className="py-2.5 px-3 font-mono font-bold text-zinc-200 whitespace-nowrap">
                            {formatToDDMMYYYY(log.dateFormatted)}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="font-mono text-emerald-400 font-bold">
                              {log.entryTime !== '-' ? `${log.entryTime} WIB` : '-'}
                            </span>
                            {log.entryGate && log.entryGate !== '-' && (
                              <span className="text-[10px] text-zinc-400 block">{log.entryGate}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="font-mono text-zinc-200 font-semibold">
                              {log.exitTime !== 'Belum Pulang' ? `${log.exitTime} WIB` : 'Belum Pulang'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className={`badge-sharp font-mono tabular-nums ${
                              log.entryStatus === 'TEPAT_WAKTU'
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                                : log.entryStatus === 'TERLAMBAT'
                                ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                                : 'bg-[#121214] text-zinc-400 border-zinc-700'
                            }`}>
                              {log.entryStatus === 'TEPAT_WAKTU' ? 'Tepat Waktu' : log.entryStatus === 'TERLAMBAT' ? `Terlambat +${log.lateMinutes}m` : log.entryStatus}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-400 text-[11px] truncate max-w-[180px]">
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
            <div className="flex justify-end pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedStudentPeriodicDetail(null)}
                className="btn-secondary-sharp text-xs cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RFID SIMULATOR MODAL PRESENTATION */}
      {simulatedResultModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="card-container max-w-lg w-full space-y-5 border-2 shadow-2xl relative animate-in fade-in zoom-in duration-200 bg-[#18181b] border-zinc-800">
            {/* Header with Close */}
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <span className="p-1.5 bg-zinc-800 text-amber-300 border border-zinc-700 rounded text-xs">
                  <Radio className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                    Hasil Pratinjau Modal Kiosk
                  </h3>
                  <span className="text-[10px] text-zinc-400">
                    Tampilan persis seperti yang muncul pada monitor Kiosk gerbang
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSimulatedResultModal(null)}
                className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded border border-zinc-700 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Simulated Kiosk Card Display */}
            <div className={`p-6 rounded-md border-2 text-center space-y-4 shadow-lg text-white ${
              simulatedResultModal.success
                ? simulatedResultModal.record?.type === 'PULANG'
                  ? 'bg-[#18181b] border-zinc-600'
                  : simulatedResultModal.status === 'TERLAMBAT'
                  ? 'bg-[#181308] border-amber-500'
                  : 'bg-[#18181b] border-emerald-500'
                : 'bg-[#1a0808] border-rose-500'
            }`}>
              {/* Avatar / Monogram */}
              <div className="flex justify-center">
                {simulatedResultModal.student?.avatarUrl || simulatedResultModal.teacher?.avatarUrl ? (
                  <img
                    src={simulatedResultModal.student?.avatarUrl || simulatedResultModal.teacher?.avatarUrl}
                    alt={simulatedResultModal.student?.name || simulatedResultModal.teacher?.name}
                    className="w-20 h-24 rounded-sm object-cover border-2 border-zinc-700 shadow-md"
                  />
                ) : (
                  <div className="w-20 h-24 rounded-sm flex flex-col items-center justify-center border-2 border-zinc-700 bg-[#18181b] text-white shadow-md">
                    <span className="text-2xl font-black text-zinc-200 font-mono tracking-wider">
                      {(simulatedResultModal.student?.name || simulatedResultModal.teacher?.name || 'ID').slice(0, 2).toUpperCase()}
                    </span>
                    <span className="text-[9px] text-zinc-400 mt-1 uppercase tracking-widest font-mono">
                      {simulatedResultModal.teacher ? 'GURU' : 'SISWA'}
                    </span>
                  </div>
                )}
              </div>

              {/* Status Badge */}
              <div className="inline-block">
                <span className={`px-3 py-1 rounded-sm text-xs font-black uppercase tracking-wider ${
                  simulatedResultModal.success
                    ? simulatedResultModal.record?.type === 'PULANG'
                      ? 'bg-zinc-700 text-white border border-zinc-600'
                      : simulatedResultModal.status === 'TERLAMBAT'
                      ? 'bg-amber-500 text-black border border-amber-400'
                      : 'bg-emerald-600 text-white border border-emerald-500'
                    : 'bg-rose-600 text-white border border-rose-500'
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
                <h4 className="text-xl font-black text-white tracking-tight">
                  {simulatedResultModal.student?.name ||
                   simulatedResultModal.teacher?.name ||
                   (simulatedResultModal.reason === 'UNREGISTERED_CARD' ? 'Kartu RFID Anonim' : 'Presensi Tidak Sah')}
                </h4>
                <p className="text-xs text-zinc-300 mt-1">
                  {simulatedResultModal.student ? (
                    <>Kelas: <strong>{simulatedResultModal.student.class}</strong> &bull; NISN: <strong className="font-mono tabular-nums">{simulatedResultModal.student.nisn}</strong></>
                  ) : simulatedResultModal.teacher ? (
                    <>Guru / PTK: <strong>{simulatedResultModal.teacher.position}</strong> &bull; NIP: <strong className="font-mono tabular-nums">{simulatedResultModal.teacher.nip}</strong></>
                  ) : (
                    <span>UID: <strong className="font-mono">{simulatedResultModal.rfidUid || '-'}</strong></span>
                  )}
                </p>
              </div>

              {/* Information Grid */}
              <div className="grid grid-cols-2 gap-2 text-left bg-[#121214] p-3 rounded-sm border border-zinc-800 text-xs">
                <div>
                  <span className="text-[10px] text-zinc-400 block font-bold uppercase tracking-wider">Waktu Tap Scanner</span>
                  <span className="font-mono font-bold text-white tabular-nums">{simulatedResultModal.scanTime || `${new Date().toLocaleTimeString('id-ID')} WIB`}</span>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-400 block font-bold uppercase tracking-wider">Lokasi Gerbang</span>
                  <span className="font-bold text-emerald-400">{simulatedResultModal.gateName || 'Pintu Depan'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-400 block font-bold uppercase tracking-wider">Nomor UID Kartu</span>
                  <span className="font-mono text-amber-300">{simulatedResultModal.student?.rfidUid || simulatedResultModal.teacher?.rfidUid || simulatedResultModal.rfidUid || '-'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-400 block font-bold uppercase tracking-wider">Urutan Kedatangan</span>
                  <span className="font-mono font-bold text-amber-300 tabular-nums">
                    {simulatedResultModal.arrivalRankText || (simulatedResultModal.arrivalRank ? `#${simulatedResultModal.arrivalRank}` : '-')}
                  </span>
                </div>
              </div>

              {/* Message / Audio Simulation Text */}
              <div className="p-2.5 rounded-sm bg-[#121214] border border-zinc-800 text-xs text-zinc-300 text-left">
                <span className="text-[10px] font-bold uppercase text-zinc-500 block">Pesan Suara / Respon Kiosk:</span>
                <p className="font-medium text-zinc-200 mt-0.5">
                  &ldquo;{simulatedResultModal.message}&rdquo;
                </p>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setSimulatedResultModal(null)}
                className="btn-primary-sharp px-5 py-2 text-xs cursor-pointer"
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
