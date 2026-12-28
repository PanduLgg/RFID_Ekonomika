import React, { useMemo, useState } from 'react';
import {
  AttendanceRecord,
  AuthUser,
  KioskRemoteCommandState,
  Role,
  SchoolSchedule,
  Student,
  SystemUser,
  Teacher
} from '../../../types';
import { isTeacherAttendance } from '../../../lib/storage';
import { MobileKioskShell } from './MobileKioskShell';
import { RemoteTerminalCard } from './modules/RemoteTerminalCard';
import { renderStudentStatusBadge } from './modules/StudentQuickMonitor';
import { MapPin, Radio, ShieldCheck } from 'lucide-react';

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
  remoteControlState: KioskRemoteCommandState | null;
  onOpenDashboard: (role: Role) => void;
  onPreviewLog?: (log: AttendanceRecord) => void;
  onOpenDbInfoModal?: () => void;
}

/**
 * Mobile Kiosk untuk Role Admin:
 * - Monitor real-time PC Kiosk (heartbeat, ACK, 1-Tap Remote Control, Live Mirror Feed)
 * - Ringkasan Gerbang & status sinkronisasi cloud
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
  remoteControlState,
  onOpenDashboard,
  onPreviewLog,
  onOpenDbInfoModal
}) => {
  const [adminTab, setAdminTab] = useState<AdminTab>('live');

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
    <MobileKioskShell
      roleBadgeLabel="ADMIN • REMOTE"
      roleBadgeClass="bg-blue-50 text-blue-700 border-blue-200"
      timeStr={timeStr}
      isLocked={isLocked}
      isCheckoutSession={isCheckoutSession}
      isOnline={isOnline}
      sessionTheme={sessionTheme}
      onBackToDashboard={() => onOpenDashboard(currentUser.role)}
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
  );
};
