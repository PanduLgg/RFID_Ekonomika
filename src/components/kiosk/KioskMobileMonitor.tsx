import React, { useState, useMemo } from 'react';
import { 
  GateLocation, 
  SchoolSchedule, 
  AttendanceRecord, 
  Role, 
  Student, 
  Teacher, 
  SystemUser,
  AuthUser 
} from '../../types';
import { isTeacherAttendance } from '../../lib/storage';
import { SchoolLogo } from '../SchoolLogo';
import { UserAvatar } from '../UserAvatar';
import { StatusBadge } from '../ui/StatusBadge';
import { BaseModal } from '../ui/BaseModal';
import { getKioskAttendanceBadge } from './kioskStatusBadge';
import {
  Lock,
  Unlock,
  SlidersHorizontal,
  X,
  Search,
  Users,
  GraduationCap,
  ShieldCheck,
  Monitor,
  MapPin,
  Maximize2,
  Minimize2,
  Bell,
  BellOff,
  Database,
  WifiOff,
  LogOut
} from 'lucide-react';

export interface KioskMobileMonitorProps {
  currentSchedule: SchoolSchedule;
  timeStr: string;
  isLocked: boolean;
  isCheckoutSession: boolean;
  gateLocation: GateLocation;
  setGateLocation: (loc: GateLocation) => void;
  allTodayLogs: AttendanceRecord[];
  allTeachers: Teacher[];
  studentMap: Map<string, Student>;
  teacherMap: Map<string, Teacher>;
  currentUser: AuthUser | SystemUser | null;
  onOpenDashboard: (role: Role) => void;
  onOpenLogin: () => void;
  onPreviewLog: (log: AttendanceRecord) => void;
  isOnline: boolean;
  pendingOfflineCount: number;
  isKioskLocked: boolean;
  isFullscreen: boolean;
  toggleFullscreen: () => void;
  handleToggleLock: () => void;
  isMuted?: boolean;
  setIsMuted?: (val: boolean) => void;
  executeProtectedAction: (action: () => void, title?: string) => void;
  onOpenDbInfoModal: () => void;
  sessionTheme?: any;
}

