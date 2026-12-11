import React, { useState, useMemo, useEffect } from 'react';
import { 
  Trophy, 
  Search, 
  FileSpreadsheet, 
  Printer, 
  ChevronRight, 
  X, 
  Trash2
} from 'lucide-react';
import { StudentEarlyRankItem, SchoolSchedule } from '../types';
import { AttendanceStorage } from '../lib/storage';
import { formatToDDMMYYYY } from '../lib/dateUtils';
import { executePrintHtml } from '../lib/exportUtils';

interface StudentEarlyLeaderboardProps {
  schedule: SchoolSchedule;
  standalone?: boolean;
}

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export const StudentEarlyLeaderboard: React.FC<StudentEarlyLeaderboardProps> = ({
  schedule
}) => {
  const [syncVersion, setSyncVersion] = useState<number>(0);
  const [period, setPeriod] = useState<'today' | 'this_week' | 'this_month' | 'this_semester' | 'all_time' | 'custom'>('this_month');
  const [selectedClass, setSelectedClass] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [customStartDate, setCustomStartDate] = useState<string>(
    new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [customEndDate, setCustomEndDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );

  // Subscribe to realtime changes
  useEffect(() => {
    const unsub = AttendanceStorage.subscribeToSync(() => {
      setSyncVersion(v => v + 1);
    });
    return () => unsub();
  }, []);

  // Detail Modal for Single Student's Early Records
  const [selectedStudentDetail, setSelectedStudentDetail] = useState<StudentEarlyRankItem | null>(null);

  // Fetch ranking data
  const rankingData = useMemo(() => {
    return AttendanceStorage.getStudentEarlyRankings({
      period,
      startDate: customStartDate,
      endDate: customEndDate,
      classFilter: selectedClass
    });
  }, [period, customStartDate, customEndDate, selectedClass, syncVersion]);

  // All available classes for filter dropdown
  const availableClasses = useMemo(() => {
    const fromStore = AttendanceStorage.getClasses();
    const fromStudents = AttendanceStorage.getStudents().map(s => s.class).filter(Boolean);
    return Array.from(new Set([...fromStore, ...fromStudents])).sort();
  }, [syncVersion]);

  // Filtered and searched list
  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rankingData.filter(item => {
      if (q) {
        const nameMatch = (item.studentName || '').toLowerCase().includes(q);
        const nisMatch = (item.nis || '').toLowerCase().includes(q);
        const nisnMatch = (item.nisn || '').toLowerCase().includes(q);
        const classMatch = (item.studentClass || '').toLowerCase().includes(q);
        if (!nameMatch && !nisMatch && !nisnMatch && !classMatch) return false;
      }
      return true;
    });
  }, [rankingData, searchQuery]);

  // Period Display Label
  const periodLabel = useMemo(() => {
    const now = new Date();
    if (period === 'today') {
      return `Hari Ini (${now.toLocaleDateString('id-ID', { dateStyle: 'full' })})`;
    } else if (period === 'this_week') {
      return `Minggu Ini (${now.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' })})`;
    } else if (period === 'this_month') {
      return `Bulan ${MONTH_NAMES[now.getMonth()]} ${now.getFullYear()}`;
    } else if (period === 'this_semester') {
      return now.getMonth() >= 6 ? `Semester Ganjil ${now.getFullYear()}` : `Semester Genap ${now.getFullYear()}`;
    } else if (period === 'all_time') {
      return 'Semua Catatan Waktu';
    } else {
      return `${formatToDDMMYYYY(customStartDate)} s/d ${formatToDDMMYYYY(customEndDate)}`;
    }
  }, [period, customStartDate, customEndDate]);

  // Print Early Report
  const handlePrintEarlyReport = () => {
    if (filteredList.length === 0) {
      alert('Tidak ada data siswa untuk dicetak.');
      return;
    }

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Peringkat Kedatangan Terpagi & Tepat Waktu - ${schedule.schoolName}</title>
        <style>
          body { font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, sans-serif; margin: 24px; color: #0f172a; font-size: 12px; line-height: 1.5; }
          .header { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px; }
          .header h1 { font-size: 15px; font-weight: 700; margin: 0; text-transform: uppercase; letter-spacing: 0.5px; }
          .header h2 { font-size: 12px; font-weight: 600; margin: 4px 0 0 0; color: #475569; }
          .meta { display: flex; justify-content: space-between; margin-bottom: 12px; font-size: 11px; color: #334155; }
          table { width: 100%; border-collapse: collapse; margin-top: 8px; }
          th, td { border: 1px solid #cbd5e1; padding: 7px 10px; text-align: left; }
          th { background-color: #f8fafc; font-weight: 700; font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; color: #475569; }
          .text-center { text-align: center; }
          .text-right { text-align: right; }
          .top1 { background-color: #fef9c3; font-weight: 600; }
          .top2 { background-color: #f1f5f9; font-weight: 600; }
          .top3 { background-color: #ffedd5; font-weight: 600; }
          .footer { margin-top: 40px; display: flex; justify-content: space-between; page-break-inside: avoid; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>${schedule.schoolName || 'Sistem Presensi Sekolah'}</h1>
          <h2>LAPORAN PERINGKAT SISWA TERPAGI & DISIPLIN TEPAT WAKTU</h2>
          <p style="margin: 4px 0 0 0; font-size: 11px; color: #64748b;">
            Periode: <strong>${periodLabel}</strong> | Tanggal Cetak: ${new Date().toLocaleString('id-ID')}
          </p>
        </div>

        <div class="meta">
          <div>Filter Rombel: <strong>${selectedClass === 'ALL' ? 'Semua Kelas' : selectedClass}</strong></div>
          <div>Jumlah Siswa: <strong>${filteredList.length} Siswa</strong></div>
        </div>

        <table>
          <thead>
            <tr>
              <th class="text-center" style="width: 40px;">Rank</th>
              <th>Nama Lengkap Siswa</th>
              <th style="width: 90px;">NISN</th>
              <th style="width: 80px;">Kelas</th>
              <th class="text-center" style="width: 90px;">Tepat Waktu</th>
              <th class="text-center" style="width: 80px;">Total Hadir</th>
              <th class="text-center" style="width: 90px;">Jam Terpagi</th>
              <th class="text-center" style="width: 100px;">Rata-rata Masuk</th>
            </tr>
          </thead>
          <tbody>
            ${filteredList.map((item, idx) => `
              <tr class="${idx === 0 ? 'top1' : idx === 1 ? 'top2' : idx === 2 ? 'top3' : ''}">
                <td class="text-center">#${item.rank}</td>
                <td><strong>${item.studentName}</strong></td>
                <td>${item.nisn || '-'}</td>
                <td>${item.studentClass || '-'}</td>
                <td class="text-center">${item.onTimeCount} Kali</td>
                <td class="text-center">${item.totalPresent} Hari</td>
                <td class="text-center">${item.earliestTime} WIB</td>
                <td class="text-center">${item.avgArrivalTime} WIB</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div class="footer">
          <div style="text-align: center; width: 220px;">
            Mengetahui,<br>Kepala Sekolah<br><br><br><br>
            <strong>_____________________</strong>
          </div>
          <div style="text-align: center; width: 220px;">
            Depok, ${new Date().toLocaleDateString('id-ID', { dateStyle: 'long' })}<br>
            Kesiswaan / Guru Piket<br><br><br><br>
            <strong>_____________________</strong>
          </div>
        </div>

        <script>
          window.onload = function() { window.print(); }
        </script>
      </body>
      </html>
    `;

    executePrintHtml(htmlContent, `Peringkat Kedatangan Terpagi - ${schedule.schoolName}`);
  };

  // Export to CSV
  const handleExportCSV = () => {
    if (filteredList.length === 0) {
      alert('Tidak ada data siswa untuk diekspor.');
      return;
    }

    const headers = [
      'Peringkat',
      'Nama Siswa',
      'NISN',
      'Kelas',
      'Kehadiran Tepat Waktu (Kali)',
      'Total Kehadiran (Hari)',
      'Jam Datang Terpagi',
      'Tanggal Datang Terpagi',
      'Rata-rata Jam Datang'
    ];

    const rows = filteredList.map((item, idx) => [
      idx + 1,
      `"${item.studentName.replace(/"/g, '""')}"`,
      `"${item.nisn || '-'}"`,
      `"${item.studentClass || '-'}"`,
      item.onTimeCount,
      item.totalPresent,
      item.earliestTime,
      formatToDDMMYYYY(item.earliestDate),
      item.avgArrivalTime
    ]);

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows.map(e => e.join(';'))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const dateStamp = formatToDDMMYYYY(new Date());
    link.setAttribute('download', `REKAP_SISWA_TERPAGI_${dateStamp}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleClearAllAttendance = async () => {
    if (window.confirm("KONFIRMASI RESET / HAPUS TOTAL DATA PRESENSI:\n\nApakah Anda yakin ingin MENGHAPUS SELURUH RIWAYAT LOG PRESENSI?\n\nSemua data kehadiran, jam terpagi, dan keterlambatan akan di-reset menjadi kosong (0 data).")) {
      const res = await AttendanceStorage.clearAllAttendanceData();
      alert(res.message);
      setSelectedStudentDetail(null);
    }
  };

  const handleDeleteRecord = async (recId: string) => {
    if (window.confirm("Hapus catatan log presensi ini dari database?")) {
      await AttendanceStorage.deleteAttendanceRecordByIds([recId]);
      if (selectedStudentDetail) {
        const updated = selectedStudentDetail.records.filter(r => r.id !== recId);
        if (updated.length === 0) {
          setSelectedStudentDetail(null);
        } else {
          setSelectedStudentDetail({
            ...selectedStudentDetail,
            records: updated
          });
        }
      }
    }
  };

  return (
    <div className="space-y-5 w-full max-w-full overflow-x-hidden">
      
      {/* Top Header (Unboxed on canvas) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20 flex items-center justify-center shrink-0">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Peringkat Siswa Terpagi & Disiplin
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                Khusus Siswa
              </span>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Daftar siswa dengan kehadiran tepat waktu tertinggi dan waktu tap presensi paling awal.
            </p>
          </div>
        </div>

        {/* Export, Print & Reset Actions */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={handleClearAllAttendance}
            className="h-10 px-4 rounded-lg text-sm font-medium bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 flex items-center gap-2 transition-colors cursor-pointer"
            title="Hapus Semua Riwayat Presensi / Log Absensi (Reset ke 0)"
          >
            <Trash2 className="w-4 h-4 text-rose-500" />
            <span>Reset Data Presensi</span>
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="h-10 px-4 rounded-lg text-sm font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-2 transition-colors cursor-pointer shadow-xs"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Ekspor CSV</span>
          </button>
          <button
            type="button"
            onClick={handlePrintEarlyReport}
            className="h-10 px-4 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-2 transition-colors shadow-sm cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Rekap</span>
          </button>
        </div>
      </div>

      {/* Podium Top 3 Cards */}
      {filteredList.length >= 3 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          
          {/* Peringkat 2 */}
          <div className="order-2 md:order-1 ui-card p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 rounded text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                Peringkat 2
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">{filteredList[1].studentClass}</span>
            </div>
            <div className="my-3">
              <h4 className="font-bold text-slate-900 dark:text-white text-base truncate">{filteredList[1].studentName}</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">NISN: {filteredList[1].nisn || '-'}</p>
            </div>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-mono tabular-nums">
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{filteredList[1].onTimeCount}x Tepat Waktu</span>
              <span className="text-slate-600 dark:text-slate-300 font-mono text-[11px]">Terpagi: {filteredList[1].earliestTime}</span>
            </div>
          </div>

          {/* Peringkat 1 */}
          <div className="order-1 md:order-2 ui-card p-5 border-amber-500/40 flex flex-col justify-between relative shadow-sm">
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 flex items-center gap-1">
                <Trophy className="w-3 h-3 text-amber-500" />
                Peringkat 1 Terpagi
              </span>
              <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">{filteredList[0].studentClass}</span>
            </div>
            <div className="my-3">
              <h3 className="font-bold text-slate-900 dark:text-amber-200 text-lg truncate">{filteredList[0].studentName}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">NISN: {filteredList[0].nisn || '-'}</p>
            </div>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-mono tabular-nums">
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">{filteredList[0].onTimeCount}x Tepat Waktu</span>
              <span className="text-amber-600 dark:text-amber-300 font-mono font-semibold text-[11px]">Terpagi: {filteredList[0].earliestTime}</span>
            </div>
          </div>

          {/* Peringkat 3 */}
          <div className="order-3 ui-card p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 rounded text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                Peringkat 3
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">{filteredList[2].studentClass}</span>
            </div>
            <div className="my-3">
              <h4 className="font-bold text-slate-900 dark:text-white text-base truncate">{filteredList[2].studentName}</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">NISN: {filteredList[2].nisn || '-'}</p>
            </div>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-mono tabular-nums">
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{filteredList[2].onTimeCount}x Tepat Waktu</span>
              <span className="text-slate-600 dark:text-slate-300 font-mono text-[11px]">Terpagi: {filteredList[2].earliestTime}</span>
            </div>
          </div>

        </div>
      )}

      {/* Filter & Period Toolbar */}
      <div className="ui-card p-4 space-y-4">
        
        {/* Row 1: Period Selection */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3.5">
          <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200 dark:border-slate-700/60 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setPeriod('today')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                period === 'today' ? 'bg-blue-600 text-white font-bold shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Hari Ini
            </button>
            <button
              type="button"
              onClick={() => setPeriod('this_week')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                period === 'this_week' ? 'bg-blue-600 text-white font-bold shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Minggu Ini
            </button>
            <button
              type="button"
              onClick={() => setPeriod('this_month')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                period === 'this_month' ? 'bg-blue-600 text-white font-bold shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Bulan Ini
            </button>
            <button
              type="button"
              onClick={() => setPeriod('this_semester')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                period === 'this_semester' ? 'bg-blue-600 text-white font-bold shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Semester Ini
            </button>
            <button
              type="button"
              onClick={() => setPeriod('all_time')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                period === 'all_time' ? 'bg-blue-600 text-white font-bold shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Semua Waktu
            </button>
            <button
              type="button"
              onClick={() => setPeriod('custom')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                period === 'custom' ? 'bg-blue-600 text-white font-bold shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Kustom
            </button>
          </div>

          <div className="text-xs text-slate-600 dark:text-slate-300 font-medium bg-slate-50 dark:bg-slate-900/40 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800">
            <span className="text-slate-400">Periode: </span>
            <span className="font-semibold text-slate-900 dark:text-white">{periodLabel}</span>
          </div>
        </div>

        {/* Row 2: Custom Date Range (If custom selected) */}
        {period === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 p-3 bg-slate-50 dark:bg-slate-900/40 rounded-lg border border-slate-200 dark:border-slate-700/80 text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Rentang Tanggal:</span>
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => setCustomStartDate(e.target.value)}
              className="ui-input h-9 text-xs font-mono"
            />
            <span className="text-slate-400">s/d</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              className="ui-input h-9 text-xs font-mono"
            />
          </div>
        )}

        {/* Row 3: Class Filter and Search Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama siswa, NISN, atau kelas..."
              className="ui-input w-full pl-10 pr-3 h-10 text-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium shrink-0">Filter Kelas:</span>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="ui-input h-10 text-xs px-3 cursor-pointer"
            >
              <option value="ALL">Semua Kelas ({availableClasses.length})</option>
              {availableClasses.map(cls => (
                <option key={cls} value={cls}>{cls}</option>
              ))}
            </select>
          </div>
        </div>

      </div>

      {/* Ranking Table */}
      <div className="ui-card overflow-hidden">
        <div className="w-full overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase font-semibold text-[11px] border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center w-16">Peringkat</th>
                <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Nama Siswa</th>
                <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Kelas</th>
                <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center">Tepat Waktu</th>
                <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center">Total Hadir</th>
                <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center">Jam Terpagi</th>
                <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center">Rata-Rata Masuk</th>
                <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center w-24">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-200 font-medium">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    Tidak ada data presensi masuk siswa untuk kriteria filter yang dipilih.
                  </td>
                </tr>
              ) : (
                filteredList.map((item) => (
                  <tr 
                    key={item.studentId}
                    className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors ${
                      item.rank === 1 ? 'bg-amber-500/5' : ''
                    }`}
                  >
                    <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center whitespace-nowrap">
                      <span className={`inline-flex items-center justify-center w-6 h-6 rounded-lg font-bold text-xs whitespace-nowrap shrink-0 ${
                        item.rank === 1 
                          ? 'bg-amber-500 text-slate-950 font-black' 
                          : item.rank === 2 
                          ? 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200' 
                          : item.rank === 3 
                          ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800/50' 
                          : 'text-slate-400'
                      }`}>
                        #{item.rank}
                      </span>
                    </td>

                    <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      <div>
                        <span className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer" onClick={() => setSelectedStudentDetail(item)}>
                          {item.studentName}
                        </span>
                        <span className="block text-[11px] font-normal text-slate-400 font-mono">
                          {item.nis ? `NIS: ${item.nis} · ` : ''}NISN: {item.nisn || '-'}
                        </span>
                      </div>
                    </td>

                    <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap">
                      <span className="inline-flex items-center whitespace-nowrap shrink-0 px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                        {item.studentClass}
                      </span>
                    </td>

                    <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center whitespace-nowrap">
                      <span className="inline-flex items-center whitespace-nowrap shrink-0 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-mono tabular-nums">
                        {item.onTimeCount} Kali
                      </span>
                    </td>

                    <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center whitespace-nowrap text-slate-600 dark:text-slate-300 font-medium font-mono tabular-nums">
                      {item.totalPresent} Hari
                    </td>

                    <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center whitespace-nowrap font-mono font-medium text-amber-600 dark:text-amber-400 tabular-nums">
                      {item.earliestTime}
                    </td>

                    <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center whitespace-nowrap font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                      {item.avgArrivalTime}
                    </td>

                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedStudentDetail(item)}
                        className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors inline-flex items-center gap-1 cursor-pointer text-xs font-semibold"
                      >
                        <span>Rincian</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Single Student Detail Modal */}
      {selectedStudentDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-view-fade">
          <div className="bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl text-slate-900 dark:text-slate-100 max-w-xl w-full max-h-[85vh] overflow-y-auto space-y-4 p-6">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{selectedStudentDetail.studentName}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">Kelas: {selectedStudentDetail.studentClass} · NISN: {selectedStudentDetail.nisn || '-'}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudentDetail(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-center">
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-center">
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Tepat Waktu</span>
                <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">{selectedStudentDetail.onTimeCount}x</span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-center">
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Total Hadir</span>
                <span className="text-sm font-bold text-slate-900 dark:text-white font-mono tabular-nums">{selectedStudentDetail.totalPresent} Hari</span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-center">
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Jam Terpagi</span>
                <span className="text-sm font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums">{selectedStudentDetail.earliestTime}</span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-center">
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Rata-rata</span>
                <span className="text-sm font-bold text-slate-700 dark:text-slate-200 font-mono tabular-nums">{selectedStudentDetail.avgArrivalTime}</span>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">Riwayat Presensi Masuk ({selectedStudentDetail.records.length} Catatan):</h4>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {selectedStudentDetail.records.map((r) => (
                  <div key={r.id} className="p-3 flex items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/20">
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white">{formatToDDMMYYYY(r.dateFormatted)}</span>
                      <span className="text-[11px] text-slate-400 block">Titik Pintu: {r.gateName || r.gateLocation || '-'}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <span className="font-mono font-bold text-amber-600 dark:text-amber-400 text-xs tabular-nums">{r.timeFormatted} WIB</span>
                        <span className={`block text-[10px] font-medium ${
                          r.status === 'TEPAT_WAKTU' ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                        }`}>
                          {r.status === 'TEPAT_WAKTU' ? 'Tepat Waktu' : 'Terlambat'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteRecord(r.id)}
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-rose-500 hover:text-white hover:bg-rose-600 transition-colors cursor-pointer"
                        title="Hapus Catatan Log Ini"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedStudentDetail(null)}
                className="h-9 px-4 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
