import { GateLocation, AttendanceAttemptResult, AttendanceRecord, AttendanceStats } from '../types';
import { AttendanceStorage } from '../lib/storage';

/**
 * Attendance Service
 * Encapsulates attendance operations, RFID processing, and record retrieval.
 */
export const attendanceService = {
  /**
   * Process an RFID tap event at a given gate.
   * Enforces 1 Masuk + 1 Pulang per day, anti double-tap cooldown,
   * student vs teacher rules, and tolerance calculations.
   */
  processRfidTap(
    rfidUid: string,
    gateLocation: GateLocation,
    options?: { localUnlockOverride?: boolean; now?: Date }
  ): AttendanceAttemptResult {
    return AttendanceStorage.processRfidTap(rfidUid, gateLocation, options);
  },

  /**
   * Get all attendance records for a specific date or today.
   */
  getAttendanceRecords(date?: string): AttendanceRecord[] {
    const all = AttendanceStorage.getAttendanceRecords();
    if (!date) return all;
    return all.filter(r => r.dateFormatted === date);
  },

  /**
   * Get today's attendance records.
   */
  getTodayRecords(): AttendanceRecord[] {
    const todayStr = AttendanceStorage.getTodayDate();
    return AttendanceStorage.getAttendanceRecords().filter(r => r.dateFormatted === todayStr);
  },

  /**
   * Get today's live stats (total present, late, on time, teachers).
   */
  getStats(): AttendanceStats {
    return AttendanceStorage.getStatsToday();
  },

  /**
   * Get students from storage/cache.
   */
  getStudents() {
    return AttendanceStorage.getStudents();
  },

  /**
   * Get teachers from storage/cache.
   */
  getTeachers() {
    return AttendanceStorage.getTeachers();
  },

  /**
   * Process Early Checkout for a student (Pre-Approval ticket or Dual-Tap teacher authorization)
   */
  processEarlyCheckout(params: Parameters<typeof AttendanceStorage.recordEarlyCheckout>[0]) {
    return AttendanceStorage.recordEarlyCheckout(params);
  },

  recordEarlyCheckout(params: Parameters<typeof AttendanceStorage.recordEarlyCheckout>[0]) {
    return AttendanceStorage.recordEarlyCheckout(params);
  }
};