export const KioskMobileMonitor: React.FC<KioskMobileMonitorProps> = ({
  currentSchedule,
  timeStr,
  isLocked,
  isCheckoutSession,
  sessionTheme,
  gateLocation,
  setGateLocation,
  allTodayLogs,
  allTeachers,
  studentMap,
  teacherMap,
  currentUser,
  onOpenDashboard,
  onOpenLogin,
  onPreviewLog,
  isOnline,
  pendingOfflineCount,
  isKioskLocked,
  isFullscreen,
  toggleFullscreen,
  handleToggleLock,
  isMuted,
  setIsMuted,
  executeProtectedAction,
  onOpenDbInfoModal
}) => {
  const [mobileFeedSearch, setMobileFeedSearch] = useState<string>('');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);

  // Compute unique count of students and teachers present today
  const uniqueStudentsPresentCount = useMemo(() => {
    const ids = new Set<string>();
    allTodayLogs.forEach(r => {
      const isTeacher = isTeacherAttendance(r, allTeachers);
      if (!isTeacher) {
        ids.add(r.studentId || r.rfidUid);
      }
    });
    return ids.size;
  }, [allTodayLogs, allTeachers]);

  const uniqueTeachersPresentCount = useMemo(() => {
    const ids = new Set<string>();
    allTodayLogs.forEach(r => {
      const isTeacher = isTeacherAttendance(r, allTeachers);
      if (isTeacher) {
        ids.add(r.teacherId || r.rfidUid);
      }
    });
    return ids.size;
  }, [allTodayLogs, allTeachers]);

  // Filtered logs: unified student & teacher feed, filtered only by search keyword
  const filteredMobileLogs = useMemo(() => {
    if (!mobileFeedSearch.trim()) {
      return allTodayLogs;
    }

    const query = mobileFeedSearch.toLowerCase().trim();
    return allTodayLogs.filter(log => {
      const isTeacher = isTeacherAttendance(log, allTeachers);
      const matchedStudent = !isTeacher ? studentMap.get(log.studentId || log.rfidUid) : undefined;
      const matchedTeacher = isTeacher ? teacherMap.get(log.teacherId || log.rfidUid) : undefined;
      
      const name = (isTeacher ? (log.teacherName || matchedTeacher?.name) : (log.studentName || matchedStudent?.name)) || '';
      const idOrNis = (isTeacher ? (matchedTeacher?.nip || '') : (matchedStudent?.nisn || matchedStudent?.nis || ''));
      const sub = (isTeacher ? (log.teacherPosition || matchedTeacher?.position) : (log.studentClass || matchedStudent?.class)) || '';

      return (
        name.toLowerCase().includes(query) ||
        idOrNis.toLowerCase().includes(query) ||
        sub.toLowerCase().includes(query) ||
        log.rfidUid.toLowerCase().includes(query)
      );
    });
  }, [allTodayLogs, mobileFeedSearch, allTeachers, studentMap, teacherMap]);

  return (
    <div className="flex md:hidden flex-col flex-1 min-h-0 w-full overflow-hidden justify-between gap-2">
      {/* 1. MOBILE MONITORING HEADER (< 768px) */}
      <div className="bg-white border border-slate-300 rounded-lg p-2.5 shadow-sm shrink-0 w-full space-y-2.5 text-slate-900">
        {/* Top Row: Controls (Top Right), Centered Logo & Large Digital Clock */}
        <div className="relative flex flex-col items-center justify-center pt-0.5 pb-1 w-full">
          {/* Tombol Kontrol Kiosk */}
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(true)}
            className="absolute top-0 right-0 p-2 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-white cursor-pointer shadow-xs"
            title="Menu Kontrol Kiosk"
            aria-label="Buka Menu Kiosk"
          >
            <SlidersHorizontal className="w-4 h-4 text-white" />
          </button>

          {/* Logo Sekolah (Center) */}
          <div className="bg-white px-2.5 py-1.5 rounded-xl border border-slate-200 shadow-xs flex items-center justify-center">
            <SchoolLogo size="sm" variant="full" customUrl={currentSchedule.schoolLogo} />
          </div>

          {/* Jam Digital Lebih Besar di Top Bar (Center, tepat di bawah logo) */}
          <div className={`flex items-baseline justify-center gap-1.5 mt-2 font-mono px-3 py-1 rounded-full border transition-colors ${sessionTheme?.mobileClockWrapClass || 'bg-slate-50 border-slate-200 shadow-2xs'}`}>
            <span className={`text-2xl font-extrabold tracking-tight tabular-nums leading-none ${sessionTheme?.mobileClockTextClass || 'text-slate-900'}`}>
              {(timeStr || '00:00:00').replace(/\./g, ':')}
            </span>
            <span className="text-[11px] font-semibold text-slate-400">WIB</span>
          </div>
        </div>

        {/* Middle Row: 2 Summary Cards (Siswa Hadir & Guru Hadir) */}
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-2.5 flex items-center justify-between shadow-2xs">
            <div>
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Siswa Hadir</span>
              <span className="text-2xl font-bold font-mono text-emerald-600 tabular-nums leading-tight block mt-0.5">
                {uniqueStudentsPresentCount}
              </span>
              <span className="text-[10px] text-slate-400 font-medium">Hari ini</span>
            </div>
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-2.5 flex items-center justify-between shadow-2xs">
            <div>
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Guru Hadir</span>
              <span className="text-2xl font-bold font-mono text-blue-600 tabular-nums leading-tight block mt-0.5">
                {uniqueTeachersPresentCount}
              </span>
              <span className="text-[10px] text-slate-400 font-medium">Hari ini</span>
            </div>
            <div className="w-9 h-9 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 flex items-center justify-center shrink-0">
              <GraduationCap className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Bottom Row: Full-Width Primary Action Button */}
        <button
          type="button"
          onClick={() => {
            if (currentUser) {
              onOpenDashboard(currentUser.role);
            } else {
              onOpenLogin();
            }
          }}
          className="w-full h-11 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl font-semibold flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.99] cursor-pointer text-sm"
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Buka Dashboard</span>
        </button>
      </div>

      {/* 2. MOBILE LIVE MONITORING FEED (LEBAR PENUH 100%) */}
      <div className="flex flex-1 min-h-0 flex-col bg-white border border-slate-300 rounded-xl p-3 shadow-sm overflow-hidden text-slate-900">
        {/* Feed Header: Title & Total Count + Quick Search Input */}
        <div className="space-y-2 pb-2.5 border-b border-slate-200 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Live Feed</span>
            </div>

            <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
              {allTodayLogs.length} Aktivitas
            </span>
          </div>

          {/* Quick Search Input */}
          <div className="relative w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Cari nama siswa atau guru..."
              value={mobileFeedSearch}
              onChange={(e) => setMobileFeedSearch(e.target.value)}
              className="w-full h-9 pl-9 pr-8 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-colors"
            />
            {mobileFeedSearch && (
              <button
                type="button"
                onClick={() => setMobileFeedSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Feed List */}
        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100 pr-0.5 space-y-1 pt-1.5">
          {filteredMobileLogs.length === 0 ? (
            <div className="text-center py-8 text-slate-400 text-xs font-medium space-y-1">
              <p className="font-semibold text-slate-600">Tidak ada data presensi yang cocok</p>
              <p className="text-[11px] text-slate-400">
                {mobileFeedSearch ? 'Coba ubah kata kunci pencarian.' : 'Belum ada catatan presensi hari ini.'}
              </p>
            </div>
          ) : (
            filteredMobileLogs.map((log) => {
              const isTeacher = isTeacherAttendance(log, allTeachers);
              const matchedStudent = !isTeacher ? studentMap.get(log.studentId || log.rfidUid) : undefined;
              const matchedTeacher = isTeacher ? teacherMap.get(log.teacherId || log.rfidUid) : undefined;
              
              const displayName = isTeacher 
                ? (log.teacherName || matchedTeacher?.name || 'Guru') 
                : (log.studentName || matchedStudent?.name || 'Siswa');
              const subLabel = isTeacher 
                ? (log.teacherPosition || matchedTeacher?.position || 'Guru / PTK') 
                : (log.studentClass || matchedStudent?.class || 'Siswa');
              const isEntry = log.type === 'MASUK';

              // Standardized Kiosk Attendance Status Badge
              const { variant: statusVariant, label: statusLabel } = getKioskAttendanceBadge(log, isTeacher);

              return (
                <div
                  key={log.id}
                  onClick={() => onPreviewLog(log)}
                  className="flex items-center justify-between gap-2.5 p-2 rounded-lg hover:bg-slate-50 active:bg-slate-100 transition-colors cursor-pointer"
                >
                  {/* Kiri: Avatar */}
                  <div className="relative shrink-0">
                    <UserAvatar
                      name={displayName}
                      avatarUrl={isTeacher ? matchedTeacher?.avatarUrl : matchedStudent?.avatarUrl}
                      gender={isTeacher ? matchedTeacher?.gender : matchedStudent?.gender}
                      role={isTeacher ? 'GURU' : 'SISWA'}
                      size="sm"
                      shape="square"
                      className="w-9 h-9 rounded-lg"
                    />
                  </div>

                  {/* Tengah: Nama & Kelas / Jabatan with StatusBadge */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-slate-900 text-xs sm:text-sm truncate">
                        {displayName}
                      </span>
                      <StatusBadge
                        variant={isTeacher ? 'role' : 'netral'}
                        label={isTeacher ? 'GURU' : 'SISWA'}
                        size="xs"
                        forceLight
                      />
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      {!isTeacher && matchedStudent?.class ? (
                        <StatusBadge
                          variant="kelas"
                          label={matchedStudent.class}
                          size="xs"
                          forceLight
                        />
                      ) : (
                        <span className="text-[11px] text-slate-500 truncate">
                          {subLabel}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Kanan: Jam Tap + Badge Status */}
                  <div className="text-right shrink-0 flex flex-col items-end gap-1">
                    <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                      {(log.timeFormatted || '').replace(/\./g, ':')} <span className="text-[10px] text-slate-400 font-normal">WIB</span>
                    </span>
                    <StatusBadge
                      variant={statusVariant}
                      label={statusLabel}
                      size="xs"
                      forceLight
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* 3. MOBILE KIOSK CONTROL MODAL (BASE MODAL DESIGN SYSTEM) */}
      <BaseModal
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
        size="sm"
        title="Pengaturan Kiosk"
        subtitle={currentSchedule.schoolName || 'Sistem Presensi Sekolah'}
        icon={<Monitor className="w-5 h-5" />}
      >
        <div className="space-y-3.5">
          {/* Lock status banner in mobile modal */}
          <div className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs transition-colors ${
            isKioskLocked 
              ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300' 
              : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200'
          }`}>
            <div className="flex items-center gap-2.5 min-w-0">
              {isKioskLocked ? (
                <Lock className="w-4 h-4 text-amber-500 shrink-0" />
              ) : (
                <Unlock className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold text-xs truncate">
                  Kunci Layar PIN
                </span>
                <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-lg border ${
                  isKioskLocked 
                    ? 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/50 dark:text-amber-300 dark:border-amber-700' 
                    : 'bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-700 dark:text-slate-300 dark:border-slate-600'
                }`}>
                  {isKioskLocked ? 'AKTIF' : 'NONAKTIF'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsMobileMenuOpen(false);
                handleToggleLock();
              }}
              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 active:bg-amber-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs transition-colors shrink-0"
            >
              {isKioskLocked ? 'Buka PIN' : 'Kunci'}
            </button>
          </div>

          {/* Gate Location Selector */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
              Lokasi Pintu Gate RFID
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  executeProtectedAction(() => {
                    setGateLocation('pintu_depan');
                    setIsMobileMenuOpen(false);
                  }, 'Buka Kunci untuk Ganti Gerbang');
                }}
                className={`h-10 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer border ${
                  gateLocation === 'pintu_depan'
                    ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Pintu Depan</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  executeProtectedAction(() => {
                    setGateLocation('pintu_belakang');
                    setIsMobileMenuOpen(false);
                  }, 'Buka Kunci untuk Ganti Gerbang');
                }}
                className={`h-10 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer border ${
                  gateLocation === 'pintu_belakang'
                    ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Pintu Belakang</span>
              </button>
            </div>
          </div>

          {/* Quick Actions & Toggles */}
          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            {/* Fullscreen Button */}
            <button
              type="button"
              onClick={() => {
                executeProtectedAction(() => {
                  toggleFullscreen();
                  setIsMobileMenuOpen(false);
                }, 'Buka Kunci untuk Mengubah Mode Layar Penuh');
              }}
              className="w-full h-10 px-3 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors shadow-2xs"
            >
              <div className="flex items-center gap-2.5">
                {isFullscreen ? <Minimize2 className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" /> : <Maximize2 className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />}
                <span>Layar Penuh</span>
              </div>
              <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-lg border ${
                isFullscreen
                  ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-700'
                  : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-700 dark:text-slate-300 dark:border-slate-600'
              }`}>
                {isFullscreen ? 'AKTIF' : 'NONAKTIF'}
              </span>
            </button>

            {/* Audio Bell Button */}
            {setIsMuted && (
              <button
                type="button"
                onClick={() => setIsMuted(!isMuted)}
                className="w-full h-10 px-3 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors shadow-2xs"
              >
                <div className="flex items-center gap-2.5">
                  {isMuted ? <BellOff className="w-4 h-4 text-rose-500 shrink-0" /> : <Bell className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                  <span>Suara Bel</span>
                </div>
                <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-lg border ${
                  isMuted
                    ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-700'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-700'
                }`}>
                  {isMuted ? 'SENYAP' : 'AKTIF'}
                </span>
              </button>
            )}

            {/* Database / Offline Queue Button */}
            <button
              type="button"
              onClick={() => {
                executeProtectedAction(() => {
                  onOpenDbInfoModal();
                  setIsMobileMenuOpen(false);
                }, 'Buka Kunci untuk Lihat Auto-Save Offline');
              }}
              className="w-full h-10 px-3 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors shadow-2xs"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {isOnline && pendingOfflineCount === 0 ? (
                  <Database className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <WifiOff className="w-4 h-4 text-amber-500 shrink-0 animate-pulse" />
                )}
                <span>Sinkron Cloud</span>
              </div>
              <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-lg border ${
                isOnline && pendingOfflineCount === 0
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-700'
                  : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-700'
              }`}>
                {isOnline && pendingOfflineCount === 0 ? 'TERHUBUNG' : (pendingOfflineCount > 0 ? `OFFLINE (${pendingOfflineCount})` : 'OFFLINE')}
              </span>
            </button>

            {/* Login / Dashboard Primary Button */}
            {currentUser ? (
              <button
                type="button"
                onClick={() => {
                  onOpenDashboard(currentUser.role);
                  setIsMobileMenuOpen(false);
                }}
                className="w-full h-11 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl text-xs font-semibold shadow-sm flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <ShieldCheck className="w-4 h-4 text-white" />
                <span>Kembali ke Dashboard ({currentUser.role === 'admin' ? 'Admin' : 'Guru Piket'})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onOpenLogin();
                  setIsMobileMenuOpen(false);
                }}
                className="w-full h-11 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl text-xs font-semibold shadow-sm flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <LogOut className="w-4 h-4 rotate-180 text-white" />
                <span>Login Petugas / Admin</span>
              </button>
            )}
          </div>
        </div>
      </BaseModal>
    </div>
  );
};
