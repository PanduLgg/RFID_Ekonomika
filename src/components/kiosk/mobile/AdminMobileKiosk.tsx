import React, { useMemo, useState } from 'react';
import {
  AttendanceRecord,
  AuthUser,
  EarlyCheckoutTicket,
  KioskRemoteCommandState,
  Role,
  SchoolSchedule,
  Student,
  SystemUser,
  Teacher
} from '../../../types';
import { isTeacherAttendance } from '../../../lib/storage';
import { AdminPreviewMode } from './mobileKioskConfig';
import { MobileKioskShell } from './MobileKioskShell';
import { RemoteTerminalCard } from './modules/RemoteTerminalCard';
import { renderStudentStatusBadge } from './modules/StudentQuickMonitor';
import { ParentMobileKiosk } from './ParentMobileKiosk';
import { PiketMobileKiosk } from './PiketMobileKiosk';
import { KesiswaanMobileKiosk } from './KesiswaanMobileKiosk';
import { ChevronDown, Eye, MapPin, Radio, ShieldCheck, X } from 'lucide-react';

type AdminTab = 'live' | 'summary';

export interface AdminMobileKioskProps {
  currentSchedule: SchoolSchedule;
  timeStr: string;
  isLocked: boolean;
  isCheckoutSession: boolean;
  isOnline: boolean;
  pendingOfflineCount: number;
  sessionTheme?: { sessionBadgeText?: string };
  currentUser: AuthUser | SystemUser;
  allTodayLogs: AttendanceRecord[];
  allStudents: Student[];
  allTeachers: Teacher[];
  todayTickets: EarlyCheckoutTicket[];
  remoteControlState: KioskRemoteCommandState | null;
  onOpenDashboard: (role: Role) => void;
  onOpenLogin: () => void;
  onPreviewLog?: (log: AttendanceRecord) => void;
  onOpenDbInfoModal?: () => void;
}

const PREVIEW_OPTIONS: {
  id: AdminPreviewMode | null;
  label: string;
  shortLabel: string;
  desc: string;
  dotCls: string;
}[] = [
  {
    id: null,
    label: 'Admin Remote Kiosk',
    shortLabel: 'Admin',
    desc: 'Monitor PC Kiosk & kontrol 1-Tap',
    dotCls: 'bg-blue-500'
  },
  {
    id: 'parent',
    label: 'Orang Tua (Publik)',
    shortLabel: 'Orang Tua',
    desc: 'Cek NISN & jadwal harian',
    dotCls: 'bg-emerald-500'
  },
  {
    id: 'piket_kbm',
    label: 'Guru Piket (KBM)',
    shortLabel: 'Guru Piket',
    desc: 'Siswa + Guru masuk & absen',
    dotCls: 'bg-teal-500'
  },
  {
    id: 'kesiswaan_student',
    label: 'Kesiswaan',
    shortLabel: 'Kesiswaan',
    desc: 'Siswa only + telat & izin',
    dotCls: 'bg-violet-500'
  }
];

/**
 * Mobile Kiosk untuk Role Admin:
 * - Monitor real-time PC Kiosk (heartbeat, ACK, 1-Tap Remote Control, Live Mirror Feed)
 * - Toggle Preview Switcher minimalis (`Mode v`) untuk mengintip tampilan role lain (murni state UI lokal, zero side-effect ke DB)
 * - Efek Ambient Screen-Edge Glow + floating glass pill saat sedang berada dalam Preview Mode
 */
