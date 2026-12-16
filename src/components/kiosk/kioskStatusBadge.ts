import { AttendanceRecord } from '../../types';

export interface KioskStatusBadgeResult {
  variant: 'hadir' | 'terlambat' | 'pulang' | 'netral';
  label: string;
}

/**
 * Helper tunggal penentuan Status Badge presensi di Kiosk (Desktop & Mobile)
 * Menyeragamkan label status agar tidak multi-tafsir antara monitor gerbang dan layar HP.
 */
export function getKioskAttendanceBadge(
  log: AttendanceRecord,
  isTeacher: boolean
): KioskStatusBadgeResult {
  if (log.type === 'MASUK') {
    if (isTeacher) {
      return { variant: 'hadir', label: 'MASUK' };
    }
    if (log.status === 'TERLAMBAT') {
      return { variant: 'terlambat', label: 'TERLAMBAT' };
    }
    if (log.status === 'TEPAT_WAKTU') {
      return { variant: 'hadir', label: 'TEPAT WAKTU' };
    }
    return { variant: 'hadir', label: 'MASUK' };
  }

  if (log.type === 'PULANG') {
    if (log.status === 'PULANG_CEPAT') {
      return { variant: 'terlambat', label: 'PULANG AWAL' };
    }
    return { variant: 'pulang', label: 'PULANG' };
  }

  return {
    variant: 'netral',
    label: (log.status || 'HADIR').toUpperCase()
  };
}
