import { describe, it, expect } from 'vitest';
import {
  formatLastSeenRelative,
  isKioskCommandAcknowledged,
  isKioskHeartbeatOnline,
  KIOSK_HEARTBEAT_INTERVAL_MS,
  KIOSK_ONLINE_THRESHOLD_MS,
  mergeRemoteControlIntoSchedule
} from './kioskRemoteService';
import { KioskRemoteCommandState, SchoolSchedule } from '../types';

const baseSchedule: SchoolSchedule = {
  entryStartTime: '06:00',
  entryDeadlineTime: '07:15',
  entryEndTime: '08:30',
  exitStartTime: '14:00',
  exitEndTime: '17:00',
  cooldownSeconds: 60,
  activeDays: ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'],
  schoolName: 'SMK Ekonomika',
  schoolAddress: 'Depok',
  announcementText: 'Selamat datang',
  manualScannerLock: false,
  manualGateOverride: false,
  isKioskLocked: false
};

describe('kioskRemoteService', () => {
  it('merges authoritative remote control state without overwriting schedule/appearance fields', () => {
    const remote: KioskRemoteCommandState = {
      id: 'active',
      commandId: 'cmd_123',
      mode: 'close',
      manualScannerLock: true,
      manualGateOverride: false,
      remoteNote: 'Hari Libur',
      updatedAt: '2026-12-19T08:30:00.000Z',
      updatedBy: 'Super Admin'
    };

    const merged = mergeRemoteControlIntoSchedule(baseSchedule, remote);
    expect(merged.manualScannerLock).toBe(true);
    expect(merged.manualGateOverride).toBe(false);
    expect(merged.kioskRemoteNote).toBe('Hari Libur');
    expect(merged.kioskRemoteUpdatedBy).toBe('Super Admin');
    expect(merged.schoolName).toBe('SMK Ekonomika');
    expect(merged.announcementText).toBe('Selamat datang');
    expect(merged.entryStartTime).toBe('06:00');
  });

  it('returns original schedule when remote control state is null', () => {
    expect(mergeRemoteControlIntoSchedule(baseSchedule, null)).toEqual(baseSchedule);
  });

  it('keeps heartbeat interval quota-friendly with online threshold > 2x interval', () => {
    expect(KIOSK_HEARTBEAT_INTERVAL_MS).toBe(120_000);
    expect(KIOSK_ONLINE_THRESHOLD_MS).toBeGreaterThan(KIOSK_HEARTBEAT_INTERVAL_MS * 2);
  });

  it('evaluates kiosk heartbeat online status against threshold', () => {
    const now = 1_700_000_000_000;
    expect(isKioskHeartbeatOnline({ isOnline: true, lastSeenAt: now - 10_000 }, now)).toBe(true);
    expect(isKioskHeartbeatOnline({ isOnline: true, lastSeenAt: now - KIOSK_ONLINE_THRESHOLD_MS }, now)).toBe(true);
    expect(isKioskHeartbeatOnline({ isOnline: true, lastSeenAt: now - KIOSK_ONLINE_THRESHOLD_MS - 1 }, now)).toBe(false);
    expect(isKioskHeartbeatOnline({ isOnline: false, lastSeenAt: now - 1_000 }, now)).toBe(false);
  });

  it('verifies remote command ACK matching', () => {
    expect(isKioskCommandAcknowledged({ lastAppliedCommandId: '' }, null)).toBe(true);
    expect(
      isKioskCommandAcknowledged({ lastAppliedCommandId: 'cmd_123' }, { commandId: 'cmd_123' })
    ).toBe(true);
    expect(
      isKioskCommandAcknowledged({ lastAppliedCommandId: 'cmd_old' }, { commandId: 'cmd_123' })
    ).toBe(false);
  });

  it('formats relative lastSeen labels in Indonesian', () => {
    const now = 1_700_000_000_000;
    expect(formatLastSeenRelative(now - 3_000, now)).toBe('Baru saja');
    expect(formatLastSeenRelative(now - 25_000, now)).toBe('25 dtk lalu');
    expect(formatLastSeenRelative(now - 180_000, now)).toBe('3 mnt lalu');
    expect(formatLastSeenRelative(now - 7_200_000, now)).toBe('2 jam lalu');
  });
});
