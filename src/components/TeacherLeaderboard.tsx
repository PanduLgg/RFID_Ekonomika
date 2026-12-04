import React, { useState, useMemo, useEffect } from 'react';
import { Teacher, TeacherWorkSummary } from '../types';
import { AttendanceStorage } from '../lib/storage';
import * as XLSX from 'xlsx';
import { 
  Award, 
  Sparkles, 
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
  HelpCircle,
  Layers
} from 'lucide-react';
import { UserAvatar } from './UserAvatar';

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

export const TeacherLeaderboard: React.FC<TeacherLeaderboardProps> = ({ teachers, onNavigateTab }) => {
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
    return d.toISOString().split('T')[0];
  });
  const [rangeEndDate, setRangeEndDate] = useState<string>(todayDateStr);
  const [dailyStatusFilter, setDailyStatusFilter] = useState<'ALL' | 'HADIR_LENGKAP' | 'HADIR_MASUK' | 'BELUM_HADIR'>('ALL');

  // Quick Date Helpers
  const getYesterdayStr = () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toISOString().split('T')[0];
  };

  const setPresetRange = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() - (days - 1));
    setRangeStartDate(d.toISOString().split('T')[0]);
    setRangeEndDate(todayDateStr);
  };

  // Recap view controls
  const [recapPeriod, setRecapPeriod] = useState<'this_week' | 'this_month' | 'custom'>('this_month');
  const [selectedMonth, setSelectedMonth] = useState<number>(today.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(today.getFullYear());
  const [customStartDate, setCustomStartDate] = useState<string>(`${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`);
  const [customEndDate, setCustomEndDate] = useState<string>(todayDateStr);
  const [sortBy, setSortBy] = useState<'hours' | 'days' | 'name'>('hours');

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

    return result;
  }, [dailyHistory, dailyStatusFilter, searchQuery]);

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
      if (sortBy === 'hours') {
        if (b.totalWorkingMinutes !== a.totalWorkingMinutes) {
          return b.totalWorkingMinutes - a.totalWorkingMinutes;
        }
        return b.totalPresentDays - a.totalPresentDays;
      } else if (sortBy === 'days') {
        if (b.totalPresentDays !== a.totalPresentDays) {
          return b.totalPresentDays - a.totalPresentDays;
        }
        return b.totalWorkingMinutes - a.totalWorkingMinutes;
      } else {
        return a.teacherName.localeCompare(b.teacherName);
      }
    });

    return result;
  }, [workAnalytics, searchQuery, sortBy]);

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
        'Tanggal Presensi': item.dateFormatted,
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
      const fileLabel = dailyDateMode === 'single' ? selectedDate : `${rangeStartDate}_sd_${rangeEndDate}`;
      XLSX.writeFile(wb, `Riwayat_Kehadiran_Guru_${fileLabel}.xlsx`);
    } else {
      let periodLabel = '';
      if (recapPeriod === 'this_week') {
        periodLabel = 'Minggu_Ini';
      } else if (recapPeriod === 'this_month') {
        periodLabel = `${MONTH_NAMES[selectedMonth - 1]}_${selectedYear}`;
      } else {
        periodLabel = `${customStartDate}_sd_${customEndDate}`;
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

  return (
    <div className="space-y-6">
      
      {/* HEADER SECTION */}
      <div className="bg-[#18181b] border border-zinc-800 rounded-lg p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 bg-blue-950/70 text-blue-300 text-xs font-bold rounded border border-blue-500/40 uppercase tracking-wide flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5 text-blue-400" />
              Khusus Guru & Tenaga Kependidikan (PTK)
            </span>
          </div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2 mt-1.5">
            <Award className="w-5 h-5 text-zinc-300" />
            <span>Presensi & Akumulasi Jam Kerja Guru</span>
          </h2>
          <p className="text-xs text-zinc-400 mt-1 max-w-2xl">
            Pencatatan kehadiran masuk dan pulang fleksibel tanpa pembatasan jam operasional, mencatat waktu aktual serta menghitung akumulasi jam kerja tanpa predikat keterlambatan.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {onNavigateTab && (
            <button
              type="button"
              onClick={() => onNavigateTab('leaderboard')}
              className="flex items-center gap-1.5 px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white font-semibold text-xs rounded border border-zinc-700 transition-colors cursor-pointer"
              title="Buka Papan Kedatangan Khusus Siswa"
            >
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <span>Peringkat Siswa</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs rounded shadow-sm transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Ekspor Excel (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* PRIMARY VIEW MODE SWITCHER (TAB NAVIGATION) */}
      <div className="bg-[#18181b] border border-zinc-800 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        
        {/* Toggle View: Riwayat Harian vs Rekapitulasi Jam Kerja */}
        <div className="flex items-center bg-[#121214] p-1 rounded-md border border-zinc-800">
          <button
            type="button"
            onClick={() => setViewMode('daily')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer ${
              viewMode === 'daily'
                ? 'bg-blue-600 text-white font-bold shadow-xs'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>Riwayat Kehadiran Harian</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('recap')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer ${
              viewMode === 'recap'
                ? 'bg-emerald-600 text-white font-bold shadow-xs'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Rekapitulasi Akumulasi Jam Kerja</span>
          </button>
        </div>

        {/* SUB-CONTROLS FOR SELECTED VIEW */}
        <div className="flex items-center gap-2 flex-wrap">
          
          {/* DAILY CONTROLS */}
          {viewMode === 'daily' && (
            <>
              {/* Mode Switcher: Harian vs Rentang Tanggal */}
              <div className="flex items-center bg-[#121214] p-0.5 rounded border border-zinc-800 text-xs">
                <button
                  type="button"
                  onClick={() => setDailyDateMode('single')}
                  className={`px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer ${
                    dailyDateMode === 'single' ? 'bg-zinc-700 text-white shadow-xs' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Harian
                </button>
                <button
                  type="button"
                  onClick={() => setDailyDateMode('range')}
                  className={`px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer ${
                    dailyDateMode === 'range' ? 'bg-zinc-700 text-white shadow-xs' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Rentang Tanggal
                </button>
              </div>

              {dailyDateMode === 'single' ? (
                <>
                  {/* Single Date Picker */}
                  <div className="flex items-center gap-1.5 bg-[#121214] px-2.5 py-1 rounded border border-zinc-800 text-xs">
                    <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="bg-transparent text-zinc-200 text-xs focus:outline-none cursor-pointer font-medium"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedDate(todayDateStr)}
                    className={`px-2 py-1 text-xs rounded border transition-colors cursor-pointer ${
                      selectedDate === todayDateStr
                        ? 'bg-blue-600/30 text-blue-300 border-blue-500/50 font-bold'
                        : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border-zinc-700'
                    }`}
                  >
                    Hari Ini
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedDate(getYesterdayStr())}
                    className={`px-2 py-1 text-xs rounded border transition-colors cursor-pointer ${
                      selectedDate === getYesterdayStr()
                        ? 'bg-blue-600/30 text-blue-300 border-blue-500/50 font-bold'
                        : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border-zinc-700'
                    }`}
                  >
                    Kemarin
                  </button>
                </>
              ) : (
                <>
                  {/* Custom Date Range */}
                  <div className="flex items-center gap-1 text-xs bg-[#121214] px-2.5 py-1 rounded border border-zinc-800">
                    <input
                      type="date"
                      value={rangeStartDate}
                      onChange={(e) => setRangeStartDate(e.target.value)}
                      className="bg-transparent text-zinc-200 text-xs focus:outline-none cursor-pointer font-medium"
                    />
                    <span className="text-zinc-500 font-medium">s/d</span>
                    <input
                      type="date"
                      value={rangeEndDate}
                      onChange={(e) => setRangeEndDate(e.target.value)}
                      className="bg-transparent text-zinc-200 text-xs focus:outline-none cursor-pointer font-medium"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setPresetRange(3)}
                    className="px-2 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs rounded border border-zinc-700 transition-colors cursor-pointer"
                  >
                    3 Hari
                  </button>

                  <button
                    type="button"
                    onClick={() => setPresetRange(7)}
                    className="px-2 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs rounded border border-zinc-700 transition-colors cursor-pointer"
                  >
                    7 Hari
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const yr = today.getFullYear();
                      const mo = String(today.getMonth() + 1).padStart(2, '0');
                      setRangeStartDate(`${yr}-${mo}-01`);
                      setRangeEndDate(todayDateStr);
                    }}
                    className="px-2 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs rounded border border-zinc-700 transition-colors cursor-pointer"
                  >
                    Bulan Ini
                  </button>
                </>
              )}

              {/* Status Filter */}
              <select
                value={dailyStatusFilter}
                onChange={(e) => setDailyStatusFilter(e.target.value as any)}
                className="bg-[#121214] border border-zinc-800 text-xs text-zinc-200 rounded px-2.5 py-1 focus:outline-none font-medium"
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
              <div className="flex items-center bg-[#121214] p-1 rounded-md border border-zinc-800 text-xs">
                <button
                  type="button"
                  onClick={() => setRecapPeriod('this_week')}
                  className={`px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer ${
                    recapPeriod === 'this_week'
                      ? 'bg-zinc-700 text-white shadow-xs'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Minggu Ini
                </button>
                <button
                  type="button"
                  onClick={() => setRecapPeriod('this_month')}
                  className={`px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer ${
                    recapPeriod === 'this_month'
                      ? 'bg-zinc-700 text-white shadow-xs'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Bulanan
                </button>
                <button
                  type="button"
                  onClick={() => setRecapPeriod('custom')}
                  className={`px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer ${
                    recapPeriod === 'custom'
                      ? 'bg-zinc-700 text-white shadow-xs'
                      : 'text-zinc-400 hover:text-white'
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
                    className="bg-[#121214] border border-zinc-800 text-xs text-zinc-200 rounded px-2.5 py-1 focus:outline-none font-medium"
                  >
                    {MONTH_NAMES.map((m, idx) => (
                      <option key={m} value={idx + 1}>{m}</option>
                    ))}
                  </select>

                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(Number(e.target.value))}
                    className="bg-[#121214] border border-zinc-800 text-xs text-zinc-200 rounded px-2.5 py-1 focus:outline-none font-medium"
                  >
                    {[2024, 2025, 2026, 2027].map(yr => (
                      <option key={yr} value={yr}>{yr}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Custom Date Range */}
              {recapPeriod === 'custom' && (
                <div className="flex items-center gap-1 text-xs text-zinc-400">
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="bg-[#121214] border border-zinc-800 rounded px-2 py-1 text-zinc-200 text-xs"
                  />
                  <span>s/d</span>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="bg-[#121214] border border-zinc-800 rounded px-2 py-1 text-zinc-200 text-xs"
                  />
                </div>
              )}

              {/* Sorting */}
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-[#121214] border border-zinc-800 text-xs text-zinc-200 rounded px-2.5 py-1 focus:outline-none font-medium"
              >
                <option value="hours">Urut: Jam Kerja Terbanyak</option>
                <option value="days">Urut: Hari Hadir Terbanyak</option>
                <option value="name">Urut: Nama Guru (A-Z)</option>
              </select>
            </>
          )}

          {/* Search Input */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari guru / NIP..."
              className="bg-[#121214] border border-zinc-800 text-xs text-zinc-200 rounded pl-8 pr-3 py-1 focus:outline-none focus:border-zinc-500 w-44"
            />
          </div>

        </div>

      </div>

      {/* KPI METRICS OVERVIEW */}
      {viewMode === 'daily' ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-[#18181b] border border-zinc-800 rounded-lg p-3.5 shadow-sm">
            <div className="text-[11px] font-semibold text-zinc-400 flex items-center gap-1.5 uppercase">
              <UserCheck className="w-3.5 h-3.5 text-zinc-400" />
              Total Guru Terdata
            </div>
            <div className="mt-1 text-2xl font-bold text-white font-mono tabular-nums">
              {dailyStats.totalTeachers}
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              Tenaga Pendidik Aktif
            </div>
          </div>

          <div className="bg-[#18181b] border border-blue-900/40 rounded-lg p-3.5 shadow-sm">
            <div className="text-[11px] font-semibold text-blue-300 flex items-center gap-1.5 uppercase">
              <Clock className="w-3.5 h-3.5 text-blue-400" />
              Sudah Hadir Masuk
            </div>
            <div className="mt-1 text-2xl font-bold text-blue-300 font-mono tabular-nums">
              {dailyStats.totalHadir}
            </div>
            <div className="text-[11px] text-blue-400/80 mt-0.5">
              {dailyStats.hadirMasuk} sedang bertugas di sekolah
            </div>
          </div>

          <div className="bg-[#18181b] border border-emerald-900/40 rounded-lg p-3.5 shadow-sm">
            <div className="text-[11px] font-semibold text-emerald-300 flex items-center gap-1.5 uppercase">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              Hadir Lengkap (Pulang)
            </div>
            <div className="mt-1 text-2xl font-bold text-emerald-400 font-mono tabular-nums">
              {dailyStats.hadirLengkap}
            </div>
            <div className="text-[11px] text-emerald-500/80 mt-0.5">
              Presensi masuk & pulang lengkap
            </div>
          </div>

          <div className="bg-[#18181b] border border-zinc-800 rounded-lg p-3.5 shadow-sm">
            <div className="text-[11px] font-semibold text-zinc-400 flex items-center gap-1.5 uppercase">
              <BarChart3 className="w-3.5 h-3.5 text-zinc-400" />
              Total Jam Kerja Terdata
            </div>
            <div className="mt-1 text-xl font-bold text-zinc-200 font-mono tabular-nums">
              {dailyStats.formattedTotalTime}
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              Akumulasi jam mengajar hari ini
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-[#18181b] border border-zinc-800 rounded-lg p-3.5 shadow-sm">
            <div className="text-[11px] font-semibold text-zinc-400 flex items-center gap-1.5 uppercase">
              <UserCheck className="w-3.5 h-3.5 text-zinc-400" />
              Guru Aktif Periode Ini
            </div>
            <div className="mt-1 text-2xl font-bold text-white font-mono tabular-nums">
              {recapStats.activeTeachers} <span className="text-sm font-normal text-zinc-400">/ {recapStats.totalTeachers}</span>
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              Tercatat minimal 1 kali presensi
            </div>
          </div>

          <div className="bg-[#18181b] border border-emerald-900/40 rounded-lg p-3.5 shadow-sm">
            <div className="text-[11px] font-semibold text-emerald-300 flex items-center gap-1.5 uppercase">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
              Total Jam Kerja Guru
            </div>
            <div className="mt-1 text-xl font-bold text-emerald-400 font-mono tabular-nums">
              {recapStats.totalHoursFormatted}
            </div>
            <div className="text-[11px] text-emerald-500/80 mt-0.5">
              Akumulasi seluruh jam kerja PTK
            </div>
          </div>

          <div className="bg-[#18181b] border border-blue-900/40 rounded-lg p-3.5 shadow-sm">
            <div className="text-[11px] font-semibold text-blue-300 flex items-center gap-1.5 uppercase">
              <Calendar className="w-3.5 h-3.5 text-blue-400" />
              Rata-rata Hari Hadir
            </div>
            <div className="mt-1 text-2xl font-bold text-blue-300 font-mono tabular-nums">
              {recapStats.avgDaysPerTeacher} <span className="text-sm font-normal text-zinc-400">Hari</span>
            </div>
            <div className="text-[11px] text-blue-400/80 mt-0.5">
              Rerata kehadiran per guru
            </div>
          </div>

          <div className="bg-[#18181b] border border-zinc-800 rounded-lg p-3.5 shadow-sm">
            <div className="text-[11px] font-semibold text-zinc-400 flex items-center gap-1.5 uppercase">
              <Clock className="w-3.5 h-3.5 text-zinc-400" />
              Rata-rata Durasi Harian
            </div>
            <div className="mt-1 text-xl font-bold text-zinc-200 font-mono tabular-nums">
              {recapStats.avgMinutesPerActiveTeacherFormatted}
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              Rerata per hari kerja aktif
            </div>
          </div>
        </div>
      )}

      {/* TOP 3 DEDIKASI JAM KERJA PODIUM (Only in Recap View when available) */}
      {viewMode === 'recap' && filteredRecapList.length >= 3 && filteredRecapList[0].totalWorkingMinutes > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Rank 2 */}
          <div className="card-container-compact flex flex-col items-center text-center relative overflow-hidden bg-[#18181b] border border-zinc-800 rounded-lg p-4">
            <span className="px-2 py-0.5 bg-zinc-800 text-zinc-300 text-[10px] font-mono font-bold uppercase rounded-sm mb-2 border border-zinc-700">
              Urutan 02
            </span>
            <UserAvatar
              name={filteredRecapList[1].teacherName}
              role="GURU"
              size="lg"
              shape="passport"
              className="mb-2"
            />
            <h4 className="text-sm font-bold text-white truncate max-w-full">
              {filteredRecapList[1].teacherName}
            </h4>
            <p className="text-xs text-zinc-400 truncate max-w-full">{filteredRecapList[1].position}</p>
            <div className="mt-2 text-xs font-mono tabular-nums font-semibold text-blue-300">
              {formatMinutesToHours(filteredRecapList[1].totalWorkingMinutes)}
            </div>
            <div className="text-[10px] text-zinc-500 font-mono mt-0.5">
              {filteredRecapList[1].totalPresentDays} Hari Hadir · Rata-rata {formatMinutesToShortHours(filteredRecapList[1].avgDailyMinutes)}/hari
            </div>
          </div>

          {/* Rank 1 (Top Dedication) */}
          <div className="card-container-compact border-emerald-500/40 flex flex-col items-center text-center relative overflow-hidden bg-[#18181b] rounded-lg p-4">
            <span className="px-2.5 py-0.5 bg-emerald-950/70 text-emerald-300 text-[10px] font-mono font-bold uppercase rounded-sm mb-2 flex items-center gap-1.5 border border-emerald-500/50">
              <Trophy className="w-3 h-3 text-emerald-400" />
              Urutan 01 · Jam Kerja Terbanyak
            </span>
            <UserAvatar
              name={filteredRecapList[0].teacherName}
              role="GURU"
              size="lg"
              shape="passport"
              className="mb-2 border-emerald-400"
            />
            <h4 className="text-base font-bold text-white truncate max-w-full">
              {filteredRecapList[0].teacherName}
            </h4>
            <p className="text-xs text-emerald-400 font-medium truncate max-w-full">{filteredRecapList[0].position}</p>
            <div className="mt-2 text-sm font-mono tabular-nums font-bold text-emerald-300">
              {formatMinutesToHours(filteredRecapList[0].totalWorkingMinutes)}
            </div>
            <div className="text-[11px] text-zinc-400 font-mono mt-0.5">
              {filteredRecapList[0].totalPresentDays} Hari Hadir · Rata-rata {formatMinutesToShortHours(filteredRecapList[0].avgDailyMinutes)}/hari
            </div>
          </div>

          {/* Rank 3 */}
          <div className="card-container-compact flex flex-col items-center text-center relative overflow-hidden bg-[#18181b] border border-zinc-800 rounded-lg p-4">
            <span className="px-2 py-0.5 bg-zinc-800 text-zinc-300 text-[10px] font-mono font-bold uppercase rounded-sm mb-2 border border-zinc-700">
              Urutan 03
            </span>
            <UserAvatar
              name={filteredRecapList[2].teacherName}
              role="GURU"
              size="lg"
              shape="passport"
              className="mb-2"
            />
            <h4 className="text-sm font-bold text-white truncate max-w-full">
              {filteredRecapList[2].teacherName}
            </h4>
            <p className="text-xs text-zinc-400 truncate max-w-full">{filteredRecapList[2].position}</p>
            <div className="mt-2 text-xs font-mono tabular-nums font-semibold text-blue-300">
              {formatMinutesToHours(filteredRecapList[2].totalWorkingMinutes)}
            </div>
            <div className="text-[10px] text-zinc-500 font-mono mt-0.5">
              {filteredRecapList[2].totalPresentDays} Hari Hadir · Rata-rata {formatMinutesToShortHours(filteredRecapList[2].avgDailyMinutes)}/hari
            </div>
          </div>
        </div>
      )}

      {/* TABLE DATA PRESENTATION */}
      <div className="bg-[#18181b] border border-zinc-800 rounded-lg overflow-hidden shadow-sm">
        
        {/* Table Title Bar */}
        <div className="px-4 py-3 bg-[#121214] border-b border-zinc-800 flex items-center justify-between text-xs text-zinc-300">
          <span className="font-bold flex items-center gap-2">
            {viewMode === 'daily' ? (
              <>
                <CalendarDays className="w-4 h-4 text-blue-400" />
                <span>
                  Riwayat Hadir Masuk & Pulang Guru ({dailyDateMode === 'single' ? selectedDate : `${rangeStartDate} s/d ${rangeEndDate}`})
                </span>
              </>
            ) : (
              <>
                <TrendingUp className="w-4 h-4 text-emerald-400" />
                <span>
                  Rekapitulasi Akumulasi Jam Kerja Guru (
                  {recapPeriod === 'this_week' 
                    ? 'Minggu Ini' 
                    : (recapPeriod === 'this_month' ? `${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}` : `${customStartDate} s/d ${customEndDate}`)
                  })
                </span>
              </>
            )}
          </span>
          <span className="text-zinc-400 font-mono tabular-nums">
            Total Data: {viewMode === 'daily' ? filteredDailyList.length : filteredRecapList.length}
          </span>
        </div>

        {/* 1. DAILY ATTENDANCE TABLE */}
        {viewMode === 'daily' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-zinc-300">
              <thead className="bg-[#121214] text-zinc-400 uppercase font-semibold border-b border-zinc-800 text-[11px]">
                <tr>
                  <th className="py-3 px-4 text-center w-12">No</th>
                  {dailyDateMode === 'range' && (
                    <th className="py-3 px-4 font-mono">Tanggal</th>
                  )}
                  <th className="py-3 px-4">Guru / Tenaga Pendidik</th>
                  <th className="py-3 px-4">Jabatan / Mapel</th>
                  <th className="py-3 px-4 font-mono">Hadir Masuk</th>
                  <th className="py-3 px-4 font-mono">Hadir Pulang</th>
                  <th className="py-3 px-4 font-mono">Durasi Kerja</th>
                  <th className="py-3 px-4 text-center">Status Presensi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {filteredDailyList.length === 0 ? (
                  <tr>
                    <td colSpan={dailyDateMode === 'range' ? 8 : 7} className="py-8 text-center text-zinc-500">
                      Tidak ada data presensi guru yang sesuai dengan kriteria filter.
                    </td>
                  </tr>
                ) : (
                  filteredDailyList.map((item, idx) => (
                    <tr key={item.id || `${item.dateFormatted}_${item.teacher.id}`} className="hover:bg-zinc-800/40 transition-colors">
                      <td className="py-3 px-4 text-center font-mono text-zinc-400 text-xs">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      {dailyDateMode === 'range' && (
                        <td className="py-3 px-4 font-mono text-zinc-300 text-xs whitespace-nowrap">
                          {item.dateFormatted}
                        </td>
                      )}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar
                            name={item.teacher.name}
                            role="GURU"
                            size="sm"
                            shape="passport"
                          />
                          <div>
                            <div className="font-semibold text-white">{item.teacher.name}</div>
                            <div className="text-[11px] text-zinc-400 font-mono">NIP: {item.teacher.nip || '-'}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-zinc-300">{item.teacher.position}</td>
                      
                      {/* Jam Masuk & Gerbang */}
                      <td className="py-3 px-4 font-mono">
                        {item.hasCheckedIn ? (
                          <div>
                            <span className="font-bold text-emerald-400">{item.entryTime} WIB</span>
                            <div className="text-[10px] text-zinc-500">{item.entryGate}</div>
                          </div>
                        ) : (
                          <span className="text-zinc-600 font-mono">-</span>
                        )}
                      </td>

                      {/* Jam Pulang & Gerbang */}
                      <td className="py-3 px-4 font-mono">
                        {item.hasCheckedOut ? (
                          <div>
                            <span className="font-bold text-blue-400">{item.exitTime} WIB</span>
                            <div className="text-[10px] text-zinc-500">{item.exitGate}</div>
                          </div>
                        ) : (
                          <span className="text-zinc-600 font-mono">-</span>
                        )}
                      </td>

                      {/* Durasi Jam Kerja */}
                      <td className="py-3 px-4 font-mono">
                        {item.status === 'HADIR_LENGKAP' ? (
                          <span className="font-bold text-zinc-200">
                            {formatMinutesToHours(item.durationMinutes)}
                          </span>
                        ) : item.status === 'HADIR_MASUK' ? (
                          <span className="text-blue-400 text-[11px] font-semibold italic">
                            Sedang Bertugas
                          </span>
                        ) : (
                          <span className="text-zinc-600">-</span>
                        )}
                      </td>

                      {/* Status Presensi Badge */}
                      <td className="py-3 px-4 text-center">
                        {item.status === 'HADIR_LENGKAP' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-emerald-950/70 text-emerald-300 border border-emerald-500/40 rounded text-[11px] font-semibold">
                            <CheckCircle className="w-3 h-3 text-emerald-400" />
                            Hadir Lengkap
                          </span>
                        ) : item.status === 'HADIR_MASUK' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-blue-950/70 text-blue-300 border border-blue-500/40 rounded text-[11px] font-semibold">
                            <Clock className="w-3 h-3 text-blue-400" />
                            Hadir Masuk
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-zinc-800 text-zinc-400 border border-zinc-700 rounded text-[11px] font-medium">
                            <HelpCircle className="w-3 h-3 text-zinc-500" />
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
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-zinc-300">
              <thead className="bg-[#121214] text-zinc-400 uppercase font-semibold border-b border-zinc-800 text-[11px]">
                <tr>
                  <th className="py-3 px-4 text-center w-14">Urutan</th>
                  <th className="py-3 px-4">Guru / Tenaga Pendidik</th>
                  <th className="py-3 px-4">Jabatan / Mapel</th>
                  <th className="py-3 px-4 text-center font-mono">Hari Hadir</th>
                  <th className="py-3 px-4 font-mono">Akumulasi Jam Kerja</th>
                  <th className="py-3 px-4 font-mono">Rata-rata / Hari</th>
                  <th className="py-3 px-4 font-mono">Jam Masuk Terpagi</th>
                  <th className="py-3 px-4 font-mono">Jam Pulang Terakhir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {filteredRecapList.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-zinc-500">
                      Belum ada data akumulasi kehadiran pada periode terpilih.
                    </td>
                  </tr>
                ) : (
                  filteredRecapList.map((item, idx) => (
                    <tr key={item.teacherId} className="hover:bg-zinc-800/40 transition-colors">
                      <td className="py-3 px-4 text-center font-bold">
                        {idx === 0 && item.totalWorkingMinutes > 0 ? (
                          <span className="px-2 py-0.5 bg-emerald-950/70 text-emerald-300 border border-emerald-500/50 rounded-sm font-mono font-bold text-xs">#01</span>
                        ) : idx === 1 && item.totalWorkingMinutes > 0 ? (
                          <span className="px-2 py-0.5 bg-zinc-800 text-zinc-200 border border-zinc-600 rounded-sm font-mono font-bold text-xs">#02</span>
                        ) : idx === 2 && item.totalWorkingMinutes > 0 ? (
                          <span className="px-2 py-0.5 bg-amber-950/70 text-amber-300 border border-amber-500/50 rounded-sm font-mono font-bold text-xs">#03</span>
                        ) : (
                          <span className="text-zinc-500 font-mono text-xs">#{String(idx + 1).padStart(2, '0')}</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar
                            name={item.teacherName}
                            role="GURU"
                            size="sm"
                            shape="passport"
                          />
                          <div>
                            <div className="font-semibold text-white">{item.teacherName}</div>
                            <div className="text-[11px] text-zinc-400 font-mono">NIP: {item.nip || '-'}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-zinc-300">{item.position}</td>
                      
                      {/* Hari Hadir */}
                      <td className="py-3 px-4 text-center font-mono">
                        <span className={`font-semibold ${item.totalPresentDays > 0 ? 'text-zinc-200' : 'text-zinc-600'}`}>
                          {item.totalPresentDays} Hari
                        </span>
                      </td>

                      {/* Akumulasi Jam Kerja */}
                      <td className="py-3 px-4 font-mono">
                        <span className={`font-bold ${item.totalWorkingMinutes > 0 ? 'text-emerald-400' : 'text-zinc-600'}`}>
                          {formatMinutesToHours(item.totalWorkingMinutes)}
                        </span>
                      </td>

                      {/* Rata-rata per Hari */}
                      <td className="py-3 px-4 font-mono text-zinc-300">
                        {item.avgDailyMinutes > 0 ? formatMinutesToHours(item.avgDailyMinutes) : '-'}
                      </td>

                      {/* Masuk Terpagi */}
                      <td className="py-3 px-4 font-mono text-zinc-300">
                        {item.earliestEntryTime !== '-' ? `${item.earliestEntryTime} WIB` : '-'}
                      </td>

                      {/* Pulang Terakhir */}
                      <td className="py-3 px-4 font-mono text-zinc-300">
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
