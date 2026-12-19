import React from 'react';
import {
  GateLocation,
  SchoolSchedule,
  AttendanceRecord,
  Role,
  Student,
  Teacher,
  SystemUser,
  AuthUser,
  EarlyCheckoutTicket,
  KioskRemoteCommandState
} from '../../types';
import { resolveMobileKioskCapabilities } from './mobile/mobileKioskConfig';
import { ParentMobileKiosk } from './mobile/ParentMobileKiosk';
import { AdminMobileKiosk } from './mobile/AdminMobileKiosk';
import { PiketMobileKiosk } from './mobile/PiketMobileKiosk';
import { KesiswaanMobileKiosk } from './mobile/KesiswaanMobileKiosk';

export interface KioskMobileMonitorProps {
  currentSchedule: SchoolSchedule;
  timeStr: string;
  isLocked: boolean;
  isCheckoutSession: boolean;
  gateLocation: GateLocation;
  setGateLocation: (loc: GateLocation) => void;
  allTodayLogs: AttendanceRecord[];
  allStudents?: Student[];
  allTeachers: Teacher[];
  todayTickets?: EarlyCheckoutTicket[];
  remoteControlState?: KioskRemoteCommandState | null;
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
  sessionTheme?: { sessionBadgeText?: string };
}

/**
 * Role-Adaptive Mobile Kiosk Orchestrator (< 1024px)
 *
 * Memetakan tampilan secara aman sesuai role & capabilities:
 * - Tidak login / role 'kiosk' -> ParentMobileKiosk (Portal Orang Tua publik, zero PII leak)
 * - 'admin' -> AdminMobileKiosk (Remote PC Kiosk Monitor + 1-Tap Control + Preview Switcher)
 * - 'guru_piket' -> PiketMobileKiosk (Pemantauan KBM: Siswa + Guru, read-only)
 * - 'kesiswaan' -> KesiswaanMobileKiosk (Pemantauan Siswa Only, tanpa data guru, read-only)
 */
export const KioskMobileMonitor: React.FC<KioskMobileMonitorProps> = ({
  currentSchedule,
  timeStr,
  isLocked,
  isCheckoutSession,
  allTodayLogs,
  allStudents = [],
  allTeachers,
  todayTickets = [],
  remoteControlState = null,
  currentUser,
  onOpenDashboard,
  onOpenLogin,
  onPreviewLog,
  isOnline,
  pendingOfflineCount,
  onOpenDbInfoModal,
  sessionTheme
}) => {
  const capabilities = resolveMobileKioskCapabilities(currentUser);

  if (capabilities.mode === 'admin_remote' && currentUser) {
    return (
      <AdminMobileKiosk
        currentSchedule={currentSchedule}
        timeStr={timeStr}
        isLocked={isLocked}
        isCheckoutSession={isCheckoutSession}
        isOnline={isOnline}
        pendingOfflineCount={pendingOfflineCount}
        sessionTheme={sessionTheme}
        currentUser={currentUser}
        allTodayLogs={allTodayLogs}
        allStudents={allStudents}
        allTeachers={allTeachers}
        todayTickets={todayTickets}
        remoteControlState={remoteControlState}
        onOpenDashboard={onOpenDashboard}
        onOpenLogin={onOpenLogin}
        onPreviewLog={onPreviewLog}
        onOpenDbInfoModal={onOpenDbInfoModal}
      />
    );
  }

  if (capabilities.mode === 'piket_kbm' && currentUser) {
    return (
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
        onBackToDashboard={() => onOpenDashboard(currentUser.role)}
        onPreviewLog={onPreviewLog}
        roleBadgeLabel={capabilities.roleBadgeLabel}
        roleBadgeClass={capabilities.roleBadgeClass}
      />
    );
  }

  if (capabilities.mode === 'kesiswaan_student' && currentUser) {
    return (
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
        onBackToDashboard={() => onOpenDashboard(currentUser.role)}
        onPreviewLog={onPreviewLog}
        roleBadgeLabel={capabilities.roleBadgeLabel}
        roleBadgeClass={capabilities.roleBadgeClass}
      />
    );
  }

  return (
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
    />
  );
};
