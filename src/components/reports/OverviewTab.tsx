import React, { useState, useEffect, useMemo } from 'react';
import { 
  Users, 
  UserCheck, 
  Clock, 
  CheckCircle2, 
  AlertTriangle, 
  UserX, 
  LogOut, 
  Activity, 
  FileSpreadsheet, 
  Trophy, 
  KeyRound, 
  ShieldCheck, 
  Calendar, 
  ArrowRight,
  GraduationCap,
  Sparkles,
  ChevronRight
} from 'lucide-react';
import { Student, Teacher, SchoolSchedule, AttendanceRecord, AttendanceStats } from '../../types';
import { AttendanceStorage, isStudentAttendance, isTeacherAttendance } from '../../lib/storage';
import { formatToDDMMYYYY } from '../../lib/dateUtils';
import { WeeklyAttendanceBarChart } from '../WeeklyAttendanceBarChart';
import { StatusBadge } from '../ui/StatusBadge';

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

  const todayStr = AttendanceStorage.getTodayDate();

  // Student-specific attendance records
  const studentRecords = useMemo(() => {
    return records.filter(r => isStudentAttendance(r, students));
  }, [records, students]);

  // Today's attendance records sorted newest first
  const todayRecords = useMemo(() => {
    return records
      .filter(r => r.dateFormatted === todayStr)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [records, todayStr]);

  // Last 10 recent taps
  const recentTaps = useMemo(() => {
    return todayRecords.slice(0, 10);
  }, [todayRecords]);

  // Percentage calculations
  const totalStudentsCount = stats.totalStudents || students.length || 1;
  const onTimePercentage = Number(((stats.totalOnTime / totalStudentsCount) * 100).toFixed(1));
  const latePercentage = Number(((stats.totalLate / totalStudentsCount) * 100).toFixed(1));
  const alphaPercentage = Number(((stats.totalAlpha / totalStudentsCount) * 100).toFixed(1));
  const presentPercentage = Number((((stats.totalOnTime + stats.totalLate) / totalStudentsCount) * 100).toFixed(1));

  return (
    <div className="space-y-5 animate-view-fade">
      {/* Page Header (Clean directly on canvas) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200/60 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
            {role === 'admin' ? <ShieldCheck className="w-5 h-5" /> : <Activity className="w-5 h-5" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {role === 'admin' ? 'Ringkasan Presensi & Operasional' : 'Monitoring Presensi Hari Ini'}
              </h2>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20">
                {role === 'admin' ? 'Super Admin' : 'Guru Piket'}
              </span>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Ringkasan statistik kehadiran siswa & guru hari ini ({formatToDDMMYYYY(new Date())}), tren mingguan, serta log aktivitas tap kartu.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="px-3 py-1.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-mono font-medium">
            TA 2026/2027
          </span>
          {onOpenManualCheckin && (
            <button
              type="button"
              onClick={onOpenManualCheckin}
              className="h-10 px-4 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Presensi Manual</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI SUMMARY CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Total Siswa */}
        <div className="ui-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total Siswa</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">{students.length}</span>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {classes.length} Rombel Kelas
            </p>
          </div>
        </div>

        {/* Hadir Tepat Waktu */}
        <div className="ui-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Tepat Waktu</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="flex items-baseline gap-2 font-mono tabular-nums">
              <span className="text-2xl sm:text-3xl font-bold text-emerald-600 dark:text-emerald-400">{stats.totalOnTime}</span>
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">({onTimePercentage}%)</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Sebelum {schedule.entryDeadlineTime}</p>
          </div>
        </div>

        {/* Hadir Terlambat */}
        <div className="ui-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Terlambat</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="flex items-baseline gap-2 font-mono tabular-nums">
              <span className="text-2xl sm:text-3xl font-bold text-amber-600 dark:text-amber-400">{stats.totalLate}</span>
              <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">({latePercentage}%)</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Lewat {schedule.entryDeadlineTime} WIB</p>
          </div>
        </div>

        {/* Belum Absen */}
        <div className="ui-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Belum Absen</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <UserX className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="flex items-baseline gap-2 font-mono tabular-nums">
              <span className="text-2xl sm:text-3xl font-bold text-rose-600 dark:text-rose-400">{stats.totalAlpha}</span>
              <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">({alphaPercentage}%)</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Belum Tap Kartu</p>
          </div>
        </div>

        {/* Sudah Pulang */}
        <div className="ui-card p-4 sm:p-5 flex flex-col justify-between col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Sudah Pulang</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <LogOut className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-2xl sm:text-3xl font-bold text-blue-600 dark:text-blue-400 font-mono tabular-nums">{stats.totalCheckoutsToday}</span>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Tap Absen Keluar</p>
          </div>
        </div>
      </div>

      {/* 7-DAY ATTENDANCE TREND CHART */}
      <div className="ui-card p-5">
        <WeeklyAttendanceBarChart records={studentRecords} students={students} theme={theme} />
      </div>

      {/* 2-COLUMN SECTION: RECENT TAPS LOG & QUICK ACTIONS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Recent Taps Log (7 Cols) */}
        <div className="lg:col-span-7 ui-card p-5 space-y-4 flex flex-col">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Aktivitas Tap Terakhir Hari Ini
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {todayRecords.length} aktivitas terdeteksi pada {formatToDDMMYYYY(new Date())}
                </p>
              </div>
            </div>

            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('reports')}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 flex items-center gap-1 cursor-pointer"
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
                    } else {
                      badgeVariant = 'hadir';
                      badgeLabel = 'Tepat Waktu';
                    }

                    return (
                      <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-2.5 px-3 font-mono font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                          {rec.timeFormatted || new Date(rec.timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white max-w-[160px] truncate">
                          {displayName}
                        </td>
                        <td className="py-2.5 px-3">
                          <StatusBadge 
                            variant={isTeacher ? 'role' : 'kelas'} 
                            label={displayClass} 
                            size="sm" 
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <StatusBadge 
                            variant={badgeVariant} 
                            label={badgeLabel} 
                            dot 
                            size="sm" 
                          />
                        </td>
                        <td className="py-2.5 px-3 text-right text-[11px] text-slate-500 dark:text-slate-400 capitalize">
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

        {/* Quick Action Shortcuts (5 Cols) */}
        <div className="lg:col-span-5 ui-card p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Akses Cepat Menu
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pintasan navigasi langsung ke modul utama
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
            {role === 'admin' ? (
              <>
                <button
                  type="button"
                  onClick={() => onNavigateTab && onNavigateTab('students')}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40 text-left transition-all hover:border-blue-500/50 hover:bg-blue-50/30 dark:hover:bg-slate-800/80 cursor-pointer flex items-center justify-between group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-xs text-slate-900 dark:text-white truncate">Data Siswa & NISN</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Kelola siswa, kelas, & kartu RFID</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 transition-colors shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab && onNavigateTab('teachers')}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40 text-left transition-all hover:border-emerald-500/50 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 cursor-pointer flex items-center justify-between group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <UserCheck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-xs text-slate-900 dark:text-white truncate">Data Guru & PTK</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">NIP, PTK, & presensi pendidik</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 transition-colors shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab && onNavigateTab('reports')}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40 text-left transition-all hover:border-emerald-500/50 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 cursor-pointer flex items-center justify-between group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <FileSpreadsheet className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-xs text-slate-900 dark:text-white truncate">Rekap Siswa (Laporan)</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Ekspor harian, mingguan, & bulanan</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 transition-colors shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab && onNavigateTab('monthly_matrix')}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40 text-left transition-all hover:border-indigo-500/50 hover:bg-indigo-50/30 dark:hover:bg-slate-800/80 cursor-pointer flex items-center justify-between group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-xs text-slate-900 dark:text-white truncate">Matriks Bulanan Siswa</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Grid tanggal 1 - 31 per kelas</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 transition-colors shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab && onNavigateTab('users')}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40 text-left transition-all hover:border-purple-500/50 hover:bg-purple-50/30 dark:hover:bg-slate-800/80 cursor-pointer flex items-center justify-between group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-purple-50 dark:bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                      <KeyRound className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-xs text-slate-900 dark:text-white truncate">Kelola Akun Login</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Akun Admin, Kesiswaan, & Guru Piket</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-purple-600 transition-colors shrink-0" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigateTab && onNavigateTab('reports')}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40 text-left transition-all hover:border-blue-500/50 hover:bg-blue-50/30 dark:hover:bg-slate-800/80 cursor-pointer flex items-center justify-between group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                      <FileSpreadsheet className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-xs text-slate-900 dark:text-white truncate">Rekap & Data Kehadiran</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Laporan siswa hadir, terlambat, & belum absen</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 transition-colors shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab && onNavigateTab('monthly_matrix')}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40 text-left transition-all hover:border-indigo-500/50 hover:bg-indigo-50/30 dark:hover:bg-slate-800/80 cursor-pointer flex items-center justify-between group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-xs text-slate-900 dark:text-white truncate">Matriks Bulanan Siswa</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Matriks 1-31 hari per rombel kelas</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 transition-colors shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab && onNavigateTab('late_reports')}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40 text-left transition-all hover:border-amber-500/50 hover:bg-amber-50/30 dark:hover:bg-slate-800/80 cursor-pointer flex items-center justify-between group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-xs text-slate-900 dark:text-white truncate">Rekap Keterlambatan</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Monitoring siswa sering terlambat & tindak lanjut</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-amber-600 transition-colors shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab && onNavigateTab('leaderboard')}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40 text-left transition-all hover:border-purple-500/50 hover:bg-purple-50/30 dark:hover:bg-slate-800/80 cursor-pointer flex items-center justify-between group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-purple-50 dark:bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                      <Trophy className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-xs text-slate-900 dark:text-white truncate">Urutan & Peringkat Siswa</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Top terpagi & paling sering terlambat</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-purple-600 transition-colors shrink-0" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
