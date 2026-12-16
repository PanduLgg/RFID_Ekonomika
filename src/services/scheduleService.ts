import { SchoolSchedule } from '../types';
import { AttendanceStorage } from '../lib/storage';

export const parseTimeToMinutes = (timeStr: string, fallbackMins: number = 0): number => {
  if (!timeStr) return fallbackMins;
  const parts = timeStr.split(':');
  if (parts.length < 2) return fallbackMins;
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (isNaN(h) || isNaN(m)) return fallbackMins;
  return h * 60 + m;
};

export const isTimeInNightRange = (currentMins: number, startMins: number, endMins: number): boolean => {
  if (startMins > endMins) {
    // Overnight window (e.g. 20:00 to 05:00)
    return currentMins >= startMins || currentMins < endMins;
  }
  // Standard daytime window
  return currentMins >= startMins && currentMins < endMins;
};

export type OperationalPhase = 'locked' | 'pre_entry' | 'masuk' | 'terlambat' | 'pulang';

export interface OperationalState {
  currentMins: number;
  currentTimeStr: string;
  entryStartMins: number;
  entryDeadlineMins: number;
  exitStartMins: number;
  nightLockStartMins: number;
  nightLockEndMins: number;
  nightLockEnabled: boolean;
  isManualOverrideActive: boolean;
  isManualScannerLocked: boolean;
  isNightWindow: boolean;
  isKioskClosed: boolean;
  lockReason: 'manual_scanner_lock' | 'night_lock' | null;
  isBeforeStudentEntryOpen: boolean;
  isStudentExitWindow: boolean;
  isStudentLateWindow: boolean;
  phase: OperationalPhase;
  kioskThemeKey: 'closed' | 'standby' | 'masuk' | 'terlambat' | 'pulang';
  statusTitle: string;
  statusSubtitle: string;
}

export function evaluateOperationalState(
  schedule: SchoolSchedule,
  options?: {
    now?: Date;
    localUnlockOverride?: boolean;
  }
): OperationalState {
  const now = options?.now || new Date();
  const hours = now.getHours();
  const mins = now.getMinutes();
  const currentMins = hours * 60 + mins;
  const currentTimeStr = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;

  const entryStartTime = schedule.entryStartTime || '06:00';
  const entryDeadlineTime = schedule.entryDeadlineTime || '07:15';
  const exitStartTime = schedule.exitStartTime || '14:00';
  const nightLockStart = schedule.nightLockStart || '20:00';
  const nightLockEnd = schedule.nightLockEnd || '05:00';

  const entryStartMins = parseTimeToMinutes(entryStartTime, 6 * 60);
  const entryDeadlineMins = parseTimeToMinutes(entryDeadlineTime, 7 * 60 + 15);
  const exitStartMins = parseTimeToMinutes(exitStartTime, 14 * 60);
  const nightLockStartMins = parseTimeToMinutes(nightLockStart, 20 * 60);
  const nightLockEndMins = parseTimeToMinutes(nightLockEnd, 5 * 60);
  const nightLockEnabled = schedule.nightLockEnabled !== false;

  const isManualOverrideActive = Boolean(schedule.manualGateOverride || options?.localUnlockOverride);
  const isManualScannerLocked = Boolean(schedule.manualScannerLock && !options?.localUnlockOverride);
  const isNightWindow = isTimeInNightRange(currentMins, nightLockStartMins, nightLockEndMins);

  const isKioskClosed = isManualScannerLocked || (nightLockEnabled && isNightWindow && !isManualOverrideActive);
  const lockReason: 'manual_scanner_lock' | 'night_lock' | null = isManualScannerLocked
    ? 'manual_scanner_lock'
    : (isKioskClosed ? 'night_lock' : null);

  const isBeforeStudentEntryOpen = !isKioskClosed && !isManualOverrideActive && currentMins < entryStartMins;
  const isStudentExitWindow = !isKioskClosed && currentMins >= exitStartMins;
  const isStudentLateWindow = !isKioskClosed && !isBeforeStudentEntryOpen && !isStudentExitWindow && currentMins > entryDeadlineMins;

  let phase: OperationalPhase = 'masuk';
  let kioskThemeKey: 'closed' | 'standby' | 'masuk' | 'terlambat' | 'pulang' = 'masuk';
  let statusTitle = 'SESI MASUK (TEPAT WAKTU)';
  let statusSubtitle = 'Presensi masuk siswa tepat waktu';

  if (isKioskClosed) {
    phase = 'locked';
    kioskThemeKey = 'closed';
    statusTitle = 'TERKUNCI';
    statusSubtitle = isManualScannerLocked
      ? 'Kiosk ditutup manual oleh petugas'
      : `Kunci malam aktif hingga ${nightLockEnd} WIB`;
  } else if (isBeforeStudentEntryOpen) {
    phase = 'pre_entry';
    kioskThemeKey = 'standby';
    statusTitle = 'PRA-MASUK (KHUSUS GURU)';
    statusSubtitle = `Siswa dibuka pukul ${entryStartTime} WIB`;
  } else if (isStudentExitWindow) {
    phase = 'pulang';
    kioskThemeKey = 'pulang';
    statusTitle = 'SESI PULANG';
    statusSubtitle = 'Presensi pulang siswa & guru aktif';
  } else if (isStudentLateWindow) {
    phase = 'terlambat';
    kioskThemeKey = 'terlambat';
    statusTitle = 'SESI MASUK • LEWAT BATAS';
    statusSubtitle = `Melewati batas ${entryDeadlineTime} WIB`;
  }

  return {
    currentMins,
    currentTimeStr,
    entryStartMins,
    entryDeadlineMins,
    exitStartMins,
    nightLockStartMins,
    nightLockEndMins,
    nightLockEnabled,
    isManualOverrideActive,
    isManualScannerLocked,
    isNightWindow,
    isKioskClosed,
    lockReason,
    isBeforeStudentEntryOpen,
    isStudentExitWindow,
    isStudentLateWindow,
    phase,
    kioskThemeKey,
    statusTitle,
    statusSubtitle
  };
}

export interface SessionStatus {
  isLocked: boolean;
  isKioskClosed: boolean;
  isCheckoutSession: boolean;
  sessionTheme: 'green' | 'blue' | 'closed';
  currentMins: number;
}

/**
 * Schedule Service
 * Manages school schedule, night lock evaluation, and session timing.
 */
export const scheduleService = {
  getSchedule(): SchoolSchedule {
    return AttendanceStorage.getSchedule();
  },

  saveSchedule(schedule: SchoolSchedule): void {
    AttendanceStorage.saveSchedule(schedule);
  },

  evaluateOperationalState,

  evaluateSession(
    schedule: SchoolSchedule,
    options: {
      now?: Date;
      manualLock?: boolean;
      manualUnlockOverride?: boolean;
    } = {}
  ): SessionStatus {
    const mergedSchedule: SchoolSchedule = {
      ...schedule,
      manualScannerLock: options.manualLock !== undefined ? options.manualLock : schedule.manualScannerLock,
      manualGateOverride: options.manualUnlockOverride !== undefined ? options.manualUnlockOverride : schedule.manualGateOverride
    };

    const opState = evaluateOperationalState(mergedSchedule, {
      now: options.now,
      localUnlockOverride: options.manualUnlockOverride
    });

    return {
      isLocked: opState.isKioskClosed,
      isKioskClosed: opState.isKioskClosed,
      isCheckoutSession: opState.isStudentExitWindow,
      sessionTheme: opState.isKioskClosed ? 'closed' : (opState.isStudentExitWindow ? 'blue' : 'green'),
      currentMins: opState.currentMins
    };
  }
};
