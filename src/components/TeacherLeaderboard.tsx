import React, { useState, useMemo, useEffect } from 'react';
import { Teacher, TeacherWorkSummary } from '../types';
import { AttendanceStorage } from '../lib/storage';
import { formatToDDMMYYYY, formatLocalYYYYMMDD } from '../lib/dateUtils';
import * as XLSX from 'xlsx';
import { useActionLock } from '../hooks/useActionLock';
import { 
  Award, 
  Clock, 
  Calendar, 
  Search, 
  UserCheck, 
  TrendingUp, 
  CheckCircle2, 
  Download,
  Trophy,
  Briefcase,
  CalendarDays,
  BarChart3,
  CheckCircle,
  HelpCircle
} from 'lucide-react';
import { UserAvatar } from './UserAvatar';
import { SortableTh, toggleSortState } from './ui/SortableTh';

interface TeacherLeaderboardProps {
  teachers: Teacher[];
  onNavigateTab?: (tab: string) => void;
}

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

// Helper to format minutes into readable hours and minutes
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

export const TeacherLeaderboard: React.FC<TeacherLeaderboardProps> = ({ teachers }) => {
  const today = new Date();
  const todayDateStr = AttendanceStorage.getTodayDate();

  // Primary view mode: 'daily' (Riwayat Harian) or 'recap' (Rekapitulasi Akumulasi Jam Kerja)
  const [viewMode, setViewMode] = useState<'daily' | 'recap'>('daily');

  // Daily view dual-mode date filter: 'single' (Harian) or 'range' (Rentang Tanggal)
  const [dailyDateMode, setDailyDateMode] = useState<'single' | 'range'>('single');
  const [selectedDate, setSelectedDate] = useState<string>(todayDateStr);
  const [rangeStartDate, setRangeStartDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return formatLocalYYYYMMDD(d);
  });
  const [rangeEndDate, setRangeEndDate] = useState<string>(todayDateStr);
  const [dailyStatusFilter, setDailyStatusFilter] = useState<'ALL' | 'HADIR_LENGKAP' | 'HADIR_MASUK' | 'BELUM_HADIR'>('ALL');

  // Quick Date Helpers
  const getYesterdayStr = () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return formatLocalYYYYMMDD(d);
  };

  const setPresetRange = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() - (days - 1));
    setRangeStartDate(formatLocalYYYYMMDD(d));
    setRangeEndDate(todayDateStr);
  };

  // Recap view controls
  const [recapPeriod, setRecapPeriod] = useState<'this_week' | 'this_month' | 'custom'>('this_month');
  const [selectedMonth, setSelectedMonth] = useState<number>(today.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(today.getFullYear());
  const [customStartDate, setCustomStartDate] = useState<string>(`${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`);
  const [customEndDate, setCustomEndDate] = useState<string>(todayDateStr);
  // Interactive Table Sort States
  type TeacherDailySortKey = 'date' | 'name' | 'position' | 'entryTime' | 'exitTime' | 'duration' | 'status';
  const [dailySort, setDailySort] = useState<{ key: TeacherDailySortKey; dir: 'asc' | 'desc' }>({ key: 'date', dir: 'desc' });

  const handleDailySort = (key: string) => {
    setDailySort(prev => toggleSortState(prev.key, prev.dir, key as TeacherDailySortKey, ['date', 'entryTime', 'exitTime', 'duration']));
  };

  type TeacherRecapSortKey = 'name' | 'position' | 'days' | 'hours' | 'avgHours' | 'earliestEntry' | 'latestExit';
  const [recapSort, setRecapSort] = useState<{ key: TeacherRecapSortKey; dir: 'asc' | 'desc' }>({ key: 'hours', dir: 'desc' });

  const handleRecapSort = (key: string) => {
    setRecapSort(prev => toggleSortState(prev.key, prev.dir, key as TeacherRecapSortKey, ['days', 'hours', 'avgHours']));
  };

  // Search filter
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [syncVersion, setSyncVersion] = useState<number>(0);

  // Subscribe to real-time changes
  useEffect(() => {
    const unsub = AttendanceStorage.subscribeToSync(() => {
      setSyncVersion(v => v + 1);
    });
    return () => unsub();
  }, []);

  // Ambil data absensi historis jika rentang berada di luar 7 hari terakhir
  useEffect(() => {
    let sDate = selectedDate;
    let eDate = selectedDate;
    if (viewMode === 'daily') {
      if (dailyDateMode === 'single') {
        sDate = selectedDate;
        eDate = selectedDate;
      } else {
        sDate = rangeStartDate <= rangeEndDate ? rangeStartDate : rangeEndDate;
        eDate = rangeStartDate <= rangeEndDate ? rangeEndDate : rangeStartDate;
      }
    } else {
      if (recapPeriod === 'this_week') {
        const d = new Date();
        d.setDate(d.getDate() - 6);
        sDate = formatLocalYYYYMMDD(d);
        eDate = todayDateStr;
      } else if (recapPeriod === 'this_month') {
        const mStr = String(selectedMonth).padStart(2, '0');
        const lastDay = new Date(selectedYear, selectedMonth, 0).getDate();
        sDate = `${selectedYear}-${mStr}-01`;
        eDate = `${selectedYear}-${mStr}-${String(lastDay).padStart(2, '0')}`;
      } else if (recapPeriod === 'custom') {
        sDate = customStartDate <= customEndDate ? customStartDate : customEndDate;
        eDate = customStartDate <= customEndDate ? customEndDate : customStartDate;
      }
    }

    if (sDate && eDate) {
      AttendanceStorage.fetchAttendanceByDateRange(sDate, eDate).catch(() => {});
    }
  }, [viewMode, dailyDateMode, selectedDate, rangeStartDate, rangeEndDate, recapPeriod, selectedMonth, selectedYear, customStartDate, customEndDate, todayDateStr]);

  // 1. DATA: Daily / Date Range Attendance History
  const dailyHistory = useMemo(() => {
    if (dailyDateMode === 'single') {
      return AttendanceStorage.getTeacherDailyHistory(selectedDate);
    } else {
      return AttendanceStorage.getTeacherDailyHistory({
        startDate: rangeStartDate,
        endDate: rangeEndDate
      });
    }
  }, [dailyDateMode, selectedDate, rangeStartDate, rangeEndDate, syncVersion]);

  // Filtered Daily History
  const filteredDailyList = useMemo(() => {
    let result = dailyHistory;

    if (dailyStatusFilter !== 'ALL') {
      result = result.filter(item => item.status === dailyStatusFilter);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(item => 
        item.teacher.name.toLowerCase().includes(q) ||
        (item.teacher.nip && item.teacher.nip.toLowerCase().includes(q)) ||
        item.teacher.position.toLowerCase().includes(q)
      );
    }

    const sorted = [...result].sort((a, b) => {
      let comparison = 0;
      switch (dailySort.key) {
        case 'date':
          comparison = (a.dateFormatted || '').localeCompare(b.dateFormatted || '');
          break;
        case 'name':
          comparison = (a.teacher.name || '').localeCompare(b.teacher.name || '', 'id');
          break;
        case 'position':
          comparison = (a.teacher.position || '').localeCompare(b.teacher.position || '', 'id');
          break;
        case 'entryTime':
          comparison = (a.entryTime || '').localeCompare(b.entryTime || '');
          break;
        case 'exitTime':
          comparison = (a.exitTime || '').localeCompare(b.exitTime || '');
          break;
        case 'duration':
          comparison = (a.durationMinutes || 0) - (b.durationMinutes || 0);
          break;
        case 'status':
          comparison = (a.status || '').localeCompare(b.status || '');
          break;
        default:
          comparison = 0;
      }
      return dailySort.dir === 'desc' ? -comparison : comparison;
    });

    return sorted;
  }, [dailyHistory, dailyStatusFilter, searchQuery, dailySort]);

  // Daily Statistics
  const dailyStats = useMemo(() => {
    const totalTeachers = dailyHistory.length;
    const hadirLengkap = dailyHistory.filter(i => i.status === 'HADIR_LENGKAP').length;
    const hadirMasuk = dailyHistory.filter(i => i.status === 'HADIR_MASUK').length;
    const belumHadir = dailyHistory.filter(i => i.status === 'BELUM_HADIR').length;
    const totalMinutes = dailyHistory.reduce((acc, curr) => acc + (curr.durationMinutes || 0), 0);

    return {
      totalTeachers,
      hadirLengkap,
      hadirMasuk,
      totalHadir: hadirLengkap + hadirMasuk,
      belumHadir,
      totalMinutes,
      formattedTotalTime: formatMinutesToHours(totalMinutes)
    };
  }, [dailyHistory]);

  // 2. DATA: Weekly / Monthly Accumulated Work Hours Analytics
  const workAnalytics: TeacherWorkSummary[] = useMemo(() => {
    return AttendanceStorage.getTeacherWorkAnalytics({
      period: recapPeriod,
      selectedMonth,
      selectedYear,
      startDate: customStartDate,
      endDate: customEndDate
    });
  }, [recapPeriod, selectedMonth, selectedYear, customStartDate, customEndDate, syncVersion]);

  // Filtered & Sorted Work Analytics
  const filteredRecapList = useMemo(() => {
    let result = [...workAnalytics];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(item => 
        item.teacherName.toLowerCase().includes(q) ||
        (item.nip && item.nip.toLowerCase().includes(q)) ||
        item.position.toLowerCase().includes(q)
      );
    }

    result.sort((a, b) => {
      let comparison = 0;
      switch (recapSort.key) {
        case 'name':
          comparison = (a.teacherName || '').localeCompare(b.teacherName || '', 'id');
          break;
        case 'position':
          comparison = (a.position || '').localeCompare(b.position || '', 'id');
          break;
        case 'days':
          comparison = (a.totalPresentDays || 0) - (b.totalPresentDays || 0);
          break;
        case 'hours':
          comparison = (a.totalWorkingMinutes || 0) - (b.totalWorkingMinutes || 0);
          break;
        case 'avgHours':
          comparison = (a.avgDailyMinutes || 0) - (b.avgDailyMinutes || 0);
          break;
        case 'earliestEntry':
          comparison = (a.earliestEntryTime || '').localeCompare(b.earliestEntryTime || '');
          break;
        case 'latestExit':
          comparison = (a.latestExitTime || '').localeCompare(b.latestExitTime || '');
          break;
        default:
          comparison = 0;
      }
      return recapSort.dir === 'desc' ? -comparison : comparison;
    });

    return result;
  }, [workAnalytics, searchQuery, recapSort]);

  // Recap Statistics
  const recapStats = useMemo(() => {
    const totalTeachers = workAnalytics.length;
    const activeTeachers = workAnalytics.filter(t => t.totalPresentDays > 0).length;
    const totalMinutes = workAnalytics.reduce((acc, curr) => acc + curr.totalWorkingMinutes, 0);
    const totalDays = workAnalytics.reduce((acc, curr) => acc + curr.totalPresentDays, 0);
    const avgDaysPerTeacher = activeTeachers > 0 ? (totalDays / activeTeachers).toFixed(1) : '0';
    const avgMinutesPerActiveTeacher = activeTeachers > 0 ? Math.round(totalMinutes / activeTeachers) : 0;

    return {
      totalTeachers,
      activeTeachers,
      totalMinutes,
      totalHoursFormatted: formatMinutesToHours(totalMinutes),
      avgDaysPerTeacher,
      avgMinutesPerActiveTeacherFormatted: formatMinutesToHours(avgMinutesPerActiveTeacher)
    };
  }, [workAnalytics]);

  // Export to Excel
  const handleExportExcel = () => {
    if (viewMode === 'daily') {
      const rows = filteredDailyList.map((item, idx) => ({
        'No': idx + 1,
        'Nama Guru / Tenaga Kependidikan': item.teacher.name,
        'NIP': item.teacher.nip || '-',
        'Jabatan / Mata Pelajaran': item.teacher.position,
        'Tanggal Presensi': formatToDDMMYYYY(item.dateFormatted, '/'),
        'Waktu Hadir Masuk': item.entryTime !== '-' ? `${item.entryTime} WIB` : '-',
        'Gerbang Masuk': item.entryGate,
        'Waktu Hadir Pulang': item.exitTime !== '-' ? `${item.exitTime} WIB` : '-',
        'Gerbang Pulang': item.exitGate,
        'Durasi Jam Kerja': item.durationMinutes > 0 ? formatMinutesToHours(item.durationMinutes) : (item.hasCheckedIn ? 'Sedang Bertugas' : '-'),
        'Status Presensi': item.status === 'HADIR_LENGKAP' 
          ? 'Hadir Lengkap' 
          : (item.status === 'HADIR_MASUK' ? 'Hadir Masuk (Aktif Mengajar)' : 'Belum Presensi')
      }));

      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Riwayat Harian');
      const fileLabel = dailyDateMode === 'single' ? formatToDDMMYYYY(selectedDate) : `${formatToDDMMYYYY(rangeStartDate)}_sd_${formatToDDMMYYYY(rangeEndDate)}`;
      XLSX.writeFile(wb, `Riwayat_Kehadiran_Guru_${fileLabel}.xlsx`);
    } else {
      let periodLabel = '';
      if (recapPeriod === 'this_week') {
        periodLabel = 'Minggu_Ini';
      } else if (recapPeriod === 'this_month') {
        periodLabel = `${MONTH_NAMES[selectedMonth - 1]}_${selectedYear}`;
      } else {
        periodLabel = `${formatToDDMMYYYY(customStartDate)}_sd_${formatToDDMMYYYY(customEndDate)}`;
      }

      const rows = filteredRecapList.map((item, idx) => ({
        'Urutan': idx + 1,
        'Nama Guru / PTK': item.teacherName,
        'NIP': item.nip || '-',
        'Jabatan / Mata Pelajaran': item.position,
        'Total Hari Hadir': `${item.totalPresentDays} Hari`,
        'Akumulasi Jam Kerja': formatMinutesToHours(item.totalWorkingMinutes),
        'Total Menit Kerja': item.totalWorkingMinutes,
        'Rata-rata Menit per Hari': item.avgDailyMinutes,
        'Rata-rata Durasi per Hari': formatMinutesToHours(item.avgDailyMinutes),
        'Waktu Hadir Terpagi': item.earliestEntryTime !== '-' ? `${item.earliestEntryTime} WIB` : '-',
        'Waktu Pulang Terakhir': item.latestExitTime !== '-' ? `${item.latestExitTime} WIB` : '-'
      }));

      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Rekapitulasi Jam Kerja');
      XLSX.writeFile(wb, `Rekap_Jam_Kerja_Guru_${periodLabel}.xlsx`);
    }
  };

  const { isLocked: isExporting, runLocked: runExportLocked } = useActionLock(600);

  return (
    <div className="space-y-5 w-full max-w-full overflow-x-hidden">
      
      {/* HEADER SECTION (Unboxed on canvas) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Presensi & Akumulasi Jam Kerja Guru
              </h1>
              <span className="px-2.5 py-0.5 bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs font-semibold rounded-full border border-blue-500/20">
                Khusus Guru & PTK
              </span>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Pencatatan kehadiran masuk dan pulang fleksibel, waktu aktual serta penghitungan akumulasi jam kerja guru.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => void runExportLocked(handleExportExcel)}
            disabled={isExporting}
            className="h-10 px-4 rounded-lg text-sm font-medium bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white flex items-center gap-2 transition-colors shadow-sm cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{isExporting ? 'Menyiapkan...' : 'Ekspor Excel (.xlsx)'}</span>
          </button>
        </div>
      </div>

      {/* PRIMARY VIEW MODE SWITCHER & SUB-CONTROLS */}
      <div className="ui-card p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        
        {/* Toggle View: Riwayat Harian vs Rekapitulasi Jam Kerja */}
        <div className="flex items-center bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200 dark:border-slate-700/60">
          <button
            type="button"
            onClick={() => setViewMode('daily')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              viewMode === 'daily'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>Riwayat Kehadiran Harian</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('recap')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              viewMode === 'recap'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Rekapitulasi Jam Kerja</span>
          </button>
        </div>

        {/* SUB-CONTROLS FOR SELECTED VIEW */}
        <div className="flex items-center gap-2 flex-wrap">
          
          {/* DAILY CONTROLS */}
          {viewMode === 'daily' && (
            <>
              {/* Mode Switcher: Harian vs Rentang Tanggal */}
              <div className="flex items-center bg-slate-100 dark:bg-slate-800/80 p-1 rounded-lg border border-slate-200 dark:border-slate-700/60 text-xs">
                <button
                  type="button"
                  onClick={() => setDailyDateMode('single')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                    dailyDateMode === 'single' ? 'bg-white dark:bg-[#151F32] text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Harian
                </button>
                <button
                  type="button"
                  onClick={() => setDailyDateMode('range')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                    dailyDateMode === 'range' ? 'bg-white dark:bg-[#151F32] text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Rentang Tanggal
                </button>
              </div>

              {dailyDateMode === 'single' ? (
                <>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="ui-input h-9 text-xs px-2.5 font-medium cursor-pointer"
                  />

                  <button
                    type="button"
                    onClick={() => setSelectedDate(todayDateStr)}
                    className={`h-9 px-2.5 text-xs rounded-lg border transition-colors cursor-pointer ${
                      selectedDate === todayDateStr
                        ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                        : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    Hari Ini
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedDate(getYesterdayStr())}
                    className={`h-9 px-2.5 text-xs rounded-lg border transition-colors cursor-pointer ${
                      selectedDate === getYesterdayStr()
                        ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                        : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    Kemarin
                  </button>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-1.5 text-xs">
                    <input
                      type="date"
                      value={rangeStartDate}
                      onChange={(e) => setRangeStartDate(e.target.value)}
                      className="ui-input h-9 text-xs px-2 font-medium cursor-pointer"
                    />
                    <span className="text-slate-400 font-medium">s/d</span>
                    <input
                      type="date"
                      value={rangeEndDate}
                      onChange={(e) => setRangeEndDate(e.target.value)}
                      className="ui-input h-9 text-xs px-2 font-medium cursor-pointer"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setPresetRange(3)}
                    className="h-9 px-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs rounded-lg transition-colors cursor-pointer"
                  >
                    3 Hari
                  </button>

                  <button
                    type="button"
                    onClick={() => setPresetRange(7)}
                    className="h-9 px-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs rounded-lg transition-colors cursor-pointer"
                  >
                    7 Hari
                  </button>
                </>
              )}

              {/* Status Filter */}
              <select
                value={dailyStatusFilter}
                onChange={(e) => setDailyStatusFilter(e.target.value as any)}
                className="ui-input h-9 text-xs px-2.5 cursor-pointer"
              >
                <option value="ALL">Semua Status</option>
                <option value="HADIR_LENGKAP">Hadir Lengkap (Masuk & Pulang)</option>
                <option value="HADIR_MASUK">Hadir Masuk Saja</option>
                <option value="BELUM_HADIR">Belum Presensi</option>
              </select>
            </>
          )}

          {/* RECAP CONTROLS */}
          {viewMode === 'recap' && (
            <>
              {/* Period Selector */}
              <div className="flex items-center bg-slate-100 dark:bg-slate-800/80 p-1 rounded-lg border border-slate-200 dark:border-slate-700/60 text-xs">
                <button
                  type="button"
                  onClick={() => setRecapPeriod('this_week')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                    recapPeriod === 'this_week'
                      ? 'bg-white dark:bg-[#151F32] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Minggu Ini
                </button>
                <button
                  type="button"
                  onClick={() => setRecapPeriod('this_month')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                    recapPeriod === 'this_month'
                      ? 'bg-white dark:bg-[#151F32] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Bulanan
                </button>
                <button
                  type="button"
                  onClick={() => setRecapPeriod('custom')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                    recapPeriod === 'custom'
                      ? 'bg-white dark:bg-[#151F32] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Kustom
                </button>
              </div>

              {/* Monthly Dropdowns */}
              {recapPeriod === 'this_month' && (
                <div className="flex items-center gap-1.5">
                  <select
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(Number(e.target.value))}
                    className="ui-input h-9 text-xs px-2.5 cursor-pointer"
                  >
                    {MONTH_NAMES.map((m, idx) => (
                      <option key={m} value={idx + 1}>{m}</option>
                    ))}
                  </select>

                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(Number(e.target.value))}
                    className="ui-input h-9 text-xs px-2.5 cursor-pointer"
                  >
                    {[2024, 2025, 2026, 2027].map(yr => (
                      <option key={yr} value={yr}>{yr}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Custom Date Range */}
              {recapPeriod === 'custom' && (
                <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="ui-input h-9 text-xs px-2"
                  />
                  <span>s/d</span>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="ui-input h-9 text-xs px-2"
                  />
                </div>
              )}

            </>
          )}

          {/* Search Input */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari guru / NIP..."
              className="ui-input h-9 text-xs pl-9 pr-3 w-48"
            />
          </div>

        </div>

      </div>

      {/* KPI METRICS OVERVIEW */}
      {viewMode === 'daily' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="ui-card p-5">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5 uppercase tracking-wider">
              <UserCheck className="w-4 h-4 text-slate-400" />
              Total Guru Terdata
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
              {dailyStats.totalTeachers}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Tenaga Pendidik Aktif
            </div>
          </div>

          <div className="ui-card p-5">
            <div className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1.5 uppercase tracking-wider">
              <Clock className="w-4 h-4 text-blue-500" />
              Sudah Hadir Masuk
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-bold text-blue-600 dark:text-blue-400 font-mono tabular-nums">
              {dailyStats.totalHadir}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              {dailyStats.hadirMasuk} sedang bertugas di sekolah
            </div>
          </div>

          <div className="ui-card p-5">
            <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 uppercase tracking-wider">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              Hadir Lengkap (Pulang)
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
              {dailyStats.hadirLengkap}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Presensi masuk & pulang lengkap
            </div>
          </div>

          <div className="ui-card p-5">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5 uppercase tracking-wider">
              <BarChart3 className="w-4 h-4 text-slate-400" />
              Total Jam Kerja
            </div>
            <div className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
              {dailyStats.formattedTotalTime}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Akumulasi jam mengajar hari ini
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="ui-card p-5">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5 uppercase tracking-wider">
              <UserCheck className="w-4 h-4 text-slate-400" />
              Guru Aktif Periode Ini
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
              {recapStats.activeTeachers} <span className="text-sm font-normal text-slate-400">/ {recapStats.totalTeachers}</span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Tercatat minimal 1 kali presensi
            </div>
          </div>

          <div className="ui-card p-5">
            <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 uppercase tracking-wider">
              <TrendingUp className="w-4 h-4 text-emerald-500" />
              Total Jam Kerja Guru
            </div>
            <div className="mt-2 text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
              {recapStats.totalHoursFormatted}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Akumulasi seluruh jam kerja PTK
            </div>
          </div>

          <div className="ui-card p-5">
            <div className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1.5 uppercase tracking-wider">
              <Calendar className="w-4 h-4 text-blue-500" />
              Rata-rata Hari Hadir
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-bold text-blue-600 dark:text-blue-400 font-mono tabular-nums">
              {recapStats.avgDaysPerTeacher} <span className="text-sm font-normal text-slate-400">Hari</span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Rerata kehadiran per guru
            </div>
          </div>

          <div className="ui-card p-5">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5 uppercase tracking-wider">
              <Clock className="w-4 h-4 text-slate-400" />
              Rata-rata Durasi Harian
            </div>
            <div className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
              {recapStats.avgMinutesPerActiveTeacherFormatted}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Rerata per hari kerja aktif
            </div>
          </div>
        </div>
      )}

      {/* TOP 3 DEDIKASI JAM KERJA PODIUM */}
      {viewMode === 'recap' && filteredRecapList.length >= 3 && filteredRecapList[0].totalWorkingMinutes > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Rank 2 */}
          <div className="ui-card p-5 flex flex-col items-center text-center relative overflow-hidden">
            <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-mono font-bold uppercase rounded-md mb-2 border border-slate-200 dark:border-slate-700">
              Urutan 02
            </span>
            <UserAvatar
              name={filteredRecapList[1].teacherName}
              role="GURU"
              size="lg"
              shape="passport"
              className="mb-2"
            />
            <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate max-w-full">
              {filteredRecapList[1].teacherName}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-full">{filteredRecapList[1].position}</p>
            <div className="mt-2 text-xs font-mono tabular-nums font-semibold text-blue-600 dark:text-blue-400">
              {formatMinutesToHours(filteredRecapList[1].totalWorkingMinutes)}
            </div>
            <div className="text-[10px] text-slate-400 font-mono mt-0.5">
              {filteredRecapList[1].totalPresentDays} Hari Hadir · Rata-rata {formatMinutesToShortHours(filteredRecapList[1].avgDailyMinutes)}/hari
            </div>
          </div>

          {/* Rank 1 (Top Dedication) */}
          <div className="ui-card p-5 border-emerald-500/40 flex flex-col items-center text-center relative overflow-hidden shadow-sm">
            <span className="px-2.5 py-0.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 text-[10px] font-mono font-bold uppercase rounded-full mb-2 flex items-center gap-1.5 border border-emerald-500/30">
              <Trophy className="w-3 h-3 text-emerald-500" />
              Urutan 01 · Jam Kerja Terbanyak
            </span>
            <UserAvatar
              name={filteredRecapList[0].teacherName}
              role="GURU"
              size="lg"
              shape="passport"
              className="mb-2 border-emerald-500"
            />
            <h4 className="text-base font-bold text-slate-900 dark:text-white truncate max-w-full">
              {filteredRecapList[0].teacherName}
            </h4>
            <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium truncate max-w-full">{filteredRecapList[0].position}</p>
            <div className="mt-2 text-sm font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-300">
              {formatMinutesToHours(filteredRecapList[0].totalWorkingMinutes)}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
              {filteredRecapList[0].totalPresentDays} Hari Hadir · Rata-rata {formatMinutesToShortHours(filteredRecapList[0].avgDailyMinutes)}/hari
            </div>
          </div>

          {/* Rank 3 */}
          <div className="ui-card p-5 flex flex-col items-center text-center relative overflow-hidden">
            <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-mono font-bold uppercase rounded-md mb-2 border border-slate-200 dark:border-slate-700">
              Urutan 03
            </span>
            <UserAvatar
              name={filteredRecapList[2].teacherName}
              role="GURU"
              size="lg"
              shape="passport"
              className="mb-2"
            />
            <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate max-w-full">
              {filteredRecapList[2].teacherName}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-full">{filteredRecapList[2].position}</p>
            <div className="mt-2 text-xs font-mono tabular-nums font-semibold text-blue-600 dark:text-blue-400">
              {formatMinutesToHours(filteredRecapList[2].totalWorkingMinutes)}
            </div>
            <div className="text-[10px] text-slate-400 font-mono mt-0.5">
              {filteredRecapList[2].totalPresentDays} Hari Hadir · Rata-rata {formatMinutesToShortHours(filteredRecapList[2].avgDailyMinutes)}/hari
            </div>
          </div>
        </div>
      )}

      {/* TABLE DATA PRESENTATION */}
      <div className="ui-card overflow-hidden">
        
        {/* Table Title Bar */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
          <span className="font-bold flex items-center gap-2 text-slate-800 dark:text-white">
            {viewMode === 'daily' ? (
              <>
                <CalendarDays className="w-4 h-4 text-blue-500" />
                <span>
                  Riwayat Hadir Masuk & Pulang Guru ({dailyDateMode === 'single' ? formatToDDMMYYYY(selectedDate) : `${formatToDDMMYYYY(rangeStartDate)} s/d ${formatToDDMMYYYY(rangeEndDate)}`})
                </span>
              </>
            ) : (
              <>
                <TrendingUp className="w-4 h-4 text-emerald-500" />
                <span>
                  Rekapitulasi Akumulasi Jam Kerja Guru (
                  {recapPeriod === 'this_week' 
                    ? 'Minggu Ini' 
                    : (recapPeriod === 'this_month' ? `${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}` : `${formatToDDMMYYYY(customStartDate)} s/d ${formatToDDMMYYYY(customEndDate)}`)
                  })
                </span>
              </>
            )}
          </span>
          <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Total Data: {viewMode === 'daily' ? filteredDailyList.length : filteredRecapList.length}
          </span>
        </div>

        {/* 1. DAILY ATTENDANCE TABLE */}
        {viewMode === 'daily' && (
          <div className="w-full overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-slate-800 text-[11px]">
                <tr>
                  <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center w-12">No</th>
                  {dailyDateMode === 'range' && (
                    <SortableTh sortKey="date" currentSortKey={dailySort.key} currentSortDir={dailySort.dir} onSort={handleDailySort}>Tanggal</SortableTh>
                  )}
                  <SortableTh sortKey="name" currentSortKey={dailySort.key} currentSortDir={dailySort.dir} onSort={handleDailySort}>Guru / PTK</SortableTh>
                  <SortableTh sortKey="position" currentSortKey={dailySort.key} currentSortDir={dailySort.dir} onSort={handleDailySort}>Jabatan / Mapel</SortableTh>
                  <SortableTh sortKey="entryTime" currentSortKey={dailySort.key} currentSortDir={dailySort.dir} onSort={handleDailySort}>Hadir Masuk</SortableTh>
                  <SortableTh sortKey="exitTime" currentSortKey={dailySort.key} currentSortDir={dailySort.dir} onSort={handleDailySort}>Hadir Pulang</SortableTh>
                  <SortableTh sortKey="duration" currentSortKey={dailySort.key} currentSortDir={dailySort.dir} onSort={handleDailySort}>Durasi Kerja</SortableTh>
                  <SortableTh sortKey="status" currentSortKey={dailySort.key} currentSortDir={dailySort.dir} onSort={handleDailySort} align="center">Status Presensi</SortableTh>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-200 font-medium">
                {filteredDailyList.length === 0 ? (
                  <tr>
                    <td colSpan={dailyDateMode === 'range' ? 8 : 7} className="py-12 text-center text-slate-400">
                      Tidak ada data presensi guru yang sesuai dengan kriteria filter.
                    </td>
                  </tr>
                ) : (
                  filteredDailyList.map((item, idx) => (
                    <tr key={item.id || `${item.dateFormatted}_${item.teacher.id}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center font-mono text-slate-400 text-xs">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      {dailyDateMode === 'range' && (
                        <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono text-slate-600 dark:text-slate-300 text-xs whitespace-nowrap">
                          {formatToDDMMYYYY(item.dateFormatted, '/')}
                        </td>
                      )}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar
                            name={item.teacher.name}
                            role="GURU"
                            size="sm"
                            shape="passport"
                          />
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white">{item.teacher.name}</div>
                            <div className="text-[11px] text-slate-400 font-mono">NIP: {item.teacher.nip || '-'}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-slate-600 dark:text-slate-300">{item.teacher.position}</td>
                      
                      {/* Jam Masuk & Gerbang */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono">
                        {item.hasCheckedIn ? (
                          <div>
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">{item.entryTime} WIB</span>
                            <div className="text-[10px] text-slate-400">{item.entryGate}</div>
                          </div>
                        ) : (
                          <span className="text-slate-400 font-mono">-</span>
                        )}
                      </td>

                      {/* Jam Pulang & Gerbang */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono">
                        {item.hasCheckedOut ? (
                          <div>
                            <span className="font-bold text-blue-600 dark:text-blue-400">{item.exitTime} WIB</span>
                            <div className="text-[10px] text-slate-400">{item.exitGate}</div>
                          </div>
                        ) : (
                          <span className="text-slate-400 font-mono">-</span>
                        )}
                      </td>

                      {/* Durasi Jam Kerja */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono">
                        {item.status === 'HADIR_LENGKAP' ? (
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

                      {/* Status Presensi Badge */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center">
                        {item.status === 'HADIR_LENGKAP' ? (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 px-2.5 py-0.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30 rounded-full text-[11px] font-semibold">
                            <CheckCircle className="w-3 h-3 text-emerald-500" />
                            Hadir Lengkap
                          </span>
                        ) : item.status === 'HADIR_MASUK' ? (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 px-2.5 py-0.5 bg-blue-500/10 text-blue-600 dark:text-blue-300 border border-blue-500/30 rounded-full text-[11px] font-semibold">
                            <Clock className="w-3 h-3 text-blue-500" />
                            Hadir Masuk
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 px-2.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 rounded-full text-[11px] font-medium">
                            <HelpCircle className="w-3 h-3 text-slate-400" />
                            Belum Presensi
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 2. RECAPITULATION & WORK HOURS TABLE */}
        {viewMode === 'recap' && (
          <div className="w-full overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-slate-800 text-[11px]">
                <tr>
                  <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center w-14">Urutan</th>
                  <SortableTh sortKey="name" currentSortKey={recapSort.key} currentSortDir={recapSort.dir} onSort={handleRecapSort}>Guru / PTK</SortableTh>
                  <SortableTh sortKey="position" currentSortKey={recapSort.key} currentSortDir={recapSort.dir} onSort={handleRecapSort}>Jabatan / Mapel</SortableTh>
                  <SortableTh sortKey="days" currentSortKey={recapSort.key} currentSortDir={recapSort.dir} onSort={handleRecapSort} align="center">Hari Hadir</SortableTh>
                  <SortableTh sortKey="hours" currentSortKey={recapSort.key} currentSortDir={recapSort.dir} onSort={handleRecapSort}>Akumulasi Jam Kerja</SortableTh>
                  <SortableTh sortKey="avgHours" currentSortKey={recapSort.key} currentSortDir={recapSort.dir} onSort={handleRecapSort}>Rata-rata / Hari</SortableTh>
                  <SortableTh sortKey="earliestEntry" currentSortKey={recapSort.key} currentSortDir={recapSort.dir} onSort={handleRecapSort}>Jam Masuk Terpagi</SortableTh>
                  <SortableTh sortKey="latestExit" currentSortKey={recapSort.key} currentSortDir={recapSort.dir} onSort={handleRecapSort}>Jam Pulang Terakhir</SortableTh>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-200 font-medium">
                {filteredRecapList.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      Belum ada data akumulasi kehadiran pada periode terpilih.
                    </td>
                  </tr>
                ) : (
                  filteredRecapList.map((item, idx) => (
                    <tr key={item.teacherId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center font-bold">
                        {idx === 0 && item.totalWorkingMinutes > 0 ? (
                          <span className="inline-flex items-center justify-center whitespace-nowrap shrink-0 px-2 py-0.5 bg-emerald-500 text-white rounded font-mono font-bold text-xs">#01</span>
                        ) : idx === 1 && item.totalWorkingMinutes > 0 ? (
                          <span className="inline-flex items-center justify-center whitespace-nowrap shrink-0 px-2 py-0.5 bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 rounded font-mono font-bold text-xs">#02</span>
                        ) : idx === 2 && item.totalWorkingMinutes > 0 ? (
                          <span className="inline-flex items-center justify-center whitespace-nowrap shrink-0 px-2 py-0.5 bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800/50 rounded font-mono font-bold text-xs">#03</span>
                        ) : (
                          <span className="inline-flex items-center justify-center whitespace-nowrap shrink-0 text-slate-400 font-mono text-xs">#{String(idx + 1).padStart(2, '0')}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar
                            name={item.teacherName}
                            role="GURU"
                            size="sm"
                            shape="passport"
                          />
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white">{item.teacherName}</div>
                            <div className="text-[11px] text-slate-400 font-mono">NIP: {item.nip || '-'}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-slate-600 dark:text-slate-300">{item.position}</td>
                      
                      {/* Hari Hadir */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center font-mono">
                        <span className={`font-semibold ${item.totalPresentDays > 0 ? 'text-slate-900 dark:text-slate-200' : 'text-slate-400'}`}>
                          {item.totalPresentDays} Hari
                        </span>
                      </td>

                      {/* Akumulasi Jam Kerja */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono">
                        <span className={`font-bold ${item.totalWorkingMinutes > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                          {formatMinutesToHours(item.totalWorkingMinutes)}
                        </span>
                      </td>

                      {/* Rata-rata per Hari */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono text-slate-600 dark:text-slate-300">
                        {item.avgDailyMinutes > 0 ? formatMinutesToHours(item.avgDailyMinutes) : '-'}
                      </td>

                      {/* Masuk Terpagi */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono text-slate-600 dark:text-slate-300">
                        {item.earliestEntryTime !== '-' ? `${item.earliestEntryTime} WIB` : '-'}
                      </td>

                      {/* Pulang Terakhir */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono text-slate-600 dark:text-slate-300">
                        {item.latestExitTime !== '-' ? `${item.latestExitTime} WIB` : '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

      </div>

    </div>
  );
};