export const AdminMobileKiosk: React.FC<AdminMobileKioskProps> = ({
  currentSchedule,
  timeStr,
  isLocked,
  isCheckoutSession,
  isOnline,
  pendingOfflineCount,
  sessionTheme,
  currentUser,
  allTodayLogs,
  allStudents,
  allTeachers,
  todayTickets,
  remoteControlState,
  onOpenDashboard,
  onOpenLogin,
  onPreviewLog,
  onOpenDbInfoModal
}) => {
  const [adminTab, setAdminTab] = useState<AdminTab>('live');
  const [previewMode, setPreviewMode] = useState<AdminPreviewMode | null>(null);
  const [isPreviewMenuOpen, setIsPreviewMenuOpen] = useState<boolean>(false);

  const summary = useMemo(() => {
    let frontGate = 0;
    let backGate = 0;
    const presentStudentIds = new Set<string>();
    const presentTeacherIds = new Set<string>();

    for (const log of allTodayLogs) {
      if (log.gateLocation === 'pintu_belakang') backGate += 1;
      else frontGate += 1;

      if (isTeacherAttendance(log, allTeachers)) {
        presentTeacherIds.add(log.teacherId || log.rfidUid || log.id);
      } else {
        presentStudentIds.add(log.studentId || log.rfidUid || log.id);
      }
    }

    const totalStudents = allStudents.length;
    const totalTeachers = allTeachers.length;
    const studentPct =
      totalStudents > 0 ? Math.round((presentStudentIds.size / totalStudents) * 100) : 0;

    return {
      frontGate,
      backGate,
      presentStudentsCount: presentStudentIds.size,
      totalStudents,
      studentPct,
      presentTeachersCount: presentTeacherIds.size,
      totalTeachers
    };
  }, [allTodayLogs, allStudents, allTeachers]);

  const handleSelectPreview = (mode: AdminPreviewMode | null) => {
    setPreviewMode(mode);
    setIsPreviewMenuOpen(false);
  };

  const renderPreviewPopover = (fromBottom: boolean) => (
    <>
      <div
        onClick={() => setIsPreviewMenuOpen(false)}
        className="fixed inset-0 z-40 bg-slate-950/25 backdrop-blur-[1px]"
      />
      <div
        className={`fixed z-50 w-64 rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200 shadow-2xl p-1.5 space-y-0.5 ${
          fromBottom
            ? 'bottom-16 left-1/2 -translate-x-1/2'
            : 'top-14 right-3.5'
        }`}
      >
        <div className="px-2.5 py-1.5 flex items-center justify-between border-b border-slate-100">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Tampilan Kiosk
          </span>
          <span className="text-[10px] text-indigo-600 font-semibold">Aman • Read-Only</span>
        </div>
        {PREVIEW_OPTIONS.map((opt) => {
          const active = previewMode === opt.id;
          return (
            <button
              key={opt.id ?? 'admin_default'}
              type="button"
              onClick={() => handleSelectPreview(opt.id)}
              className={`w-full text-left px-2.5 py-2 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer ${
                active
                  ? 'bg-indigo-50 border border-indigo-200/80'
                  : 'hover:bg-slate-50 border border-transparent'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${opt.dotCls} shrink-0`} />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-slate-900 leading-tight">{opt.label}</div>
                <div className="text-[10px] text-slate-500 leading-tight mt-0.5">{opt.desc}</div>
              </div>
              {active && (
                <span className="text-[10px] font-bold text-indigo-600 shrink-0">Aktif</span>
              )}
            </button>
          );
        })}
      </div>
    </>
  );

  // =========================================================================
  // PREVIEW MODE RENDERER (Dengan Ambient Screen-Edge Glow + Floating Pill)
  // =========================================================================
  if (previewMode !== null) {
    const activeOpt = PREVIEW_OPTIONS.find((o) => o.id === previewMode);
    const handleBackFromPreview = () => {
      setPreviewMode(null);
      setIsPreviewMenuOpen(false);
    };

    return (
      <div className="flex lg:hidden flex-col flex-1 min-h-0 h-full relative overflow-hidden">
        {previewMode === 'parent' && (
          <ParentMobileKiosk
            currentSchedule={currentSchedule}
            timeStr={timeStr}
            isLocked={isLocked}
            isCheckoutSession={isCheckoutSession}
            currentUser={currentUser}
            onOpenDashboard={onOpenDashboard}
            onOpenLogin={onOpenLogin}
            isOnline={isOnline}
            sessionTheme={sessionTheme}
            isAdminPreview={true}
          />
        )}

        {previewMode === 'piket_kbm' && (
          <PiketMobileKiosk
            timeStr={timeStr}
            isLocked={isLocked}
            isCheckoutSession={isCheckoutSession}
            isOnline={isOnline}
            sessionTheme={sessionTheme}
            allTodayLogs={allTodayLogs}
            allStudents={allStudents}
            allTeachers={allTeachers}
            todayTickets={todayTickets}
            onBackToDashboard={handleBackFromPreview}
            onPreviewLog={onPreviewLog}
            isAdminPreview={true}
          />
        )}

        {previewMode === 'kesiswaan_student' && (
          <KesiswaanMobileKiosk
            timeStr={timeStr}
            isLocked={isLocked}
            isCheckoutSession={isCheckoutSession}
            isOnline={isOnline}
            sessionTheme={sessionTheme}
            allTodayLogs={allTodayLogs}
            allStudents={allStudents}
            allTeachers={allTeachers}
            todayTickets={todayTickets}
            onBackToDashboard={handleBackFromPreview}
            onPreviewLog={onPreviewLog}
            isAdminPreview={true}
          />
        )}

        {/* Ambient Screen-Edge Glow (pointer-events-none: tetap bebas scroll & sentuh) */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40 animate-preview-edge-glow"
        />

        {/* Floating Glass Pill Minimalis di bagian bawah */}
        <div className="fixed bottom-3.5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 rounded-full bg-slate-900/92 backdrop-blur-md text-white shadow-2xl border border-indigo-400/60 max-w-[94vw]">
          <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse shrink-0" />
          <span className="text-[11px] font-medium whitespace-nowrap truncate">
            Preview: <strong className="font-bold">{activeOpt?.shortLabel || previewMode}</strong>
          </span>
          <button
            type="button"
            onClick={() => setIsPreviewMenuOpen((v) => !v)}
            className="px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[10px] font-semibold cursor-pointer whitespace-nowrap transition-colors"
          >
            Ganti
          </button>
          <button
            type="button"
            onClick={handleBackFromPreview}
            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-indigo-500 hover:bg-indigo-400 text-[10px] font-bold cursor-pointer whitespace-nowrap transition-colors"
            title="Keluar dari Mode Preview"
          >
            <X className="w-3 h-3" />
            <span>Keluar</span>
          </button>
        </div>

        {isPreviewMenuOpen && renderPreviewPopover(true)}
      </div>
    );
  }

  // =========================================================================
  // MAIN ADMIN REMOTE KIOSK VIEW
  // =========================================================================
  const headerRightToggle = (
    <button
      type="button"
      onClick={() => setIsPreviewMenuOpen((v) => !v)}
      title="Ganti Mode Preview Tampilan Kiosk"
      className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-full text-[11px] font-bold border transition-all cursor-pointer shrink-0 ${
        isPreviewMenuOpen
          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
          : 'bg-slate-50 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border-slate-200 hover:border-indigo-300'
      }`}
    >
      <Eye className="w-3 h-3 shrink-0" />
      <span>Mode</span>
      <ChevronDown className="w-3 h-3 opacity-75 shrink-0" />
    </button>
  );

  const bottomNav = (
    <nav className="bg-white border-t border-slate-200 grid grid-cols-2 p-1.5 gap-1.5 shrink-0 z-20">
      <button
        type="button"
        onClick={() => setAdminTab('live')}
        className={`py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
          adminTab === 'live'
            ? 'bg-blue-600 text-white shadow-xs'
            : 'text-slate-600 hover:bg-slate-100'
        }`}
      >
        Live Monitor &amp; Remote
      </button>
      <button
        type="button"
        onClick={() => setAdminTab('summary')}
        className={`py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
          adminTab === 'summary'
            ? 'bg-blue-600 text-white shadow-xs'
            : 'text-slate-600 hover:bg-slate-100'
        }`}
      >
        Ringkasan Gerbang
      </button>
    </nav>
  );

  return (
    <>
      <MobileKioskShell
        roleBadgeLabel="ADMIN • REMOTE"
        roleBadgeClass="bg-blue-50 text-blue-700 border-blue-200"
        timeStr={timeStr}
        isLocked={isLocked}
        isCheckoutSession={isCheckoutSession}
        isOnline={isOnline}
        sessionTheme={sessionTheme}
        onBackToDashboard={() => onOpenDashboard(currentUser.role)}
        headerRight={headerRightToggle}
        footer={bottomNav}
      >
        <div className="px-3.5 py-3.5 max-w-md mx-auto w-full space-y-4 pb-6">
          {adminTab === 'live' ? (
            <>
              {/* Terminal Heartbeats + 1-Tap Remote Control */}
              <RemoteTerminalCard
                currentSchedule={currentSchedule}
                remoteControlState={remoteControlState}
                updatedByName={currentUser.name || currentUser.username || 'Admin'}
              />

              {/* Live Mirror Feed PC Kiosk */}
              <section className="space-y-2">
                <div className="flex items-center justify-between text-xs px-0.5">
                  <span className="font-bold text-slate-700 flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Live Mirror Feed PC Kiosk</span>
                  </span>
                  <span className="text-[11px] text-slate-400 font-medium">
                    {allTodayLogs.length} tap hari ini
                  </span>
                </div>

                {allTodayLogs.length === 0 ? (
                  <div className="p-6 text-center rounded-2xl bg-white border border-slate-200/80 text-xs text-slate-500">
                    Belum ada aktivitas tap kartu RFID di gerbang hari ini.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {allTodayLogs.slice(0, 20).map((log) => {
                      const isTeacher = isTeacherAttendance(log, allTeachers);
                      const displayName = isTeacher
                        ? log.teacherName || log.studentName || 'Guru / PTK'
                        : log.studentName || 'Siswa';
                      const subInfo = isTeacher
                        ? log.teacherPosition || 'Guru & PTK'
                        : log.studentClass || '-';
                      return (
                        <div
                          key={log.id}
                          onClick={() => onPreviewLog && onPreviewLog(log)}
                          className="p-3 rounded-xl bg-white border border-slate-200/90 hover:border-blue-300 shadow-2xs flex items-center justify-between gap-2.5 cursor-pointer transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                  isTeacher
                                    ? 'bg-purple-100 text-purple-700'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {isTeacher ? 'GURU' : 'SISWA'}
                              </span>
                              <span className="text-xs font-bold text-slate-900 truncate">
                                {displayName}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1 truncate">
                              <span className="truncate">{subInfo}</span>
                              <span>•</span>
                              <span className="inline-flex items-center gap-0.5 shrink-0">
                                <MapPin className="w-3 h-3 text-slate-400" />
                                {log.gateName || 'Gerbang'}
                              </span>
                            </div>
                          </div>
                          <div className="text-right shrink-0 space-y-1">
                            <div className="text-xs font-mono font-bold text-slate-800 tabular-nums">
                              {log.timeFormatted || '-'}
                            </div>
                            <div>{renderStudentStatusBadge(log)}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
                  <div className="text-xs text-slate-500 font-medium">Tap Pintu Depan</div>
                  <div className="text-2xl font-mono font-black text-slate-900 tabular-nums mt-1">
                    {summary.frontGate}
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
                  <div className="text-xs text-slate-500 font-medium">Tap Pintu Belakang</div>
                  <div className="text-2xl font-mono font-black text-slate-900 tabular-nums mt-1">
                    {summary.backGate}
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
                  <div className="text-xs text-slate-500 font-medium">Siswa Hadir</div>
                  <div className="text-2xl font-mono font-black text-emerald-700 tabular-nums mt-1">
                    {summary.studentPct}%
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {summary.presentStudentsCount} / {summary.totalStudents} siswa
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
                  <div className="text-xs text-slate-500 font-medium">Guru Hadir</div>
                  <div className="text-2xl font-mono font-black text-blue-700 tabular-nums mt-1">
                    {summary.presentTeachersCount} / {summary.totalTeachers}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {Math.max(0, summary.totalTeachers - summary.presentTeachersCount)} belum tap
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenDbInfoModal}
                className={`w-full p-3.5 rounded-2xl border text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                  isOnline && pendingOfflineCount === 0
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100/70'
                    : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100/70'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span className="font-semibold">
                    {isOnline && pendingOfflineCount === 0
                      ? 'Sinkronisasi Cloud Sehat (0 antrean offline)'
                      : `${pendingOfflineCount} data antrean offline menunggu sinkronisasi`}
                  </span>
                </div>
                <span className="text-[11px] font-bold underline shrink-0">Detail</span>
              </button>
            </div>
          )}
        </div>
      </MobileKioskShell>

      {isPreviewMenuOpen && renderPreviewPopover(false)}
    </>
  );
};
