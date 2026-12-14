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

  evaluateSession(
    schedule: SchoolSchedule,
    options: {
      now?: Date;
      manualLock?: boolean;
      manualUnlockOverride?: boolean;
    } = {}
  ): SessionStatus {
    const now = options.now || new Date();
    const currentMins = now.getHours() * 60 + now.getMinutes();

    const nightLockStartMins = parseTimeToMinutes(schedule.nightLockStart || '20:00', 20 * 60);
    const nightLockEndMins = parseTimeToMinutes(schedule.nightLockEnd || '05:00', 5 * 60);
    const nightLockEnabled = schedule.nightLockEnabled !== false;

    const isNightTime = isTimeInNightRange(currentMins, nightLockStartMins, nightLockEndMins);
    const isLocked = Boolean(options.manualLock || (nightLockEnabled && isNightTime && !options.manualUnlockOverride));
    const isKioskClosed = isLocked;

    // Sesi Aktif Sepanjang Hari (Hanya 2 Sesi Kontinu saat !isLocked):
    // 1. Sesi Masuk (Hijau): Sejak buka pagi (nightLockEnd) hingga sebelum Jam Mulai Pulang (< exitStartTime)
    // 2. Sesi Pulang (Biru): Sejak Jam Mulai Pulang (>= exitStartTime) hingga jam kunci malam (nightLockStart)
    const exitStartMins = parseTimeToMinutes(schedule.exitStartTime || '14:00', 14 * 60);
    const isCheckoutSession = !isLocked && currentMins >= exitStartMins;

    const sessionTheme: 'green' | 'blue' | 'closed' = isLocked
      ? 'closed'
      : isCheckoutSession
      ? 'blue'
      : 'green';

    return {
      isLocked,
      isKioskClosed,
      isCheckoutSession,
      sessionTheme,
      currentMins
    };
  }
};
