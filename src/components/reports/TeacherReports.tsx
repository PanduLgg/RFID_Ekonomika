import React, { useState, useMemo, useEffect } from 'react';
import { Teacher, SchoolSchedule, AttendanceRecord } from '../../types';
import { AttendanceStorage, isTeacherAttendance } from '../../lib/storage';
import {
  exportTeacherAttendanceToExcel,
  exportTeacherAttendanceToCSV,
  printTeacherAttendanceReport,
  pairAttendanceRecords,
  aggregateTeacherPeriodAttendance,
  ExportFilterMeta
} from '../../lib/exportUtils';
import { formatToDDMMYYYY, formatLocalYYYYMMDD } from '../../lib/dateUtils';
import {
  FileSpreadsheet,
  Download,
  Printer,
  Calendar,
  CalendarDays,
  CalendarRange,
  Search,
  Users,
  CheckCircle2,
  Clock,
  ChevronDown,
  TrendingUp,
  Trophy,
  BarChart3,
  UserCheck
} from 'lucide-react';
import { TablePagination } from '../ui/TablePagination';
import { SortableTh, toggleSortState } from '../ui/SortableTh';
import { PageHeader } from '../ui/PageHeader';
import { UserAvatar } from '../ui/UserAvatar';

interface TeacherReportsProps {
  schedule: SchoolSchedule;
  showToast: (msg: string) => void;
  onNavigateTab: (tab: 'reports' | 'teacher_reports' | 'backup') => void;
}

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const formatMinutesToHours = (minutes: number): string => {
  if (!minutes || minutes <= 0) return '0 menit';
  const hours = Math.floor(minutes / 60);
  const remainingMins = minutes % 60;
  if (hours === 0) return `${remainingMins} menit`;
  if (remainingMins === 0) return `${hours} jam`;
  return `${hours} jam ${remainingMins} menit`;
};

const formatMinutesToShortHours = (minutes: number): string => {
  if (!minutes || minutes <= 0) return '-';
  const hours = Math.floor(minutes / 60);
  const remainingMins = minutes % 60;
  if (hours === 0) return `${remainingMins}m`;
  if (remainingMins === 0) return `${hours}j`;
  return `${hours}j ${remainingMins}m`;
};

const parseTimeToMinutes = (t?: string): number | null => {
  if (!t) return null;
  const match = t.match(/(\d{1,2}):(\d{2})/);
  if (!match) return null;
  return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
};

interface UnifiedDailyTeacherRow {
  id: string;
  dateFormatted: string;
  teacherId: string;
  teacherName: string;
  nip: string;
  teacherPosition: string;
  rfidUid: string;
  entryTime: string;
  entryGate: string;
  exitTime: string;
  exitGate: string;
  durationMinutes: number;
  status: 'HADIR_LENGKAP' | 'HADIR_MASUK' | 'BELUM_HADIR';
}

