import { describe, expect, it, vi } from 'vitest';
import type { SchoolSchedule } from '../types';

vi.mock('../lib/storage', () => ({
  AttendanceStorage: {
    getSchedule: vi.fn(),
    saveSchedule: vi.fn(),
  },
}));

import {
  evaluateOperationalState,
  isTimeInNightRange,
  parseTimeToMinutes,
  scheduleService,
} from './scheduleService';

const baseSchedule: SchoolSchedule = {
  entryStartTime: '06:00',
  entryDeadlineTime: '07:15',
  entryEndTime: '08:30',
  exitStartTime: '14:00',
  exitEndTime: '17:00',
  cooldownSeconds: 60,
  activeDays: ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'],
  schoolName: 'SMK EKONOMIKA DEPOK',
  schoolAddress: 'Depok',
  announcementText: 'Selamat datang',
  nightLockEnabled: true,
  nightLockStart: '20:00',
  nightLockEnd: '05:00',
  manualGateOverride: false,
  manualScannerLock: false,
};

function makeLocalTime(hour: number, minute: number): Date {
  return new Date(2026, 11, 18, hour, minute, 0);
}

describe('scheduleService (fase operasional kiosk)', () => {
  it('parseTimeToMinutes dan isTimeInNightRange menghitung jendela waktu dengan benar', () => {
    expect(parseTimeToMinutes('07:15')).toBe(435);
    expect(parseTimeToMinutes('invalid', 360)).toBe(360);

    // Overnight 20:00 (1200) -> 05:00 (300)
    expect(isTimeInNightRange(20 * 60, 20 * 60, 5 * 60)).toBe(true);
    expect(isTimeInNightRange(23 * 60 + 30, 20 * 60, 5 * 60)).toBe(true);
    expect(isTimeInNightRange(0 * 60 + 30, 20 * 60, 5 * 60)).toBe(true);
    expect(isTimeInNightRange(4 * 60 + 59, 20 * 60, 5 * 60)).toBe(true);
    expect(isTimeInNightRange(5 * 60, 20 * 60, 5 * 60)).toBe(false);
    expect(isTimeInNightRange(12 * 60, 20 * 60, 5 * 60)).toBe(false);
  });

  it('menentukan fase pre_entry, masuk, terlambat, dan pulang sesuai jam jadwal', () => {
    const preEntry = evaluateOperationalState(baseSchedule, { now: makeLocalTime(5, 30) });
    expect(preEntry.phase).toBe('pre_entry');
    expect(preEntry.isBeforeStudentEntryOpen).toBe(true);
    expect(preEntry.isKioskClosed).toBe(false);

    const onTimeStart = evaluateOperationalState(baseSchedule, { now: makeLocalTime(6, 0) });
    expect(onTimeStart.phase).toBe('masuk');
    expect(onTimeStart.isStudentLateWindow).toBe(false);

    const onTimeBoundary = evaluateOperationalState(baseSchedule, { now: makeLocalTime(7, 15) });
    expect(onTimeBoundary.phase).toBe('masuk');
    expect(onTimeBoundary.isStudentLateWindow).toBe(false);

    const late = evaluateOperationalState(baseSchedule, { now: makeLocalTime(7, 16) });
    expect(late.phase).toBe('terlambat');
    expect(late.isStudentLateWindow).toBe(true);
    expect(late.isStudentExitWindow).toBe(false);

    const exit = evaluateOperationalState(baseSchedule, { now: makeLocalTime(14, 0) });
    expect(exit.phase).toBe('pulang');
    expect(exit.isStudentExitWindow).toBe(true);
    expect(exit.kioskThemeKey).toBe('pulang');
  });

  it('mengaktifkan mode kunci malam saat berada dalam rentang nightLockStart - nightLockEnd', () => {
    const lateNight = evaluateOperationalState(baseSchedule, { now: makeLocalTime(21, 0) });
    expect(lateNight.phase).toBe('locked');
    expect(lateNight.isKioskClosed).toBe(true);
    expect(lateNight.isNightWindow).toBe(true);
    expect(lateNight.lockReason).toBe('night_lock');

    const earlyMorning = evaluateOperationalState(baseSchedule, { now: makeLocalTime(2, 15) });
    expect(earlyMorning.phase).toBe('locked');
    expect(earlyMorning.isKioskClosed).toBe(true);
    expect(earlyMorning.lockReason).toBe('night_lock');

    const nightLockDisabled = evaluateOperationalState(
      { ...baseSchedule, nightLockEnabled: false },
      { now: makeLocalTime(21, 0) }
    );
    expect(nightLockDisabled.isKioskClosed).toBe(false);
    expect(nightLockDisabled.lockReason).toBeNull();
  });

  it('manualGateOverride membuka kunci malam dan melewati fase pra-masuk', () => {
    const overrideSchedule: SchoolSchedule = {
      ...baseSchedule,
      manualGateOverride: true,
    };

    const nightOverride = evaluateOperationalState(overrideSchedule, { now: makeLocalTime(22, 0) });
    expect(nightOverride.isManualOverrideActive).toBe(true);
    expect(nightOverride.isKioskClosed).toBe(false);
    expect(nightOverride.lockReason).toBeNull();
    expect(nightOverride.phase).toBe('pulang');

    const preEntryOverride = evaluateOperationalState(overrideSchedule, { now: makeLocalTime(5, 30) });
    expect(preEntryOverride.isBeforeStudentEntryOpen).toBe(false);
    expect(preEntryOverride.phase).toBe('masuk');
  });

  it('manualScannerLock mengunci kiosk secara paksa kecuali dibuka via localUnlockOverride', () => {
    const lockedSchedule: SchoolSchedule = {
      ...baseSchedule,
      manualScannerLock: true,
      manualGateOverride: true,
    };

    const lockedState = evaluateOperationalState(lockedSchedule, { now: makeLocalTime(6, 30) });
    expect(lockedState.phase).toBe('locked');
    expect(lockedState.isKioskClosed).toBe(true);
    expect(lockedState.lockReason).toBe('manual_scanner_lock');

    const localUnlocked = evaluateOperationalState(lockedSchedule, {
      now: makeLocalTime(6, 30),
      localUnlockOverride: true,
    });
    expect(localUnlocked.isKioskClosed).toBe(false);
    expect(localUnlocked.phase).toBe('masuk');
  });

  it('scheduleService.evaluateSession memetakan tema sesi green, blue, dan closed', () => {
    const entrySession = scheduleService.evaluateSession(baseSchedule, { now: makeLocalTime(6, 45) });
    expect(entrySession.isLocked).toBe(false);
    expect(entrySession.isCheckoutSession).toBe(false);
    expect(entrySession.sessionTheme).toBe('green');

    const exitSession = scheduleService.evaluateSession(baseSchedule, { now: makeLocalTime(14, 30) });
    expect(exitSession.isLocked).toBe(false);
    expect(exitSession.isCheckoutSession).toBe(true);
    expect(exitSession.sessionTheme).toBe('blue');

    const nightSession = scheduleService.evaluateSession(baseSchedule, { now: makeLocalTime(21, 30) });
    expect(nightSession.isLocked).toBe(true);
    expect(nightSession.sessionTheme).toBe('closed');
  });
});
