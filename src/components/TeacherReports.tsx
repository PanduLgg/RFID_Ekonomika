import React, { useState, useMemo, useEffect } from 'react';
import { Teacher, SchoolSchedule, AttendanceRecord } from '../types';
import { AttendanceStorage, isTeacherAttendance } from '../lib/storage';
import {
  exportTeacherAttendanceToExcel,
  exportTeacherAttendanceToCSV,
  printTeacherAttendanceReport,
  pairAttendanceRecords,
  aggregateTeacherPeriodAttendance,
  ExportFilterMeta
} from '../lib/exportUtils';
import { formatToDDMMYYYY } from '../lib/dateUtils';
import {
  FileSpreadsheet,
  Download,
  Printer,
  Calendar,
  CalendarDays,
  CalendarRange,
  Search,
  Filter,
  Users,
  CheckCircle2,
  Clock,
  LogOut,
  ChevronDown
} from 'lucide-react';
import { TablePagination } from './TablePagination';
import { SortableTh, toggleSortState } from './ui/SortableTh';

interface TeacherReportsProps {
  schedule: SchoolSchedule;
  showToast: (msg: string) => void;
  onNavigateTab: (tab: 'reports' | 'teacher_reports' | 'backup') => void;
}

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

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

  // Format Tampilan: 'daily_logs' (Log Per Baris) atau 'periodic_summary' (Rekapitulasi Periode Setara Siswa)
  const [reportViewFormat, setReportViewFormat] = useState<'daily_logs' | 'periodic_summary'>('daily_logs');
  const [isExportOpen, setIsExportOpen] = useState(false);

  // Period Selector Mode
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

  // Filters
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [gateFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  // Interactive Table Sort States
  type TeacherDailySortKey = 'date' | 'name' | 'nip' | 'entryTime' | 'exitTime' | 'status';
  const [logSort, setLogSort] = useState<{ key: TeacherDailySortKey; dir: 'asc' | 'desc' }>({ key: 'entryTime', dir: 'desc' });

  const handleLogSort = (key: string) => {
    setLogSort(prev => toggleSortState(prev.key, prev.dir, key as TeacherDailySortKey, ['date', 'entryTime', 'exitTime']));
    setCurrentPage(1);
  };

  type TeacherSummarySortKey = 'nip' | 'name' | 'position' | 'present' | 'absent' | 'onTime' | 'late' | 'rate';
  const [summarySort, setSummarySort] = useState<{ key: TeacherSummarySortKey; dir: 'asc' | 'desc' }>({ key: 'name', dir: 'asc' });

  const handleSummarySort = (key: string) => {
    setSummarySort(prev => toggleSortState(prev.key, prev.dir, key as TeacherSummarySortKey, ['present', 'absent', 'onTime', 'late', 'rate']));
    setCurrentPage(1);
  };

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Auto-reset page when period or filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [reportPeriodMode, reportDailyDate, reportWeeklyRefDate, reportMonth, reportYear, reportCustomStartDate, reportCustomEndDate, searchTerm, gateFilter, statusFilter, logSort, summarySort, reportViewFormat]);

  // Calculate effective date bounds and labels
  const { effectiveStartDate, effectiveEndDate, periodTitleLabel, periodFilePrefix } = useMemo(() => {
    if (reportPeriodMode === 'daily') {
      const targetDate = reportDailyDate || new Date().toISOString().split('T')[0];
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

      const startStr = monday.toISOString().split('T')[0];
      const endStr = saturday.toISOString().split('T')[0];

      return {
        effectiveStartDate: startStr,
        effectiveEndDate: endStr,
        periodTitleLabel: `Mingguan (${formatToDDMMYYYY(startStr)} s/d ${formatToDDMMYYYY(endStr)})`,
        periodFilePrefix: `Mingguan_Guru_${formatToDDMMYYYY(startStr)}_sd_${formatToDDMMYYYY(endStr)}`
      };
    }

    if (reportPeriodMode === 'monthly') {
      const startStr = `${reportYear}-${String(reportMonth).padStart(2, '0')}-01`;
      const lastDay = new Date(reportYear, reportMonth, 0).getDate();
      const endStr = `${reportYear}-${String(reportMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

      return {
        effectiveStartDate: startStr,
        effectiveEndDate: endStr,
        periodTitleLabel: `Bulanan (${MONTH_NAMES[reportMonth - 1]} ${reportYear})`,
        periodFilePrefix: `Bulanan_Guru_${reportYear}_${String(reportMonth).padStart(2, '0')}`
      };
    }

    // Custom
    const startStr = reportCustomStartDate || new Date().toISOString().split('T')[0];
    const endStr = reportCustomEndDate || new Date().toISOString().split('T')[0];
    return {
      effectiveStartDate: startStr,
      effectiveEndDate: endStr,
      periodTitleLabel: `Periode (${formatToDDMMYYYY(startStr)} s/d ${formatToDDMMYYYY(endStr)})`,
      periodFilePrefix: `Periode_Guru_${formatToDDMMYYYY(startStr)}_sd_${formatToDDMMYYYY(endStr)}`
    };
  }, [reportPeriodMode, reportDailyDate, reportWeeklyRefDate, reportMonth, reportYear, reportCustomStartDate, reportCustomEndDate]);

  // Ambil data absensi historis dari Firestore jika di luar jendela 7 hari terakhir
  useEffect(() => {
    if (effectiveStartDate && effectiveEndDate) {
      AttendanceStorage.fetchAttendanceByDateRange(effectiveStartDate, effectiveEndDate).then(fetched => {
        setAttendanceRecords(fetched);
      }).catch(() => {});
    }
  }, [effectiveStartDate, effectiveEndDate]);

  // Filter raw records for teachers in date range
  const filteredTeacherRecords = useMemo(() => {
    return attendanceRecords.filter(r => {
      if (!isTeacherAttendance(r, teachers)) return false;

      const recDate = r.dateFormatted || (r.timestamp ? r.timestamp.split('T')[0] : '');
      if (effectiveStartDate && recDate < effectiveStartDate) return false;
      if (effectiveEndDate && recDate > effectiveEndDate) return false;

      if (gateFilter !== 'ALL' && r.gateLocation !== gateFilter) return false;

      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const matchesName = r.teacherName?.toLowerCase().includes(q);
        const matchesNip = r.nip?.toLowerCase().includes(q);
        const matchesPos = r.teacherPosition?.toLowerCase().includes(q);
        const matchesRfid = r.rfidUid?.toLowerCase().includes(q);
        if (!matchesName && !matchesNip && !matchesPos && !matchesRfid) return false;
      }

      return true;
    });
  }, [attendanceRecords, teachers, effectiveStartDate, effectiveEndDate, gateFilter, searchTerm]);

  // Paired daily summary for teachers (Tap Masuk + Tap Pulang)
  const pairedTeacherAttendance = useMemo(() => {
    const paired = pairAttendanceRecords(filteredTeacherRecords, 'TEACHER', undefined, teachers);

    const filteredByStatus = paired.filter(item => {
      if (statusFilter === 'ALL') return true;
      if (statusFilter === 'TEPAT_WAKTU') return item.entryStatus === 'TEPAT_WAKTU' || item.entryStatus === 'HADIR';
      if (statusFilter === 'HADIR') return item.entryStatus === 'HADIR' || item.entryStatus === 'TEPAT_WAKTU';
      if (statusFilter === 'TERLAMBAT') return item.entryStatus === 'TERLAMBAT';
      if (statusFilter === 'PULANG') return item.exitTime && item.exitTime !== 'Belum Pulang';
      return true;
    });

    return filteredByStatus.sort((a, b) => {
      let comparison = 0;
      switch (logSort.key) {
        case 'date': {
          const timeA = (a.dateFormatted || '') + (a.entryTime || '');
          const timeB = (b.dateFormatted || '') + (b.entryTime || '');
          comparison = timeA.localeCompare(timeB);
          break;
        }
        case 'name':
          comparison = (a.teacherName || '').localeCompare(b.teacherName || '', 'id');
          break;
        case 'nip':
          comparison = (a.nip || '').localeCompare(b.nip || '', undefined, { numeric: true });
          break;
        case 'entryTime': {
          const timeA = (a.dateFormatted || '') + (a.entryTime || '');
          const timeB = (b.dateFormatted || '') + (b.entryTime || '');
          comparison = timeA.localeCompare(timeB);
          break;
        }
        case 'exitTime': {
          const timeA = (a.dateFormatted || '') + (a.exitTime || '');
          const timeB = (b.dateFormatted || '') + (b.exitTime || '');
          comparison = timeA.localeCompare(timeB);
          break;
        }
        case 'status':
          comparison = (a.entryStatus || '').localeCompare(b.entryStatus || '');
          break;
        default:
          comparison = 0;
      }
      return logSort.dir === 'desc' ? -comparison : comparison;
    });
  }, [filteredTeacherRecords, statusFilter, logSort, teachers]);

  // Aggregate Periodic Summary for Teachers
  const periodicTeacherSummary = useMemo(() => {
    const aggregated = aggregateTeacherPeriodAttendance(filteredTeacherRecords, teachers);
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
        case 'onTime':
          comparison = (a.onTimeCount || 0) - (b.onTimeCount || 0);
          break;
        case 'late':
          comparison = (a.lateCount || 0) - (b.lateCount || 0);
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
  }, [filteredTeacherRecords, teachers, searchTerm, summarySort]);

  // Paginated items
  const paginatedDailyAttendance = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return pairedTeacherAttendance.slice(start, start + pageSize);
  }, [pairedTeacherAttendance, currentPage, pageSize]);

  const paginatedPeriodicAttendance = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return periodicTeacherSummary.summaries.slice(start, start + pageSize);
  }, [periodicTeacherSummary.summaries, currentPage, pageSize]);

  // Statistics calculation for the filtered period
  const stats = useMemo(() => {
    const totalTeachersCount = teachers.length;
    const presentCount = pairedTeacherAttendance.length;
    const onTimeCount = pairedTeacherAttendance.filter(p => p.entryStatus === 'TEPAT_WAKTU').length;
    const lateCount = pairedTeacherAttendance.filter(p => p.entryStatus === 'TERLAMBAT').length;
    const checkoutCount = pairedTeacherAttendance.filter(p => p.exitTime && p.exitTime !== 'Belum Pulang').length;

    return {
      totalTeachersCount,
      presentCount,
      onTimeCount,
      lateCount,
      checkoutCount
    };
  }, [teachers, pairedTeacherAttendance]);

  // Build FilterMeta for exports
  const getFilterMeta = (): ExportFilterMeta => ({
    schoolName: schedule.schoolName,
    periodLabel: periodTitleLabel,
    totalRecords: reportViewFormat === 'periodic_summary' ? periodicTeacherSummary.summaries.length : pairedTeacherAttendance.length,
    onTimeCount: stats.onTimeCount,
    lateCount: stats.lateCount,
    isPeriodMode: reportViewFormat === 'periodic_summary',
    customTeachers: teachers
  });

  // Handlers for Export
  const handleExportExcel = () => {
    const meta = getFilterMeta();
    exportTeacherAttendanceToExcel(
      pairedTeacherAttendance,
      `Rekap_Presensi_Guru_${periodFilePrefix}`,
      `Presensi Guru ${periodTitleLabel}`,
      meta
    );
    showToast(`Laporan Excel presensi guru (${reportViewFormat === 'periodic_summary' ? 'Format Periode' : 'Format Log'}) berhasil diunduh`);
  };

  const handleExportCSV = () => {
    const meta = getFilterMeta();
    exportTeacherAttendanceToCSV(
      pairedTeacherAttendance,
      `Rekap_Presensi_Guru_${periodFilePrefix}`,
      meta
    );
    showToast(`Laporan CSV presensi guru (${reportViewFormat === 'periodic_summary' ? 'Format Periode' : 'Format Log'}) berhasil diunduh`);
  };

  const handlePrint = () => {
    const meta = getFilterMeta();
    printTeacherAttendanceReport(
      pairedTeacherAttendance,
      schedule.schoolName,
      `Laporan Presensi Guru & PTK - ${periodTitleLabel}`,
      `Periode: ${periodTitleLabel}`,
      meta
    );
  };

  return (
    <div className="space-y-5 w-full max-w-full overflow-x-hidden text-left">
      {/* Top Header (Unboxed on canvas) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Rekap & Laporan Presensi Guru & Pegawai
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Laporan presensi lengkap dengan rincian jam tap masuk, jam tap pulang, persentase kehadiran, dan tingkat ketepatan waktu.
            </p>
          </div>
        </div>

        {/* Unified Ekspor & Cetak Dropdown */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setIsExportOpen(prev => !prev)}
            className="h-10 px-4 rounded-lg text-sm font-medium bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-2 transition-colors shadow-sm cursor-pointer"
            title={`Ekspor atau cetak rekap absensi guru ${periodTitleLabel}`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Ekspor & Cetak</span>
            <ChevronDown className="w-3.5 h-3.5" />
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
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">Tampilan cetak siap print</div>
                  </div>
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Period Selector & Format Switcher */}
      <div className="ui-card p-5 space-y-4">
        {/* Toggle View Format: Rekap Log Harian vs Rekapitulasi Periode */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Format Laporan:</span>
            <div className="inline-flex rounded-lg p-1 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60">
              <button
                type="button"
                onClick={() => setReportViewFormat('daily_logs')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                  reportViewFormat === 'daily_logs'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Rekap Log Harian (Per Tap)
              </button>
              <button
                type="button"
                onClick={() => setReportViewFormat('periodic_summary')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                  reportViewFormat === 'periodic_summary'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Rekapitulasi Periode Guru
              </button>
            </div>
          </div>

          <div className="text-xs text-slate-600 dark:text-slate-400">
            Periode: <strong className="text-slate-900 dark:text-white font-mono">{periodTitleLabel}</strong>
          </div>
        </div>

        {/* Period Mode Selector */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setReportPeriodMode('daily')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs ${
              reportPeriodMode === 'daily'
                ? 'bg-blue-600 text-white'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Harian</span>
          </button>

          <button
            onClick={() => setReportPeriodMode('weekly')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs ${
              reportPeriodMode === 'weekly'
                ? 'bg-blue-600 text-white'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>Mingguan</span>
          </button>

          <button
            onClick={() => setReportPeriodMode('monthly')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs ${
              reportPeriodMode === 'monthly'
                ? 'bg-blue-600 text-white'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700'
            }`}
          >
            <CalendarRange className="w-3.5 h-3.5" />
            <span>Bulanan</span>
          </button>

          <button
            onClick={() => setReportPeriodMode('custom')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs ${
              reportPeriodMode === 'custom'
                ? 'bg-blue-600 text-white'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Kustom Periode</span>
          </button>
        </div>

        {/* Date Inputs based on mode */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {reportPeriodMode === 'daily' && (
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-600 dark:text-slate-300 font-medium">Pilih Tanggal:</label>
              <input
                type="date"
                value={reportDailyDate}
                onChange={(e) => setReportDailyDate(e.target.value)}
                className="ui-input h-9 text-xs px-2.5 font-mono"
              />
            </div>
          )}

          {reportPeriodMode === 'weekly' && (
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-600 dark:text-slate-300 font-medium">Pilih Hari dalam Minggu:</label>
              <input
                type="date"
                value={reportWeeklyRefDate}
                onChange={(e) => setReportWeeklyRefDate(e.target.value)}
                className="ui-input h-9 text-xs px-2.5 font-mono"
              />
            </div>
          )}

          {reportPeriodMode === 'monthly' && (
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-600 dark:text-slate-300 font-medium">Bulan & Tahun:</label>
              <select
                value={reportMonth}
                onChange={(e) => setReportMonth(Number(e.target.value))}
                className="ui-input h-9 text-xs px-2.5"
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
                className="ui-input h-9 w-24 text-xs px-2.5 font-mono"
              />
            </div>
          )}

          {reportPeriodMode === 'custom' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <label className="text-xs text-slate-600 dark:text-slate-300 font-medium">Dari:</label>
                <input
                  type="date"
                  value={reportCustomStartDate}
                  onChange={(e) => setReportCustomStartDate(e.target.value)}
                  className="ui-input h-9 text-xs px-2.5 font-mono"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <label className="text-xs text-slate-600 dark:text-slate-300 font-medium">Sampai:</label>
                <input
                  type="date"
                  value={reportCustomEndDate}
                  onChange={(e) => setReportCustomEndDate(e.target.value)}
                  className="ui-input h-9 text-xs px-2.5 font-mono"
                />
              </div>
            </div>
          )}
        </div>

        {/* Filter controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari Nama Guru, NIP, Jabatan..."
              className="ui-input w-full pl-10 pr-3 h-10 text-xs"
            />
          </div>

          <div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="ui-input w-full h-10 text-xs px-3 cursor-pointer"
            >
              <option value="ALL">Status Kedisiplinan: Semua</option>
              <option value="TEPAT_WAKTU">Hadir Tepat Waktu</option>
              <option value="TERLAMBAT">Hadir Terlambat</option>
              <option value="PULANG">Sudah Tap Pulang</option>
            </select>
          </div>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="ui-card p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold mb-1">
            <span className="uppercase text-[11px] tracking-wider">Total Guru Terdaftar</span>
            <div className="w-9 h-9 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono text-slate-900 dark:text-white tabular-nums mt-1">{stats.totalTeachersCount}</p>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">Guru & Tenaga Kependidikan</span>
        </div>

        <div className="ui-card p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold mb-1">
            <span className="uppercase text-[11px] tracking-wider">Hadir Tepat Waktu</span>
            <div className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">{stats.onTimeCount}</p>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">Presensi sebelum {schedule.entryDeadlineTime} WIB</span>
        </div>

        <div className="ui-card p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold mb-1">
            <span className="uppercase text-[11px] tracking-wider">Hadir Terlambat</span>
            <div className="w-9 h-9 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono text-amber-600 dark:text-amber-400 tabular-nums mt-1">{stats.lateCount}</p>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">Tap setelah {schedule.entryDeadlineTime} WIB</span>
        </div>

        <div className="ui-card p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold mb-1">
            <span className="uppercase text-[11px] tracking-wider">Sudah Tap Pulang</span>
            <div className="w-9 h-9 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center justify-center">
              <LogOut className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono text-slate-900 dark:text-white tabular-nums mt-1">{stats.checkoutCount}</p>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">Tap keluar sore</span>
        </div>
      </div>

      {/* VIEW FORMAT 1: REKAPITULASI PERIODE GURU */}
      {reportViewFormat === 'periodic_summary' ? (
        <div className="ui-card overflow-hidden">
          <div className="p-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider">
              Rekapitulasi Periode Guru ({periodicTeacherSummary.summaries.length} Guru & PTK)
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              Hari Efektif: <strong className="text-slate-900 dark:text-white">{periodicTeacherSummary.totalEffectiveDays} Hari</strong> | Rata-rata Masuk: <strong className="text-slate-700 dark:text-slate-300">{periodicTeacherSummary.collectiveAvgEntry}</strong>
            </span>
          </div>

          <div className="w-full overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800 text-[11px]">
                <tr>
                  <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 w-10 text-center">No</th>
                  <SortableTh sortKey="nip" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort}>NIP / NUPTK</SortableTh>
                  <SortableTh sortKey="name" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort}>Nama Guru / PTK</SortableTh>
                  <SortableTh sortKey="position" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort}>Jabatan / Mapel</SortableTh>
                  <SortableTh sortKey="present" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort} align="center">Hadir</SortableTh>
                  <SortableTh sortKey="absent" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort} align="center">Tidak Hadir</SortableTh>
                  <SortableTh sortKey="onTime" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort} align="center">Tepat Waktu</SortableTh>
                  <SortableTh sortKey="late" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort} align="center">Terlambat</SortableTh>
                  <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Rata-rata Masuk</th>
                  <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Rata-rata Pulang</th>
                  <SortableTh sortKey="rate" currentSortKey={summarySort.key} currentSortDir={summarySort.dir} onSort={handleSummarySort} align="center">% Kehadiran</SortableTh>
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
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono text-[11px] text-slate-600 dark:text-slate-300">{item.nip || '-'}</td>
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-semibold text-slate-900 dark:text-white whitespace-nowrap">{item.teacherName}</td>
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-slate-600 dark:text-slate-300 text-[11px] whitespace-nowrap">{item.teacherPosition || '-'}</td>
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center font-bold text-emerald-600 dark:text-emerald-400 font-mono whitespace-nowrap">
                          {item.daysPresent} Hari
                        </td>
                        <td className={`py-2.5 px-3 sm:py-3.5 sm:px-4 text-center font-bold font-mono whitespace-nowrap ${item.daysAbsent > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}`}>
                          {item.daysAbsent} Hari
                        </td>
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center font-mono text-emerald-600 dark:text-emerald-400">{item.onTimeCount}</td>
                        <td className={`py-2.5 px-3 sm:py-3.5 sm:px-4 text-center font-mono ${item.lateCount > 0 ? 'text-amber-600 dark:text-amber-400 font-bold' : 'text-slate-400'}`}>
                          {item.lateCount}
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
        /* VIEW FORMAT 2: REKAP LOG HARIAN (PER TAP) */
        <div className="ui-card overflow-hidden">
          <div className="p-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider">
              Rincian Log Presensi Guru ({pairedTeacherAttendance.length} Catatan Presensi)
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              Format: Waktu Tap Masuk & Tap Pulang Lengkap
            </span>
          </div>

          <div className="w-full overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800 text-[11px]">
                <tr>
                  <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 w-10 text-center">No</th>
                  <SortableTh sortKey="date" currentSortKey={logSort.key} currentSortDir={logSort.dir} onSort={handleLogSort}>Tanggal</SortableTh>
                  <SortableTh sortKey="name" currentSortKey={logSort.key} currentSortDir={logSort.dir} onSort={handleLogSort}>Nama Guru / Gelar</SortableTh>
                  <SortableTh sortKey="nip" currentSortKey={logSort.key} currentSortDir={logSort.dir} onSort={handleLogSort}>NIP / Jabatan</SortableTh>
                  <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">UID RFID</th>
                  <SortableTh sortKey="entryTime" currentSortKey={logSort.key} currentSortDir={logSort.dir} onSort={handleLogSort}>Jam Tap Masuk</SortableTh>
                  <SortableTh sortKey="exitTime" currentSortKey={logSort.key} currentSortDir={logSort.dir} onSort={handleLogSort}>Jam Tap Pulang</SortableTh>
                  <SortableTh sortKey="status" currentSortKey={logSort.key} currentSortDir={logSort.dir} onSort={handleLogSort} align="center">Status Kehadiran</SortableTh>
                  <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-200 font-medium">
                {pairedTeacherAttendance.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-12 text-slate-400">
                      Belum ada catatan presensi kartu guru pada periode yang dipilih.
                    </td>
                  </tr>
                ) : (
                  paginatedDailyAttendance.map((item, idx) => {
                    const isLate = item.entryStatus === 'TERLAMBAT';
                    const hasExit = item.exitTime && item.exitTime !== 'Belum Pulang';
                    const rowNum = (currentPage - 1) * pageSize + idx + 1;

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center text-slate-400 font-mono text-[11px]">{rowNum}</td>
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono text-[11px] text-slate-600 dark:text-slate-300 font-medium whitespace-nowrap">
                          {formatToDDMMYYYY(item.dateFormatted)}
                        </td>
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap">
                          <p className="font-semibold text-slate-900 dark:text-white text-xs">{item.teacherName || 'Guru'}</p>
                        </td>
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap">
                          <span className="font-mono text-slate-600 dark:text-slate-300 text-[11px] block">{item.nip || '-'}</span>
                          <span className="text-[10px] text-slate-400 block">{item.teacherPosition || 'PTK'}</span>
                        </td>
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono text-slate-500 dark:text-slate-400 text-[11px] whitespace-nowrap">
                          {item.rfidUid}
                        </td>
                        {/* Tap Masuk */}
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap">
                          <div className="font-mono font-bold text-xs text-emerald-600 dark:text-emerald-400">
                            {item.entryTime || '-'}
                          </div>
                          <span className="text-[9px] text-slate-400 block font-medium">
                            {item.entryGate || 'Pintu Utama'}
                          </span>
                        </td>
                        {/* Tap Pulang */}
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap">
                          {hasExit ? (
                            <>
                              <div className="font-mono font-bold text-xs text-slate-800 dark:text-slate-200">
                                {item.exitTime}
                              </div>
                              <span className="text-[9px] text-slate-400 block font-medium">
                                {item.exitGate || 'Pintu Utama'}
                              </span>
                            </>
                          ) : (
                            <span className="text-slate-400 text-[10px] italic">Belum Pulang</span>
                          )}
                        </td>
                        {/* Status */}
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center whitespace-nowrap">
                          <span className={`inline-flex items-center whitespace-nowrap shrink-0 px-2.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider font-mono ${
                            isLate
                              ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30'
                              : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                          }`}>
                            {isLate ? 'TERLAMBAT' : (item.entryStatus === 'HADIR' ? 'HADIR' : 'TEPAT WAKTU')}
                          </span>
                        </td>
                        {/* Keterangan */}
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {isLate && item.lateMinutes ? (
                            <span className="text-amber-600 dark:text-amber-400 font-semibold font-mono">Terlambat +{item.lateMinutes} mnt</span>
                          ) : hasExit ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-medium">Hadir Lengkap</span>
                          ) : (
                            <span className="text-slate-400">Masuk</span>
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
            totalItems={pairedTeacherAttendance.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            itemName="presensi guru"
          />
        </div>
      )}
    </div>
  );
};
