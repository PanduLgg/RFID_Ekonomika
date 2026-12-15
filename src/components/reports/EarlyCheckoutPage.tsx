import React, { useState, useEffect, useMemo } from 'react';
import * as XLSX from 'xlsx';
import { 
  Ticket, 
  LogOut, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  Search, 
  Download, 
  Trash2, 
  ShieldAlert, 
  HeartPulse, 
  Home, 
  Award, 
  HelpCircle, 
  Phone, 
  UserCheck, 
  AlertCircle, 
  RefreshCw, 
  X, 
  ChevronDown, 
  Check, 
  User,
  Calendar,
  Layers,
  FileSpreadsheet
} from 'lucide-react';
import { 
  Student, 
  Teacher, 
  AuthUser, 
  EarlyCheckoutTicket, 
  EarlyCheckoutLog, 
  EarlyCheckoutMethod,
  GateLocation
} from '../../types';
import { AttendanceStorage, isStudentAttendance } from '../../lib/storage';
import { 
  createEarlyCheckoutTicket, 
  cancelEarlyCheckoutTicket, 
  subscribeTodayEarlyCheckoutTickets, 
  subscribeEarlyCheckoutLogs, 
  deleteEarlyCheckoutLog,
  getMonthlyEarlyCheckoutAccumulation
} from '../../services/earlyCheckoutService';
import { getLocalTodayDateString, formatToHHMMSS } from '../../lib/dateUtils';
import { StatusBadge } from '../ui/StatusBadge';
import { TablePagination } from '../TablePagination';
import { SortableTh, toggleSortState } from '../ui/SortableTh';
import { useToast } from '../../context/ToastContext';

interface EarlyCheckoutPageProps {
  currentUser?: AuthUser | { username: string; role: string; name: string; permissions?: string[]; allowedFeatures?: string[] } | null;
}

type EarlyCheckoutTab = 'form_today' | 'daily_history' | 'monthly_history' | 'monthly_accumulation';

const REASON_PRESETS = [
  { id: 'Sakit', label: 'Sakit', icon: HeartPulse, color: 'text-rose-500 bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60' },
  { id: 'Izin Keluarga', label: 'Izin Keluarga', icon: Home, color: 'text-amber-500 bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60' },
  { id: 'Dispensasi Sekolah', label: 'Dispensasi Sekolah', icon: Award, color: 'text-blue-500 bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800/60' },
  { id: 'Keperluan Lainnya', label: 'Keperluan Lainnya', icon: HelpCircle, color: 'text-purple-500 bg-purple-50 dark:bg-purple-950/30 border-purple-200 dark:border-purple-800/60' }
];

const PICKUP_OPTIONS = [
  'Dijemput Orang Tua',
  'Dijemput Wali/Keluarga',
  'Pulang Mandiri atas Izin Ortu',
  'Didampingi Guru Pembimbing'
];

const EVIDENCE_OPTIONS = [
  'Konfirmasi WA/Telp Ortu',
  'Rekomendasi UKS',
  'Surat Keterangan Ortu',
  'Surat Tugas/Dispensasi',
  'Tanpa Bukti Tertulis'
];

const DURATION_PRESETS = [
  { label: '15 Menit', minutes: 15 },
  { label: '30 Menit', minutes: 30 },
  { label: '60 Menit', minutes: 60 },
  { label: 'Sepanjang Hari Ini', minutes: 0 }
];