export const TeacherReports: React.FC<TeacherReportsProps> = ({
  schedule,
  showToast
}) => {
  const [teachers, setTeachers] = useState<Teacher[]>(() => AttendanceStorage.getTeachers());
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>(() => AttendanceStorage.getAttendanceRecords());

  useEffect(() => {
    const unsub = AttendanceStorage.subscribeToSync(() => {
      setTeachers(AttendanceStorage.getTeachers());
      setAttendanceRecords(AttendanceStorage.getAttendanceRecords());
    });
    return () => unsub();
  }, []);

  // Format Tampilan: 'daily_logs' (Kehadiran & Log Harian) atau 'periodic_summary' (Rekap Periode & Jam Kerja)
  const [reportViewFormat, setReportViewFormat] = useState<'daily_logs' | 'periodic_summary'>('daily_logs');
  const [isExportOpen, setIsExportOpen] = useState(false);

  // Period Selector Mode (tanpa rentang kustom untuk menjaga kuota Firestore reads)
  const [reportPeriodMode, setReportPeriodMode] = useState<'daily' | 'weekly' | 'monthly'>('daily');

  const todayStr = formatLocalYYYYMMDD();
  const yesterdayStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return formatLocalYYYYMMDD(d);
  }, []);

  // Daily Mode: Single Day
  const [reportDailyDate, setReportDailyDate] = useState<string>(todayStr);

  // Weekly Mode: Reference Date for Week
  const [reportWeeklyRefDate, setReportWeeklyRefDate] = useState<string>(todayStr);

  // Monthly Mode: Month & Year
  const [reportMonth, setReportMonth] = useState<number>(new Date().getMonth() + 1);
  const [reportYear, setReportYear] = useState<number>(new Date().getFullYear());

  // Filters (tanpa status terlambat — guru & karyawan jadwal fleksibel)
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'HADIR_LENGKAP' | 'HADIR_MASUK' | 'BELUM_HADIR'>('ALL');

  // Interactive Table Sort States
  type TeacherDailySortKey = 'date' | 'name' | 'nip' | 'entryTime' | 'exitTime' | 'duration' | 'status';
  const [logSort, setLogSort] = useState<{ key: TeacherDailySortKey; dir: 'asc' | 'desc' }>({ key: 'entryTime', dir: 'desc' });

  const handleLogSort = (key: string) => {
    setLogSort(prev => toggleSortState(prev.key, prev.dir, key as TeacherDailySortKey, ['date', 'entryTime', 'exitTime', 'duration']));
    setCurrentPage(1);
  };

  type TeacherSummarySortKey = 'nip' | 'name' | 'position' | 'present' | 'absent' | 'hours' | 'avgHours' | 'rate';
  const [summarySort, setSummarySort] = useState<{ key: TeacherSummarySortKey; dir: 'asc' | 'desc' }>({ key: 'hours', dir: 'desc' });

  const handleSummarySort = (key: string) => {
    setSummarySort(prev => toggleSortState(prev.key, prev.dir, key as TeacherSummarySortKey, ['present', 'absent', 'hours', 'avgHours', 'rate']));
    setCurrentPage(1);
  };

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Auto-reset page when period or filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [reportPeriodMode, reportDailyDate, reportWeeklyRefDate, reportMonth, reportYear, searchTerm, statusFilter, logSort, summarySort, reportViewFormat]);

  // Reset BELUM_HADIR filter if switching away from daily mode
  useEffect(() => {
    if (reportPeriodMode !== 'daily' && statusFilter === 'BELUM_HADIR') {
      setStatusFilter('ALL');
    }
  }, [reportPeriodMode, statusFilter]);

  // Calculate effective date bounds and labels
  const { effectiveStartDate, effectiveEndDate, periodTitleLabel, periodFilePrefix } = useMemo(() => {
    if (reportPeriodMode === 'daily') {
      const targetDate = reportDailyDate || formatLocalYYYYMMDD();
      return {
        effectiveStartDate: targetDate,
        effectiveEndDate: targetDate,
        periodTitleLabel: `Harian (${formatToDDMMYYYY(targetDate)})`,
        periodFilePrefix: `Harian_Guru_${formatToDDMMYYYY(targetDate)}`
      };
    }

    if (reportPeriodMode === 'weekly') {
      const ref = reportWeeklyRefDate ? new Date(reportWeeklyRefDate) : new Date();
      const day = ref.getDay(); // 0 = Sunday
      const diffToMonday = ref.getDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(ref.setDate(diffToMonday));
      const saturday = new Date(monday);
      saturday.setDate(monday.getDate() + 5);

      const startStr = formatLocalYYYYMMDD(monday);
      const endStr = formatLocalYYYYMMDD(saturday);

      return {
        effectiveStartDate: startStr,
        effectiveEndDate: endStr,
        periodTitleLabel: `Mingguan (${formatToDDMMYYYY(startStr)} s/d ${formatToDDMMYYYY(endStr)})`,
        periodFilePrefix: `Mingguan_Guru_${formatToDDMMYYYY(startStr)}_sd_${formatToDDMMYYYY(endStr)}`
      };
    }

    const startStr = `${reportYear}-${String(reportMonth).padStart(2, '0')}-01`;
    const lastDay = new Date(reportYear, reportMonth, 0).getDate();
    const endStr = `${reportYear}-${String(reportMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

    return {
      effectiveStartDate: startStr,
      effectiveEndDate: endStr,
      periodTitleLabel: `Bulanan (${MONTH_NAMES[reportMonth - 1]} ${reportYear})`,
      periodFilePrefix: `Bulanan_Guru_${reportYear}_${String(reportMonth).padStart(2, '0')}`
    };
  }, [reportPeriodMode, reportDailyDate, reportWeeklyRefDate, reportMonth, reportYear]);

  // Ambil data absensi historis dari Firestore jika di luar jendela 7 hari terakhir
  useEffect(() => {
    if (effectiveStartDate && effectiveEndDate) {
      AttendanceStorage.fetchAttendanceByDateRange(effectiveStartDate, effectiveEndDate).then(fetched => {
        setAttendanceRecords(fetched);
      }).catch(() => {});
    }
  }, [effectiveStartDate, effectiveEndDate]);

  // Filter raw records for teachers in date range (without search filter so exports/totals stay consistent)
  const dateRangeTeacherRecords = useMemo(() => {
    return attendanceRecords.filter(r => {
      if (!isTeacherAttendance(r, teachers)) return false;
      const recDate = r.dateFormatted || (r.timestamp ? r.timestamp.split('T')[0] : '');
      if (effectiveStartDate && recDate < effectiveStartDate) return false;
      if (effectiveEndDate && recDate > effectiveEndDate) return false;
      return true;
    });
  }, [attendanceRecords, teachers, effectiveStartDate, effectiveEndDate]);

  // Paired records for export & daily log base
  const pairedTeacherRecords = useMemo(() => {
    return pairAttendanceRecords(dateRangeTeacherRecords, 'TEACHER', undefined, teachers);
  }, [dateRangeTeacherRecords, teachers]);

  // Unified Daily/Log Rows (includes "Belum Hadir" teachers when in Harian mode)
  const unifiedDailyRows = useMemo<UnifiedDailyTeacherRow[]>(() => {
    const mappedPaired: UnifiedDailyTeacherRow[] = pairedTeacherRecords.map((item) => {
      const hasEntry = Boolean(item.entryTime && item.entryTime !== '-' && !item.entryTime.toLowerCase().includes('belum'));
      const hasExit = Boolean(item.exitTime && item.exitTime !== 'Belum Pulang' && item.exitTime !== '-');
      let durationMinutes = item.workDurationMinutes || 0;
      if (!durationMinutes && hasEntry && hasExit) {
        const inM = parseTimeToMinutes(item.entryTime);
        const outM = parseTimeToMinutes(item.exitTime);
        if (inM !== null && outM !== null && outM > inM) {
          durationMinutes = outM - inM;
        }
      }

      const status: UnifiedDailyTeacherRow['status'] = hasExit
        ? 'HADIR_LENGKAP'
        : hasEntry
          ? 'HADIR_MASUK'
          : 'BELUM_HADIR';

      return {
        id: item.id,
        dateFormatted: item.dateFormatted,
        teacherId: item.teacherId || item.id,
        teacherName: item.teacherName || 'Guru / PTK',
        nip: item.nip || '-',
        teacherPosition: item.teacherPosition || 'PTK',
        rfidUid: item.rfidUid || '-',
        entryTime: hasEntry ? item.entryTime : '-',
        entryGate: hasEntry ? (item.entryGate || 'Pintu Utama') : '-',
        exitTime: hasExit ? item.exitTime : '-',
        exitGate: hasExit ? (item.exitGate || 'Pintu Utama') : '-',
        durationMinutes,
        status
      };
    });

    // In daily mode, include teachers who haven't tapped in yet so staff can monitor everyone in one place
    let combined = mappedPaired;
    if (reportPeriodMode === 'daily') {
      const presentKeys = new Set<string>();
      mappedPaired.forEach(r => {
        if (r.teacherId) presentKeys.add(r.teacherId);
        if (r.nip && r.nip !== '-') presentKeys.add(r.nip);
        if (r.teacherName) presentKeys.add(r.teacherName.toLowerCase());
      });

      const absentRows: UnifiedDailyTeacherRow[] = teachers
        .filter(t => !presentKeys.has(t.id) && !(t.nip && presentKeys.has(t.nip)) && !presentKeys.has(t.name.toLowerCase()))
        .map(t => ({
          id: `absent_${effectiveStartDate}_${t.id}`,
          dateFormatted: effectiveStartDate,
          teacherId: t.id,
          teacherName: t.name,
          nip: t.nip || '-',
          teacherPosition: t.position || 'PTK',
          rfidUid: t.rfidUid || '-',
          entryTime: '-',
          entryGate: '-',
          exitTime: '-',
          exitGate: '-',
          durationMinutes: 0,
          status: 'BELUM_HADIR'
        }));

      combined = [...mappedPaired, ...absentRows];
    }

    // Apply search & status filter
    const q = searchTerm.trim().toLowerCase();
    const filtered = combined.filter(row => {
      if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
      if (q) {
        const matchName = row.teacherName.toLowerCase().includes(q);
        const matchNip = row.nip.toLowerCase().includes(q);
        const matchPos = row.teacherPosition.toLowerCase().includes(q);
        const matchRfid = row.rfidUid.toLowerCase().includes(q);
        if (!matchName && !matchNip && !matchPos && !matchRfid) return false;
      }
      return true;
    });

    return filtered.sort((a, b) => {
      let comparison = 0;
      switch (logSort.key) {
        case 'date': {
          const timeA = (a.dateFormatted || '') + (a.entryTime === '-' ? '' : a.entryTime);
          const timeB = (b.dateFormatted || '') + (b.entryTime === '-' ? '' : b.entryTime);
          comparison = timeA.localeCompare(timeB);
          break;
        }
        case 'name':
          comparison = a.teacherName.localeCompare(b.teacherName, 'id');
          break;
        case 'nip':
          comparison = a.nip.localeCompare(b.nip, undefined, { numeric: true });
          break;
        case 'entryTime': {
          const timeA = a.entryTime === '-' ? '' : `${a.dateFormatted}_${a.entryTime}`;
          const timeB = b.entryTime === '-' ? '' : `${b.dateFormatted}_${b.entryTime}`;
          comparison = timeA.localeCompare(timeB);
          break;
        }
        case 'exitTime': {
          const timeA = a.exitTime === '-' ? '' : `${a.dateFormatted}_${a.exitTime}`;
          const timeB = b.exitTime === '-' ? '' : `${b.dateFormatted}_${b.exitTime}`;
          comparison = timeA.localeCompare(timeB);
          break;
        }
        case 'duration':
          comparison = a.durationMinutes - b.durationMinutes;
          break;
        case 'status':
          comparison = a.status.localeCompare(b.status);
          break;
        default:
          comparison = 0;
      }
      return logSort.dir === 'desc' ? -comparison : comparison;
    });
  }, [pairedTeacherRecords, teachers, reportPeriodMode, effectiveStartDate, searchTerm, statusFilter, logSort]);

  // Aggregate Periodic Summary for Teachers (with work hours & without late status)
  const periodicTeacherSummary = useMemo(() => {
    const aggregated = aggregateTeacherPeriodAttendance(dateRangeTeacherRecords, teachers);
    let list = aggregated.summaries;

    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase();
      list = list.filter(s =>
        (s.teacherName && s.teacherName.toLowerCase().includes(q)) ||
        (s.nip && s.nip.toLowerCase().includes(q)) ||
        (s.teacherPosition && s.teacherPosition.toLowerCase().includes(q))
      );
    }

    const sortedList = [...list].sort((a, b) => {
      let comparison = 0;
      switch (summarySort.key) {
        case 'nip':
          comparison = (a.nip || '').localeCompare(b.nip || '', undefined, { numeric: true });
          break;
        case 'name':
          comparison = (a.teacherName || '').localeCompare(b.teacherName || '', 'id');
          break;
        case 'position':
          comparison = (a.teacherPosition || '').localeCompare(b.teacherPosition || '', 'id');
          break;
        case 'present':
          comparison = (a.daysPresent || 0) - (b.daysPresent || 0);
          break;
        case 'absent':
          comparison = (a.daysAbsent || 0) - (b.daysAbsent || 0);
          break;
        case 'hours':
          comparison = (a.totalWorkingMinutes || 0) - (b.totalWorkingMinutes || 0);
          break;
        case 'avgHours':
          comparison = (a.avgDailyMinutes || 0) - (b.avgDailyMinutes || 0);
          break;
        case 'rate':
          comparison = (a.attendancePercentage || 0) - (b.attendancePercentage || 0);
          break;
        default:
          comparison = 0;
      }
      return summarySort.dir === 'desc' ? -comparison : comparison;
    });

    return {
      ...aggregated,
      summaries: sortedList
    };
  }, [dateRangeTeacherRecords, teachers, searchTerm, summarySort]);

  // Top 3 Dedication Podium (sorted strictly by totalWorkingMinutes desc)
  const topDedicationTeachers = useMemo(() => {
    return [...periodicTeacherSummary.summaries]
      .filter(t => t.totalWorkingMinutes > 0)
      .sort((a, b) => b.totalWorkingMinutes - a.totalWorkingMinutes)
      .slice(0, 3);
  }, [periodicTeacherSummary.summaries]);

  // Paginated items
  const paginatedDailyAttendance = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return unifiedDailyRows.slice(start, start + pageSize);
  }, [unifiedDailyRows, currentPage, pageSize]);

  const paginatedPeriodicAttendance = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return periodicTeacherSummary.summaries.slice(start, start + pageSize);
  }, [periodicTeacherSummary.summaries, currentPage, pageSize]);

  // KPI Statistics (Fleksibel — tanpa keterlambatan)
  const dailyStats = useMemo(() => {
    const totalTeachersCount = teachers.length;
    const hadirLengkap = unifiedDailyRows.filter(r => r.status === 'HADIR_LENGKAP').length;
    const hadirMasuk = unifiedDailyRows.filter(r => r.status === 'HADIR_MASUK').length;
    const belumHadir = unifiedDailyRows.filter(r => r.status === 'BELUM_HADIR').length;
    const totalMinutes = unifiedDailyRows.reduce((acc, r) => acc + r.durationMinutes, 0);

    return {
      totalTeachersCount,
      totalHadir: hadirLengkap + hadirMasuk,
      hadirLengkap,
      hadirMasuk,
      belumHadir,
      totalHoursFormatted: formatMinutesToHours(totalMinutes)
    };
  }, [teachers.length, unifiedDailyRows]);

  const periodicStats = useMemo(() => {
    const summaries = periodicTeacherSummary.summaries;
    const activeTeachers = summaries.filter(s => s.daysPresent > 0).length;
    const totalMinutes = summaries.reduce((acc, s) => acc + s.totalWorkingMinutes, 0);
    const avgDailyMinutes = activeTeachers > 0
      ? Math.round(summaries.reduce((acc, s) => acc + s.avgDailyMinutes, 0) / activeTeachers)
      : 0;

    return {
      totalTeachers: summaries.length,
      activeTeachers,
      totalHoursFormatted: formatMinutesToHours(totalMinutes),
      avgAttendancePct: periodicTeacherSummary.collectiveAvgPercentage,
      avgDailyFormatted: formatMinutesToHours(avgDailyMinutes)
    };
  }, [periodicTeacherSummary]);

  // Filtered paired records for Excel/CSV/PDF export
  const exportablePairedRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return pairedTeacherRecords.filter(rec => {
      const hasExit = Boolean(rec.exitTime && rec.exitTime !== 'Belum Pulang' && rec.exitTime !== '-');
      if (statusFilter === 'HADIR_LENGKAP' && !hasExit) return false;
      if (statusFilter === 'HADIR_MASUK' && hasExit) return false;
      if (q) {
        const matchName = rec.teacherName?.toLowerCase().includes(q);
        const matchNip = rec.nip?.toLowerCase().includes(q);
        const matchPos = rec.teacherPosition?.toLowerCase().includes(q);
        const matchRfid = rec.rfidUid?.toLowerCase().includes(q);
        if (!matchName && !matchNip && !matchPos && !matchRfid) return false;
      }
      return true;
    });
  }, [pairedTeacherRecords, searchTerm, statusFilter]);

  const getFilterMeta = (): ExportFilterMeta => ({
    schoolName: schedule.schoolName,
    periodLabel: periodTitleLabel,
    totalRecords: reportViewFormat === 'periodic_summary' ? periodicTeacherSummary.summaries.length : exportablePairedRecords.length,
    isPeriodMode: reportViewFormat === 'periodic_summary',
    customTeachers: teachers
  });

  const handleExportExcel = () => {
    const meta = getFilterMeta();
    exportTeacherAttendanceToExcel(
      exportablePairedRecords,
      `Rekap_Presensi_Guru_${periodFilePrefix}`,
      `Presensi Guru ${periodTitleLabel}`,
      meta
    );
    showToast(`Laporan Excel presensi guru (${reportViewFormat === 'periodic_summary' ? 'Rekap Periode' : 'Log Harian'}) berhasil diunduh`);
  };

  const handleExportCSV = () => {
    const meta = getFilterMeta();
    exportTeacherAttendanceToCSV(
      exportablePairedRecords,
      `Rekap_Presensi_Guru_${periodFilePrefix}`,
      meta
    );
    showToast(`Laporan CSV presensi guru (${reportViewFormat === 'periodic_summary' ? 'Rekap Periode' : 'Log Harian'}) berhasil diunduh`);
  };

  const handlePrint = () => {
    const meta = getFilterMeta();
    printTeacherAttendanceReport(
      exportablePairedRecords,
      schedule.schoolName,
      `Laporan Presensi & Jam Kerja Guru - ${periodTitleLabel}`,
      `Periode: ${periodTitleLabel}`,
      meta
    );
  };

  return (
    <div className="space-y-5 w-full max-w-full overflow-x-hidden text-left">
      {/* Standardized Page Header */}
      <PageHeader
        icon={<FileSpreadsheet />}
        accent="emerald"
        title="Kehadiran & Rekap Guru"
        description="Pemantauan kehadiran harian fleksibel, akumulasi durasi jam kerja, serta laporan resmi Guru & PTK."
        actions={
          <div className="relative w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setIsExportOpen(prev => !prev)}
              className="w-full sm:w-auto h-9 px-3.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer whitespace-nowrap"
              title={`Ekspor atau cetak rekap presensi guru ${periodTitleLabel}`}
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Ekspor &amp; Cetak</span>
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            </button>

            {isExportOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setIsExportOpen(false)}
                />
                <div className="absolute right-0 mt-1.5 w-60 bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 rounded-xl shadow-2xl p-1.5 z-30 space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsExportOpen(false);
                      handleExportExcel();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">Download Excel (.xlsx)</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">Format resmi {periodTitleLabel}</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsExportOpen(false);
                      handleExportCSV();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">Download CSV</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">Pemisah titik-koma spreadsheet</div>
                    </div>
                  </button>

                  <div className="h-px bg-slate-200 dark:bg-slate-800 my-1" />

                  <button
                    type="button"
                    onClick={() => {
                      setIsExportOpen(false);
                      handlePrint();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left cursor-pointer"
                  >
                    <Printer className="w-4 h-4 text-amber-500 shrink-0" />
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">Cetak / Simpan PDF</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">Tampilan cetak resmi siap print</div>
                    </div>
                  </button>
                </div>
              </>
            )}
          </div>
        }
      />

      {/* Unified Responsive Filter Hub */}
      <div className="ui-card p-3.5 sm:p-4 space-y-3">
        {/* Row 1: Mode Switcher + Active Period Label */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 w-full sm:w-auto rounded-lg p-1 bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setReportViewFormat('daily_logs')}
              className={`h-8 sm:h-7 px-3 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 ${
                reportViewFormat === 'daily_logs'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5 hidden sm:inline shrink-0" />
              <span>Kehadiran Harian</span>
            </button>
            <button
              type="button"
              onClick={() => setReportViewFormat('periodic_summary')}
              className={`h-8 sm:h-7 px-3 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 ${
                reportViewFormat === 'periodic_summary'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5 hidden sm:inline shrink-0" />
              <span>Rekap &amp; Jam Kerja</span>
            </button>
          </div>

          <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between sm:justify-end gap-1.5">
            <span>Periode:</span>
            <strong className="text-slate-900 dark:text-white font-mono">{periodTitleLabel}</strong>
          </div>
        </div>

        {/* Row 2: Responsive Period Selector + Date Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 w-full lg:w-auto rounded-lg p-1 bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setReportPeriodMode('daily')}
              className={`h-7 px-2.5 sm:px-3 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                reportPeriodMode === 'daily'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 hidden sm:inline shrink-0" />
              <span>Harian</span>
            </button>

            <button
              type="button"
              onClick={() => setReportPeriodMode('weekly')}
              className={`h-7 px-2.5 sm:px-3 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                reportPeriodMode === 'weekly'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5 hidden sm:inline shrink-0" />
              <span>Mingguan</span>
            </button>

            <button
              type="button"
              onClick={() => setReportPeriodMode('monthly')}
              className={`h-7 px-2.5 sm:px-3 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                reportPeriodMode === 'monthly'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CalendarRange className="w-3.5 h-3.5 hidden sm:inline shrink-0" />
              <span>Bulanan</span>
            </button>
          </div>

          <div className="w-full lg:w-auto">
            {reportPeriodMode === 'daily' && (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto">
                <input
                  type="date"
                  value={reportDailyDate}
                  onChange={(e) => setReportDailyDate(e.target.value)}
                  aria-label="Pilih Tanggal"
                  className="ui-input w-full sm:w-44 h-9 text-xs px-3 font-mono"
                />
                <div className="grid grid-cols-2 sm:flex items-center gap-1.5 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setReportDailyDate(todayStr)}
                    className={`h-9 px-3 text-xs rounded-lg border transition-colors cursor-pointer whitespace-nowrap font-semibold ${
                      reportDailyDate === todayStr
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    Hari Ini
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportDailyDate(yesterdayStr)}
                    className={`h-9 px-3 text-xs rounded-lg border transition-colors cursor-pointer whitespace-nowrap font-semibold ${
                      reportDailyDate === yesterdayStr
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    Kemarin
                  </button>
                </div>
              </div>
            )}

            {reportPeriodMode === 'weekly' && (
              <input
                type="date"
                value={reportWeeklyRefDate}
                onChange={(e) => setReportWeeklyRefDate(e.target.value)}
                aria-label="Pilih Hari dalam Minggu"
                className="ui-input w-full sm:w-44 h-9 text-xs px-3 font-mono"
              />
            )}

            {reportPeriodMode === 'monthly' && (
              <div className="grid grid-cols-3 sm:flex items-center gap-2 w-full sm:w-auto">
                <select
                  value={reportMonth}
                  onChange={(e) => setReportMonth(Number(e.target.value))}
                  aria-label="Pilih Bulan"
                  className="ui-input col-span-2 sm:w-36 h-9 text-xs px-2.5"
                >
                  {MONTH_NAMES.map((m, idx) => (
                    <option key={m} value={idx + 1}>{m}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min="2020"
                  max="2035"
                  value={reportYear}
                  onChange={(e) => setReportYear(Number(e.target.value))}
                  aria-label="Pilih Tahun"
                  className="ui-input col-span-1 sm:w-24 h-9 text-xs px-2.5 font-mono"
                />
              </div>
            )}
          </div>
        </div>

        {/* Row 3: Full-Width Responsive Search & Flexible Status Filter */}
        <div className={`grid grid-cols-1 gap-2.5 ${reportViewFormat === 'daily_logs' ? 'sm:grid-cols-12' : ''}`}>
          <div className={`relative ${reportViewFormat === 'daily_logs' ? 'sm:col-span-8' : ''}`}>
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari nama guru, NIP, atau jabatan..."
              className="ui-input w-full pl-9 pr-3 h-9 text-xs"
            />
          </div>

          {reportViewFormat === 'daily_logs' && (
            <div className="sm:col-span-4">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                aria-label="Filter Status Kehadiran"
                className="ui-input w-full h-9 text-xs px-3 cursor-pointer"
              >
                <option value="ALL">Status: Semua</option>
                <option value="HADIR_LENGKAP">Hadir Lengkap (Masuk &amp; Pulang)</option>
                <option value="HADIR_MASUK">Sedang Bertugas (Masuk Saja)</option>
                {reportPeriodMode === 'daily' && (
                  <option value="BELUM_HADIR">Belum Presensi</option>
                )}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Summary KPI Cards (Fleksibel — tanpa metrik keterlambatan) */}
      {reportViewFormat === 'daily_logs' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="ui-card p-5">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold mb-1">
              <span className="uppercase text-[11px] tracking-wider">Total Guru Terdaftar</span>
              <div className="w-9 h-9 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-bold font-mono text-slate-900 dark:text-white tabular-nums mt-1">{dailyStats.totalTeachersCount}</p>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">Guru &amp; Tenaga Kependidikan</span>
          </div>

          <div className="ui-card p-5">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold mb-1">
              <span className="uppercase text-[11px] tracking-wider">Sudah Hadir Masuk</span>
              <div className="w-9 h-9 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-bold font-mono text-sky-600 dark:text-sky-400 tabular-nums mt-1">{dailyStats.totalHadir}</p>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">
              {dailyStats.hadirMasuk} sedang bertugas di sekolah
            </span>
          </div>

          <div className="ui-card p-5">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold mb-1">
              <span className="uppercase text-[11px] tracking-wider">Hadir Lengkap</span>
              <div className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-bold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">{dailyStats.hadirLengkap}</p>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">Presensi masuk &amp; pulang lengkap</span>
          </div>

          <div className="ui-card p-5">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold mb-1">
              <span className="uppercase text-[11px] tracking-wider">Total Jam Kerja</span>
              <div className="w-9 h-9 rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400 border border-violet-500/20 flex items-center justify-center shrink-0">
                <BarChart3 className="w-4 h-4" />
              </div>
            </div>
            <p className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-white tabular-nums mt-1">{dailyStats.totalHoursFormatted}</p>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">Akumulasi durasi kerja terpantau</span>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="ui-card p-5">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold mb-1">
              <span className="uppercase text-[11px] tracking-wider">Guru Aktif Periode Ini</span>
              <div className="w-9 h-9 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center justify-center shrink-0">
                <UserCheck className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-bold font-mono text-slate-900 dark:text-white tabular-nums mt-1">
              {periodicStats.activeTeachers} <span className="text-sm font-normal text-slate-400">/ {periodicStats.totalTeachers}</span>
            </p>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">Tercatat minimal 1 kali presensi</span>
          </div>

          <div className="ui-card p-5">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold mb-1">
              <span className="uppercase text-[11px] tracking-wider">Akumulasi Jam Kerja</span>
              <div className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <p className="text-xl sm:text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">{periodicStats.totalHoursFormatted}</p>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">Total jam kerja seluruh PTK</span>
          </div>

          <div className="ui-card p-5">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold mb-1">
              <span className="uppercase text-[11px] tracking-wider">Rata-rata Kehadiran</span>
              <div className="w-9 h-9 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-bold font-mono text-sky-600 dark:text-sky-400 tabular-nums mt-1">{periodicStats.avgAttendancePct}%</p>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">Dari {periodicTeacherSummary.totalEffectiveDays} hari kerja efektif</span>
          </div>

          <div className="ui-card p-5">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold mb-1">
              <span className="uppercase text-[11px] tracking-wider">Rata-rata Durasi Harian</span>
              <div className="w-9 h-9 rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400 border border-violet-500/20 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <p className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-white tabular-nums mt-1">{periodicStats.avgDailyFormatted}</p>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">Rerata per hari kerja aktif</span>
          </div>
        </div>
      )}

      {/* TOP 3 DEDIKASI JAM KERJA PODIUM (pada tab Rekap Periode & Jam Kerja) */}
      {reportViewFormat === 'periodic_summary' && topDedicationTeachers.length === 3 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Rank 2 */}
          <div className="ui-card p-5 flex flex-col items-center text-center relative overflow-hidden order-2 md:order-1">
            <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-mono font-bold uppercase rounded-md mb-2 border border-slate-200 dark:border-slate-700">
              Urutan 02
            </span>
            <UserAvatar
              name={topDedicationTeachers[1].teacherName}
              role="GURU"
              size="lg"
              shape="passport"
              className="mb-2"
            />
            <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate max-w-full">
              {topDedicationTeachers[1].teacherName}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-full">{topDedicationTeachers[1].teacherPosition}</p>
            <div className="mt-2 text-xs font-mono tabular-nums font-semibold text-blue-600 dark:text-blue-400">
              {formatMinutesToHours(topDedicationTeachers[1].totalWorkingMinutes)}
            </div>
            <div className="text-[10px] text-slate-400 font-mono mt-0.5">
              {topDedicationTeachers[1].daysPresent} Hari Hadir · Rerata {formatMinutesToShortHours(topDedicationTeachers[1].avgDailyMinutes)}/hari
            </div>
          </div>

          {/* Rank 1 */}
          <div className="ui-card p-5 border-emerald-500/40 flex flex-col items-center text-center relative overflow-hidden shadow-sm order-1 md:order-2">
            <span className="px-2.5 py-0.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 text-[10px] font-mono font-bold uppercase rounded-full mb-2 flex items-center gap-1.5 border border-emerald-500/30">
              <Trophy className="w-3 h-3 text-emerald-500" />
              Urutan 01 · Jam Kerja Terbanyak
            </span>
            <UserAvatar
              name={topDedicationTeachers[0].teacherName}
              role="GURU"
              size="lg"
              shape="passport"
              className="mb-2 border-emerald-500"
            />
            <h4 className="text-base font-bold text-slate-900 dark:text-white truncate max-w-full">
              {topDedicationTeachers[0].teacherName}
            </h4>
            <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium truncate max-w-full">{topDedicationTeachers[0].teacherPosition}</p>
            <div className="mt-2 text-sm font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-300">
              {formatMinutesToHours(topDedicationTeachers[0].totalWorkingMinutes)}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
              {topDedicationTeachers[0].daysPresent} Hari Hadir · Rerata {formatMinutesToShortHours(topDedicationTeachers[0].avgDailyMinutes)}/hari
            </div>
          </div>

          {/* Rank 3 */}
          <div className="ui-card p-5 flex flex-col items-center text-center relative overflow-hidden order-3">
            <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-mono font-bold uppercase rounded-md mb-2 border border-slate-200 dark:border-slate-700">
              Urutan 03
            </span>
            <UserAvatar
              name={topDedicationTeachers[2].teacherName}
              role="GURU"
              size="lg"
              shape="passport"
              className="mb-2"
            />
            <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate max-w-full">
              {topDedicationTeachers[2].teacherName}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-full">{topDedicationTeachers[2].teacherPosition}</p>
            <div className="mt-2 text-xs font-mono tabular-nums font-semibold text-blue-600 dark:text-blue-400">
              {formatMinutesToHours(topDedicationTeachers[2].totalWorkingMinutes)}
            </div>
            <div className="text-[10px] text-slate-400 font-mono mt-0.5">
              {topDedicationTeachers[2].daysPresent} Hari Hadir · Rerata {formatMinutesToShortHours(topDedicationTeachers[2].avgDailyMinutes)}/hari
            </div>
          </div>
        </div>
      )}

      {/* VIEW FORMAT 1: REKAPITULASI PERIODE & JAM KERJA GURU */}
      {reportViewFormat === 'periodic_summary' ? (
        <div className="ui-card overflow-hidden">
          <div className="p-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider">
              Rekap Periode &amp; Jam Kerja Guru ({periodicTeacherSummary.summaries.length} Guru &amp; PTK)
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              Hari Efektif: <strong className="text-slate-900 dark:text-white">{periodicTeacherSummary.totalEffectiveDays} Hari</strong> | Rerata Masuk: <strong className="text-slate-700 dark:text-slate-300">{periodicTeacherSummary.collectiveAvgEntry}</strong>
            </span>
          </div>

          <div className="w-full overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800 text-[11px]">
                <tr>
                  <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 w-10 text-center">No</th>
                  <SortableTh sortKey="nip" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort}>NIP / NUPTK</SortableTh>
                  <SortableTh sortKey="name" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort}>Nama Guru / PTK</SortableTh>
                  <SortableTh sortKey="position" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort}>Jabatan / Mapel</SortableTh>
                  <SortableTh sortKey="present" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort} align="center">Hadir</SortableTh>
                  <SortableTh sortKey="absent" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort} align="center">Tidak Hadir</SortableTh>
                  <SortableTh sortKey="hours" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort} align="center">Total Jam Kerja</SortableTh>
                  <SortableTh sortKey="avgHours" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort} align="center">Rerata / Hari</SortableTh>
                  <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Rerata Masuk</th>
                  <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Rerata Pulang</th>
                  <SortableTh sortKey="rate" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort} align="center">% Hadir</SortableTh>
                  <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-200 font-medium">
                {periodicTeacherSummary.summaries.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="text-center py-12 text-slate-400">
                      Tidak ada data guru yang cocok dengan kriteria.
                    </td>
                  </tr>
                ) : (
                  paginatedPeriodicAttendance.map((item, idx) => {
                    const rowNum = (currentPage - 1) * pageSize + idx + 1;
                    return (
                      <tr key={item.teacherId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center text-slate-400 font-mono text-[11px]">{rowNum}</td>
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">{item.nip || '-'}</td>
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <UserAvatar name={item.teacherName} role="GURU" size="sm" shape="passport" />
                            <span>{item.teacherName}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-slate-600 dark:text-slate-300 text-[11px] whitespace-nowrap">{item.teacherPosition || '-'}</td>
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center font-bold text-emerald-600 dark:text-emerald-400 font-mono whitespace-nowrap">
                          {item.daysPresent} Hari
                        </td>
                        <td className={`py-2.5 px-3 sm:py-3.5 sm:px-4 text-center font-bold font-mono whitespace-nowrap ${item.daysAbsent > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}`}>
                          {item.daysAbsent} Hari
                        </td>
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center font-mono font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                          {item.totalWorkingMinutes > 0 ? formatMinutesToShortHours(item.totalWorkingMinutes) : '-'}
                        </td>
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {item.avgDailyMinutes > 0 ? formatMinutesToShortHours(item.avgDailyMinutes) : '-'}
                        </td>
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono text-slate-600 dark:text-slate-300 text-[11px] whitespace-nowrap">{item.averageEntryTime}</td>
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono text-slate-600 dark:text-slate-300 text-[11px] whitespace-nowrap">{item.averageExitTime}</td>
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center font-bold font-mono whitespace-nowrap">
                          <span className={`inline-flex items-center whitespace-nowrap shrink-0 px-2 py-0.5 rounded text-[10px] ${item.attendancePercentage >= 90 ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : item.attendancePercentage >= 75 ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700' : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'}`}>
                            {item.attendancePercentage}%
                          </span>
                        </td>
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center whitespace-nowrap">
                          <span className="inline-flex items-center whitespace-nowrap shrink-0 text-[11px] font-medium text-slate-600 dark:text-slate-300">{item.summaryStatus}</span>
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
            totalItems={periodicTeacherSummary.summaries.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            itemName="guru"
          />
        </div>
      ) : (
        /* VIEW FORMAT 2: KEHADIRAN & LOG HARIAN FLEKSIBEL */
        <div className="ui-card overflow-hidden">
          <div className="p-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider">
              Kehadiran &amp; Durasi Kerja Guru ({unifiedDailyRows.length} Data)
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              Jadwal Fleksibel: Waktu Tap Masuk, Pulang &amp; Durasi Kerja
            </span>
          </div>

          <div className="w-full overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800 text-[11px]">
                <tr>
                  <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 w-10 text-center">No</th>
                  <SortableTh sortKey="date" currentSortKey={logSort.key} currentSortDir={logSort.dir} onSort={handleLogSort}>Tanggal</SortableTh>
                  <SortableTh sortKey="name" currentSortKey={logSort.key} currentSortDir={logSort.dir} onSort={handleLogSort}>Nama Guru / PTK</SortableTh>
                  <SortableTh sortKey="nip" currentSortKey={logSort.key} currentSortDir={logSort.dir} onSort={handleLogSort}>NIP / Jabatan</SortableTh>
                  <SortableTh sortKey="entryTime" currentSortKey={logSort.key} currentSortDir={logSort.dir} onSort={handleLogSort}>Hadir Masuk</SortableTh>
                  <SortableTh sortKey="exitTime" currentSortKey={logSort.key} currentSortDir={logSort.dir} onSort={handleLogSort}>Hadir Pulang</SortableTh>
                  <SortableTh sortKey="duration" currentSortKey={logSort.key} currentSortDir={logSort.dir} onSort={handleLogSort}>Durasi Kerja</SortableTh>
                  <SortableTh sortKey="status" currentSortKey={logSort.key} currentSortDir={logSort.dir} onSort={handleLogSort} align="center">Status Presensi</SortableTh>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-200 font-medium">
                {unifiedDailyRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-12 text-slate-400">
                      Belum ada catatan presensi guru pada periode atau filter yang dipilih.
                    </td>
                  </tr>
                ) : (
                  paginatedDailyAttendance.map((item, idx) => {
                    const rowNum = (currentPage - 1) * pageSize + idx + 1;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center text-slate-400 font-mono text-[11px]">{rowNum}</td>
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono text-[11px] text-slate-600 dark:text-slate-300 font-medium whitespace-nowrap">
                          {formatToDDMMYYYY(item.dateFormatted)}
                        </td>
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <UserAvatar name={item.teacherName} role="GURU" size="sm" shape="passport" />
                            <p className="font-semibold text-slate-900 dark:text-white text-xs">{item.teacherName}</p>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap">
                          <span className="font-mono text-slate-600 dark:text-slate-300 text-[11px] block">{item.nip}</span>
                          <span className="text-[10px] text-slate-400 block">{item.teacherPosition}</span>
                        </td>
                        {/* Tap Masuk */}
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap">
                          {item.entryTime !== '-' ? (
                            <>
                              <div className="font-mono font-bold text-xs text-emerald-600 dark:text-emerald-400">
                                {item.entryTime}
                              </div>
                              <span className="text-[9px] text-slate-400 block font-medium">
                                {item.entryGate}
                              </span>
                            </>
                          ) : (
                            <span className="text-slate-400 font-mono">-</span>
                          )}
                        </td>
                        {/* Tap Pulang */}
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap">
                          {item.exitTime !== '-' ? (
                            <>
                              <div className="font-mono font-bold text-xs text-blue-600 dark:text-blue-400">
                                {item.exitTime}
                              </div>
                              <span className="text-[9px] text-slate-400 block font-medium">
                                {item.exitGate}
                              </span>
                            </>
                          ) : item.status === 'HADIR_MASUK' ? (
                            <span className="text-slate-400 text-[10px] italic">Belum Pulang</span>
                          ) : (
                            <span className="text-slate-400 font-mono">-</span>
                          )}
                        </td>
                        {/* Durasi Kerja */}
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono whitespace-nowrap">
                          {item.status === 'HADIR_LENGKAP' && item.durationMinutes > 0 ? (
                            <span className="font-bold text-slate-900 dark:text-slate-200">
                              {formatMinutesToHours(item.durationMinutes)}
                            </span>
                          ) : item.status === 'HADIR_MASUK' ? (
                            <span className="text-blue-600 dark:text-blue-400 text-[11px] font-semibold italic">
                              Sedang Bertugas
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        {/* Status Fleksibel */}
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center whitespace-nowrap">
                          {item.status === 'HADIR_LENGKAP' ? (
                            <span className="inline-flex items-center whitespace-nowrap shrink-0 px-2.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider font-mono bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                              HADIR LENGKAP
                            </span>
                          ) : item.status === 'HADIR_MASUK' ? (
                            <span className="inline-flex items-center whitespace-nowrap shrink-0 px-2.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider font-mono bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/30">
                              SEDANG BERTUGAS
                            </span>
                          ) : (
                            <span className="inline-flex items-center whitespace-nowrap shrink-0 px-2.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider font-mono bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                              BELUM HADIR
                            </span>
                          )}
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
            totalItems={unifiedDailyRows.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            itemName="guru"
          />
        </div>
      )}
    </div>
  );
};
