import React, { useState, useMemo, useEffect } from 'react';
import { Teacher, AttendanceRecord, SchoolSchedule } from '../types';
import { AttendanceStorage, isTeacherAttendance } from '../lib/storage';
import { exportTeacherMonthlyMatrixToExcel, executePrintHtml } from '../lib/exportUtils';
import { useActionLock } from '../hooks/useActionLock';
import { 
  FileSpreadsheet, 
  Printer, 
  Search, 
  CalendarDays, 
  X, 
  Info,
  RefreshCw
} from 'lucide-react';

interface TeacherMonthlyMatrixReportProps {
  teachers: Teacher[];
  records: AttendanceRecord[];
  schedule: SchoolSchedule;
}

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export const TeacherMonthlyMatrixReport: React.FC<TeacherMonthlyMatrixReportProps> = ({
  teachers,
  records,
  schedule
}) => {
  const today = new Date();
  const [selectedMonth, setSelectedMonth] = useState<number>(today.getMonth() + 1); // 1-12
  const [selectedYear, setSelectedYear] = useState<number>(today.getFullYear());
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedPosition, setSelectedPosition] = useState<string>('ALL');
  const [syncVersion, setSyncVersion] = useState<number>(0);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false);
  const [isPrinting, setIsPrinting] = useState<boolean>(false);
  const [isSyncingCloud, setIsSyncingCloud] = useState<boolean>(false);
  const [lastCloudSyncTime, setLastCloudSyncTime] = useState<string>('');

  // Subscribe to realtime attendance updates & sync events
  useEffect(() => {
    const unsub = AttendanceStorage.subscribeToSync((evt) => {
      setSyncVersion(v => v + 1);
      if (evt.type === 'TEACHER_MONTHLY_MATRIX_UPDATED') {
        setLastCloudSyncTime(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      }
    });
    return () => unsub();
  }, []);

  // Ambil data absensi historis jika bulan yang dipilih berada di luar 7 hari terakhir
  useEffect(() => {
    const mStr = String(selectedMonth).padStart(2, '0');
    const lastDay = new Date(selectedYear, selectedMonth, 0).getDate();
    const sDate = `${selectedYear}-${mStr}-01`;
    const eDate = `${selectedYear}-${mStr}-${String(lastDay).padStart(2, '0')}`;
    AttendanceStorage.fetchAttendanceByDateRange(sDate, eDate).catch(() => {});
  }, [selectedMonth, selectedYear]);

  const activeTeachers = useMemo(() => {
    return AttendanceStorage.getTeachers();
  }, [syncVersion, teachers]);

  const activeRecords = useMemo(() => {
    const raw = records || (typeof window !== 'undefined' ? AttendanceStorage.getAttendanceRecords() : []);
    return raw.filter(r => isTeacherAttendance(r, activeTeachers));
  }, [syncVersion, records, activeTeachers]);

  // Total days in selected month
  const totalDays = useMemo(() => {
    return new Date(selectedYear, selectedMonth, 0).getDate();
  }, [selectedYear, selectedMonth]);

  const daysArray = useMemo(() => {
    return Array.from({ length: totalDays }, (_, i) => i + 1);
  }, [totalDays]);

  // Unique positions list for filter
  const uniquePositions = useMemo(() => {
    const set = new Set<string>();
    activeTeachers.forEach(t => {
      if (t.position && t.position.trim()) {
        set.add(t.position.trim());
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [activeTeachers]);

  // Filter teachers by search query and position
  const filteredTeachers = useMemo(() => {
    let list = activeTeachers;
    if (selectedPosition !== 'ALL') {
      list = list.filter(t => t.position && t.position.trim().toLowerCase() === selectedPosition.toLowerCase());
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(t => 
        (t.name && t.name.toLowerCase().includes(q)) ||
        (t.nip && t.nip.toLowerCase().includes(q)) ||
        (t.position && t.position.toLowerCase().includes(q))
      );
    }
    return [...list].sort((a, b) => (a.name || '').localeCompare(b.name || '', 'id'));
  }, [activeTeachers, selectedPosition, searchQuery]);

  // Count effective work days in this month based on activeDays
  const activeDays = schedule.activeDays && schedule.activeDays.length > 0 
    ? schedule.activeDays 
    : ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];

  const effectiveWorkDays = useMemo(() => {
    const dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    let count = 0;
    for (let d = 1; d <= totalDays; d++) {
      const dayOfWeek = new Date(selectedYear, selectedMonth - 1, d).getDay();
      const name = dayNames[dayOfWeek];
      if (activeDays.includes(name)) {
        count++;
      }
    }
    return count;
  }, [selectedYear, selectedMonth, totalDays, activeDays]);

  // Auto-sync to Firestore whenever selectedMonth or selectedYear changes
  useEffect(() => {
    let isMounted = true;
    const runCloudSync = async () => {
      try {
        setIsSyncingCloud(true);
        await AttendanceStorage.syncTeacherMonthlyMatrix(selectedYear, selectedMonth);
        if (isMounted) {
          setLastCloudSyncTime(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }));
        }
      } catch (err) {
        console.warn('Sync teacher monthly matrix to cloud error:', err);
      } finally {
        if (isMounted) {
          setIsSyncingCloud(false);
        }
      }
    };
    runCloudSync();
    return () => { isMounted = false; };
  }, [selectedMonth, selectedYear]);

  const { isLocked: isManualSyncLocked, runLocked: runManualSyncLocked } = useActionLock();
  const { isLocked: isExporting, runLocked: runExportLocked } = useActionLock(600);

  const handleManualSync = async () => {
    if (isSyncingCloud) return;
    await runManualSyncLocked(async () => {
      setIsSyncingCloud(true);
      try {
        await AttendanceStorage.syncTeacherMonthlyMatrix(selectedYear, selectedMonth);
        setLastCloudSyncTime(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      } catch (err) {
        console.warn('Manual sync error:', err);
      } finally {
        setIsSyncingCloud(false);
      }
    });
  };

  const currentY = today.getFullYear();
  const currentM = today.getMonth() + 1;
  const currentD = today.getDate();

  const monthName = MONTH_NAMES[selectedMonth - 1];

  const handleExportExcel = () => {
    exportTeacherMonthlyMatrixToExcel({
      teachers: filteredTeachers,
      records: activeRecords,
      month: selectedMonth,
      year: selectedYear,
      schoolSchedule: schedule
    });
  };

  const handlePrintDocument = () => {
    setIsPrinting(true);
    const printContent = document.getElementById('teacher-matrix-printable-sheet');
    if (!printContent) {
      setIsPrinting(false);
      return;
    }

    const htmlDoc = `
      <!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="UTF-8">
        <title>Rekap_Matriks_Bulanan_Guru_${monthName}_${selectedYear}</title>
        <style>
          @page {
            size: A4 landscape;
            margin: 8mm 6mm;
          }
          * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            color: #000;
            background: #fff;
            margin: 0;
            padding: 2mm;
            font-size: 9.5px;
          }
          .header-box {
            border-bottom: 2px solid #000;
            padding-bottom: 6px;
            margin-bottom: 10px;
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 9px;
          }
          th, td {
            border: 1px solid #000;
            padding: 3px 2px;
            text-align: center;
          }
          th {
            background-color: #f1f5f9 !important;
            font-weight: bold;
          }
          .text-left {
            text-align: left !important;
            padding-left: 5px !important;
          }
          .weekend-cell {
            background-color: #f8fafc !important;
            color: #64748b;
          }
          .present-cell {
            font-weight: bold;
            color: #000;
          }
          .absent-total-cell {
            background-color: #f1f5f9 !important;
            font-weight: bold;
          }
          .signatures-container {
            margin-top: 28px;
            display: flex;
            justify-content: space-between;
            page-break-inside: avoid;
            font-size: 11px;
          }
          .signature-box {
            text-align: center;
            width: 260px;
          }
        </style>
      </head>
      <body>
        ${printContent.innerHTML}
      </body>
      </html>
    `;

    executePrintHtml(htmlDoc, `Rekap_Matriks_Bulanan_Guru_${monthName}_${selectedYear}`);
    setTimeout(() => {
      setIsPrinting(false);
    }, 800);
  };

  return (
    <div className="space-y-5 w-full max-w-full overflow-x-hidden">
      
      {/* Top Page Header (Unboxed on canvas) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
            <CalendarDays className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Matriks Presensi Bulanan Guru & PTK
              </h1>
              <span className="px-2 py-0.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-[10px] font-semibold rounded-full">
                Format 1–31
              </span>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Blangko daftar hadir kalender harian Guru & PTK dengan tanda centang kehadiran dan rekapitulasi ketidakhadiran.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto shrink-0">
          {/* Realtime Cloud Sync Status */}
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs shadow-xs">
            <span className={`w-2 h-2 rounded-full ${isSyncingCloud ? 'bg-amber-500 animate-ping' : 'bg-emerald-500'}`} />
            <span className="text-slate-600 dark:text-slate-300 font-medium">
              {isSyncingCloud ? 'Menyinkronkan...' : (lastCloudSyncTime ? `Sinkron: ${lastCloudSyncTime}` : 'Tersinkron Cloud')}
            </span>
            <button
              type="button"
              onClick={handleManualSync}
              disabled={isSyncingCloud || isManualSyncLocked}
              title="Sinkronkan Ulang ke Cloud Firestore Sekarang"
              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed rounded text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingCloud || isManualSyncLocked ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => void runExportLocked(handleExportExcel)}
            disabled={isExporting}
            className="h-10 px-4 rounded-lg text-sm font-medium bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer"
            title="Unduh Rekap Matriks Bulanan Guru Format Excel"
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            <span className="truncate">{isExporting ? 'Menyiapkan...' : 'Download Excel (.xlsx)'}</span>
          </button>
          <button
            type="button"
            onClick={() => setIsPrintModalOpen(true)}
            className="h-10 px-4 rounded-lg text-sm font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
            title="Buka Pratinjau & Cetak Dokumen PDF (A4 Landscape)"
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span className="truncate">Cetak / Print PDF</span>
          </button>
        </div>
      </div>

      {/* FILTER & CONTROL TOOLBAR */}
      <div className="ui-card p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
              Pilih Bulan:
            </label>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="ui-input w-full cursor-pointer text-xs"
            >
              {MONTH_NAMES.map((name, idx) => (
                <option key={name} value={idx + 1}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
              Tahun:
            </label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="ui-input w-full cursor-pointer text-xs"
            >
              {[2024, 2025, 2026, 2027, 2028].map(yr => (
                <option key={yr} value={yr}>
                  Tahun {yr}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
              Filter Jabatan / Bagian:
            </label>
            <select
              value={selectedPosition}
              onChange={(e) => setSelectedPosition(e.target.value)}
              className="ui-input w-full cursor-pointer text-xs"
            >
              <option value="ALL">Semua Jabatan ({activeTeachers.length} PTK)</option>
              {uniquePositions.map(pos => {
                const count = activeTeachers.filter(t => t.position === pos).length;
                return (
                  <option key={pos} value={pos}>
                    {pos} ({count} orang)
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
              Cari Nama / NIP:
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari guru (Nama / NIP)..."
                className="ui-input w-full pl-10 pr-3 text-xs"
              />
            </div>
          </div>
        </div>
      </div>

      {/* MATRIX DOCUMENT CONTAINER ON SCREEN */}
      <div className="ui-card p-5 space-y-4 shadow-sm">
        
        {/* Document Header on Screen */}
        <div className="pb-3 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-baseline gap-2">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase w-24">PERIODE</span>
              <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">: {monthName.toUpperCase()} {selectedYear}</span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase w-24">TOTAL PTK</span>
              <span className="text-xs font-bold text-slate-900 dark:text-white">: {filteredTeachers.length} Orang ({effectiveWorkDays} Hari Kerja Efektif)</span>
            </div>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-xs font-extrabold text-slate-900 dark:text-white tracking-wide uppercase">{schedule.schoolName || 'Sistem Presensi Sekolah'}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Blangko Daftar Hadir Bulanan Guru & Tenaga Kependidikan</p>
          </div>
        </div>

        {/* Matrix Table on Screen with Sticky Left Columns */}
        <div className="w-full overflow-x-auto overscroll-x-contain relative">
          <table className="w-full min-w-max border-collapse border border-slate-200 dark:border-slate-800 text-[11px] font-sans">
            <thead>
              {/* Row 1 Header */}
              <tr className="bg-slate-50 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 font-bold uppercase border-b border-slate-200 dark:border-slate-800">
                <th rowSpan={2} className="border border-slate-200 dark:border-slate-800 px-2 py-2 text-center w-10 md:sticky md:left-0 z-20 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  NO
                </th>
                <th rowSpan={2} className="border border-slate-200 dark:border-slate-800 px-2 py-2 text-center w-28 md:sticky md:left-10 z-20 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  NIP / NUPTK
                </th>
                <th rowSpan={2} className="border border-slate-200 dark:border-slate-800 px-3 py-2 text-left min-w-[180px] sm:min-w-[200px] whitespace-nowrap md:sticky md:left-38 z-20 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 shadow-[2px_0_4px_rgba(0,0,0,0.04)]">
                  NAMA GURU / PEGAWAI
                </th>
                <th rowSpan={2} className="border border-slate-200 dark:border-slate-800 px-2.5 py-2 text-left min-w-[150px] text-slate-600 dark:text-slate-300">
                  JABATAN / MAPEL
                </th>
                <th rowSpan={2} className="border border-slate-200 dark:border-slate-800 px-1.5 py-2 text-center w-10 text-slate-600 dark:text-slate-300">
                  L/P
                </th>
                <th colSpan={totalDays} className="border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-center font-bold tracking-widest text-slate-600 dark:text-slate-300">
                  TANGGAL
                </th>
                <th rowSpan={2} className="border border-slate-200 dark:border-slate-800 px-2 py-2 text-center w-24 bg-slate-100/70 dark:bg-slate-900/60 text-rose-600 dark:text-rose-300 leading-tight">
                  TIDAK MASUK
                </th>
                <th rowSpan={2} className="border border-slate-200 dark:border-slate-800 px-2 py-2 text-center w-20 bg-slate-100/70 dark:bg-slate-900/60 text-emerald-600 dark:text-emerald-300 leading-tight">
                  TOTAL HADIR
                </th>
              </tr>

              {/* Row 2 Header: Days 1..N */}
              <tr className="bg-slate-50/80 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                {daysArray.map(d => {
                  const dayOfWeek = new Date(selectedYear, selectedMonth - 1, d).getDay();
                  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
                  return (
                    <th
                      key={`day-header-${d}`}
                      className={`border border-slate-200 dark:border-slate-800 px-1 py-1 text-center w-6 min-w-[22px] ${
                        isWeekend ? 'bg-slate-100 dark:bg-slate-900/80 text-slate-400 dark:text-slate-500' : 'text-slate-700 dark:text-slate-200'
                      }`}
                      title={`Tanggal ${d} ${monthName} (${dayOfWeek === 0 ? 'Minggu' : dayOfWeek === 6 ? 'Sabtu' : 'Hari Kerja'})`}
                    >
                      {d}
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {filteredTeachers.length === 0 ? (
                <tr>
                  <td
                    colSpan={totalDays + 7}
                    className="border border-slate-200 dark:border-slate-800 py-10 text-center text-slate-400 font-medium"
                  >
                    Tidak ada data guru atau tenaga kependidikan yang sesuai dengan filter.
                  </td>
                </tr>
              ) : (
                filteredTeachers.map((teacher, idx) => {
                  const cleanUid = (teacher.rfidUid || '').trim().toUpperCase();
                  const teacherRecords = activeRecords.filter(r => {
                    const isTch = isTeacherAttendance(r, activeTeachers);
                    const matchesId = r.teacherId && r.teacherId === teacher.id;
                    const matchesNip = teacher.nip && r.nip && r.nip.trim() === teacher.nip.trim();
                    const matchesUid = cleanUid && r.rfidUid && r.rfidUid.trim().toUpperCase() === cleanUid;
                    const matchesName = r.teacherName && r.teacherName.trim().toLowerCase() === teacher.name.trim().toLowerCase();
                    return isTch && (matchesId || matchesNip || matchesUid || matchesName);
                  });

                  let absentDaysCount = 0;
                  let presentDaysCount = 0;
                  const nipDisplay = teacher.nip || '-';

                  return (
                    <tr
                      key={teacher.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-center text-slate-400 tabular-nums md:sticky md:left-0 z-10 bg-white dark:bg-[#151F32]">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-center font-mono font-medium text-emerald-600 dark:text-emerald-400 tabular-nums md:sticky md:left-10 z-10 bg-white dark:bg-[#151F32]">
                        {nipDisplay}
                      </td>
                      <td className="border border-slate-200 dark:border-slate-800 px-3 py-1.5 font-semibold text-slate-900 dark:text-white whitespace-nowrap min-w-[180px] md:sticky md:left-38 z-10 bg-white dark:bg-[#151F32] shadow-[2px_0_4px_rgba(0,0,0,0.04)]">
                        {teacher.name}
                      </td>
                      <td className="border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-slate-600 dark:text-slate-300 text-xs truncate">
                        {teacher.position || 'Guru'}
                      </td>
                      <td className="border border-slate-200 dark:border-slate-800 px-1.5 py-1.5 text-center font-bold text-slate-600 dark:text-slate-300">
                        {teacher.gender || 'L'}
                      </td>

                      {/* Days columns 1..N */}
                      {daysArray.map(day => {
                        const dateStr = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                        const dayOfWeek = new Date(selectedYear, selectedMonth - 1, day).getDay();
                        const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

                        if (isWeekend) {
                          return (
                            <td
                              key={`cell-${teacher.id}-${day}`}
                              className="border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-slate-300 dark:text-slate-600 text-center font-mono text-[10px]"
                            >
                              -
                            </td>
                          );
                        }

                        const dayRecords = teacherRecords.filter(r => r.dateFormatted === dateStr);
                        const hasAttended = dayRecords.length > 0;
                        const inRec = dayRecords.find(r => r.type === 'MASUK') || dayRecords[0];
                        const outRec = dayRecords.find(r => r.type === 'PULANG');

                        const isPastOrToday = (selectedYear < currentY) || 
                          (selectedYear === currentY && selectedMonth < currentM) || 
                          (selectedYear === currentY && selectedMonth === currentM && day <= currentD);

                        if (hasAttended) {
                          presentDaysCount++;
                          const tooltipText = `${teacher.name} Hadir pada ${dateStr} | Masuk: ${inRec?.timeFormatted || '-'} | Pulang: ${outRec?.timeFormatted || '-'}`;
                          return (
                            <td
                              key={`cell-${teacher.id}-${day}`}
                              className="border border-slate-200 dark:border-slate-800 text-center text-emerald-600 dark:text-emerald-400 font-bold text-xs hover:bg-emerald-500/10 transition-colors"
                              title={tooltipText}
                            >
                              ✓
                            </td>
                          );
                        } else {
                          if (isPastOrToday) {
                            absentDaysCount++;
                          }
                          return (
                            <td
                              key={`cell-${teacher.id}-${day}`}
                              className="border border-slate-200 dark:border-slate-800 text-center"
                              title={isPastOrToday ? `${teacher.name} Tidak Hadir pada ${dateStr}` : `Belum Berlangsung`}
                            >
                            </td>
                          );
                        }
                      })}

                      {/* Total Tidak Masuk Column */}
                      <td className="border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-center font-mono font-bold tabular-nums bg-slate-50/50 dark:bg-slate-900/30">
                        {absentDaysCount > 0 ? (
                          <span className={absentDaysCount >= 3 ? 'text-rose-600 dark:text-rose-400 font-black' : 'text-amber-600 dark:text-amber-300'}>
                            {absentDaysCount}
                          </span>
                        ) : (
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium">0</span>
                        )}
                      </td>

                      {/* Total Hadir Column */}
                      <td className="border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-center font-mono font-bold tabular-nums bg-slate-50/50 dark:bg-slate-900/30 text-emerald-600 dark:text-emerald-400">
                        {presentDaysCount}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* INTERACTIVE PRINT PREVIEW MODAL */}
      {isPrintModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/70 backdrop-blur-sm animate-view-fade overflow-y-auto">
          <div className="bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl max-w-6xl w-full max-h-[94vh] flex flex-col overflow-hidden text-slate-900 dark:text-slate-100">
            
            {/* Modal Top Bar */}
            <div className="px-6 py-4 bg-slate-50/70 dark:bg-slate-900/40 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center justify-center">
                  <Printer className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Pratinjau Cetak Blangko Matriks Bulanan Guru & PTK</span>
                    <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] rounded border border-slate-200 dark:border-slate-700 font-medium">
                      A4 Landscape
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Bulan: <strong className="text-slate-700 dark:text-slate-200">{monthName} {selectedYear}</strong> • Total PTK: <strong className="text-slate-700 dark:text-slate-200">{filteredTeachers.length} Orang</strong>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrintDocument}
                  disabled={isPrinting}
                  className="h-10 px-4 rounded-lg text-sm font-medium bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-2 transition-colors shadow-sm cursor-pointer"
                >
                  <Printer className={`w-4 h-4 ${isPrinting ? 'animate-spin' : ''}`} />
                  <span>{isPrinting ? 'Menyiapkan Dokumen...' : 'Cetak Dokumen Sekarang'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrintModalOpen(false)}
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Tutup Pratinjau"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Scrollable Sheet Preview */}
            <div className="p-4 sm:p-6 overflow-y-auto flex-1 bg-slate-100 dark:bg-[#0B1120]">
              <div className="mb-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
                <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-medium">
                  <Info className="w-4 h-4 shrink-0" />
                  <span>Pratinjau lembar cetak otomatis putih bersih dengan garis tanda tangan manual basah:</span>
                </div>
                <span className="font-mono text-[11px] text-slate-400">Kertas: 297mm x 210mm (Landscape)</span>
              </div>

              {/* PRINTABLE SHEET CONTAINER */}
              <div 
                id="teacher-matrix-printable-sheet" 
                className="bg-white text-slate-950 p-6 sm:p-8 rounded-xl shadow-md overflow-x-auto font-sans"
              >
                {/* Header Document */}
                <div className="header-box mb-3 pb-2 border-b-2 border-slate-900 flex items-start justify-between">
                  <div className="space-y-0.5">
                    <div className="text-[11px] font-bold text-slate-800 uppercase">
                      DAFTAR HADIR BULANAN GURU & TENAGA KEPENDIDIKAN (PTK)
                    </div>
                    <div className="text-[11px] font-bold text-slate-800 uppercase">
                      BULAN : <span className="text-slate-950 font-black">{monthName.toUpperCase()} {selectedYear}</span>
                    </div>
                    <div className="text-[10px] text-slate-600">
                      Total PTK : {filteredTeachers.length} Orang • Hari Kerja Efektif : {effectiveWorkDays} Hari
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="text-xs font-black text-slate-900 tracking-wider uppercase">{schedule.schoolName || 'Sistem Presensi Sekolah'}</p>
                    <p className="text-[10px] text-slate-600 font-medium">Blangko Rekapitulasi Presensi Kehadiran PTK</p>
                  </div>
                </div>

                {/* Print Matrix Table */}
                <table className="w-full border-collapse border border-slate-900 text-[9px]">
                  <thead>
                    <tr className="bg-slate-100 text-slate-900 font-bold uppercase">
                      <th rowSpan={2} className="border border-slate-900 px-1 py-1 text-center w-7">
                        NO
                      </th>
                      <th rowSpan={2} className="border border-slate-900 px-1.5 py-1 text-center w-24">
                        NIP / NUPTK
                      </th>
                      <th rowSpan={2} className="border border-slate-900 px-2 py-1 text-left min-w-[170px]">
                        NAMA GURU / PEGAWAI
                      </th>
                      <th rowSpan={2} className="border border-slate-900 px-1.5 py-1 text-left min-w-[120px]">
                        JABATAN / MAPEL
                      </th>
                      <th rowSpan={2} className="border border-slate-900 px-1 py-1 text-center w-7">
                        L/P
                      </th>
                      <th colSpan={totalDays} className="border border-slate-900 px-1 py-1 text-center font-bold tracking-widest">
                        TANGGAL
                      </th>
                      <th rowSpan={2} className="border border-slate-900 px-1 py-1 text-center w-16 bg-slate-200/80 leading-tight">
                        TIDAK MASUK
                      </th>
                      <th rowSpan={2} className="border border-slate-900 px-1 py-1 text-center w-16 bg-slate-200/80 leading-tight">
                        TOTAL HADIR
                      </th>
                    </tr>

                    <tr className="bg-slate-50 text-slate-800 text-[8.5px] font-bold">
                      {daysArray.map(d => {
                        const dayOfWeek = new Date(selectedYear, selectedMonth - 1, d).getDay();
                        const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
                        return (
                          <th
                            key={`print-day-${d}`}
                            className={`border border-slate-900 px-0.5 py-1 text-center w-5 min-w-[18px] ${
                              isWeekend ? 'bg-slate-200/90 text-slate-700' : 'bg-white'
                            }`}
                          >
                            {d}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>

                  <tbody>
                    {filteredTeachers.length === 0 ? (
                      <tr>
                        <td
                          colSpan={totalDays + 7}
                          className="border border-slate-900 py-6 text-center text-slate-500 font-medium"
                        >
                          Tidak ada data guru atau tenaga kependidikan.
                        </td>
                      </tr>
                    ) : (
                      filteredTeachers.map((teacher, idx) => {
                        const cleanUid = (teacher.rfidUid || '').trim().toUpperCase();
                        const teacherRecords = activeRecords.filter(r => {
                          const isTch = isTeacherAttendance(r, activeTeachers);
                          const matchesId = r.teacherId && r.teacherId === teacher.id;
                          const matchesNip = teacher.nip && r.nip && r.nip.trim() === teacher.nip.trim();
                          const matchesUid = cleanUid && r.rfidUid && r.rfidUid.trim().toUpperCase() === cleanUid;
                          const matchesName = r.teacherName && r.teacherName.trim().toLowerCase() === teacher.name.trim().toLowerCase();
                          return isTch && (matchesId || matchesNip || matchesUid || matchesName);
                        });

                        let absentDaysCount = 0;
                        let presentDaysCount = 0;
                        const nipDisplay = teacher.nip || '-';

                        return (
                          <tr key={`print-row-${teacher.id}`}>
                            <td className="border border-slate-900 px-1 py-1 text-center text-slate-800 tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="border border-slate-900 px-1.5 py-1 text-center font-mono font-medium text-slate-900 tabular-nums">
                              {nipDisplay}
                            </td>
                            <td className="border border-slate-900 px-2 py-1 font-bold text-slate-900 truncate uppercase text-left">
                              {teacher.name}
                            </td>
                            <td className="border border-slate-900 px-1.5 py-1 text-slate-800 truncate text-left">
                              {teacher.position || 'Guru'}
                            </td>
                            <td className="border border-slate-900 px-1 py-1 text-center font-bold text-slate-800">
                              {teacher.gender || 'L'}
                            </td>

                            {/* Days columns 1..N */}
                            {daysArray.map(day => {
                              const dateStr = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                              const dayOfWeek = new Date(selectedYear, selectedMonth - 1, day).getDay();
                              const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

                              if (isWeekend) {
                                return (
                                  <td
                                    key={`print-cell-${teacher.id}-${day}`}
                                    className="border border-slate-900 bg-slate-100 text-slate-500 text-center font-mono text-[9px]"
                                  >
                                    -
                                  </td>
                                );
                              }

                              const hasAttended = teacherRecords.some(r => r.dateFormatted === dateStr);
                              const isPastOrToday = (selectedYear < currentY) || 
                                (selectedYear === currentY && selectedMonth < currentM) || 
                                (selectedYear === currentY && selectedMonth === currentM && day <= currentD);

                              if (hasAttended) {
                                presentDaysCount++;
                                return (
                                  <td
                                    key={`print-cell-${teacher.id}-${day}`}
                                    className="border border-slate-900 text-center font-bold text-[10px] text-slate-950"
                                  >
                                    ✓
                                  </td>
                                );
                              } else {
                                if (isPastOrToday) {
                                  absentDaysCount++;
                                }
                                return (
                                  <td
                                    key={`print-cell-${teacher.id}-${day}`}
                                    className="border border-slate-900 text-center"
                                  >
                                  </td>
                                );
                              }
                            })}

                            {/* Total Tidak Masuk Column */}
                            <td className="border border-slate-900 px-1 py-1 text-center font-mono font-bold text-slate-950 tabular-nums bg-slate-50">
                              {absentDaysCount > 0 ? absentDaysCount : '0'}
                            </td>

                            {/* Total Hadir Column */}
                            <td className="border border-slate-900 px-1 py-1 text-center font-mono font-bold text-slate-950 tabular-nums bg-slate-50">
                              {presentDaysCount}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>

                {/* SIGNATURES SECTION */}
                <div className="signatures-container mt-8 pt-4 flex items-start justify-between text-xs text-slate-900">
                  <div className="signature-box text-center w-64">
                    <p className="font-medium">Mengetahui,</p>
                    <p className="font-bold">Kepala Sekolah</p>
                    <div className="h-16" />
                    <p className="font-bold text-slate-900">( .................................................. )</p>
                    <p className="text-[10px] text-slate-700 font-mono mt-1">NIP. .........................................</p>
                  </div>

                  <div className="signature-box text-center w-64">
                    <p className="font-medium">Kota Depok, {new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                    <p className="font-bold">Petugas Presensi / Guru Piket</p>
                    <div className="h-16" />
                    <p className="font-bold text-slate-900">( .................................................. )</p>
                    <p className="text-[10px] text-slate-700 font-mono mt-1">NIP / NUPTK. .........................................</p>
                  </div>
                </div>

              </div>
            </div>

            {/* Modal Bottom Actions */}
            <div className="px-6 py-4 bg-slate-50/70 dark:bg-slate-900/40 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tip: Pada dialog cetak peramban, pilih orientasi <strong className="text-slate-800 dark:text-slate-200">Landscape (Mendatar)</strong> dan ukuran kertas <strong className="text-slate-800 dark:text-slate-200">A4</strong>.
              </p>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsPrintModalOpen(false)}
                  className="h-10 px-4 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