export const EarlyCheckoutPage: React.FC<EarlyCheckoutPageProps> = ({ currentUser }) => {
  const { showToast } = useToast();
  const todayStr = getLocalTodayDateString();
  const currentMonthStr = todayStr.slice(0, 7);

  // Tabs
  const [activeTab, setActiveTab] = useState<EarlyCheckoutTab>('form_today');

  // Master Data & Live Records
  const [students, setStudents] = useState<Student[]>(() => AttendanceStorage.getStudents());
  const [teachers, setTeachers] = useState<Teacher[]>(() => AttendanceStorage.getTeachers());
  const [attendanceRecords, setAttendanceRecords] = useState(() => AttendanceStorage.getAttendanceRecords());

  // Realtime Tickets & Logs
  const [todayTickets, setTodayTickets] = useState<EarlyCheckoutTicket[]>([]);
  const [allLogs, setAllLogs] = useState<EarlyCheckoutLog[]>([]);

  // Refresh Master Data
  const refreshMasterData = () => {
    setStudents(AttendanceStorage.getStudents());
    setTeachers(AttendanceStorage.getTeachers());
    setAttendanceRecords(AttendanceStorage.getAttendanceRecords());
  };

  useEffect(() => {
    refreshMasterData();
    const unsubTickets = subscribeTodayEarlyCheckoutTickets(todayStr, (tickets) => {
      setTodayTickets(tickets);
    });
    const unsubLogs = subscribeEarlyCheckoutLogs((logs) => {
      setAllLogs(logs);
    });
    const unsubSync = AttendanceStorage.subscribeToSync(() => {
      refreshMasterData();
    });

    return () => {
      unsubTickets();
      unsubLogs();
      unsubSync();
    };
  }, [todayStr]);

  // Available Classes from Students
  const availableClasses = useMemo(() => {
    const set = new Set<string>();
    students.forEach(s => {
      if (s.class) set.add(s.class);
    });
    return Array.from(set).sort();
  }, [students]);

  // Pre-calculate today checkins for all students
  const todayCheckinsMap = useMemo(() => {
    const map = new Map<string, { entryTime: string; status: string; isLate: boolean; lateMinutes?: number }>();
    attendanceRecords.forEach(r => {
      if (r.dateFormatted === todayStr && r.type === 'MASUK' && isStudentAttendance(r, students)) {
        const sId = r.studentId || '';
        if (sId && !map.has(sId)) {
          map.set(sId, {
            entryTime: r.timeFormatted,
            status: r.status,
            isLate: r.status === 'TERLAMBAT',
            lateMinutes: r.lateMinutes
          });
        }
      }
    });
    return map;
  }, [attendanceRecords, todayStr, students]);

  // Pre-calculate today checkouts for students
  const todayCheckoutsSet = useMemo(() => {
    const set = new Set<string>();
    attendanceRecords.forEach(r => {
      if (r.dateFormatted === todayStr && r.type === 'PULANG' && isStudentAttendance(r, students)) {
        if (r.studentId) set.add(r.studentId);
      }
    });
    return set;
  }, [attendanceRecords, todayStr, students]);

  // ==========================================================================
  // FORM STATE
  // ==========================================================================
  // Suggest teacher name if currentUser is a specific teacher, otherwise allow picking from teachers list
  const defaultTeacherName = useMemo(() => {
    if (!currentUser) return '';
    const nameLower = currentUser.name.toLowerCase();
    const isGeneric = nameLower.includes('piket') || nameLower.includes('admin') || currentUser.role === 'guru_piket';
    if (isGeneric) return '';
    return currentUser.name;
  }, [currentUser]);

  const [approvedByTeacher, setApprovedByTeacher] = useState<string>(defaultTeacherName);
  const [studentSearchQuery, setStudentSearchQuery] = useState<string>('');
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [isStudentDropdownOpen, setIsStudentDropdownOpen] = useState<boolean>(false);

  const [selectedReason, setSelectedReason] = useState<string>('Sakit');
  const [customNotes, setCustomNotes] = useState<string>('');
  const [pickupBy, setPickupBy] = useState<string>('Dijemput Orang Tua');
  const [evidenceType, setEvidenceType] = useState<string>('Konfirmasi WA/Telp Ortu');
  const [parentVerified, setParentVerified] = useState<boolean>(true);
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [isDirectEmergencyCheckout, setIsDirectEmergencyCheckout] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Student Search Filter
  const filteredStudents = useMemo(() => {
    const q = studentSearchQuery.trim().toLowerCase();
    if (!q) {
      // Prioritize students who checked in today and haven't checked out
      return students
        .filter(s => todayCheckinsMap.has(s.id) && !todayCheckoutsSet.has(s.id))
        .slice(0, 10);
    }
    return students
      .filter(s => 
        s.name.toLowerCase().includes(q) ||
        (s.nis && s.nis.toLowerCase().includes(q)) ||
        (s.nisn && s.nisn.toLowerCase().includes(q)) ||
        (s.class && s.class.toLowerCase().includes(q))
      )
      .slice(0, 12);
  }, [students, studentSearchQuery, todayCheckinsMap, todayCheckoutsSet]);

  // When student is selected, check RFID and auto-toggle emergency mode if RFID is missing
  const handleSelectStudent = (student: Student) => {
    setSelectedStudent(student);
    setStudentSearchQuery(student.name);
    setIsStudentDropdownOpen(false);

    if (!student.rfidUid || student.rfidUid.trim() === '') {
      setIsDirectEmergencyCheckout(true);
      showToast('Siswa ini belum memiliki kartu RFID. Mode dialihkan otomatis ke "Catat Pulang Langsung".', 'info');
    }
  };

  // Info of selected student attendance today
  const selectedStudentCheckin = selectedStudent ? todayCheckinsMap.get(selectedStudent.id) : null;
  const isSelectedStudentCheckedOut = selectedStudent ? todayCheckoutsSet.has(selectedStudent.id) : false;

  // Form Reset
  const handleResetForm = () => {
    setSelectedStudent(null);
    setStudentSearchQuery('');
    setSelectedReason('Sakit');
    setCustomNotes('');
    setPickupBy('Dijemput Orang Tua');
    setEvidenceType('Konfirmasi WA/Telp Ortu');
    setParentVerified(true);
    setDurationMinutes(30);
    setIsDirectEmergencyCheckout(false);
  };

  // Handle Form Submission
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!approvedByTeacher.trim()) {
      showToast('Harap isi Nama Guru yang Mengizinkan.', 'error');
      return;
    }

    if (!selectedStudent) {
      showToast('Harap pilih Siswa terlebih dahulu.', 'error');
      return;
    }

    if (isSelectedStudentCheckedOut) {
      showToast(`Siswa "${selectedStudent.name}" sudah tercatat absen PULANG hari ini.`, 'error');
      return;
    }

    setIsSubmitting(true);
    const entryTime = selectedStudentCheckin ? selectedStudentCheckin.entryTime : '-';
    const entryStatus = selectedStudentCheckin 
      ? (selectedStudentCheckin.isLate ? 'TERLAMBAT' : 'TEPAT_WAKTU') 
      : 'BELUM_TAP_MASUK';

    try {
      if (isDirectEmergencyCheckout) {
        // Mode 1: Catat Pulang Langsung Tanpa Tap Kartu (Emergency/No-Card)
        const fullReason = customNotes.trim() ? `${selectedReason} (${customNotes.trim()})` : selectedReason;
        const res = AttendanceStorage.recordEarlyCheckout({
          studentId: selectedStudent.id,
          rfidUid: selectedStudent.rfidUid,
          reason: selectedReason,
          notes: customNotes.trim(),
          gateLocation: 'pintu_depan' as GateLocation,
          officerName: currentUser?.name || 'Guru Piket',
          earlyCheckoutMethod: 'manual_piket',
          approvedBy: approvedByTeacher.trim(),
          approvedByTeacher: approvedByTeacher.trim(),
          recordedByAccount: currentUser?.username || 'system',
          pickupBy,
          parentVerified,
          evidenceType
        });

        if (res.success) {
          showToast(`Berhasil mencatat izin pulang langsung untuk ${selectedStudent.name}.`, 'success');
          handleResetForm();
        } else {
          showToast(res.message || 'Gagal memproses kepulangan langsung.', 'error');
        }
      } else {
        // Mode 2: Terbitkan Tiket Pre-Approval Gerbang (Kiosk Tap)
        await createEarlyCheckoutTicket({
          studentId: selectedStudent.id,
          studentName: selectedStudent.name,
          studentClass: selectedStudent.class,
          studentRfidUid: selectedStudent.rfidUid,
          reason: selectedReason,
          notes: customNotes.trim(),
          issuedBy: currentUser?.name || 'Guru Piket',
          issuedByRole: currentUser?.role || 'guru_piket',
          approvedByTeacher: approvedByTeacher.trim(),
          recordedByAccount: currentUser?.username || 'system',
          pickupBy,
          parentVerified,
          evidenceType,
          entryTime,
          entryStatus,
          durationMinutes
        });

        showToast(`Tiket izin gerbang berhasil diterbitkan untuk ${selectedStudent.name}. Siswa cukup tap kartu di Kiosk gerbang.`, 'success');
        handleResetForm();
      }
    } catch (err) {
      console.error('Error submitting early checkout:', err);
      showToast('Terjadi kesalahan saat memproses permohonan izin pulang.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Cancel Ticket
  const handleCancelTicket = async (ticketId: string, studentName: string) => {
    if (!confirm(`Batalkan tiket izin pulang gerbang untuk siswa "${studentName}"?`)) return;
    try {
      const ok = await cancelEarlyCheckoutTicket(ticketId);
      if (ok) {
        showToast(`Tiket untuk "${studentName}" berhasil dibatalkan.`, 'info');
      }
    } catch (err) {
      showToast('Gagal membatalkan tiket.', 'error');
    }
  };

  // Handle Delete Log (Admin Only)
  const handleDeleteLog = async (log: EarlyCheckoutLog) => {
    if (!confirm(`Hapus permanen log izin pulang siswa "${log.studentName}" tanggal ${log.date}? Log absensi terkait juga akan disinkronkan.`)) {
      return;
    }
    try {
      await deleteEarlyCheckoutLog(log.id);
      if (log.attendanceRecordId) {
        await AttendanceStorage.deleteAttendanceRecordByIds([log.attendanceRecordId]);
      }
      showToast(`Log izin pulang "${log.studentName}" berhasil dihapus.`, 'info');
    } catch (err) {
      showToast('Gagal menghapus log.', 'error');
    }
  };

  // ==========================================================================
  // KPI CALCULATIONS
  // ==========================================================================
  const kpiData = useMemo(() => {
    const now = Date.now();
    const activeTicketsToday = todayTickets.filter(
      t => t.status === 'active' && (!t.expiresAt || now < t.expiresAt)
    ).length;

    const earlyLogsToday = allLogs.filter(l => l.date === todayStr).length;
    const earlyLogsThisMonth = allLogs.filter(l => l.date.startsWith(currentMonthStr)).length;

    const monthlyAccumulation = getMonthlyEarlyCheckoutAccumulation(allLogs, currentMonthStr);
    const bkEvaluationCount = monthlyAccumulation.filter(a => a.totalCount >= 3).length;

    return {
      activeTicketsToday,
      earlyLogsToday,
      earlyLogsThisMonth,
      bkEvaluationCount
    };
  }, [todayTickets, allLogs, todayStr, currentMonthStr]);

  // Today's logs list
  const todayLogs = useMemo(() => {
    return allLogs
      .filter(l => l.date === todayStr)
      .sort((a, b) => b.checkoutTimestamp.localeCompare(a.checkoutTimestamp));
  }, [allLogs, todayStr]);

  // Active tickets list today
  const activeTodayTickets = useMemo(() => {
    const now = Date.now();
    return todayTickets
      .filter(t => t.status === 'active' && (!t.expiresAt || now < t.expiresAt))
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [todayTickets]);

  // ==========================================================================
  // TAB 2: RIWAYAT HARIAN (FILTERS & PAGINATION)
  // ==========================================================================
  const [dailyFilterDate, setDailyFilterDate] = useState<string>(todayStr);
  const [dailyFilterClass, setDailyFilterClass] = useState<string>('all');
  const [dailyFilterReason, setDailyFilterReason] = useState<string>('all');
  const [dailySearchQuery, setDailySearchQuery] = useState<string>('');
  const [dailyPage, setDailyPage] = useState<number>(1);
  const [dailyPageSize, setDailyPageSize] = useState<number>(10);

  // Tab 2 Sort State
  type EarlyDailySortKey = 'time' | 'student' | 'class' | 'entryDuration' | 'reason' | 'teacher' | 'method';
  const [dailySort, setDailySort] = useState<{ key: EarlyDailySortKey; dir: 'asc' | 'desc' }>({ key: 'time', dir: 'desc' });

  const handleDailySort = (key: string) => {
    setDailySort(prev => toggleSortState(prev.key, prev.dir, key as EarlyDailySortKey, ['time', 'entryDuration']));
    setDailyPage(1);
  };

  const filteredDailyLogs = useMemo(() => {
    return allLogs.filter(l => {
      if (dailyFilterDate && l.date !== dailyFilterDate) return false;
      if (dailyFilterClass !== 'all' && l.studentClass !== dailyFilterClass) return false;
      if (dailyFilterReason !== 'all' && !l.reason.toLowerCase().includes(dailyFilterReason.toLowerCase())) return false;
      if (dailySearchQuery.trim()) {
        const q = dailySearchQuery.trim().toLowerCase();
        const matchName = l.studentName.toLowerCase().includes(q);
        const matchNis = (l.nis && l.nis.toLowerCase().includes(q)) || (l.nisn && l.nisn.toLowerCase().includes(q));
        const matchTeacher = l.approvedByTeacher.toLowerCase().includes(q);
        if (!matchName && !matchNis && !matchTeacher) return false;
      }
      return true;
    }).sort((a, b) => {
      let comparison = 0;
      switch (dailySort.key) {
        case 'time':
          comparison = (a.checkoutTimestamp || '').localeCompare(b.checkoutTimestamp || '');
          break;
        case 'student':
          comparison = (a.studentName || '').localeCompare(b.studentName || '', 'id');
          break;
        case 'class':
          comparison = (a.studentClass || '').localeCompare(b.studentClass || '', 'id', { numeric: true });
          break;
        case 'entryDuration':
          comparison = (a.durationAtSchoolMinutes || 0) - (b.durationAtSchoolMinutes || 0);
          break;
        case 'reason':
          comparison = (a.reason || '').localeCompare(b.reason || '');
          break;
        case 'teacher':
          comparison = (a.approvedByTeacher || '').localeCompare(b.approvedByTeacher || '', 'id');
          break;
        case 'method':
          comparison = (a.method || '').localeCompare(b.method || '');
          break;
        default:
          comparison = 0;
      }
      return dailySort.dir === 'desc' ? -comparison : comparison;
    });
  }, [allLogs, dailyFilterDate, dailyFilterClass, dailyFilterReason, dailySearchQuery, dailySort]);

  const paginatedDailyLogs = useMemo(() => {
    const start = (dailyPage - 1) * dailyPageSize;
    return filteredDailyLogs.slice(start, start + dailyPageSize);
  }, [filteredDailyLogs, dailyPage, dailyPageSize]);

  // ==========================================================================
  // TAB 3: RIWAYAT BULANAN (FILTERS & PAGINATION & EXPORT)
  // ==========================================================================
  const [monthlyFilterMonth, setMonthlyFilterMonth] = useState<string>(currentMonthStr);
  const [monthlyFilterClass, setMonthlyFilterClass] = useState<string>('all');
  const [monthlyFilterReason, setMonthlyFilterReason] = useState<string>('all');
  const [monthlySearchQuery, setMonthlySearchQuery] = useState<string>('');
  const [monthlyPage, setMonthlyPage] = useState<number>(1);
  const [monthlyPageSize, setMonthlyPageSize] = useState<number>(15);

  // Tab 3 Sort State
  type EarlyMonthlySortKey = 'date' | 'time' | 'student' | 'class' | 'entryTime' | 'teacher' | 'method';
  const [monthlySort, setMonthlySort] = useState<{ key: EarlyMonthlySortKey; dir: 'asc' | 'desc' }>({ key: 'time', dir: 'desc' });

  const handleMonthlySort = (key: string) => {
    setMonthlySort(prev => toggleSortState(prev.key, prev.dir, key as EarlyMonthlySortKey, ['date', 'time']));
    setMonthlyPage(1);
  };

  const filteredMonthlyLogs = useMemo(() => {
    return allLogs.filter(l => {
      if (monthlyFilterMonth && !l.date.startsWith(monthlyFilterMonth)) return false;
      if (monthlyFilterClass !== 'all' && l.studentClass !== monthlyFilterClass) return false;
      if (monthlyFilterReason !== 'all' && !l.reason.toLowerCase().includes(monthlyFilterReason.toLowerCase())) return false;
      if (monthlySearchQuery.trim()) {
        const q = monthlySearchQuery.trim().toLowerCase();
        const matchName = l.studentName.toLowerCase().includes(q);
        const matchNis = (l.nis && l.nis.toLowerCase().includes(q)) || (l.nisn && l.nisn.toLowerCase().includes(q));
        const matchTeacher = l.approvedByTeacher.toLowerCase().includes(q);
        if (!matchName && !matchNis && !matchTeacher) return false;
      }
      return true;
    }).sort((a, b) => {
      let comparison = 0;
      switch (monthlySort.key) {
        case 'date':
          comparison = (a.date || '').localeCompare(b.date || '') || (a.checkoutTimestamp || '').localeCompare(b.checkoutTimestamp || '');
          break;
        case 'time':
          comparison = (a.checkoutTimestamp || '').localeCompare(b.checkoutTimestamp || '');
          break;
        case 'student':
          comparison = (a.studentName || '').localeCompare(b.studentName || '', 'id');
          break;
        case 'class':
          comparison = (a.studentClass || '').localeCompare(b.studentClass || '', 'id', { numeric: true });
          break;
        case 'entryTime':
          comparison = (a.entryTime || '').localeCompare(b.entryTime || '');
          break;
        case 'teacher':
          comparison = (a.approvedByTeacher || '').localeCompare(b.approvedByTeacher || '', 'id');
          break;
        case 'method':
          comparison = (a.method || '').localeCompare(b.method || '');
          break;
        default:
          comparison = 0;
      }
      return monthlySort.dir === 'desc' ? -comparison : comparison;
    });
  }, [allLogs, monthlyFilterMonth, monthlyFilterClass, monthlyFilterReason, monthlySearchQuery, monthlySort]);

  const paginatedMonthlyLogs = useMemo(() => {
    const start = (monthlyPage - 1) * monthlyPageSize;
    return filteredMonthlyLogs.slice(start, start + monthlyPageSize);
  }, [filteredMonthlyLogs, monthlyPage, monthlyPageSize]);

  // Export Monthly Logs to Excel
  const handleExportMonthlyExcel = () => {
    if (filteredMonthlyLogs.length === 0) {
      showToast('Tidak ada data untuk diekspor pada filter ini.', 'error');
      return;
    }

    const rows = filteredMonthlyLogs.map((l, idx) => ({
      'No': idx + 1,
      'Tanggal': l.date,
      'Waktu Pulang': `${l.checkoutTime} WIB`,
      'Nama Siswa': l.studentName,
      'NIS': l.nis || '-',
      'NISN': l.nisn || '-',
      'Kelas': l.studentClass,
      'Jam Masuk': l.entryTime !== '-' ? `${l.entryTime} WIB` : '-',
      'Status Masuk': l.entryStatus === 'TEPAT_WAKTU' ? 'Tepat Waktu' : l.entryStatus === 'TERLAMBAT' ? 'Terlambat' : 'Belum Tap Masuk',
      'Durasi di Sekolah': l.durationAtSchoolMinutes ? `${Math.floor(l.durationAtSchoolMinutes / 60)}j ${l.durationAtSchoolMinutes % 60}m` : '-',
      'Alasan': l.reason,
      'Catatan': l.notes || '-',
      'Penjemput': l.pickupBy || '-',
      'Bukti Izin': l.evidenceType || '-',
      'Dikonfirmasi Ortu': l.parentVerified ? 'Ya' : 'Tidak',
      'Guru Pemberi Izin': l.approvedByTeacher,
      'Akun Pencatat': l.recordedByAccount || '-',
      'Metode': l.method === 'pre_approval_ticket' ? 'Tiket Gerbang' : l.method === 'dual_tap_teacher' ? 'Dual-Tap Guru' : 'Langsung'
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Izin Pulang Awal');
    XLSX.writeFile(workbook, `Rekap_Izin_Pulang_Awal_${monthlyFilterMonth || 'Semua'}.xlsx`);
    showToast(`Berhasil mengekspor ${rows.length} baris data ke Excel.`, 'success');
  };

  // ==========================================================================
  // TAB 4: AKUMULASI BULANAN SISWA (FILTERS & PAGINATION & EXPORT)
  // ==========================================================================
  const [accumMonth, setAccumMonth] = useState<string>(currentMonthStr);
  const [accumFilterClass, setAccumFilterClass] = useState<string>('all');
  const [accumFilterRisk, setAccumFilterRisk] = useState<'all' | 'pantau' | 'evaluasi_bk'>('all');
  const [accumPage, setAccumPage] = useState<number>(1);
  const [accumPageSize, setAccumPageSize] = useState<number>(15);

  // Tab 4 Sort State
  type EarlyAccumSortKey = 'student' | 'class' | 'count' | 'risk' | 'teacher';
  const [accumSort, setAccumSort] = useState<{ key: EarlyAccumSortKey; dir: 'asc' | 'desc' }>({ key: 'count', dir: 'desc' });

  const handleAccumSort = (key: string) => {
    setAccumSort(prev => toggleSortState(prev.key, prev.dir, key as EarlyAccumSortKey, ['count']));
    setAccumPage(1);
  };

  const rawAccumulation = useMemo(() => {
    return getMonthlyEarlyCheckoutAccumulation(allLogs, accumMonth);
  }, [allLogs, accumMonth]);

  const filteredAccumulation = useMemo(() => {
    const list = rawAccumulation.filter(item => {
      if (accumFilterClass !== 'all' && item.studentClass !== accumFilterClass) return false;
      if (accumFilterRisk === 'pantau' && item.totalCount < 2) return false;
      if (accumFilterRisk === 'evaluasi_bk' && item.totalCount < 3) return false;
      return true;
    });

    return list.sort((a, b) => {
      let comparison = 0;
      switch (accumSort.key) {
        case 'student':
          comparison = (a.studentName || '').localeCompare(b.studentName || '', 'id');
          break;
        case 'class':
          comparison = (a.studentClass || '').localeCompare(b.studentClass || '', 'id', { numeric: true });
          break;
        case 'count':
          comparison = a.totalCount - b.totalCount;
          break;
        case 'risk':
          comparison = (a.riskLevel || '').localeCompare(b.riskLevel || '');
          break;
        case 'teacher': {
          const teacherA = a.entries[0]?.approvedByTeacher || '';
          const teacherB = b.entries[0]?.approvedByTeacher || '';
          comparison = teacherA.localeCompare(teacherB, 'id');
          break;
        }
        default:
          comparison = 0;
      }
      return accumSort.dir === 'desc' ? -comparison : comparison;
    });
  }, [rawAccumulation, accumFilterClass, accumFilterRisk, accumSort]);

  const paginatedAccumulation = useMemo(() => {
    const start = (accumPage - 1) * accumPageSize;
    return filteredAccumulation.slice(start, start + accumPageSize);
  }, [filteredAccumulation, accumPage, accumPageSize]);

  // Export Accumulation to Excel
  const handleExportAccumulationExcel = () => {
    if (filteredAccumulation.length === 0) {
      showToast('Tidak ada data akumulasi untuk diekspor pada filter ini.', 'error');
      return;
    }

    const rows = filteredAccumulation.map((a, idx) => ({
      'Peringkat': idx + 1,
      'Nama Siswa': a.studentName,
      'NIS': a.nis || '-',
      'NISN': a.nisn || '-',
      'Kelas': a.studentClass,
      'Total Pulang Awal (Kali)': a.totalCount,
      'Status Evaluasi': a.riskLevel === 'evaluasi_bk' ? 'Evaluasi BK (>= 3x)' : a.riskLevel === 'pantau' ? 'Pantau (2x)' : 'Normal (1x)',
      'Rincian Tanggal & Alasan': a.entries.map(l => `${l.date} (${l.checkoutTime} - ${l.reason})`).join('; '),
      'Guru Terakhir Mengizinkan': a.entries[0]?.approvedByTeacher || '-'
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Akumulasi Siswa Pulang Awal');
    XLSX.writeFile(workbook, `Akumulasi_Siswa_Pulang_Awal_${accumMonth}.xlsx`);
    showToast(`Berhasil mengekspor ${rows.length} siswa ke Excel.`, 'success');
  };

  const isAdmin = currentUser?.role === 'admin' || currentUser?.role === 'super_admin';

  return (
    <div className="space-y-5 w-full">
      {/* Header & Page Description */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <LogOut className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <span>Izin Pulang Lebih Awal</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Form izin, tiket pre-approval gerbang, pantauan hari ini, dan analitik akumulasi kepulangan siswa.
          </p>
        </div>

        <button
          type="button"
          onClick={refreshMasterData}
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors cursor-pointer self-start sm:self-auto shrink-0 shadow-xs"
          title="Sinkronkan data siswa, guru, dan absensi"
        >
          <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
          <span>Segarkan Data</span>
        </button>
      </div>

      {/* 4 KPI CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* KPI 1: Tiket Aktif */}
        <div className="ui-card p-4 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#151F32] shadow-xs flex items-center justify-between">
          <div className="min-w-0">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block truncate">
              Tiket Aktif Hari Ini
            </span>
            <span className="text-2xl sm:text-3xl font-extrabold text-blue-600 dark:text-blue-400 font-mono tabular-nums mt-1 block">
              {kpiData.activeTicketsToday}
            </span>
            <span className="text-[10px] text-slate-400 block truncate mt-0.5">Menunggu tap gerbang</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
            <Ticket className="w-5 h-5" />
          </div>
        </div>

        {/* KPI 2: Pulang Hari Ini */}
        <div className="ui-card p-4 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#151F32] shadow-xs flex items-center justify-between">
          <div className="min-w-0">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block truncate">
              Pulang Awal Hari Ini
            </span>
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums mt-1 block">
              {kpiData.earlyLogsToday}
            </span>
            <span className="text-[10px] text-slate-400 block truncate mt-0.5">Sudah keluar gerbang</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        {/* KPI 3: Total Bulan Ini */}
        <div className="ui-card p-4 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#151F32] shadow-xs flex items-center justify-between">
          <div className="min-w-0">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block truncate">
              Total Bulan Ini
            </span>
            <span className="text-2xl sm:text-3xl font-extrabold text-amber-600 dark:text-amber-400 font-mono tabular-nums mt-1 block">
              {kpiData.earlyLogsThisMonth}
            </span>
            <span className="text-[10px] text-slate-400 block truncate mt-0.5">Bulan {currentMonthStr}</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
            <Calendar className="w-5 h-5" />
          </div>
        </div>

        {/* KPI 4: Evaluasi BK */}
        <div className="ui-card p-4 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#151F32] shadow-xs flex items-center justify-between">
          <div className="min-w-0">
            <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider block truncate">
              Evaluasi BK (&gt;= 3x)
            </span>
            <span className="text-2xl sm:text-3xl font-extrabold text-rose-600 dark:text-rose-400 font-mono tabular-nums mt-1 block">
              {kpiData.bkEvaluationCount}
            </span>
            <span className="text-[10px] text-slate-400 block truncate mt-0.5">Siswa sering izin pulang</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* SEGMENTED TAB SWITCHER */}
      <div className="flex items-center overflow-x-auto max-w-full pb-1">
        <div className="grid grid-cols-2 sm:inline-flex gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('form_today')}
            className={`flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'form_today'
                ? 'bg-white dark:bg-[#151F32] text-blue-600 dark:text-blue-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Ticket className="w-3.5 h-3.5" />
            <span>Form & Hari Ini</span>
            {kpiData.activeTicketsToday > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-blue-600 text-white font-mono font-bold">
                {kpiData.activeTicketsToday}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('daily_history')}
            className={`flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'daily_history'
                ? 'bg-white dark:bg-[#151F32] text-blue-600 dark:text-blue-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Riwayat Harian</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('monthly_history')}
            className={`flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'monthly_history'
                ? 'bg-white dark:bg-[#151F32] text-blue-600 dark:text-blue-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Riwayat Bulanan</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('monthly_accumulation')}
            className={`flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'monthly_accumulation'
                ? 'bg-white dark:bg-[#151F32] text-blue-600 dark:text-blue-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Akumulasi Bulanan</span>
            {kpiData.bkEvaluationCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-rose-600 text-white font-mono font-bold">
                {kpiData.bkEvaluationCount} BK
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* TAB 1: FORM PENGAJUAN & DAFTAR HARI INI                              */}
      {/* ==================================================================== */}
      {activeTab === 'form_today' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* KOLOM KIRI: FORM PENGAJUAN (7 Cols on LG) */}
          <div className="lg:col-span-7 space-y-4">
            <form onSubmit={handleSubmitForm} className="ui-card p-5 sm:p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#151F32] shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Form Permohonan Izin Pulang Awal</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Isi nama guru, pilih siswa, dan tentukan metode izin gerbang atau langsung.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetForm}
                  className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 underline cursor-pointer"
                >
                  Reset Form
                </button>
              </div>

              {/* 1. NAMA GURU YANG MENGIZINKAN (WAJIB) */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Nama Guru yang Mengizinkan <strong className="text-rose-500">*</strong></span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    list="teachers-datalist"
                    value={approvedByTeacher}
                    onChange={(e) => setApprovedByTeacher(e.target.value)}
                    placeholder="Ketik atau pilih nama Guru yang memberi izin..."
                    className="w-full h-10 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/60 text-slate-900 dark:text-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all font-medium"
                    required
                  />
                    <datalist id="teachers-datalist">
                      {teachers.map(t => (
                        <option key={t.id} value={t.name}>
                          {t.position ? `${t.name} (${t.position})` : t.name}
                        </option>
                      ))}
                    </datalist>
                </div>
                {!approvedByTeacher.trim() && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    <span>Petugas piket: silakan ketik nama guru pengajar / pembimbing yang mengizinkan kepulangan.</span>
                  </p>
                )}
              </div>

              {/* 2. PILIH SISWA (WAJIB) */}
              <div className="space-y-1.5 relative">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Pilih Siswa <strong className="text-rose-500">*</strong></span>
                </label>

                <div className="relative">
                  <input
                    type="text"
                    value={studentSearchQuery}
                    onChange={(e) => {
                      setStudentSearchQuery(e.target.value);
                      setIsStudentDropdownOpen(true);
                      if (selectedStudent && e.target.value !== selectedStudent.name) {
                        setSelectedStudent(null);
                      }
                    }}
                    onFocus={() => setIsStudentDropdownOpen(true)}
                    placeholder="Cari nama siswa, NISN, atau kelas..."
                    className="w-full h-10 pl-9 pr-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/60 text-slate-900 dark:text-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all font-medium"
                  />
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  {selectedStudent && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedStudent(null);
                        setStudentSearchQuery('');
                      }}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Dropdown Results */}
                {isStudentDropdownOpen && filteredStudents.length > 0 && !selectedStudent && (
                  <div className="absolute z-20 left-0 right-0 top-full mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredStudents.map(s => {
                      const checkin = todayCheckinsMap.get(s.id);
                      const isExit = todayCheckoutsSet.has(s.id);
                      const hasRfid = Boolean(s.rfidUid && s.rfidUid.trim() !== '');

                      return (
                        <div
                          key={s.id}
                          onClick={() => handleSelectStudent(s)}
                          className={`p-2.5 text-xs flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer ${
                            isExit ? 'opacity-60 bg-slate-50 dark:bg-slate-900/50' : ''
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <div className="font-semibold text-slate-900 dark:text-white truncate">
                              {s.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                              <span>Kelas: {s.class}</span>
                              {s.nisn && <span>NISN: {s.nisn}</span>}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 text-right">
                            {isExit ? (
                              <StatusBadge variant="pulang" label="Sudah Pulang" size="xs" />
                            ) : checkin ? (
                              <StatusBadge 
                                variant={checkin.isLate ? 'terlambat' : 'hadir'} 
                                label={`Masuk ${checkin.entryTime}`} 
                                size="xs" 
                              />
                            ) : (
                              <StatusBadge variant="netral" label="Belum Tap Masuk" size="xs" />
                            )}
                            {!hasRfid && (
                              <span className="px-1 py-0.2 rounded text-[9px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                No RFID
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 3 & 4. AUTO-FILL KELAS & INFO KEHADIRAN / RFID SISWA */}
              {selectedStudent && (
                <div className="p-3.5 rounded-xl border border-blue-200 dark:border-blue-800/60 bg-blue-50/50 dark:bg-blue-950/20 space-y-2">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-medium">Kelas</span>
                      <strong className="text-slate-900 dark:text-white font-semibold">{selectedStudent.class}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-medium">NISN / NIS</span>
                      <span className="text-slate-900 dark:text-white font-mono text-[11px]">{selectedStudent.nisn || selectedStudent.nis || '-'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-medium">Status Kartu RFID</span>
                      <span className={`text-[11px] font-semibold ${selectedStudent.rfidUid ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                        {selectedStudent.rfidUid ? `Terdaftar (${selectedStudent.rfidUid.slice(-4)})` : 'Belum Ada Kartu'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-medium">Kehadiran Hari Ini</span>
                      {selectedStudentCheckin ? (
                        <span className={`text-[11px] font-bold ${selectedStudentCheckin.isLate ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                          {selectedStudentCheckin.entryTime} WIB ({selectedStudentCheckin.isLate ? 'Terlambat' : 'Tepat Waktu'})
                        </span>
                      ) : (
                        <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                          Belum Tap Masuk
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Anti-Bug Guard 1: Siswa Belum Tap Masuk */}
                  {!selectedStudentCheckin && (
                    <div className="p-2 rounded-lg bg-amber-100/70 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-1.5 font-medium">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                      <span>Siswa belum tap masuk hari ini - pastikan siswa memang berada di sekolah sebelum mengizinkan kepulangan.</span>
                    </div>
                  )}

                  {/* Anti-Bug Guard 2: Siswa Tanpa RFID */}
                  {(!selectedStudent.rfidUid || selectedStudent.rfidUid.trim() === '') && (
                    <div className="p-2 rounded-lg bg-rose-100/70 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-[11px] text-rose-800 dark:text-rose-300 flex items-center gap-1.5 font-medium">
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                      <span>Siswa tidak memiliki kartu RFID. Gunakan mode "Catat Pulang Langsung Tanpa Tap Kartu".</span>
                    </div>
                  )}

                  {isSelectedStudentCheckedOut && (
                    <div className="p-2 rounded-lg bg-rose-100/70 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-[11px] text-rose-800 dark:text-rose-300 flex items-center gap-1.5 font-semibold">
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                      <span>Peringatan: Siswa ini sudah tercatat absen pulang hari ini. Permohonan izin tidak dapat diajukan ulang.</span>
                    </div>
                  )}
                </div>
              )}

              {/* 5. ALASAN PULANG AWAL & CATATAN */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                  Alasan Pulang Awal <strong className="text-rose-500">*</strong>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {REASON_PRESETS.map(preset => {
                    const Icon = preset.icon;
                    const isSelected = selectedReason === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setSelectedReason(preset.id)}
                        className={`h-10 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                            : 'bg-white dark:bg-slate-900/60 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{preset.label}</span>
                      </button>
                    );
                  })}
                </div>

                <input
                  type="text"
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  placeholder="Keterangan / rincian tambahan (misal: Gejala demam tinggi / Acara keluarga penting)..."
                  className="w-full h-10 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/60 text-slate-900 dark:text-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
                />
              </div>

              {/* 6. INDIKATOR KEAMANAN SEKOLAH (PENJEMPUT & BUKTI) */}
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 space-y-3">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block uppercase tracking-wider">
                  Protokol Keamanan & Penjemputan
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block">
                      Status Penjemput Siswa
                    </label>
                    <select
                      value={pickupBy}
                      onChange={(e) => setPickupBy(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 cursor-pointer"
                    >
                      {PICKUP_OPTIONS.map(opt => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block">
                      Jenis Bukti Izin
                    </label>
                    <select
                      value={evidenceType}
                      onChange={(e) => setEvidenceType(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 cursor-pointer"
                    >
                      {EVIDENCE_OPTIONS.map(opt => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <label className={`flex items-start gap-2.5 p-2.5 rounded-lg border transition-colors cursor-pointer select-none ${
                  parentVerified
                    ? 'bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30'
                    : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                }`}>
                  <input
                    type="checkbox"
                    checked={parentVerified}
                    onChange={(e) => setParentVerified(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300 dark:border-slate-700 shrink-0 mt-0.5"
                  />
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-start gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span>Orang Tua / Wali Siswa Sudah Terkonfirmasi</span>
                  </span>
                </label>
              </div>

              {/* 7. METODE EKSEKUSI & MASA BERLAKU */}
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 space-y-3">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block uppercase tracking-wider">
                  Metode Penyelesaian Izin
                </span>

                <label className={`w-full flex items-start gap-2.5 p-3 rounded-xl border transition-colors cursor-pointer select-none ${
                  isDirectEmergencyCheckout
                    ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200'
                    : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}>
                  <input
                    type="checkbox"
                    checked={isDirectEmergencyCheckout}
                    onChange={(e) => setIsDirectEmergencyCheckout(e.target.checked)}
                    className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500 border-slate-300 dark:border-slate-700 shrink-0 mt-0.5"
                  />
                  <div className="space-y-0.5 min-w-0">
                    <span className="text-xs font-semibold block">Catat Pulang Langsung Tanpa Tap Kartu (Darurat)</span>
                    <p className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                      Gunakan jika siswa sakit darurat, dijemput ambulans/ortu, atau kartu RFID tertinggal/hilang.
                    </p>
                  </div>
                </label>

                {!isDirectEmergencyCheckout ? (
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                      Masa Berlaku Tiket Gerbang
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {DURATION_PRESETS.map(d => (
                        <button
                          key={d.label}
                          type="button"
                          onClick={() => setDurationMinutes(d.minutes)}
                          className={`h-9 px-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                            durationMinutes === d.minutes
                              ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                              : 'bg-white dark:bg-slate-900/60 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                    <p className="font-semibold">Mode Langsung Aktif:</p>
                    <p className="text-[11px]">
                      Siswa akan langsung dicatat absen PULANG hari ini pukul {formatToHHMMSS(new Date())} WIB tanpa perlu menempelkan kartu di gerbang. Data langsung masuk ke Rekap Presensi & Log Izin.
                    </p>
                  </div>
                )}
              </div>

              {/* ACTION BUTTON */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting || !selectedStudent || isSelectedStudentCheckedOut}
                  className="w-full h-11 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-800 text-white font-bold text-xs sm:text-sm shadow-sm transition-all cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Memproses...</span>
                    </>
                  ) : isDirectEmergencyCheckout ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Catat Pulang Langsung Sekarang</span>
                    </>
                  ) : (
                    <>
                      <Ticket className="w-4 h-4" />
                      <span>Terbitkan Tiket Izin Gerbang (Siap Tap)</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* KOLOM KANAN: PANTAUAN HARI INI REAL-TIME (5 Cols on LG) */}
          <div className="lg:col-span-5 space-y-4">
            {/* KARTU ATAS: TIKET AKTIF MENUNGGU TAP */}
            <div className="ui-card p-4 sm:p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#151F32] shadow-xs space-y-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Tiket Menunggu Tap Gerbang
                  </h4>
                </div>
                <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30">
                  {activeTodayTickets.length}
                </span>
              </div>

              {activeTodayTickets.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 space-y-1">
                  <Ticket className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
                  <p className="font-semibold text-slate-600 dark:text-slate-300">Tidak ada tiket aktif menunggu</p>
                  <p className="text-[11px]">Tiket yang diterbitkan dari form akan muncul di sini hingga siswa tap di gerbang.</p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
                  {activeTodayTickets.map(ticket => {
                    const expiresTime = ticket.expiresAt ? new Date(ticket.expiresAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : 'Hari Ini';
                    return (
                      <div
                        key={ticket.id}
                        className="p-3 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-bold text-xs text-slate-900 dark:text-white block truncate">
                              {ticket.studentName}
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                              Kelas: {ticket.studentClass} {ticket.studentRfidUid && `(RFID: ${ticket.studentRfidUid.slice(-4)})`}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCancelTicket(ticket.id, ticket.studentName)}
                            className="h-7 px-2 text-[11px] font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 rounded-lg border border-rose-200 dark:border-rose-800 transition-colors cursor-pointer shrink-0"
                            title="Batalkan tiket ini"
                          >
                            Batalkan
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-300 font-semibold">
                            {ticket.reason}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">
                            Izin: {ticket.approvedByTeacher || ticket.issuedBy}
                          </span>
                          <span className="ml-auto text-amber-600 dark:text-amber-400 font-mono font-bold">
                            Berlaku s/d {expiresTime}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* KARTU BAWAH: SISWA SUDAH PULANG AWAL HARI INI */}
            <div className="ui-card p-4 sm:p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#151F32] shadow-xs space-y-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Sudah Pulang Awal Hari Ini
                  </h4>
                </div>
                <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30">
                  {todayLogs.length}
                </span>
              </div>

              {todayLogs.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 space-y-1">
                  <p className="font-semibold text-slate-600 dark:text-slate-300">Belum ada siswa pulang awal hari ini</p>
                  <p className="text-[11px]">Siswa yang berhasil tap tiket atau selesai izin pulang langsung akan tercatat di sini.</p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
                  {todayLogs.map(log => (
                    <div
                      key={log.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-bold text-xs text-slate-900 dark:text-white block truncate">
                            {log.studentName}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                            {log.studentClass} • Pulang: <strong className="font-mono text-blue-600 dark:text-blue-400">{log.checkoutTime} WIB</strong>
                          </span>
                        </div>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleDeleteLog(log)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer shrink-0"
                            title="Hapus log ini (Khusus Admin)"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="text-[11px] text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{log.reason}</span>
                        <span>• Izin: {log.approvedByTeacher}</span>
                        <span className="ml-auto text-[10px] text-slate-400">
                          {log.method === 'pre_approval_ticket' ? 'Tiket Gerbang' : log.method === 'dual_tap_teacher' ? 'Dual-Tap Guru' : 'Langsung'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: RIWAYAT HARIAN                                                */}
      {/* ==================================================================== */}
      {activeTab === 'daily_history' && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="ui-card p-4 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#151F32] shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                Pilih Tanggal
              </label>
              <input
                type="date"
                value={dailyFilterDate}
                onChange={(e) => {
                  setDailyFilterDate(e.target.value);
                  setDailyPage(1);
                }}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/60 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                Filter Kelas
              </label>
              <select
                value={dailyFilterClass}
                onChange={(e) => {
                  setDailyFilterClass(e.target.value);
                  setDailyPage(1);
                }}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/60 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
              >
                <option value="all">Semua Kelas</option>
                {availableClasses.map(cls => (
                  <option key={cls} value={cls}>{cls}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                Filter Alasan
              </label>
              <select
                value={dailyFilterReason}
                onChange={(e) => {
                  setDailyFilterReason(e.target.value);
                  setDailyPage(1);
                }}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/60 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
              >
                <option value="all">Semua Alasan</option>
                <option value="Sakit">Sakit</option>
                <option value="Izin Keluarga">Izin Keluarga</option>
                <option value="Dispensasi">Dispensasi</option>
                <option value="Keperluan Lain">Keperluan Lain</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                Pencarian Siswa / Guru
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={dailySearchQuery}
                  onChange={(e) => {
                    setDailySearchQuery(e.target.value);
                    setDailyPage(1);
                  }}
                  placeholder="Nama siswa atau guru..."
                  className="w-full h-10 pl-8 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/60 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3.5" />
              </div>
            </div>
          </div>

          {/* Table Container */}
          <div className="ui-card rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#151F32] shadow-xs min-w-0 max-w-full overflow-hidden">
            <div className="ui-table-wrapper">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider font-bold">
                    <SortableTh sortKey="time" currentSortKey={dailySort.key} currentSortDir={dailySort.dir} onSort={handleDailySort}>Waktu Pulang</SortableTh>
                    <SortableTh sortKey="student" currentSortKey={dailySort.key} currentSortDir={dailySort.dir} onSort={handleDailySort}>Nama Siswa & NISN</SortableTh>
                    <SortableTh sortKey="class" currentSortKey={dailySort.key} currentSortDir={dailySort.dir} onSort={handleDailySort}>Kelas</SortableTh>
                    <SortableTh sortKey="entryDuration" currentSortKey={dailySort.key} currentSortDir={dailySort.dir} onSort={handleDailySort}>Jam Masuk & Durasi</SortableTh>
                    <SortableTh sortKey="reason" currentSortKey={dailySort.key} currentSortDir={dailySort.dir} onSort={handleDailySort}>Alasan & Catatan</SortableTh>
                    <th className="py-3 px-3.5">Penjemput & Bukti</th>
                    <SortableTh sortKey="teacher" currentSortKey={dailySort.key} currentSortDir={dailySort.dir} onSort={handleDailySort}>Guru yang Mengizinkan</SortableTh>
                    <SortableTh sortKey="method" currentSortKey={dailySort.key} currentSortDir={dailySort.dir} onSort={handleDailySort}>Metode</SortableTh>
                    {isAdmin && <th className="py-3 px-3.5 text-center">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                  {paginatedDailyLogs.length === 0 ? (
                    <tr>
                      <td colSpan={isAdmin ? 9 : 8} className="py-12 text-center text-slate-400 text-xs">
                        Tidak ada catatan izin pulang pada filter ini.
                      </td>
                    </tr>
                  ) : (
                    paginatedDailyLogs.map(log => (
                      <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-3 px-3.5 whitespace-nowrap font-mono font-bold text-blue-600 dark:text-blue-400">
                          {log.checkoutTime} WIB
                        </td>
                        <td className="py-3 px-3.5">
                          <span className="font-bold text-slate-900 dark:text-white block">
                            {log.studentName}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {log.nisn || log.nis || '-'}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap">
                          <StatusBadge variant="kelas" label={log.studentClass} size="xs" />
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap">
                          <span className="font-mono text-slate-700 dark:text-slate-300 block">
                            {log.entryTime !== '-' ? `${log.entryTime} WIB` : '-'}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {log.durationAtSchoolMinutes ? `${Math.floor(log.durationAtSchoolMinutes / 60)}j ${log.durationAtSchoolMinutes % 60}m di sekolah` : '-'}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 max-w-[200px]">
                          <span className="font-semibold text-slate-900 dark:text-white block truncate">
                            {log.reason}
                          </span>
                          {log.notes && (
                            <span className="text-[10px] text-slate-400 italic block truncate">
                              {log.notes}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap text-[11px]">
                          <span className="text-slate-700 dark:text-slate-300 block">
                            {log.pickupBy || '-'}
                          </span>
                          <span className="text-[10px] text-slate-400 block">
                            {log.evidenceType || '-'} {log.parentVerified && '• Ortu OK'}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap font-semibold text-slate-800 dark:text-slate-200">
                          {log.approvedByTeacher}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap">
                          <StatusBadge
                            variant={log.method === 'pre_approval_ticket' ? 'hadir' : 'terlambat'}
                            label={log.method === 'pre_approval_ticket' ? 'Tiket' : log.method === 'dual_tap_teacher' ? 'Dual-Tap' : 'Langsung'}
                            size="xs"
                          />
                        </td>
                        {isAdmin && (
                          <td className="py-3 px-3.5 text-center whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleDeleteLog(log)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                              title="Hapus log ini"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <TablePagination
              currentPage={dailyPage}
              totalItems={filteredDailyLogs.length}
              pageSize={dailyPageSize}
              onPageChange={setDailyPage}
              onPageSizeChange={setDailyPageSize}
              itemName="catatan"
            />
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 3: RIWAYAT BULANAN & EKSPOR EXCEL                                */}
      {/* ==================================================================== */}
      {activeTab === 'monthly_history' && (
        <div className="space-y-4">
          {/* Filters Bar & Export Button */}
          <div className="ui-card p-4 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#151F32] shadow-xs flex flex-col lg:flex-row items-stretch lg:items-end justify-between gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 flex-1">
              <div>
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                  Pilih Bulan & Tahun
                </label>
                <input
                  type="month"
                  value={monthlyFilterMonth}
                  onChange={(e) => {
                    setMonthlyFilterMonth(e.target.value);
                    setMonthlyPage(1);
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/60 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                  Filter Kelas
                </label>
                <select
                  value={monthlyFilterClass}
                  onChange={(e) => {
                    setMonthlyFilterClass(e.target.value);
                    setMonthlyPage(1);
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/60 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                >
                  <option value="all">Semua Kelas</option>
                  {availableClasses.map(cls => (
                    <option key={cls} value={cls}>{cls}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                  Filter Alasan
                </label>
                <select
                  value={monthlyFilterReason}
                  onChange={(e) => {
                    setMonthlyFilterReason(e.target.value);
                    setMonthlyPage(1);
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/60 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                >
                  <option value="all">Semua Alasan</option>
                  <option value="Sakit">Sakit</option>
                  <option value="Izin Keluarga">Izin Keluarga</option>
                  <option value="Dispensasi">Dispensasi</option>
                  <option value="Keperluan Lain">Keperluan Lain</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                  Pencarian Nama
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={monthlySearchQuery}
                    onChange={(e) => {
                      setMonthlySearchQuery(e.target.value);
                      setMonthlyPage(1);
                    }}
                    placeholder="Nama siswa atau guru..."
                    className="w-full h-10 pl-8 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/60 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3.5" />
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleExportMonthlyExcel}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0"
              title="Unduh rekap bulanan dalam format Excel (.xlsx)"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor Excel (.xlsx)</span>
            </button>
          </div>

          {/* Monthly Table */}
          <div className="ui-card rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#151F32] shadow-xs min-w-0 max-w-full overflow-hidden">
            <div className="ui-table-wrapper">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider font-bold">
                    <SortableTh sortKey="date" currentSortKey={monthlySort.key} currentSortDir={monthlySort.dir} onSort={handleMonthlySort}>Tanggal</SortableTh>
                    <SortableTh sortKey="time" currentSortKey={monthlySort.key} currentSortDir={monthlySort.dir} onSort={handleMonthlySort}>Waktu Pulang</SortableTh>
                    <SortableTh sortKey="student" currentSortKey={monthlySort.key} currentSortDir={monthlySort.dir} onSort={handleMonthlySort}>Nama Siswa & NISN</SortableTh>
                    <SortableTh sortKey="class" currentSortKey={monthlySort.key} currentSortDir={monthlySort.dir} onSort={handleMonthlySort}>Kelas</SortableTh>
                    <SortableTh sortKey="entryTime" currentSortKey={monthlySort.key} currentSortDir={monthlySort.dir} onSort={handleMonthlySort}>Jam Masuk</SortableTh>
                    <th className="py-3 px-3.5">Alasan & Catatan</th>
                    <SortableTh sortKey="teacher" currentSortKey={monthlySort.key} currentSortDir={monthlySort.dir} onSort={handleMonthlySort}>Guru Pengizin</SortableTh>
                    <SortableTh sortKey="method" currentSortKey={monthlySort.key} currentSortDir={monthlySort.dir} onSort={handleMonthlySort}>Metode</SortableTh>
                    {isAdmin && <th className="py-3 px-3.5 text-center">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                  {paginatedMonthlyLogs.length === 0 ? (
                    <tr>
                      <td colSpan={isAdmin ? 9 : 8} className="py-12 text-center text-slate-400 text-xs">
                        Tidak ada catatan izin pulang pada bulan yang dipilih.
                      </td>
                    </tr>
                  ) : (
                    paginatedMonthlyLogs.map(log => (
                      <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-3 px-3.5 whitespace-nowrap font-mono text-slate-600 dark:text-slate-400">
                          {log.date}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap font-mono font-bold text-blue-600 dark:text-blue-400">
                          {log.checkoutTime} WIB
                        </td>
                        <td className="py-3 px-3.5">
                          <span className="font-bold text-slate-900 dark:text-white block">
                            {log.studentName}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {log.nisn || log.nis || '-'}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap">
                          <StatusBadge variant="kelas" label={log.studentClass} size="xs" />
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap font-mono text-slate-700 dark:text-slate-300">
                          {log.entryTime !== '-' ? `${log.entryTime} WIB` : '-'}
                        </td>
                        <td className="py-3 px-3.5 max-w-[220px]">
                          <span className="font-semibold text-slate-900 dark:text-white block truncate">
                            {log.reason}
                          </span>
                          {log.notes && (
                            <span className="text-[10px] text-slate-400 italic block truncate">
                              {log.notes}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap font-semibold text-slate-800 dark:text-slate-200">
                          {log.approvedByTeacher}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap">
                          <StatusBadge
                            variant={log.method === 'pre_approval_ticket' ? 'hadir' : 'terlambat'}
                            label={log.method === 'pre_approval_ticket' ? 'Tiket' : log.method === 'dual_tap_teacher' ? 'Dual-Tap' : 'Langsung'}
                            size="xs"
                          />
                        </td>
                        {isAdmin && (
                          <td className="py-3 px-3.5 text-center whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleDeleteLog(log)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                              title="Hapus log ini"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <TablePagination
              currentPage={monthlyPage}
              totalItems={filteredMonthlyLogs.length}
              pageSize={monthlyPageSize}
              onPageChange={setMonthlyPage}
              onPageSizeChange={setMonthlyPageSize}
              itemName="catatan"
            />
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 4: AKUMULASI BULANAN SISWA PULANG AWAL                           */}
      {/* ==================================================================== */}
      {activeTab === 'monthly_accumulation' && (
        <div className="space-y-4">
          {/* Filters Bar & Export Accumulation */}
          <div className="ui-card p-4 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#151F32] shadow-xs flex flex-col lg:flex-row items-stretch lg:items-end justify-between gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
              <div>
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                  Pilih Bulan
                </label>
                <input
                  type="month"
                  value={accumMonth}
                  onChange={(e) => {
                    setAccumMonth(e.target.value);
                    setAccumPage(1);
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/60 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                  Filter Kelas
                </label>
                <select
                  value={accumFilterClass}
                  onChange={(e) => {
                    setAccumFilterClass(e.target.value);
                    setAccumPage(1);
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/60 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                >
                  <option value="all">Semua Kelas</option>
                  {availableClasses.map(cls => (
                    <option key={cls} value={cls}>{cls}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                  Kategori Frekuensi / Risiko
                </label>
                <select
                  value={accumFilterRisk}
                  onChange={(e) => {
                    setAccumFilterRisk(e.target.value as any);
                    setAccumPage(1);
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/60 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                >
                  <option value="all">Semua Siswa (&gt;= 1x)</option>
                  <option value="pantau">Perlu Pantau (&gt;= 2x)</option>
                  <option value="evaluasi_bk">Evaluasi BK (&gt;= 3x)</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={handleExportAccumulationExcel}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0"
              title="Unduh akumulasi siswa pulang awal dalam format Excel (.xlsx)"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor Akumulasi (.xlsx)</span>
            </button>
          </div>

          {/* Accumulation Table */}
          <div className="ui-card rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#151F32] shadow-xs min-w-0 max-w-full overflow-hidden">
            <div className="ui-table-wrapper">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider font-bold">
                    <th className="py-3 px-3.5 text-center w-12">Rank</th>
                    <SortableTh sortKey="student" currentSortKey={accumSort.key} currentSortDir={accumSort.dir} onSort={handleAccumSort}>Nama Siswa & NISN</SortableTh>
                    <SortableTh sortKey="class" currentSortKey={accumSort.key} currentSortDir={accumSort.dir} onSort={handleAccumSort}>Kelas</SortableTh>
                    <SortableTh sortKey="count" currentSortKey={accumSort.key} currentSortDir={accumSort.dir} onSort={handleAccumSort} align="center">Frekuensi</SortableTh>
                    <SortableTh sortKey="risk" currentSortKey={accumSort.key} currentSortDir={accumSort.dir} onSort={handleAccumSort} align="center">Status Disiplin</SortableTh>
                    <th className="py-3 px-3.5">Rincian Tanggal, Jam & Alasan</th>
                    <SortableTh sortKey="teacher" currentSortKey={accumSort.key} currentSortDir={accumSort.dir} onSort={handleAccumSort}>Guru Terakhir Mengizinkan</SortableTh>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                  {paginatedAccumulation.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400 text-xs">
                        Tidak ada siswa yang tercatat pulang awal pada filter bulan ini.
                      </td>
                    </tr>
                  ) : (
                    paginatedAccumulation.map((item, idx) => {
                      const rankNum = (accumPage - 1) * accumPageSize + idx + 1;
                      return (
                        <tr key={item.studentId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-3 px-3.5 text-center font-mono font-bold text-slate-500">
                            #{rankNum}
                          </td>
                          <td className="py-3 px-3.5">
                            <span className="font-bold text-slate-900 dark:text-white block">
                              {item.studentName}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {item.nisn || item.nis || '-'}
                            </span>
                          </td>
                          <td className="py-3 px-3.5 whitespace-nowrap">
                            <StatusBadge variant="kelas" label={item.studentClass} size="xs" />
                          </td>
                          <td className="py-3 px-3.5 text-center whitespace-nowrap font-mono font-extrabold text-sm text-slate-900 dark:text-white">
                            {item.totalCount}x
                          </td>
                          <td className="py-3 px-3.5 text-center whitespace-nowrap">
                            {item.riskLevel === 'evaluasi_bk' ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                                Evaluasi BK (&gt;= 3x)
                              </span>
                            ) : item.riskLevel === 'pantau' ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                Pantau (2x)
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                Normal (1x)
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3.5 max-w-sm">
                            <div className="flex flex-wrap gap-1">
                              {item.entries.slice(0, 4).map(l => (
                                <span
                                  key={`${l.date}-${l.checkoutTime}`}
                                  className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono text-slate-700 dark:text-slate-300"
                                  title={`${l.date} ${l.checkoutTime} - ${l.reason} (${l.approvedByTeacher})`}
                                >
                                  {l.date.slice(8)}: {l.reason}
                                </span>
                              ))}
                              {item.entries.length > 4 && (
                                <span className="text-[10px] text-slate-400 font-semibold self-center">
                                  +{item.entries.length - 4} lagi
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3.5 whitespace-nowrap font-semibold text-slate-800 dark:text-slate-200">
                            {item.entries[0]?.approvedByTeacher || '-'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <TablePagination
              currentPage={accumPage}
              totalItems={filteredAccumulation.length}
              pageSize={accumPageSize}
              onPageChange={setAccumPage}
              onPageSizeChange={setAccumPageSize}
              itemName="siswa"
            />
          </div>
        </div>
      )}
    </div>
  );
};
