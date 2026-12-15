import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  FileSpreadsheet, 
  Download, 
  Printer, 
  ChevronDown, 
  CalendarDays, 
  CalendarRange, 
  Calendar, 
  Sliders, 
  Search, 
  RefreshCw, 
  Trash2, 
  Users, 
  Eye, 
  CheckCircle2, 
  Clock, 
  AlertTriangle,
  Info,
  Check,
  X
} from 'lucide-react';
import { Student, Teacher, SchoolSchedule, AttendanceRecord, PairedDailyAttendance } from '../../types';
import { AttendanceStorage, isStudentAttendance } from '../../lib/storage';
import { 
  exportAttendanceToExcel, 
  exportAttendanceToCSV, 
  printAttendanceReport, 
  pairAttendanceRecords, 
  ExportFilterMeta 
} from '../../lib/exportUtils';
import { formatToDDMMYYYY } from '../../lib/dateUtils';
import { TablePagination } from '../TablePagination';
import { BaseModal } from '../ui/BaseModal';
import { StatusBadge } from '../ui/StatusBadge';
import { SortableTh, toggleSortState } from '../ui/SortableTh';
import { useToast } from '../../context/ToastContext';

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

export interface StudentAttendanceRecapProps {
  schedule?: SchoolSchedule;
  canDelete?: boolean;
  canCleanData?: boolean;
  onManualCheckin?: () => void;
  showToast?: (message: string) => void;
}

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export const StudentAttendanceRecap: React.FC<StudentAttendanceRecapProps> = ({
  schedule: scheduleProp,
  canDelete = true,
  canCleanData = true,
  onManualCheckin,
  showToast: parentShowToast
}) => {
  const [schedule, setSchedule] = useState<SchoolSchedule>(() => scheduleProp || AttendanceStorage.getSchedule());
  const [students, setStudents] = useState<Student[]>(() => AttendanceStorage.getStudents());
  const [teachers, setTeachers] = useState<Teacher[]>(() => AttendanceStorage.getTeachers());
  const [classes, setClasses] = useState<string[]>(() => AttendanceStorage.getClasses());
  const [records, setRecords] = useState<AttendanceRecord[]>(() => AttendanceStorage.getAttendanceRecords());

  // Period state
  const [periodMode, setPeriodMode] = useState<'daily' | 'weekly' | 'monthly' | 'custom'>('daily');
  const [dailyDate, setDailyDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [weeklyRefDate, setWeeklyRefDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [month, setMonth] = useState<number>(() => new Date().getMonth() + 1);
  const [year, setYear] = useState<number>(() => new Date().getFullYear());
  const [customStartDate, setCustomStartDate] = useState<string>(
    () => new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [customEndDate, setCustomEndDate] = useState<string>(() => new Date().toISOString().split('T')[0]);

  // Filters & sorting
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [gateFilter, setGateFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Interactive Table Sort States
  type StudentDailySortKey = 'date' | 'nisn' | 'name' | 'class' | 'entryTime' | 'exitTime' | 'status';
  const [dailySort, setDailySort] = useState<{ key: StudentDailySortKey; dir: 'asc' | 'desc' }>({ key: 'date', dir: 'desc' });

  const handleDailySort = (key: string) => {
    setDailySort(prev => toggleSortState(prev.key, prev.dir, key as StudentDailySortKey, ['date', 'entryTime', 'exitTime']));
    setCurrentPage(1);
  };

  type StudentSummarySortKey = 'name' | 'nisn' | 'class' | 'present' | 'absent' | 'avgEntry' | 'onTime' | 'late';
  const [summarySort, setSummarySort] = useState<{ key: StudentSummarySortKey; dir: 'asc' | 'desc' }>({ key: 'name', dir: 'asc' });

  const handleSummarySort = (key: string) => {
    setSummarySort(prev => toggleSortState(prev.key, prev.dir, key as StudentSummarySortKey, ['present', 'absent', 'onTime', 'late']));
    setCurrentPage(1);
  };

  // Pagination & view mode
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [viewFormat, setViewFormat] = useState<'aggregated' | 'raw_logs'>('aggregated');
  const [selectedStudentDetail, setSelectedStudentDetail] = useState<PeriodicStudentSummary | null>(null);

  // Dropdown UI
  const [isExportDropdownOpen, setIsExportDropdownOpen] = useState<boolean>(false);

  // Global Toast Hook
  const { showToast, toast } = useToast();

  const notify = (msg: string) => {
    if (parentShowToast) {
      parentShowToast(msg);
    } else {
      showToast(msg);
    }
  };

  const loadData = () => {
    setStudents(AttendanceStorage.getStudents());
    setTeachers(AttendanceStorage.getTeachers());
    setClasses(AttendanceStorage.getClasses());
    setRecords(AttendanceStorage.getAttendanceRecords());
    if (!scheduleProp) {
      setSchedule(AttendanceStorage.getSchedule());
    }
  };

  useEffect(() => {
    if (scheduleProp) {
      setSchedule(scheduleProp);
    }
  }, [scheduleProp]);

  useEffect(() => {
    loadData();

    const unsubscribe = AttendanceStorage.subscribeToSync((evt) => {
      if (
        evt.type === 'ATTENDANCE_UPDATED' ||
        evt.type === 'STUDENTS_UPDATED' ||
        evt.type === 'TEACHERS_UPDATED' ||
        evt.type === 'CLASSES_UPDATED' ||
        evt.type === 'DAY_CHANGED' ||
        evt.type === 'DAILY_RECAP_SAVED'
      ) {
        loadData();
      }
      if (evt.type === 'SCHEDULE_UPDATED') {
        const sch = (evt.payload as SchoolSchedule) || AttendanceStorage.getSchedule();
        setSchedule(sch);
      }
    });

    return () => unsubscribe();
  }, []);

  // Ambil data absensi historis jika rentang berada di luar 7 hari terakhir
  useEffect(() => {
    let sDate = dailyDate;
    let eDate = dailyDate;
    if (periodMode === 'daily') {
      sDate = dailyDate;
      eDate = dailyDate;
    } else if (periodMode === 'weekly') {
      const ref = new Date(weeklyRefDate + 'T00:00:00');
      const day = ref.getDay();
      const diff = ref.getDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(ref.setDate(diff));
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      sDate = monday.toISOString().split('T')[0];
      eDate = sunday.toISOString().split('T')[0];
    } else if (periodMode === 'monthly') {
      const mStr = String(month).padStart(2, '0');
      const lastDay = new Date(year, month, 0).getDate();
      sDate = `${year}-${mStr}-01`;
      eDate = `${year}-${mStr}-${String(lastDay).padStart(2, '0')}`;
    } else if (periodMode === 'custom') {
      sDate = customStartDate <= customEndDate ? customStartDate : customEndDate;
      eDate = customStartDate <= customEndDate ? customEndDate : customStartDate;
    }
    if (sDate && eDate) {
      AttendanceStorage.fetchAttendanceByDateRange(sDate, eDate).then(fetched => {
        setRecords(fetched);
      }).catch(() => {});
    }
  }, [periodMode, dailyDate, weeklyRefDate, month, year, customStartDate, customEndDate]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [
    periodMode,
    dailyDate,
    weeklyRefDate,
    month,
    year,
    customStartDate,
    customEndDate,
    searchTerm,
    classFilter,
    gateFilter,
    typeFilter,
    statusFilter,
    dailySort,
    summarySort,
    viewFormat
  ]);

  // Dynamic unique classes
  const uniqueClasses = useMemo(() => {
    return Array.from(new Set([...classes, ...students.map(s => s.class)])).filter(Boolean).sort();
  }, [classes, students]);

  // Only student records
  const studentRecords = useMemo(() => {
    return records.filter(r => isStudentAttendance(r, students));
  }, [records, students]);

  // Effective Date Range and Period Labels
  const { effectiveStartDate, effectiveEndDate, periodTitleLabel, periodFilePrefix } = useMemo(() => {
    if (periodMode === 'daily') {
      const targetDate = dailyDate || new Date().toISOString().split('T')[0];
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

    if (periodMode === 'weekly') {
      const refDate = new Date((weeklyRefDate || new Date().toISOString().split('T')[0]) + 'T00:00:00');
      const dayOfWeek = refDate.getDay();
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

    if (periodMode === 'monthly') {
      const curYear = year || new Date().getFullYear();
      const curMonth = month || (new Date().getMonth() + 1);

      const monthStr = curMonth < 10 ? `0${curMonth}` : `${curMonth}`;
      const startStr = `${curYear}-${monthStr}-01`;

      const lastDay = new Date(curYear, curMonth, 0).getDate();
      const endStr = `${curYear}-${monthStr}-${lastDay < 10 ? `0${lastDay}` : lastDay}`;
      const monthName = MONTH_NAMES[curMonth - 1];

      return {
        effectiveStartDate: startStr,
        effectiveEndDate: endStr,
        periodTitleLabel: `Laporan Bulanan (${monthName} ${curYear})`,
        periodFilePrefix: `Rekap_Absensi_Bulanan_${monthName}_${curYear}`
      };
    }

    // Custom
    const startStr = customStartDate || new Date().toISOString().split('T')[0];
    const endStr = customEndDate || new Date().toISOString().split('T')[0];

    return {
      effectiveStartDate: startStr,
      effectiveEndDate: endStr,
      periodTitleLabel: `Laporan Periode (${startStr} s/d ${endStr})`,
      periodFilePrefix: `Rekap_Absensi_Periode_${startStr}_sd_${endStr}`
    };
  }, [periodMode, dailyDate, weeklyRefDate, month, year, customStartDate, customEndDate]);

  // Paired and Filtered Student Reports
  const filteredAndSortedReports: PairedDailyAttendance[] = useMemo(() => {
    const paired = pairAttendanceRecords(studentRecords, 'STUDENT', students, teachers);
    const query = searchTerm.trim().toLowerCase();

    const filtered = paired.filter(rec => {
      if (!isStudentAttendance(rec as any, students)) return false;

      const recDate = rec.dateFormatted;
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

      const matchesClass = classFilter === 'ALL' || rec.studentClass === classFilter;
      const matchesGate = gateFilter === 'ALL' || rec.entryGate === gateFilter || rec.exitGate === gateFilter;

      const matchesStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'TEPAT_WAKTU' && rec.entryStatus === 'TEPAT_WAKTU') ||
        (statusFilter === 'TERLAMBAT' && rec.entryStatus === 'TERLAMBAT') ||
        (statusFilter === 'PULANG' && rec.exitTime !== 'Belum Pulang');

      const matchesType =
        typeFilter === 'ALL' ||
        (typeFilter === 'MASUK' && rec.entryTime !== '-') ||
        (typeFilter === 'PULANG' && rec.exitTime !== 'Belum Pulang');

      return inDateRange && matchesSearch && matchesClass && matchesGate && matchesStatus && matchesType;
    });

    return filtered.sort((a, b) => {
      let comparison = 0;
      switch (dailySort.key) {
        case 'date': {
          const timeA = a.entryTimestamp || a.exitTimestamp || a.dateFormatted || '';
          const timeB = b.entryTimestamp || b.exitTimestamp || b.dateFormatted || '';
          comparison = timeA.localeCompare(timeB);
          break;
        }
        case 'nisn':
          comparison = (a.nisn || '').localeCompare(b.nisn || '', undefined, { numeric: true });
          break;
        case 'name':
          comparison = (a.studentName || '').localeCompare(b.studentName || '', 'id');
          break;
        case 'class':
          comparison = (a.studentClass || '').localeCompare(b.studentClass || '', 'id', { numeric: true });
          break;
        case 'entryTime': {
          const timeA = a.entryTimestamp || a.entryTime || '';
          const timeB = b.entryTimestamp || b.entryTime || '';
          comparison = timeA.localeCompare(timeB);
          break;
        }
        case 'exitTime': {
          const timeA = a.exitTimestamp || a.exitTime || '';
          const timeB = b.exitTimestamp || b.exitTime || '';
          comparison = timeA.localeCompare(timeB);
          break;
        }
        case 'status': {
          const statA = a.entryStatus || '';
          const statB = b.entryStatus || '';
          comparison = statA.localeCompare(statB);
          break;
        }
        default:
          comparison = 0;
      }
      return dailySort.dir === 'desc' ? -comparison : comparison;
    });
  }, [
    studentRecords,
    students,
    teachers,
    effectiveStartDate,
    effectiveEndDate,
    searchTerm,
    classFilter,
    gateFilter,
    statusFilter,
    typeFilter,
    dailySort
  ]);

  // Statistics summary for current filtered view
  const reportStats = useMemo(() => {
    const total = filteredAndSortedReports.length;
    const onTime = filteredAndSortedReports.filter(r => r.entryStatus === 'TEPAT_WAKTU').length;
    const late = filteredAndSortedReports.filter(r => r.entryStatus === 'TERLAMBAT').length;
    const checkouts = filteredAndSortedReports.filter(r => r.exitTime !== 'Belum Pulang').length;
    return { total, onTime, late, checkouts };
  }, [filteredAndSortedReports]);

  // Periodic Student Summary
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
      const onTimeCount = sortedLogs.filter(l => l.entryStatus === 'TEPAT_WAKTU').length;
      const lateCount = sortedLogs.filter(l => l.entryStatus === 'TERLAMBAT').length;
      const totalLateMinutes = sortedLogs.reduce((acc, l) => acc + (l.lateMinutes || 0), 0);
      const punctualityRate = totalPresent > 0 ? Number(((onTimeCount / totalPresent) * 100).toFixed(1)) : 0;

      let disciplineGrade: 'Sangat Baik' | 'Baik' | 'Cukup' | 'Perlu Pembinaan' = 'Sangat Baik';
      if (punctualityRate >= 95 && daysAbsent === 0) {
        disciplineGrade = 'Sangat Baik';
      } else if (punctualityRate >= 80 && daysAbsent <= 2) {
        disciplineGrade = 'Baik';
      } else if (punctualityRate >= 60 || daysAbsent <= 4) {
        disciplineGrade = 'Cukup';
      } else {
        disciplineGrade = 'Perlu Pembinaan';
      }

      const avgEntry = entryTimes.length > 0 ? entryTimes[0] : '-';
      const avgExit = exitTimes.length > 0 ? exitTimes[0] : '-';

      return {
        studentId: item.studentId,
        nisn: item.nisn,
        name: item.name,
        className: item.className,
        totalPresent,
        daysAbsent,
        totalEffectiveDays,
        averageEntryTime: avgEntry,
        averageExitTime: avgExit,
        onTimeCount,
        lateCount,
        totalLateMinutes,
        punctualityRate,
        disciplineGrade,
        dailyLogs: sortedLogs
      };
    });

    return summaries.sort((a, b) => {
      let comparison = 0;
      switch (summarySort.key) {
        case 'name':
          comparison = (a.name || '').localeCompare(b.name || '', 'id');
          break;
        case 'nisn':
          comparison = (a.nisn || '').localeCompare(b.nisn || '', undefined, { numeric: true });
          break;
        case 'class':
          comparison = (a.className || '').localeCompare(b.className || '', 'id', { numeric: true });
          break;
        case 'present':
          comparison = (a.totalPresent || 0) - (b.totalPresent || 0);
          break;
        case 'absent':
          comparison = (a.daysAbsent || 0) - (b.daysAbsent || 0);
          break;
        case 'avgEntry':
          comparison = (a.averageEntryTime || '').localeCompare(b.averageEntryTime || '');
          break;
        case 'onTime':
          comparison = (a.onTimeCount || 0) - (b.onTimeCount || 0);
          break;
        case 'late':
          comparison = (a.lateCount || 0) - (b.lateCount || 0);
          break;
        default:
          comparison = 0;
      }
      return summarySort.dir === 'desc' ? -comparison : comparison;
    });
  }, [filteredAndSortedReports, summarySort]);

  // Paginated items
  const paginatedReports = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredAndSortedReports.slice(start, start + pageSize);
  }, [filteredAndSortedReports, currentPage, pageSize]);

  const paginatedSummaries = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return periodicStudentSummaries.slice(start, start + pageSize);
  }, [periodicStudentSummaries, currentPage, pageSize]);

  // Export handlers
  const handleExportExcel = () => {
    if (filteredAndSortedReports.length === 0) {
      notify('Tidak ada data absensi untuk diekspor');
      return;
    }
    const isPeriod = periodMode !== 'daily';
    const filterMeta: ExportFilterMeta = {
      schoolName: schedule.schoolName,
      className: classFilter,
      periodLabel: periodTitleLabel,
      startDate: effectiveStartDate,
      endDate: effectiveEndDate,
      statusFilter,
      gateFilter,
      typeFilter,
      searchTerm,
      totalRecords: filteredAndSortedReports.length,
      onTimeCount: reportStats.onTime,
      lateCount: reportStats.late,
      isPeriodMode: isPeriod,
      customStudents: students
    };
    exportAttendanceToExcel(filteredAndSortedReports, periodFilePrefix, periodTitleLabel, filterMeta);
    notify(`Berhasil mengunduh Excel: ${periodTitleLabel} (${classFilter === 'ALL' ? 'Semua Kelas' : classFilter})`);
  };

  const handleExportCSV = () => {
    if (filteredAndSortedReports.length === 0) {
      notify('Tidak ada data absensi untuk diekspor');
      return;
    }
    const isPeriod = periodMode !== 'daily';
    const filterMeta: ExportFilterMeta = {
      schoolName: schedule.schoolName,
      className: classFilter,
      periodLabel: periodTitleLabel,
      startDate: effectiveStartDate,
      endDate: effectiveEndDate,
      statusFilter,
      gateFilter,
      typeFilter,
      searchTerm,
      totalRecords: filteredAndSortedReports.length,
      onTimeCount: reportStats.onTime,
      lateCount: reportStats.late,
      isPeriodMode: isPeriod,
      customStudents: students
    };
    exportAttendanceToCSV(filteredAndSortedReports, periodFilePrefix, filterMeta);
    notify(`Berhasil mengunduh CSV: ${periodTitleLabel}`);
  };

  const handlePrintReport = () => {
    if (filteredAndSortedReports.length === 0) {
      notify('Tidak ada data absensi untuk dicetak');
      return;
    }
    const isPeriod = periodMode !== 'daily';
    const filterMeta: ExportFilterMeta = {
      schoolName: schedule.schoolName,
      className: classFilter,
      periodLabel: periodTitleLabel,
      startDate: effectiveStartDate,
      endDate: effectiveEndDate,
      statusFilter,
      gateFilter,
      typeFilter,
      searchTerm,
      totalRecords: filteredAndSortedReports.length,
      onTimeCount: reportStats.onTime,
      lateCount: reportStats.late,
      isPeriodMode: isPeriod,
      customStudents: students
    };
    printAttendanceReport(
      filteredAndSortedReports,
      schedule.schoolName,
      `Rekap Absensi Siswa - ${periodTitleLabel}`,
      `Rentang Tanggal: ${formatToDDMMYYYY(effectiveStartDate)} s/d ${formatToDDMMYYYY(effectiveEndDate)} | Filter: ${classFilter === 'ALL' ? 'Semua Kelas' : classFilter}`,
      filterMeta
    );
  };

  // Data healing
  const handleAutoHealRecords = () => {
    const res = AttendanceStorage.autoHealAttendanceRecords();
    loadData();
    if (res.healedCount > 0) {
      notify(`Berhasil mencocokkan & melengkapi ${res.healedCount} data absensi yang sempat kosong!`);
    } else {
      notify('Semua data absensi sudah lengkap dan sesuai data siswa/guru!');
    }
  };

  const handleCleanOrphanRecords = () => {
    if (!window.confirm('Bersihkan catatan absensi kosong/tidak bertuan?')) return;
    const res = AttendanceStorage.cleanOrphanAttendanceRecords();
    loadData();
    notify(res.message);
  };

  // Single record deletion
  const handleDeletePairedRecord = async (rec: PairedDailyAttendance) => {
    if (!canDelete) return;
    const nameLabel = rec.studentName || `Kartu ${rec.rfidUid}`;
    if (!window.confirm(`Hapus catatan absensi untuk ${nameLabel} pada tanggal ${formatToDDMMYYYY(rec.dateFormatted)}?`)) return;

    if (rec.recordIds && rec.recordIds.length > 0) {
      const res = await AttendanceStorage.deleteAttendanceRecordByIds(rec.recordIds);
      loadData();
      notify(res.message);
    } else {
      const all = AttendanceStorage.getAttendanceRecords();
      const toDelete = all.filter(r => r.dateFormatted === rec.dateFormatted && ((rec.rfidUid && r.rfidUid === rec.rfidUid) || (rec.studentId && r.studentId === rec.studentId)));
      if (toDelete.length > 0) {
        const res = await AttendanceStorage.deleteAttendanceRecordByIds(toDelete.map(r => r.id));
        loadData();
        notify(res.message);
      }
    }
  };

  return (
    <div className="space-y-5 animate-view-fade w-full max-w-full min-w-0">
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

        {/* Action Buttons */}
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto shrink-0">
          {onManualCheckin && (
            <button
              type="button"
              onClick={onManualCheckin}
              className="w-full sm:w-auto h-10 px-3 sm:px-4 justify-center whitespace-nowrap text-xs sm:text-sm rounded-lg font-medium bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/60 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Presensi Manual</span>
            </button>
          )}

          {/* Download & Print Dropdown Menu */}
          <div className="relative w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setIsExportDropdownOpen(prev => !prev)}
              className="w-full sm:w-auto h-10 px-3 sm:px-4 justify-center whitespace-nowrap text-xs sm:text-sm rounded-lg font-medium bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
              title={`Ekspor atau cetak rekap absensi ${periodTitleLabel}`}
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Ekspor & Cetak</span>
              <ChevronDown className="w-3.5 h-3.5 text-emerald-100" />
            </button>

            {isExportDropdownOpen && (
              <>
                <div 
                  className="fixed inset-0 z-20" 
                  onClick={() => setIsExportDropdownOpen(false)} 
                />
                <div className="absolute right-0 mt-1.5 w-60 ui-card bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-1.5 z-30 space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsExportDropdownOpen(false);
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
                      setIsExportDropdownOpen(false);
                      handleExportCSV();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-sky-500 shrink-0" />
                    <div>
                      <div className="font-semibold">Download CSV</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">Pemisah koma spreadsheet</div>
                    </div>
                  </button>

                  <div className="h-px bg-slate-100 dark:bg-slate-800 my-1" />

                  <button
                    type="button"
                    onClick={() => {
                      setIsExportDropdownOpen(false);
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
      </div>

      {/* UNIFIED CONTROL HUB: PERIODE, TANGGAL & FILTER DATA ABSENSI */}
      <div className="ui-card p-4 sm:p-5 space-y-4 w-full max-w-full min-w-0 overflow-hidden">
        {/* ROW 1: MODE PERIODE & PEMILIH TANGGAL */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 w-full min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full min-w-0">
            {/* Segmented Mode Buttons */}
            <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 w-full sm:w-auto bg-slate-100 dark:bg-slate-800/90 p-1 rounded-lg border border-slate-200/80 dark:border-slate-700/80">
              <button
                type="button"
                onClick={() => setPeriodMode('daily')}
                className={`flex items-center justify-center whitespace-nowrap gap-1.5 px-2.5 py-1.5 sm:py-1 rounded-md text-xs transition-colors cursor-pointer ${
                  periodMode === 'daily'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>Harian</span>
              </button>
              <button
                type="button"
                onClick={() => setPeriodMode('weekly')}
                className={`flex items-center justify-center whitespace-nowrap gap-1.5 px-2.5 py-1.5 sm:py-1 rounded-md text-xs transition-colors cursor-pointer ${
                  periodMode === 'weekly'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium'
                }`}
              >
                <CalendarRange className="w-3.5 h-3.5" />
                <span>Mingguan</span>
              </button>
              <button
                type="button"
                onClick={() => setPeriodMode('monthly')}
                className={`flex items-center justify-center whitespace-nowrap gap-1.5 px-2.5 py-1.5 sm:py-1 rounded-md text-xs transition-colors cursor-pointer ${
                  periodMode === 'monthly'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Bulanan</span>
              </button>
              <button
                type="button"
                onClick={() => setPeriodMode('custom')}
                className={`flex items-center justify-center whitespace-nowrap gap-1.5 px-2.5 py-1.5 sm:py-1 rounded-md text-xs transition-colors cursor-pointer ${
                  periodMode === 'custom'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Rentang Kustom</span>
              </button>
            </div>

            {/* Date inputs per mode */}
            {periodMode === 'daily' && (
              <div className="flex items-center gap-1.5 w-full sm:w-auto">
                <input
                  type="date"
                  value={dailyDate}
                  onChange={(e) => setDailyDate(e.target.value)}
                  className="ui-input w-full sm:w-auto px-3 min-w-0 text-xs font-medium font-mono tabular-nums cursor-pointer"
                />
              </div>
            )}

            {periodMode === 'weekly' && (
              <div className="flex items-center gap-1.5 w-full sm:w-auto">
                <input
                  type="date"
                  value={weeklyRefDate}
                  onChange={(e) => setWeeklyRefDate(e.target.value)}
                  className="ui-input w-full sm:w-auto px-3 min-w-0 text-xs font-medium font-mono tabular-nums cursor-pointer"
                />
              </div>
            )}

            {periodMode === 'monthly' && (
              <div className="grid grid-cols-2 sm:flex items-center gap-1.5 w-full sm:w-auto">
                <select
                  value={month}
                  onChange={(e) => setMonth(Number(e.target.value))}
                  className="ui-input w-full sm:w-auto px-3 min-w-0 text-xs font-medium cursor-pointer"
                >
                  {MONTH_NAMES.map((m, idx) => (
                    <option key={m} value={idx + 1}>{m}</option>
                  ))}
                </select>
                <select
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="ui-input w-full sm:w-auto px-3 min-w-0 text-xs font-medium cursor-pointer font-mono tabular-nums"
                >
                  {[2025, 2026, 2027, 2028].map(y => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
            )}

            {periodMode === 'custom' && (
              <div className="grid grid-cols-[1fr_auto_1fr] sm:flex items-center gap-1.5 w-full sm:w-auto">
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="ui-input w-full sm:w-auto px-3 min-w-0 text-xs font-medium font-mono tabular-nums cursor-pointer"
                />
                <span className="text-xs text-slate-400 font-medium text-center">s/d</span>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="ui-input w-full sm:w-auto px-3 min-w-0 text-xs font-medium font-mono tabular-nums cursor-pointer"
                />
              </div>
            )}
          </div>
        </div>

        {/* ROW 2: FILTERS (CARI, KELAS, TITIK PINTU, TIPE TAP, STATUS) */}
        <div className="grid grid-cols-2 lg:grid-cols-12 gap-2.5 items-end w-full min-w-0">
          {/* Search */}
          <div className="col-span-2 lg:col-span-4 min-w-0 relative">
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Cari Data Siswa</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3 pointer-events-none" />
              <input
                type="text"
                placeholder="Cari nama, NISN, atau kelas..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="ui-input w-full pl-9 pr-3 text-xs font-medium"
              />
            </div>
          </div>

          {/* Filter Kelas */}
          <div className="col-span-1 lg:col-span-2 min-w-0">
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Filter Kelas</label>
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="ui-input w-full px-3 min-w-0 max-w-full text-xs font-medium cursor-pointer"
            >
              <option value="ALL">Semua Kelas</option>
              {uniqueClasses.map(cls => (
                <option key={cls} value={cls}>{cls}</option>
              ))}
            </select>
          </div>

          {/* Filter Titik Pintu */}
          <div className="col-span-1 lg:col-span-2 min-w-0">
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Filter Titik Pintu</label>
            <select
              value={gateFilter}
              onChange={(e) => setGateFilter(e.target.value)}
              className="ui-input w-full px-3 min-w-0 max-w-full text-xs font-medium cursor-pointer"
            >
              <option value="ALL">Semua Titik</option>
              <option value="pintu_depan">Pintu Depan</option>
              <option value="pintu_belakang">Pintu Belakang</option>
            </select>
          </div>

          {/* Filter Tipe Tap */}
          <div className="col-span-1 lg:col-span-2 min-w-0">
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Filter Tipe Tap</label>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="ui-input w-full px-3 min-w-0 max-w-full text-xs font-medium cursor-pointer"
            >
              <option value="ALL">Semua Tipe</option>
              <option value="MASUK">Absen Masuk</option>
              <option value="PULANG">Absen Pulang</option>
            </select>
          </div>

          {/* Filter Status */}
          <div className="col-span-1 lg:col-span-2 min-w-0">
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Filter Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="ui-input w-full px-3 min-w-0 max-w-full text-xs font-medium cursor-pointer"
            >
              <option value="ALL">Semua Status</option>
              <option value="TEPAT_WAKTU">Tepat Waktu</option>
              <option value="TERLAMBAT">Terlambat</option>
              <option value="PULANG">Pulang</option>
            </select>
          </div>
        </div>
      </div>

      {/* STRIP RINGKASAN DATA ABSENSI */}
      <div className="ui-card px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between sm:justify-start gap-3 sm:gap-6 text-xs text-slate-600 dark:text-slate-300 w-full max-w-full min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-slate-500 dark:text-slate-400 font-medium">Total Rekam:</span>
          <span className="text-slate-900 dark:text-white font-bold font-mono tabular-nums text-sm">{reportStats.total}</span>
        </div>
        <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">•</span>
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          <span className="text-slate-500 dark:text-slate-400 font-medium">Tepat Waktu:</span>
          <span className="text-emerald-600 dark:text-emerald-400 font-bold font-mono tabular-nums text-sm">{reportStats.onTime}</span>
        </div>
        <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">•</span>
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-amber-500" />
          <span className="text-slate-500 dark:text-slate-400 font-medium">Terlambat:</span>
          <span className="text-amber-600 dark:text-amber-400 font-bold font-mono tabular-nums text-sm">{reportStats.late}</span>
        </div>
        <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">•</span>
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-blue-500" />
          <span className="text-slate-500 dark:text-slate-400 font-medium">Absen Pulang:</span>
          <span className="text-blue-600 dark:text-blue-400 font-bold font-mono tabular-nums text-sm">{reportStats.checkouts}</span>
        </div>
      </div>

      {/* PENGURUTAN DATA & TOMBOL AKSI TERPADU */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 w-full max-w-full min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Data Clean / Heal Tools (if authorized) */}
          {canCleanData && (
            <>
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
            </>
          )}

          {/* View Format Toggle (if not daily mode) */}
          {periodMode !== 'daily' && (
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/90 p-1 rounded-lg border border-slate-200/80 dark:border-slate-700/80">
              <button
                type="button"
                onClick={() => {
                  setViewFormat('aggregated');
                  setCurrentPage(1);
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  viewFormat === 'aggregated'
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
                  setViewFormat('raw_logs');
                  setCurrentPage(1);
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  viewFormat === 'raw_logs'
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
          {periodMode !== 'daily' && viewFormat === 'aggregated'
            ? `Total: ${periodicStudentSummaries.length} siswa`
            : `Total: ${filteredAndSortedReports.length} baris`}
        </span>
      </div>

      {/* VIEW FORMAT 1: AGGREGATED STUDENT SUMMARY */}
      {periodMode !== 'daily' && viewFormat === 'aggregated' ? (
        <div className="ui-card overflow-hidden">
          <div className="w-full overflow-x-auto overscroll-x-contain">
            <table className="w-full text-left text-xs min-w-max text-slate-600 dark:text-slate-300">
              <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 text-center w-12 text-[11px] font-semibold uppercase tracking-wider">No</th>
                  <SortableTh sortKey="name" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort}>Nama Siswa</SortableTh>
                  <SortableTh sortKey="nisn" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort}>NISN</SortableTh>
                  <SortableTh sortKey="class" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort}>Kelas</SortableTh>
                  <SortableTh sortKey="present" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort} align="center">Hadir</SortableTh>
                  <SortableTh sortKey="absent" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort} align="center">Tidak Hadir</SortableTh>
                  <th className="py-3 px-4 text-center text-[11px] font-semibold uppercase tracking-wider">Total Hari</th>
                  <SortableTh sortKey="avgEntry" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort} align="center">Rata-rata Masuk</SortableTh>
                  <SortableTh sortKey="onTime" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort} align="center">Tepat Waktu</SortableTh>
                  <SortableTh sortKey="late" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort} align="center">Terlambat</SortableTh>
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
                    const rowIdx = (currentPage - 1) * pageSize + idx + 1;
                    return (
                      <tr key={summary.studentId} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-3.5 px-4 text-center text-slate-400 font-mono tabular-nums">{rowIdx}</td>
                        <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-white whitespace-nowrap min-w-[180px]">
                          {summary.name}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="font-mono text-xs px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                            {summary.nisn || '-'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <StatusBadge variant="kelas" label={summary.className} size="sm" />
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
                          <StatusBadge 
                            variant={
                              summary.disciplineGrade === 'Sangat Baik' ? 'hadir' :
                              summary.disciplineGrade === 'Baik' ? 'pulang' :
                              summary.disciplineGrade === 'Cukup' ? 'terlambat' : 'alpha'
                            } 
                            label={summary.disciplineGrade} 
                            size="sm" 
                          />
                        </td>
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setSelectedStudentDetail(summary)}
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
            currentPage={currentPage}
            totalItems={periodicStudentSummaries.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            itemName="siswa"
          />
        </div>
      ) : (
        /* VIEW FORMAT 2: RAW DAILY ATTENDANCE LOGS */
        <div className="ui-card overflow-hidden">
          <div className="w-full overflow-x-auto overscroll-x-contain">
            <table className="w-full text-left text-xs min-w-max text-slate-600 dark:text-slate-300">
              <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 text-center text-[11px] font-semibold uppercase tracking-wider">No</th>
                  <SortableTh sortKey="date" currentSortKey={dailySort.key} currentSortDir={dailySort.dir} onSort={handleDailySort}>Tanggal</SortableTh>
                  <SortableTh sortKey="nisn" currentSortKey={dailySort.key} currentSortDir={dailySort.dir} onSort={handleDailySort}>NISN</SortableTh>
                  <SortableTh sortKey="name" currentSortKey={dailySort.key} currentSortDir={dailySort.dir} onSort={handleDailySort}>Nama Siswa</SortableTh>
                  <SortableTh sortKey="class" currentSortKey={dailySort.key} currentSortDir={dailySort.dir} onSort={handleDailySort}>Kelas</SortableTh>
                  <SortableTh sortKey="entryTime" currentSortKey={dailySort.key} currentSortDir={dailySort.dir} onSort={handleDailySort}>Tap Masuk</SortableTh>
                  <SortableTh sortKey="exitTime" currentSortKey={dailySort.key} currentSortDir={dailySort.dir} onSort={handleDailySort}>Tap Pulang</SortableTh>
                  <SortableTh sortKey="status" currentSortKey={dailySort.key} currentSortDir={dailySort.dir} onSort={handleDailySort}>Status Kehadiran</SortableTh>
                  <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider">Keterangan</th>
                  {canDelete && (
                    <th className="py-3 px-4 text-center text-[11px] font-semibold uppercase tracking-wider">Aksi</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filteredAndSortedReports.length === 0 ? (
                  <tr>
                    <td colSpan={canDelete ? 10 : 9} className="py-12 text-center text-slate-400 dark:text-slate-500 text-sm">
                      Tidak ada data absensi untuk periode atau filter yang dipilih.
                    </td>
                  </tr>
                ) : (
                  paginatedReports.map((rec, idx) => {
                    const rowIdx = (currentPage - 1) * pageSize + idx + 1;
                    const isLate = rec.entryStatus === 'TERLAMBAT';

                    return (
                      <tr key={rec.id} className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${rec.isOrphan ? 'bg-amber-50/40 dark:bg-amber-950/20' : ''}`}>
                        <td className="py-3.5 px-4 text-center text-slate-400 font-mono tabular-nums">{rowIdx}</td>
                        <td className="py-3.5 px-4 font-mono whitespace-nowrap text-slate-600 dark:text-slate-300 tabular-nums">
                          {formatToDDMMYYYY(rec.dateFormatted)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="font-mono text-xs px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                            {rec.nisn || '-'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-semibold whitespace-nowrap min-w-[180px]">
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
                        <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          <StatusBadge variant="kelas" label={rec.studentClass || '-'} size="sm" />
                        </td>

                        {/* Tap Masuk */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <span className={`font-mono font-semibold text-xs tabular-nums ${isLate ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                                {rec.entryTime !== '-' ? `${rec.entryTime} WIB` : '-'}
                              </span>
                              {rec.entryStatus !== 'BELUM_HADIR' && (
                                <StatusBadge
                                  variant={isLate ? 'terlambat' : 'hadir'}
                                  label={rec.entryStatus === 'TEPAT_WAKTU' ? 'TEPAT' : `+${rec.lateMinutes || 0}m`}
                                  size="sm"
                                />
                              )}
                            </div>
                            {rec.entryGate && rec.entryGate !== '-' && (
                              <span className="text-[10px] text-slate-400 block capitalize">{rec.entryGate === 'pintu_depan' ? 'Pintu Depan' : rec.entryGate === 'pintu_belakang' ? 'Pintu Belakang' : rec.entryGate}</span>
                            )}
                          </div>
                        </td>

                        {/* Tap Pulang */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {rec.exitTime !== 'Belum Pulang' ? (
                                <>
                                  <span className="font-mono font-semibold text-blue-600 dark:text-blue-400 text-xs tabular-nums">
                                    {rec.exitTime} WIB
                                  </span>
                                  {rec.isEarlyCheckout && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                                      Pulang Awal ({rec.earlyCheckoutReason || 'Izin'})
                                    </span>
                                  )}
                                </>
                              ) : (
                                <StatusBadge variant="netral" label="Belum Pulang" size="sm" />
                              )}
                            </div>
                            {rec.exitGate && rec.exitGate !== '-' && (
                              <span className="text-[10px] text-slate-400 block capitalize">{rec.exitGate === 'pintu_depan' ? 'Pintu Depan' : rec.exitGate === 'pintu_belakang' ? 'Pintu Belakang' : rec.exitGate}</span>
                            )}
                          </div>
                        </td>

                        {/* Status Kehadiran */}
                        <td className="py-3.5 px-4 font-semibold whitespace-nowrap">
                          {rec.entryStatus === 'TEPAT_WAKTU' ? (
                            <StatusBadge
                              variant="hadir"
                              label="Tepat Waktu"
                              dot
                              size="sm"
                            />
                          ) : rec.entryStatus === 'TERLAMBAT' ? (
                            <StatusBadge
                              variant="terlambat"
                              label={`Terlambat${rec.lateMinutes ? ` (+${rec.lateMinutes}m)` : ''}`}
                              dot
                              size="sm"
                            />
                          ) : rec.isEarlyCheckout ? (
                            <StatusBadge
                              variant="hadir"
                              label="Hadir (Pulang Awal)"
                              dot
                              size="sm"
                            />
                          ) : (
                            <StatusBadge
                              variant="netral"
                              label={rec.summaryStatus || 'Belum Hadir'}
                              dot
                              size="sm"
                            />
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 text-[11px] max-w-xs">
                          {rec.isEarlyCheckout ? (
                            <div className="space-y-0.5">
                              <span className="font-semibold text-slate-700 dark:text-slate-300 block">
                                {rec.earlyCheckoutReason || 'Pulang Lebih Awal'}
                              </span>
                              <span className="text-[10px] text-slate-400 block">
                                Disetujui: {rec.approvedBy || 'Petugas'} ({rec.earlyCheckoutMethod === 'pre_approval_ticket' ? 'Tiket HP' : rec.earlyCheckoutMethod === 'dual_tap_teacher' ? 'Dual-Tap Guru' : 'Manual'})
                              </span>
                              {rec.notes && <span className="text-[10px] italic block text-slate-400 truncate">{rec.notes}</span>}
                            </div>
                          ) : (
                            <span className="truncate block">{rec.notes || '-'}</span>
                          )}
                        </td>

                        {/* Action Column */}
                        {canDelete && (
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleDeletePairedRecord(rec)}
                              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                              title="Hapus baris absensi ini"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <TablePagination
            currentPage={currentPage}
            totalItems={filteredAndSortedReports.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            itemName="catatan absensi"
          />
        </div>
      )}

      {/* STUDENT PERIODIC DETAIL MODAL (USING BASEMODAL) */}
      {selectedStudentDetail && (
        <BaseModal
          isOpen={true}
          onClose={() => setSelectedStudentDetail(null)}
          title={`Detail Presensi Siswa: ${selectedStudentDetail.name}`}
          subtitle={`NISN: ${selectedStudentDetail.nisn || '-'} · Kelas: ${selectedStudentDetail.className} · ${periodTitleLabel}`}
          icon={<Users className="w-5 h-5" />}
          size="xl"
          footer={
            <button
              type="button"
              onClick={() => setSelectedStudentDetail(null)}
              className="h-9 px-4 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer shadow-xs"
            >
              Tutup
            </button>
          }
        >
          {/* Summary Stat Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
              <span className="text-[10px] text-slate-400 uppercase font-semibold">Total Hadir</span>
              <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">{selectedStudentDetail.totalPresent} Hari</p>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
              <span className="text-[10px] text-slate-400 uppercase font-semibold">Tepat Waktu</span>
              <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">{selectedStudentDetail.onTimeCount} Hari ({selectedStudentDetail.punctualityRate}%)</p>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
              <span className="text-[10px] text-slate-400 uppercase font-semibold">Terlambat</span>
              <p className="text-xl font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums">{selectedStudentDetail.lateCount} Hari</p>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
              <span className="text-[10px] text-slate-400 uppercase font-semibold">Total Telat</span>
              <p className="text-xl font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums">+{selectedStudentDetail.totalLateMinutes} m</p>
            </div>
          </div>

          {/* Daily Logs Table */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              Catatan Presensi Harian ({selectedStudentDetail.dailyLogs.length} Catatan)
            </h4>
            <div className="w-full overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
              <table className="w-full text-left text-xs min-w-max text-slate-600 dark:text-slate-300">
                <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 font-semibold text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2.5 px-3">Tanggal</th>
                    <th className="py-2.5 px-3">Tap Masuk</th>
                    <th className="py-2.5 px-3">Tap Pulang</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Titik Pintu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-sans">
                  {selectedStudentDetail.dailyLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">Belum ada catatan presensi</td>
                    </tr>
                  ) : (
                    selectedStudentDetail.dailyLogs.map(log => (
                      <tr key={log.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                        <td className="py-2.5 px-3 font-mono tabular-nums">{formatToDDMMYYYY(log.dateFormatted)}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums font-semibold">
                          {log.entryTime !== '-' ? `${log.entryTime} WIB` : '-'}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">
                          {log.exitTime !== 'Belum Pulang' ? `${log.exitTime} WIB` : <span className="text-slate-400">Belum Pulang</span>}
                        </td>
                        <td className="py-2.5 px-3">
                          <StatusBadge 
                            variant={log.entryStatus === 'TEPAT_WAKTU' ? 'hadir' : log.entryStatus === 'TERLAMBAT' ? 'terlambat' : 'netral'} 
                            label={log.entryStatus === 'TEPAT_WAKTU' ? 'Tepat Waktu' : log.entryStatus === 'TERLAMBAT' ? `Terlambat +${log.lateMinutes}m` : 'Hadir'} 
                            size="sm" 
                          />
                        </td>
                        <td className="py-2.5 px-3 text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                          {log.entryGate === 'pintu_depan' ? 'Pintu Depan' : log.entryGate === 'pintu_belakang' ? 'Pintu Belakang' : log.entryGate || '-'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </BaseModal>
      )}
    </div>
  );
};
