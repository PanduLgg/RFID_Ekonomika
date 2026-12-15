import React, { useState, useMemo, useEffect } from 'react';
import {
  Trophy,
  Clock,
  Search,
  FileSpreadsheet,
  Printer,
  ChevronRight,
  X,
  Trash2,
  UserX,
  AlertTriangle
} from 'lucide-react';
import { StudentEarlyRankItem, StudentLateRankItem, SchoolSchedule } from '../../types';
import { AttendanceStorage } from '../../lib/storage';
import { formatToDDMMYYYY } from '../../lib/dateUtils';
import { executePrintHtml } from '../../lib/exportUtils';
import { StatusBadge } from '../ui/StatusBadge';
import { BaseModal } from '../ui/BaseModal';
import { SortableTh, toggleSortState } from '../ui/SortableTh';

export interface StudentLeaderboardProps {
  schedule: SchoolSchedule;
  defaultMode?: 'early' | 'late';
  showModeSwitcher?: boolean;
  onSelectStudent?: (studentId: string) => void;
}

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

type PeriodType = 'today' | 'this_week' | 'this_month' | 'this_semester' | 'all_time' | 'custom';

export const StudentLeaderboard: React.FC<StudentLeaderboardProps> = ({
  schedule,
  defaultMode = 'early',
  showModeSwitcher = true,
  onSelectStudent
}) => {
  const [mode, setMode] = useState<'early' | 'late'>(defaultMode);
  const [syncVersion, setSyncVersion] = useState<number>(0);
  const [period, setPeriod] = useState<PeriodType>('this_month');
  const [selectedClass, setSelectedClass] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [customStartDate, setCustomStartDate] = useState<string>(
    new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [customEndDate, setCustomEndDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );

  // Late-specific filters
  const [severityFilter, setSeverityFilter] = useState<'ALL' | 'CRITICAL' | 'WARNING' | 'CAUTION'>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Interactive Table Sort States
  type EarlyLeaderboardSortKey = 'rank' | 'name' | 'class' | 'onTime' | 'totalPresent' | 'earliestTime' | 'avgEntryTime';
  const [earlySort, setEarlySort] = useState<{ key: EarlyLeaderboardSortKey; dir: 'asc' | 'desc' }>({ key: 'rank', dir: 'asc' });

  const handleEarlySort = (key: string) => {
    setEarlySort(prev => toggleSortState(prev.key, prev.dir, key as EarlyLeaderboardSortKey, ['onTime', 'totalPresent']));
  };

  type LateLeaderboardSortKey = 'rank' | 'name' | 'class' | 'count' | 'totalMinutes' | 'avgMinutes' | 'latestDate';
  const [lateSort, setLateSort] = useState<{ key: LateLeaderboardSortKey; dir: 'asc' | 'desc' }>({ key: 'count', dir: 'desc' });

  const handleLateSort = (key: string) => {
    setLateSort(prev => toggleSortState(prev.key, prev.dir, key as LateLeaderboardSortKey, ['count', 'totalMinutes', 'avgMinutes', 'latestDate']));
  };

  // Detail Modals
  const [selectedEarlyStudent, setSelectedEarlyStudent] = useState<StudentEarlyRankItem | null>(null);
  const [selectedLateStudent, setSelectedLateStudent] = useState<StudentLateRankItem | null>(null);

  // Synchronize with defaultMode prop changes
  useEffect(() => {
    if (defaultMode) {
      setMode(defaultMode);
    }
  }, [defaultMode]);

  // Subscribe to realtime storage updates
  useEffect(() => {
    const unsub = AttendanceStorage.subscribeToSync(() => {
      setSyncVersion((v) => v + 1);
    });
    return () => unsub();
  }, []);

  // Ambil data absensi historis jika periode di luar 7 hari terakhir
  useEffect(() => {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    let sDate = todayStr;
    let eDate = todayStr;

    if (period === 'today') {
      sDate = todayStr;
      eDate = todayStr;
    } else if (period === 'this_week') {
      const d = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
      sDate = d.toISOString().split('T')[0];
      eDate = todayStr;
    } else if (period === 'this_month') {
      sDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      eDate = todayStr;
    } else if (period === 'this_semester') {
      const d = new Date();
      d.setMonth(d.getMonth() - 5);
      sDate = d.toISOString().split('T')[0];
      eDate = todayStr;
    } else if (period === 'all_time') {
      const d = new Date();
      d.setFullYear(d.getFullYear() - 1);
      sDate = d.toISOString().split('T')[0];
      eDate = todayStr;
    } else if (period === 'custom') {
      sDate = customStartDate <= customEndDate ? customStartDate : customEndDate;
      eDate = customStartDate <= customEndDate ? customEndDate : customStartDate;
    }

    if (sDate && eDate) {
      AttendanceStorage.fetchAttendanceByDateRange(sDate, eDate).catch(() => {});
    }
  }, [period, customStartDate, customEndDate]);

  // All available classes for filter dropdown
  const availableClasses = useMemo(() => {
    const fromStore = AttendanceStorage.getClasses();
    const fromStudents = AttendanceStorage.getStudents().map((s) => s.class).filter(Boolean);
    return Array.from(new Set([...fromStore, ...fromStudents])).sort();
  }, [syncVersion]);

  // Fetch ranking data based on current mode
  const earlyRankings = useMemo(() => {
    if (mode !== 'early') return [];
    return AttendanceStorage.getStudentEarlyRankings({
      period,
      startDate: customStartDate,
      endDate: customEndDate,
      classFilter: selectedClass
    });
  }, [mode, period, customStartDate, customEndDate, selectedClass, syncVersion]);

  const lateRankings = useMemo(() => {
    if (mode !== 'late') return [];
    return AttendanceStorage.getStudentLateRankings({
      period,
      startDate: customStartDate,
      endDate: customEndDate,
      classFilter: selectedClass
    });
  }, [mode, period, customStartDate, customEndDate, selectedClass, syncVersion]);

  // Filtered Early List
  const filteredEarlyList = useMemo(() => {
    if (mode !== 'early') return [];
    const q = searchQuery.trim().toLowerCase();
    const list = earlyRankings.filter((item) => {
      if (q) {
        const nameMatch = (item.studentName || '').toLowerCase().includes(q);
        const nisMatch = (item.nis || '').toLowerCase().includes(q);
        const nisnMatch = (item.nisn || '').toLowerCase().includes(q);
        const classMatch = (item.studentClass || '').toLowerCase().includes(q);
        if (!nameMatch && !nisMatch && !nisnMatch && !classMatch) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      let comparison = 0;
      switch (earlySort.key) {
        case 'rank':
          comparison = (a.rank || 0) - (b.rank || 0);
          break;
        case 'name':
          comparison = (a.studentName || '').localeCompare(b.studentName || '', 'id');
          break;
        case 'class':
          comparison = (a.studentClass || '').localeCompare(b.studentClass || '', 'id', { numeric: true });
          break;
        case 'onTime':
          comparison = (a.onTimeCount || 0) - (b.onTimeCount || 0);
          break;
        case 'totalPresent':
          comparison = (a.totalPresent || 0) - (b.totalPresent || 0);
          break;
        case 'earliestTime':
          comparison = (a.earliestTime || '').localeCompare(b.earliestTime || '');
          break;
        case 'avgEntryTime':
          comparison = (a.avgArrivalTime || '').localeCompare(b.avgArrivalTime || '');
          break;
        default:
          comparison = 0;
      }
      return earlySort.dir === 'desc' ? -comparison : comparison;
    });
  }, [earlyRankings, searchQuery, mode, earlySort]);

  // Filtered Late List
  const filteredLateList = useMemo(() => {
    if (mode !== 'late') return [];
    const q = searchQuery.trim().toLowerCase();
    const list = lateRankings.filter((item) => {
      if (severityFilter !== 'ALL' && item.severity !== severityFilter) {
        return false;
      }
      if (statusFilter !== 'ALL') {
        const itemStatus = item.followUp?.status || 'BELUM_DITINDAK';
        if (itemStatus !== statusFilter) return false;
      }
      if (q) {
        const nameMatch = (item.studentName || '').toLowerCase().includes(q);
        const nisMatch = (item.nis || '').toLowerCase().includes(q);
        const nisnMatch = (item.nisn || '').toLowerCase().includes(q);
        const classMatch = (item.studentClass || '').toLowerCase().includes(q);
        if (!nameMatch && !nisMatch && !nisnMatch && !classMatch) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      let comparison = 0;
      switch (lateSort.key) {
        case 'rank':
          comparison = (a.rank || 0) - (b.rank || 0);
          break;
        case 'name':
          comparison = (a.studentName || '').localeCompare(b.studentName || '', 'id');
          break;
        case 'class':
          comparison = (a.studentClass || '').localeCompare(b.studentClass || '', 'id', { numeric: true });
          break;
        case 'count':
          comparison = (a.lateCount || 0) - (b.lateCount || 0);
          break;
        case 'totalMinutes':
          comparison = (a.totalLateMinutes || 0) - (b.totalLateMinutes || 0);
          break;
        case 'avgMinutes':
          comparison = (a.avgLateMinutes || 0) - (b.avgLateMinutes || 0);
          break;
        case 'latestDate':
          comparison = (a.latestLateDate || '').localeCompare(b.latestLateDate || '');
          break;
        default:
          comparison = 0;
      }
      return lateSort.dir === 'desc' ? -comparison : comparison;
    });
  }, [lateRankings, severityFilter, statusFilter, searchQuery, mode, lateSort]);

  // Aggregated Stats for Late Mode
  const lateSummaryStats = useMemo(() => {
    const totalLateStudents = filteredLateList.length;
    let totalOccurrences = 0;
    let totalMinutes = 0;
    let criticalCount = 0;
    let warningCount = 0;
    let followedUpCount = 0;

    filteredLateList.forEach((item) => {
      totalOccurrences += item.lateCount;
      totalMinutes += item.totalLateMinutes;
      if (item.severity === 'CRITICAL') criticalCount++;
      if (item.severity === 'WARNING') warningCount++;
      if (item.followUp && item.followUp.status !== 'BELUM_DITINDAK') followedUpCount++;
    });

    return {
      totalLateStudents,
      totalOccurrences,
      totalMinutes,
      avgMinutesPerLate: totalOccurrences > 0 ? Math.round(totalMinutes / totalOccurrences) : 0,
      criticalCount,
      warningCount,
      followedUpCount
    };
  }, [filteredLateList]);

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

  // Action Handlers
  const handleClearAllAttendance = async () => {
    const confirmationText =
      mode === 'early'
        ? 'KONFIRMASI RESET / HAPUS TOTAL DATA PRESENSI:\n\nApakah Anda yakin ingin MENGHAPUS SELURUH RIWAYAT LOG PRESENSI?\n\nSemua data kehadiran, jam terpagi, dan keterlambatan akan di-reset menjadi kosong (0 data).'
        : 'KONFIRMASI RESET / HAPUS TOTAL DATA KETERLAMBATAN & PRESENSI:\n\nApakah Anda yakin ingin MENGHAPUS SELURUH RIWAYAT LOG PRESENSI & KETERLAMBATAN?\n\nSeluruh catatan siswa terlambat akan di-reset menjadi kosong (0 data).';

    if (window.confirm(confirmationText)) {
      const res = await AttendanceStorage.clearAllAttendanceData();
      alert(res.message);
      setSelectedEarlyStudent(null);
      setSelectedLateStudent(null);
    }
  };

  const handleDeleteRecord = async (recId: string) => {
    if (window.confirm('Hapus catatan log presensi ini dari database?')) {
      await AttendanceStorage.deleteAttendanceRecordByIds([recId]);
      if (selectedEarlyStudent) {
        const updated = selectedEarlyStudent.records.filter((r) => r.id !== recId);
        if (updated.length === 0) {
          setSelectedEarlyStudent(null);
        } else {
          setSelectedEarlyStudent({
            ...selectedEarlyStudent,
            records: updated
          });
        }
      }
      if (selectedLateStudent) {
        const updated = selectedLateStudent.records.filter((r) => r.id !== recId);
        if (updated.length === 0) {
          setSelectedLateStudent(null);
        } else {
          setSelectedLateStudent({
            ...selectedLateStudent,
            records: updated,
            lateCount: updated.length
          });
        }
      }
    }
  };

  // Export CSV
  const handleExportCSV = () => {
    if (mode === 'early') {
      if (filteredEarlyList.length === 0) {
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
      const rows = filteredEarlyList.map((item, idx) => [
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
      const csvContent = '\uFEFF' + [headers.join(';'), ...rows.map((e) => e.join(';'))].join('\r\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `REKAP_SISWA_TERPAGI_${formatToDDMMYYYY(new Date())}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } else {
      if (filteredLateList.length === 0) {
        alert('Tidak ada data siswa terlambat untuk diekspor.');
        return;
      }
      const headers = [
        'Peringkat',
        'Nama Siswa',
        'NISN',
        'Kelas',
        'Jumlah Terlambat',
        'Total Menit Terlambat',
        'Rata-rata Menit',
        'Keterlambatan Terlama (Menit)',
        'Tanggal Terakhir Terlambat',
        'Jam Terakhir Terlambat',
        'Status'
      ];
      const rows = filteredLateList.map((item, idx) => [
        idx + 1,
        `"${item.studentName.replace(/"/g, '""')}"`,
        `"${item.nisn || '-'}"`,
        `"${item.studentClass || '-'}"`,
        item.lateCount,
        item.totalLateMinutes,
        item.avgLateMinutes,
        item.maxLateMinutes,
        formatToDDMMYYYY(item.latestLateDate),
        item.latestLateTime,
        item.severity === 'CRITICAL' ? 'Kritis (>=5x)' : item.severity === 'WARNING' ? 'Peringatan (3-4x)' : 'Perhatian (1-2x)'
      ]);
      const csvContent = '\uFEFF' + [headers.join(';'), ...rows.map((e) => e.join(';'))].join('\r\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `REKAP_SISWA_TERLAMBAT_${formatToDDMMYYYY(new Date())}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  };

  // Print Report
  const handlePrintReport = () => {
    if (mode === 'early') {
      if (filteredEarlyList.length === 0) {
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
            <div>Jumlah Siswa: <strong>${filteredEarlyList.length} Siswa</strong></div>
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
              ${filteredEarlyList
                .map(
                  (item, idx) => `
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
              `
                )
                .join('')}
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
          <script>window.onload = function() { window.print(); }</script>
        </body>
        </html>
      `;
      executePrintHtml(htmlContent, `Peringkat Kedatangan Terpagi - ${schedule.schoolName}`);
    } else {
      if (filteredLateList.length === 0) {
        alert('Tidak ada data siswa terlambat untuk dicetak.');
        return;
      }
      const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>Laporan Siswa Sering Terlambat - ${schedule.schoolName}</title>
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
            .critical { color: #dc2626; font-weight: 700; }
            .warning { color: #d97706; font-weight: 700; }
            .footer { margin-top: 40px; display: flex; justify-content: space-between; page-break-inside: avoid; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>${schedule.schoolName}</h1>
            <h2>LAPORAN REKAPITULASI SISWA SERING TERLAMBAT</h2>
            <div style="font-size: 11px; color: #64748b; margin-top: 4px;">Periode: ${periodLabel} | Filter Kelas: ${selectedClass === 'ALL' ? 'Semua Kelas' : selectedClass}</div>
          </div>
          <div class="meta">
            <div><strong>Total Siswa Terlambat:</strong> ${lateSummaryStats.totalLateStudents} Siswa (${lateSummaryStats.totalOccurrences} Kejadian)</div>
            <div><strong>Total Menit Keterlambatan:</strong> ${lateSummaryStats.totalMinutes} Menit (Rata-rata: ${lateSummaryStats.avgMinutesPerLate} menit)</div>
          </div>
          <table>
            <thead>
              <tr>
                <th class="text-center" style="width: 35px;">No</th>
                <th>Nama Siswa</th>
                <th style="width: 80px;">NISN</th>
                <th style="width: 80px;">Kelas</th>
                <th class="text-center" style="width: 70px;">Frekuensi</th>
                <th class="text-center" style="width: 80px;">Total Menit</th>
                <th class="text-center" style="width: 80px;">Rata-rata</th>
                <th>Terakhir Terlambat</th>
                <th>Status Tindak Lanjut</th>
              </tr>
            </thead>
            <tbody>
              ${filteredLateList
                .map(
                  (item, idx) => `
                <tr>
                  <td class="text-center">${idx + 1}</td>
                  <td><strong>${item.studentName}</strong></td>
                  <td>${item.nisn || '-'}</td>
                  <td>${item.studentClass || '-'}</td>
                  <td class="text-center ${item.severity === 'CRITICAL' ? 'critical' : item.severity === 'WARNING' ? 'warning' : ''}">${item.lateCount}x</td>
                  <td class="text-center"><strong>+${item.totalLateMinutes} m</strong></td>
                  <td class="text-center">${item.avgLateMinutes} m</td>
                  <td>${formatToDDMMYYYY(item.latestLateDate)} (${item.latestLateTime} WIB)</td>
                  <td>${
                    item.severity === 'CRITICAL'
                      ? 'Panggilan Orang Tua & BK'
                      : item.severity === 'WARNING'
                      ? 'Pembinaan Wali Kelas'
                      : 'Monitoring Rutin'
                  }</td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
          <div class="footer">
            <div style="text-align: center; width: 220px;">
              Mengetahui,<br>Guru Piket / BK<br><br><br><br>
              <strong>( ......................................... )</strong>
            </div>
            <div style="text-align: center; width: 220px;">
              Depok, ${new Date().toLocaleDateString('id-ID', { dateStyle: 'long' })}<br>Kepala Sekolah<br><br><br><br>
              <strong>( ......................................... )</strong>
            </div>
          </div>
          <script>window.onload = function() { window.print(); }</script>
        </body>
        </html>
      `;
      executePrintHtml(htmlContent, `Laporan Siswa Sering Terlambat - ${schedule.schoolName}`);
    }
  };

  return (
    <div className="space-y-5 w-full max-w-full overflow-x-hidden">
      {/* Segment Mode Switcher & Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
              mode === 'early'
                ? 'bg-amber-500/10 text-amber-500 border-amber-500/20'
                : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
            }`}
          >
            {mode === 'early' ? <Trophy className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {mode === 'early' ? 'Peringkat Siswa Terpagi & Disiplin' : 'Peringkat Siswa Sering Terlambat'}
              </h1>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                  mode === 'early'
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                    : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                }`}
              >
                Khusus Siswa
              </span>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {mode === 'early'
                ? 'Daftar siswa dengan kehadiran tepat waktu tertinggi dan waktu tap presensi paling awal.'
                : 'Akumulasi frekuensi dan durasi keterlambatan siswa untuk evaluasi bimbingan konseling dan wali kelas.'}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={handleClearAllAttendance}
            className="h-10 px-4 rounded-lg text-sm font-medium bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 flex items-center gap-2 transition-colors cursor-pointer"
            title="Reset Seluruh Catatan Presensi / Keterlambatan"
          >
            <Trash2 className="w-4 h-4 text-rose-500" />
            <span>{mode === 'early' ? 'Reset Data Presensi' : 'Reset Data Terlambat'}</span>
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
            onClick={handlePrintReport}
            className={`h-10 px-4 rounded-lg text-sm font-medium text-white flex items-center gap-2 transition-colors shadow-sm cursor-pointer ${
              mode === 'early' ? 'bg-blue-600 hover:bg-blue-700' : 'bg-rose-600 hover:bg-rose-700'
            }`}
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Rekap</span>
          </button>
        </div>
      </div>

      {/* Segment Mode Switcher (if enabled) */}
      {showModeSwitcher && (
        <div className="ui-card p-2 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-[#0B1120] p-1 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setMode('early')}
              className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                mode === 'early'
                  ? 'bg-blue-600 text-white font-bold shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Trophy className="w-3.5 h-3.5 text-amber-300" />
              <span>Siswa Datang Terawal</span>
              {earlyRankings.length > 0 && (
                <span className="px-1.5 py-0.2 bg-white/20 text-white text-[10px] rounded font-mono font-bold tabular-nums">
                  {earlyRankings.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMode('late')}
              className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                mode === 'late'
                  ? 'bg-rose-600 text-white font-bold shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Clock className="w-3.5 h-3.5 text-rose-200" />
              <span>Siswa Sering Terlambat</span>
              {lateRankings.length > 0 && (
                <span className="px-1.5 py-0.2 bg-white/20 text-white text-[10px] rounded font-mono font-bold tabular-nums">
                  {lateRankings.length}
                </span>
              )}
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
            <span>Mode Aktif:</span>
            <StatusBadge
              variant={mode === 'early' ? 'hadir' : 'alpha'}
              label={mode === 'early' ? 'Disiplin Terpagi' : 'Evaluasi Terlambat'}
              dot
              size="sm"
            />
          </div>
        </div>
      )}

      {/* Mode-Specific KPI summary for Late mode */}
      {mode === 'late' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="ui-card p-5">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
              Total Siswa Terlambat
            </span>
            <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {lateSummaryStats.totalLateStudents} <span className="text-xs text-slate-400 font-normal">Siswa</span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-1 block">
              {lateSummaryStats.totalOccurrences} total kejadian
            </span>
          </div>

          <div className="ui-card p-5">
            <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider block">
              Status Kritis (≥ 5x)
            </span>
            <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400 mt-1">
              {lateSummaryStats.criticalCount} <span className="text-xs text-rose-400 font-normal">Siswa</span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">
              Perlu panggilan ortu / BK
            </span>
          </div>

          <div className="ui-card p-5">
            <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider block">
              Status Peringatan (3-4x)
            </span>
            <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
              {lateSummaryStats.warningCount} <span className="text-xs text-amber-400 font-normal">Siswa</span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">
              Bimbingan Wali Kelas
            </span>
          </div>

          <div className="ui-card p-5">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
              Akumulasi Menit
            </span>
            <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
              +{lateSummaryStats.totalMinutes} <span className="text-xs text-slate-400 font-normal">Mnt</span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-1 block">
              Rata-rata: {lateSummaryStats.avgMinutesPerLate} m/kejadian
            </span>
          </div>
        </div>
      )}

      {/* Podium Top 3 Cards for Early Mode */}
      {mode === 'early' && filteredEarlyList.length >= 3 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Peringkat 2 */}
          <div className="order-2 md:order-1 ui-card p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 rounded text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                Peringkat 2
              </span>
              <StatusBadge variant="kelas" label={filteredEarlyList[1].studentClass} size="xs" />
            </div>
            <div className="my-3">
              <h4 className="font-bold text-slate-900 dark:text-white text-base truncate">
                {filteredEarlyList[1].studentName}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                NISN: {filteredEarlyList[1].nisn || '-'}
              </p>
            </div>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-mono tabular-nums">
              <StatusBadge variant="hadir" label={`${filteredEarlyList[1].onTimeCount}x Tepat Waktu`} size="xs" />
              <span className="text-slate-600 dark:text-slate-300 font-mono text-[11px]">
                Terpagi: {filteredEarlyList[1].earliestTime}
              </span>
            </div>
          </div>

          {/* Peringkat 1 */}
          <div className="order-1 md:order-2 ui-card p-5 border-amber-500/40 flex flex-col justify-between relative shadow-sm">
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 flex items-center gap-1">
                <Trophy className="w-3 h-3 text-amber-500" />
                Peringkat 1 Terpagi
              </span>
              <StatusBadge variant="kelas" label={filteredEarlyList[0].studentClass} size="xs" />
            </div>
            <div className="my-3">
              <h3 className="font-bold text-slate-900 dark:text-amber-200 text-lg truncate">
                {filteredEarlyList[0].studentName}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                NISN: {filteredEarlyList[0].nisn || '-'}
              </p>
            </div>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-mono tabular-nums">
              <StatusBadge variant="hadir" label={`${filteredEarlyList[0].onTimeCount}x Tepat Waktu`} size="xs" />
              <span className="text-amber-600 dark:text-amber-300 font-mono font-semibold text-[11px]">
                Terpagi: {filteredEarlyList[0].earliestTime}
              </span>
            </div>
          </div>

          {/* Peringkat 3 */}
          <div className="order-3 ui-card p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 rounded-text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                Peringkat 3
              </span>
              <StatusBadge variant="kelas" label={filteredEarlyList[2].studentClass} size="xs" />
            </div>
            <div className="my-3">
              <h4 className="font-bold text-slate-900 dark:text-white text-base truncate">
                {filteredEarlyList[2].studentName}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                NISN: {filteredEarlyList[2].nisn || '-'}
              </p>
            </div>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-mono tabular-nums">
              <StatusBadge variant="hadir" label={`${filteredEarlyList[2].onTimeCount}x Tepat Waktu`} size="xs" />
              <span className="text-slate-600 dark:text-slate-300 font-mono text-[11px]">
                Terpagi: {filteredEarlyList[2].earliestTime}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="ui-card p-4 space-y-4">
        {/* Row 1: Period Selection */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3.5">
          <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200 dark:border-slate-700/60 text-xs font-semibold overflow-x-auto max-w-full">
            {(
              [
                { id: 'today', label: 'Hari Ini' },
                { id: 'this_week', label: 'Minggu Ini' },
                { id: 'this_month', label: 'Bulan Ini' },
                { id: 'this_semester', label: 'Semester Ini' },
                { id: 'all_time', label: 'Semua Waktu' },
                { id: 'custom', label: 'Kustom' }
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  period === p.id
                    ? mode === 'early'
                      ? 'bg-blue-600 text-white font-bold shadow-xs'
                      : 'bg-rose-600 text-white font-bold shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="text-xs text-slate-600 dark:text-slate-300 font-medium bg-slate-50 dark:bg-slate-900/40 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800">
            <span className="text-slate-400">Periode: </span>
            <span className="font-semibold text-slate-900 dark:text-white">{periodLabel}</span>
          </div>
        </div>

        {/* Row 2: Custom Date Range */}
        {period === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 p-3 bg-slate-50 dark:bg-slate-900/40 rounded-lg border border-slate-200 dark:border-slate-700/80 text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Rentang Tanggal:</span>
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => setCustomStartDate(e.target.value)}
              className="bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3 h-9 text-xs font-mono text-slate-900 dark:text-slate-100"
            />
            <span className="text-slate-400">s/d</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              className="bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3 h-9 text-xs font-mono text-slate-900 dark:text-slate-100"
            />
          </div>
        )}

        {/* Row 3: Class Filter, Severity (Late Mode), and Search Bar */}
        <div
          className={`grid grid-cols-1 ${
            mode === 'late' ? 'sm:grid-cols-4' : 'sm:grid-cols-2'
          } gap-3`}
        >
          {/* Class Filter */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
              Pilih Kelas:
            </label>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3 h-10 text-xs text-slate-900 dark:text-slate-100 cursor-pointer outline-none focus:ring-2 focus:ring-blue-500/40"
            >
              <option value="ALL">Semua Kelas ({availableClasses.length})</option>
              {availableClasses.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>

          {/* Late-Specific Filters */}
          {mode === 'late' && (
            <>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Tingkat Keterlambatan:
                </label>
                <select
                  value={severityFilter}
                  onChange={(e) => setSeverityFilter(e.target.value as any)}
                  className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3 h-10 text-xs text-slate-900 dark:text-slate-100 cursor-pointer outline-none focus:ring-2 focus:ring-rose-500/40"
                >
                  <option value="ALL">Semua Tingkat ({lateRankings.length} Siswa)</option>
                  <option value="CRITICAL">Kritis (≥ 5x Terlambat)</option>
                  <option value="WARNING">Peringatan (3 - 4x Terlambat)</option>
                  <option value="CAUTION">Perhatian (1 - 2x Terlambat)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Status Tindak Lanjut:
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3 h-10 text-xs text-slate-900 dark:text-slate-100 cursor-pointer outline-none focus:ring-2 focus:ring-rose-500/40"
                >
                  <option value="ALL">Semua Status Tindak Lanjut</option>
                  <option value="BELUM_DITINDAK">Belum Ditindak</option>
                  <option value="BIMBINGAN_WALI_KELAS">Bimbingan Wali Kelas</option>
                  <option value="PANGGILAN_ORTU_BK">Panggilan Ortu (BK)</option>
                  <option value="SURAT_PERINGATAN_1">Surat Peringatan 1 (SP 1)</option>
                  <option value="SURAT_PERINGATAN_2">Surat Peringatan 2 (SP 2)</option>
                  <option value="SURAT_PERINGATAN_3">Surat Peringatan 3 (SP 3)</option>
                  <option value="SKORSING">Skorsing Rumah</option>
                  <option value="SELESAI_DIBINA">Selesai Dibina</option>
                </select>
              </div>
            </>
          )}

          {/* Search Bar */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
              Cari Nama / NISN:
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama siswa, NISN, atau kelas..."
                className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg pl-10 pr-8 h-10 text-xs text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500/40"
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
          </div>
        </div>
      </div>

      {/* Ranking Table */}
      <div className="ui-card overflow-hidden">
        <div className="w-full overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase font-semibold text-[11px] border-b border-slate-200 dark:border-slate-800">
              {mode === 'early' ? (
                <tr>
                  <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center w-16">Peringkat</th>
                  <SortableTh sortKey="name" currentSortKey={earlySort.key} currentSortDir={earlySort.dir} onSort={handleEarlySort}>Nama Siswa</SortableTh>
                  <SortableTh sortKey="class" currentSortKey={earlySort.key} currentSortDir={earlySort.dir} onSort={handleEarlySort}>Kelas</SortableTh>
                  <SortableTh sortKey="onTime" currentSortKey={earlySort.key} currentSortDir={earlySort.dir} onSort={handleEarlySort} align="center">Tepat Waktu</SortableTh>
                  <SortableTh sortKey="totalPresent" currentSortKey={earlySort.key} currentSortDir={earlySort.dir} onSort={handleEarlySort} align="center">Total Hadir</SortableTh>
                  <SortableTh sortKey="earliestTime" currentSortKey={earlySort.key} currentSortDir={earlySort.dir} onSort={handleEarlySort} align="center">Jam Terpagi</SortableTh>
                  <SortableTh sortKey="avgEntryTime" currentSortKey={earlySort.key} currentSortDir={earlySort.dir} onSort={handleEarlySort} align="center">Rata-Rata Masuk</SortableTh>
                  <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center w-24">Aksi</th>
                </tr>
              ) : (
                <tr>
                  <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center w-16">Peringkat</th>
                  <SortableTh sortKey="name" currentSortKey={lateSort.key} currentSortDir={lateSort.dir} onSort={handleLateSort}>Nama Siswa</SortableTh>
                  <SortableTh sortKey="class" currentSortKey={lateSort.key} currentSortDir={lateSort.dir} onSort={handleLateSort}>Kelas</SortableTh>
                  <SortableTh sortKey="count" currentSortKey={lateSort.key} currentSortDir={lateSort.dir} onSort={handleLateSort} align="center">Frekuensi</SortableTh>
                  <SortableTh sortKey="totalMinutes" currentSortKey={lateSort.key} currentSortDir={lateSort.dir} onSort={handleLateSort} align="center">Total Menit</SortableTh>
                  <SortableTh sortKey="avgMinutes" currentSortKey={lateSort.key} currentSortDir={lateSort.dir} onSort={handleLateSort} align="center">Rata-Rata</SortableTh>
                  <SortableTh sortKey="latestDate" currentSortKey={lateSort.key} currentSortDir={lateSort.dir} onSort={handleLateSort}>Terakhir Terlambat</SortableTh>
                  <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Status Tindak Lanjut</th>
                  <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center w-24">Aksi</th>
                </tr>
              )}
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-200 font-medium">
              {mode === 'early' ? (
                filteredEarlyList.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      Tidak ada data presensi masuk siswa untuk kriteria filter yang dipilih.
                    </td>
                  </tr>
                ) : (
                  filteredEarlyList.map((item) => (
                    <tr
                      key={item.studentId}
                      className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors ${
                        item.rank === 1 ? 'bg-amber-500/5' : ''
                      }`}
                    >
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-lg font-bold text-xs whitespace-nowrap shrink-0 ${
                            item.rank === 1
                              ? 'bg-amber-500 text-slate-950 font-black'
                              : item.rank === 2
                              ? 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200'
                              : item.rank === 3
                              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800/50'
                              : 'text-slate-400'
                          }`}
                        >
                          #{item.rank}
                        </span>
                      </td>

                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        <div>
                          <span
                            className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
                            onClick={() => setSelectedEarlyStudent(item)}
                          >
                            {item.studentName}
                          </span>
                          <span className="block text-[11px] font-normal text-slate-400 font-mono">
                            {item.nis ? `NIS: ${item.nis} · ` : ''}NISN: {item.nisn || '-'}
                          </span>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap">
                        <StatusBadge variant="kelas" label={item.studentClass} size="xs" />
                      </td>

                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center whitespace-nowrap">
                        <StatusBadge variant="hadir" label={`${item.onTimeCount} Kali`} size="xs" />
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
                          onClick={() => setSelectedEarlyStudent(item)}
                          className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors inline-flex items-center gap-1 cursor-pointer text-xs font-semibold"
                        >
                          <span>Rincian</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )
              ) : filteredLateList.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <UserX className="w-6 h-6 text-slate-400" />
                      <span>Tidak ada catatan siswa terlambat pada filter dan periode ini.</span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredLateList.map((item, idx) => {
                  const isCritical = item.severity === 'CRITICAL';
                  const isWarning = item.severity === 'WARNING';

                  return (
                    <tr
                      key={item.studentId}
                      className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors ${
                        idx === 0 ? 'bg-rose-500/5' : ''
                      }`}
                    >
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-lg font-bold text-xs whitespace-nowrap shrink-0 ${
                            idx === 0
                              ? 'bg-rose-600 text-white font-black'
                              : idx === 1
                              ? 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200'
                              : idx === 2
                              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800/50'
                              : 'text-slate-400'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                      </td>

                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        <div>
                          <span
                            className="hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                            onClick={() => setSelectedLateStudent(item)}
                          >
                            {item.studentName}
                          </span>
                          <span className="block text-[11px] font-normal text-slate-400 font-mono">
                            {item.nis ? `NIS: ${item.nis} · ` : ''}NISN: {item.nisn || '-'}
                          </span>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap">
                        <StatusBadge variant="kelas" label={item.studentClass} size="xs" />
                      </td>

                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center whitespace-nowrap">
                        <StatusBadge
                          variant={isCritical ? 'alpha' : isWarning ? 'terlambat' : 'netral'}
                          label={`${item.lateCount}x`}
                          size="xs"
                        />
                      </td>

                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center font-mono font-bold text-amber-600 dark:text-amber-400 text-xs whitespace-nowrap tabular-nums">
                        +{item.totalLateMinutes} m
                      </td>

                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center font-mono text-slate-600 dark:text-slate-300 text-xs whitespace-nowrap tabular-nums">
                        ~{item.avgLateMinutes} m
                      </td>

                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap text-slate-600 dark:text-slate-300 text-[11px]">
                        <div>{formatToDDMMYYYY(item.latestLateDate)}</div>
                        <div className="text-[10px] text-slate-400 font-mono">Pkl {item.latestLateTime} WIB</div>
                      </td>

                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap">
                        <StatusBadge
                          variant={isCritical ? 'alpha' : isWarning ? 'terlambat' : 'netral'}
                          label={
                            isCritical
                              ? 'Panggilan Ortu & BK'
                              : isWarning
                              ? 'Bimbingan Wali Kelas'
                              : 'Monitoring Rutin'
                          }
                          size="xs"
                        />
                      </td>

                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedLateStudent(item)}
                          className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-xs font-semibold cursor-pointer"
                          title="Lihat Rincian Jam Keterlambatan Siswa"
                        >
                          Detail
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Early Student Detail Modal */}
      {selectedEarlyStudent && (
        <BaseModal
          isOpen={true}
          onClose={() => setSelectedEarlyStudent(null)}
          title={selectedEarlyStudent.studentName}
          subtitle={`Kelas: ${selectedEarlyStudent.studentClass} · NISN: ${selectedEarlyStudent.nisn || '-'}`}
          icon={<Trophy className="w-5 h-5 text-amber-500" />}
          size="lg"
          footer={
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedEarlyStudent(null)}
                className="h-9 px-4 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-center">
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-center">
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Tepat Waktu</span>
                <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                  {selectedEarlyStudent.onTimeCount}x
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-center">
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Total Hadir</span>
                <span className="text-sm font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                  {selectedEarlyStudent.totalPresent} Hari
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-center">
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Jam Terpagi</span>
                <span className="text-sm font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums">
                  {selectedEarlyStudent.earliestTime}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-center">
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Rata-rata</span>
                <span className="text-sm font-bold text-slate-700 dark:text-slate-200 font-mono tabular-nums">
                  {selectedEarlyStudent.avgArrivalTime}
                </span>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Riwayat Presensi Masuk ({selectedEarlyStudent.records.length} Catatan):
              </h4>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {selectedEarlyStudent.records.map((r) => (
                  <div key={r.id} className="p-3 flex items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/20">
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {formatToDDMMYYYY(r.dateFormatted)}
                      </span>
                      <span className="text-[11px] text-slate-400 block">
                        Titik Pintu: {r.gateName || r.gateLocation || '-'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <span className="font-mono font-bold text-amber-600 dark:text-amber-400 text-xs tabular-nums">
                          {r.timeFormatted} WIB
                        </span>
                        <span
                          className={`block text-[10px] font-medium ${
                            r.status === 'TEPAT_WAKTU'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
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
          </div>
        </BaseModal>
      )}

      {/* Late Student Detail Modal */}
      {selectedLateStudent && (
        <BaseModal
          isOpen={true}
          onClose={() => setSelectedLateStudent(null)}
          title={selectedLateStudent.studentName}
          subtitle={`Kelas: ${selectedLateStudent.studentClass} • NISN: ${selectedLateStudent.nisn || '-'}`}
          icon={<Clock className="w-5 h-5 text-rose-500" />}
          size="lg"
          footer={
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedLateStudent(null)}
                className="h-10 px-4 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
              <div className="bg-slate-50 dark:bg-slate-900/40 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">Total Terlambat</span>
                <span className="text-sm font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
                  {selectedLateStudent.lateCount}x
                </span>
              </div>
              <div className="bg-slate-50 dark:bg-slate-900/40 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">Total Durasi</span>
                <span className="text-sm font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums">
                  +{selectedLateStudent.totalLateMinutes} mnt
                </span>
              </div>
              <div className="bg-slate-50 dark:bg-slate-900/40 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">Terlambat Terlama</span>
                <span className="text-sm font-bold text-slate-800 dark:text-slate-200 font-mono tabular-nums">
                  +{selectedLateStudent.maxLateMinutes} mnt
                </span>
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Riwayat Kejadian Keterlambatan ({selectedLateStudent.records.length} Catatan):
              </div>
              <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                {selectedLateStudent.records.map((rec, i) => (
                  <div
                    key={rec.id || i}
                    className="bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white flex items-center gap-2">
                        <span>{formatToDDMMYYYY(rec.dateFormatted)}</span>
                        <span className="px-2 py-0.2 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] rounded border border-slate-200 dark:border-slate-700">
                          {rec.gateName || rec.gateLocation || '-'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                        Jam Tap: <strong>{rec.timeFormatted} WIB</strong>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-500/30 text-[11px] font-bold font-mono tabular-nums">
                          +{rec.lateMinutes || 1} Menit
                        </span>
                        <div className="text-[10px] text-slate-400 mt-0.5 font-mono tabular-nums">
                          Batas: {schedule.entryDeadlineTime}
                        </div>
                      </div>
                      {rec.id && (
                        <button
                          type="button"
                          onClick={() => handleDeleteRecord(rec.id)}
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-rose-500 hover:text-white hover:bg-rose-600 transition-colors cursor-pointer"
                          title="Hapus Kejadian Keterlambatan Ini"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </BaseModal>
      )}
    </div>
  );
};
