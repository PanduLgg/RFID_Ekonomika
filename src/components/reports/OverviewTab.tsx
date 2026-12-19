import React, { useState, useEffect, useMemo } from 'react';
import { 
  UserCheck, 
  Clock, 
  AlertTriangle, 
  UserX, 
  LogOut, 
  Activity, 
  ShieldCheck, 
  ChevronRight,
  Lock,
  Unlock,
  Radio,
  Ticket,
  GraduationCap,
  MapPin,
  Plus
} from 'lucide-react';
import { Student, Teacher, SchoolSchedule, AttendanceRecord, AttendanceStats, EarlyCheckoutTicket } from '../../types';
import { AttendanceStorage, isStudentAttendance, isTeacherAttendance } from '../../lib/storage';
import { formatToDDMMYYYY } from '../../lib/dateUtils';
import { WeeklyAttendanceBarChart } from '../WeeklyAttendanceBarChart';
import { StatusBadge } from '../ui/StatusBadge';
import { evaluateOperationalState } from '../../services/scheduleService';
import { subscribeTodayEarlyCheckoutTickets } from '../../services/earlyCheckoutService';

export interface OverviewTabProps {
  role?: 'admin' | 'guru_piket';
  schedule?: SchoolSchedule;
  onOpenManualCheckin?: () => void;
  onNavigateTab?: (tabId: string) => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  role = 'admin',
  schedule: scheduleProp,
  onOpenManualCheckin,
  onNavigateTab
}) => {
  const [schedule, setSchedule] = useState<SchoolSchedule>(() => scheduleProp || AttendanceStorage.getSchedule());
  const [students, setStudents] = useState<Student[]>(() => AttendanceStorage.getStudents());
  const [teachers, setTeachers] = useState<Teacher[]>(() => AttendanceStorage.getTeachers());
  const [classes, setClasses] = useState<string[]>(() => AttendanceStorage.getClasses());
  const [records, setRecords] = useState<AttendanceRecord[]>(() => AttendanceStorage.getAttendanceRecords());
  const [stats, setStats] = useState<AttendanceStats>(() => AttendanceStorage.getStatsToday());
  const [theme, setTheme] = useState<'dark' | 'light'>(() => AttendanceStorage.getTheme());
  const [todayTickets, setTodayTickets] = useState<EarlyCheckoutTicket[]>([]);
  const [actionPanelTab, setActionPanelTab] = useState<'late' | 'tickets'>('late');
  const [ticker, setTicker] = useState(0);

  const todayStr = AttendanceStorage.getTodayDate();

  useEffect(() => {
    const timer = setInterval(() => setTicker(t => t + 1), 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const unsub = subscribeTodayEarlyCheckoutTickets(todayStr, (tickets) => {
      setTodayTickets(tickets);
    });
    return () => unsub();
  }, [todayStr]);

  const liveOpState = useMemo(() => evaluateOperationalState(schedule), [schedule, ticker]);
  const isModeClose = Boolean(schedule.manualScannerLock);
  const isModeOverride = Boolean(schedule.manualGateOverride && !schedule.manualScannerLock);

  const loadData = () => {
    setStudents(AttendanceStorage.getStudents());
    setTeachers(AttendanceStorage.getTeachers());
    setClasses(AttendanceStorage.getClasses());
    setRecords(AttendanceStorage.getAttendanceRecords());
    setStats(AttendanceStorage.getStatsToday());
    setTheme(AttendanceStorage.getTheme());
    if (!scheduleProp) {
      setSchedule(AttendanceStorage.getSchedule());
    }
  };

  useEffect(() => {
    if (scheduleProp) setSchedule(scheduleProp);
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
        evt.type === 'DAILY_RECAP_SAVED' ||
        evt.type === 'THEME_CHANGED'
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

  const studentRecords = useMemo(() => records.filter(r => isStudentAttendance(r, students)), [records, students]);

  const todayRecords = useMemo(() => {
    return records
      .filter(r => r.dateFormatted === todayStr)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [records, todayStr]);

  const recentTaps = useMemo(() => todayRecords.slice(0, 10), [todayRecords]);

  // Actionable: Late students today
  const lateStudentsToday = useMemo(() => {
    return todayRecords.filter(r => r.type === 'MASUK' && r.status === 'TERLAMBAT' && isStudentAttendance(r, students));
  }, [todayRecords, students]);

  // Actionable: Active early checkout tickets today
  const activeTicketsToday = useMemo(() => {
    const now = Date.now();
    return todayTickets.filter(t => t.status === 'active' && (!t.expiresAt || now < t.expiresAt));
  }, [todayTickets]);

  // Unique teachers present today
  const uniqueTeachersPresentToday = useMemo(() => {
    const ids = new Set<string>();
    todayRecords.forEach(r => {
      if (isTeacherAttendance(r, teachers)) {
        ids.add(r.teacherId || r.rfidUid);
      }
    });
    return ids.size;
  }, [todayRecords, teachers]);

  // Gate distribution today
  const gateDistribution = useMemo(() => {
    let front = 0;
    let back = 0;
    todayRecords.forEach(r => {
      if (r.gateLocation === 'pintu_belakang') back++;
      else front++;
    });
    const total = front + back || 1;
    return {
      front,
      back,
      frontPct: Math.round((front / total) * 100),
      backPct: Math.round((back / total) * 100)
    };
  }, [todayRecords]);

  const totalStudentsCount = stats.totalStudents || students.length || 0;
  const denom = totalStudentsCount || 1;
  const presentCount = stats.totalOnTime + stats.totalLate;
  const presentPercentage = Number(((presentCount / denom) * 100).toFixed(1));
  const latePercentage = Number(((stats.totalLate / denom) * 100).toFixed(1));
  const alphaPercentage = Number(((stats.totalAlpha / denom) * 100).toFixed(1));
  const teacherDenom = teachers.length || 1;
  const teacherPresentPct = Math.min(100, Math.round((uniqueTeachersPresentToday / teacherDenom) * 100));

  return (
    <div className="space-y-5 animate-view-fade">
      {/* 1. CLEAN PAGE HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200/70 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
            {role === 'admin' ? <ShieldCheck className="w-5 h-5" /> : <Activity className="w-5 h-5" />}
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              {role === 'admin' ? 'Ringkasan Presensi & Operasional' : 'Monitoring Presensi Hari Ini'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Data kehadiran real-time tanggal {formatToDDMMYYYY(new Date())} • {classes.length} rombel aktif
            </p>
          </div>
        </div>

        {onOpenManualCheckin && (
          <button
            type="button"
            onClick={onOpenManualCheckin}
            className="lg:hidden h-9 px-3.5 rounded-lg text-xs sm:text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Presensi Manual</span>
          </button>
        )}
      </div>

      {/* 2. READ-ONLY KIOSK STATUS STRIP (Single Source of Truth control lives in Jadwal & Kunci Kiosk) */}
      {role === 'admin' && (
        <div className="ui-card px-4 py-3 border-l-4 border-l-blue-600 dark:border-l-blue-500 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap min-w-0">
            <Radio className="w-4 h-4 text-blue-600 dark:text-blue-400 animate-pulse shrink-0" />
            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white whitespace-nowrap">
              Status Kiosk Gerbang:
            </span>
            {isModeClose ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30">
                <Lock className="w-3 h-3" /> Ditutup Remote
              </span>
            ) : isModeOverride ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30">
                <Unlock className="w-3 h-3" /> Buka Paksa
              </span>
            ) : liveOpState.isKioskClosed ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30">
                <Lock className="w-3 h-3" /> Kunci Malam ({schedule.nightLockEnd || '05:00'})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Terbuka • {liveOpState.statusTitle}
              </span>
            )}
            {isModeClose && schedule.kioskRemoteNote && (
              <span className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xs">
                — {schedule.kioskRemoteNote}
              </span>
            )}
          </div>

          {onNavigateTab && (
            <button
              type="button"
              onClick={() => onNavigateTab('schedule')}
              className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-2xs"
            >
              <span>Atur Kiosk Gerbang</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* 3. SYMMETRIC 4-COLUMN KPI SUMMARY CARDS */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Hadir Hari Ini (with Progress Bar + On-time count) */}
        <div className="ui-card p-4 sm:p-5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Hadir Hari Ini</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-2 font-mono tabular-nums">
              <span className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">{presentCount}</span>
              <span className="text-xs font-semibold text-slate-400">/ {totalStudentsCount}</span>
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 ml-auto">{presentPercentage}%</span>
            </div>
            <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-2">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, presentPercentage)}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
              Tepat waktu: <strong className="font-mono text-emerald-600 dark:text-emerald-400">{stats.totalOnTime}</strong> siswa
            </p>
          </div>
        </div>

        {/* Card 2: Terlambat */}
        <div className="ui-card p-4 sm:p-5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Terlambat</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-2 font-mono tabular-nums">
              <span className="text-2xl sm:text-3xl font-bold text-amber-600 dark:text-amber-400">{stats.totalLate}</span>
              <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">({latePercentage}%)</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
              Masuk lewat {schedule.entryDeadlineTime} WIB
            </p>
          </div>
        </div>

        {/* Card 3: Belum Absen */}
        <div className="ui-card p-4 sm:p-5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Belum Absen</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <UserX className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-2 font-mono tabular-nums">
              <span className="text-2xl sm:text-3xl font-bold text-rose-600 dark:text-rose-400">{stats.totalAlpha}</span>
              <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">({alphaPercentage}%)</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
              Belum memindai kartu hari ini
            </p>
          </div>
        </div>

        {/* Card 4: Sudah Pulang & Tiket Awal */}
        <div className="ui-card p-4 sm:p-5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Sudah Pulang</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <LogOut className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-2 font-mono tabular-nums">
              <span className="text-2xl sm:text-3xl font-bold text-blue-600 dark:text-blue-400">{stats.totalCheckoutsToday}</span>
              {activeTicketsToday.length > 0 && (
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                  {activeTicketsToday.length} Tiket Izin
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
              Tap absen keluar / pulang awal
            </p>
          </div>
        </div>
      </div>

      {/* 4. MIDDLE ROW: 7-DAY CHART (8 COLS) + ACTIONABLE FOLLOW-UP PANEL (4 COLS) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 ui-card p-5">
          <WeeklyAttendanceBarChart records={studentRecords} students={students} theme={theme} />
        </div>

        {/* Actionable Operational Panel (Replaces Duplicate Sidebar Shortcuts) */}
        <div className="xl:col-span-4 ui-card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Perlu Tindak Lanjut Hari Ini
              </h3>
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab(actionPanelTab === 'late' ? 'late_reports' : 'early_checkout')}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <span>Detail</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Sub-Tab Switcher */}
            <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-lg border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setActionPanelTab('late')}
                className={`h-8 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  actionPanelTab === 'late'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                <span>Terlambat ({lateStudentsToday.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActionPanelTab('tickets')}
                className={`h-8 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  actionPanelTab === 'tickets'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Ticket className="w-3.5 h-3.5 text-blue-500" />
                <span>Tiket Izin ({activeTicketsToday.length})</span>
              </button>
            </div>

            {/* Actionable List */}
            <div className="space-y-2 max-h-[250px] overflow-y-auto slim-scrollbar pr-0.5">
              {actionPanelTab === 'late' ? (
                lateStudentsToday.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    Tidak ada siswa terlambat hari ini.
                  </div>
                ) : (
                  lateStudentsToday.slice(0, 6).map((rec) => (
                    <div
                      key={rec.id}
                      className="p-2.5 rounded-lg border border-slate-200/80 dark:border-slate-700/70 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {rec.studentName || 'Siswa'}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {rec.studentClass || '-'}
                        </p>
                      </div>
                      <span className="font-mono text-xs font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/15 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-500/30 shrink-0 tabular-nums">
                        {(rec.timeFormatted || '').slice(0, 5)}
                      </span>
                    </div>
                  ))
                )
              ) : activeTicketsToday.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Tidak ada tiket izin pulang awal yang aktif saat ini.
                </div>
              ) : (
                activeTicketsToday.slice(0, 6).map((ticket) => (
                  <div
                    key={ticket.id}
                    className="p-2.5 rounded-lg border border-blue-200/80 dark:border-blue-500/30 bg-blue-50/50 dark:bg-blue-500/10 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {ticket.studentName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {ticket.studentClass} • {ticket.reason || 'Izin Pulang Awal'}
                      </p>
                    </div>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-blue-600 text-white shrink-0">
                      Aktif
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 5. BOTTOM ROW: RECENT TAPS LOG (8 COLS) + TEACHER & GATE SUMMARY (4 COLS) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Recent Taps Log (8 Cols) */}
        <div className="xl:col-span-8 ui-card p-5 space-y-4 flex flex-col">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  Aktivitas Tap Terakhir Hari Ini
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {todayRecords.length} aktivitas tercatat pada {formatToDDMMYYYY(new Date())}
                </p>
              </div>
            </div>

            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('reports')}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>Lihat Semua</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="overflow-x-auto min-w-full flex-1">
            {recentTaps.length === 0 ? (
              <div className="py-12 text-center text-slate-500 dark:text-slate-400 text-xs space-y-2">
                <Clock className="w-8 h-8 mx-auto text-slate-400 dark:text-slate-600 opacity-60" />
                <p className="font-medium">Belum ada aktivitas tap kartu hari ini</p>
                <p className="text-[11px] text-slate-400">Kartu RFID yang dipindai di Kiosk akan otomatis tampil di sini secara real-time.</p>
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-semibold">
                    <th className="py-2.5 px-3">Waktu</th>
                    <th className="py-2.5 px-3">Nama</th>
                    <th className="py-2.5 px-3">Kelas / Peran</th>
                    <th className="py-2.5 px-3">Tipe & Status</th>
                    <th className="py-2.5 px-3 text-right">Gerbang</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-sans">
                  {recentTaps.map((rec) => {
                    const isLate = rec.status === 'TERLAMBAT';
                    const isExit = rec.type === 'PULANG';
                    const isTeacher = Boolean(rec.teacherId || rec.userType === 'TEACHER' || isTeacherAttendance(rec, teachers));
                    const displayName = rec.studentName || rec.teacherName || 'Pengguna RFID';
                    const displayClass = rec.studentClass || (isTeacher ? 'Guru & PTK' : '-');

                    let badgeVariant: 'hadir' | 'terlambat' | 'pulang' | 'netral' = 'hadir';
                    let badgeLabel = 'Tepat Waktu';

                    if (rec.status === 'PULANG_CEPAT' || rec.isEarlyCheckout) {
                      badgeVariant = 'terlambat';
                      badgeLabel = 'Pulang Awal';
                    } else if (isExit) {
                      badgeVariant = 'pulang';
                      badgeLabel = 'Pulang';
                    } else if (isLate) {
                      badgeVariant = 'terlambat';
                      badgeLabel = 'Terlambat';
                    }

                    return (
                      <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-2.5 px-3 font-mono font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                          {rec.timeFormatted || new Date(rec.timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white max-w-[180px] truncate">
                          {displayName}
                        </td>
                        <td className="py-2.5 px-3">
                          <StatusBadge variant={isTeacher ? 'role' : 'kelas'} label={displayClass} size="sm" />
                        </td>
                        <td className="py-2.5 px-3">
                          <StatusBadge variant={badgeVariant} label={badgeLabel} dot size="sm" />
                        </td>
                        <td className="py-2.5 px-3 text-right text-[11px] text-slate-500 dark:text-slate-400">
                          {rec.gateLocation === 'pintu_depan' ? 'Pintu Depan' : 'Pintu Belakang'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Teacher Attendance & Gate Distribution Panel (4 Cols) */}
        <div className="xl:col-span-4 space-y-5 flex flex-col">
          {/* Teacher Presence Card */}
          <div className="ui-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <GraduationCap className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Kehadiran Guru & PTK</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Tercatat hadir hari ini</p>
                </div>
              </div>
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('teacher_reports')}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Rekap
                </button>
              )}
            </div>

            <div className="flex items-baseline justify-between font-mono tabular-nums pt-1">
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-bold text-slate-900 dark:text-white">{uniqueTeachersPresentToday}</span>
                <span className="text-xs text-slate-400">/ {teachers.length} Guru</span>
              </div>
              <span className="text-sm font-bold text-blue-600 dark:text-blue-400">{teacherPresentPct}%</span>
            </div>

            <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-600 rounded-full transition-all duration-500"
                style={{ width: `${teacherPresentPct}%` }}
              />
            </div>
          </div>

          {/* Gate Activity Card */}
          <div className="ui-card p-5 space-y-3.5 flex-1">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <MapPin className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Distribusi Gerbang</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Aktivitas pemindaian hari ini</p>
              </div>
            </div>

            <div className="space-y-3 pt-1">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Pintu Depan</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                    {gateDistribution.front} tap ({gateDistribution.frontPct}%)
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${gateDistribution.frontPct}%` }} />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Pintu Belakang</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                    {gateDistribution.back} tap ({gateDistribution.backPct}%)
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full bg-blue-500 rounded-full transition-all" style={{ width: `${gateDistribution.backPct}%` }} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
