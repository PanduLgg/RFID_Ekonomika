import { describe, it, expect, beforeEach } from 'vitest';
import {
  buildParentLookupHash,
  buildParentStatusDoc,
  checkParentLookupRateLimit,
  maskNisn,
  normalizeBirthDate,
  recordParentLookupFailure,
  resetParentLookupRateLimit
} from './parentStatusService';
import { AttendanceRecord, Student } from '../types';

const sampleStudent: Student = {
  id: 'std_1',
  name: 'Aisyah Asyifa Ramadhani',
  nis: '26270115',
  nisn: '0068492011',
  birthDate: '2009-05-14',
  class: 'XI AKL 1',
  rfidUid: '0008451293'
};

describe('parentStatusService (Phase 3 — Option 2)', () => {
  beforeEach(() => {
    resetParentLookupRateLimit();
  });

  it('normalizes birthDate from ISO, DD/MM/YYYY, DD-MM-YYYY, and Excel serial numbers', () => {
    expect(normalizeBirthDate('2009-05-14')).toBe('2009-05-14');
    expect(normalizeBirthDate('14/05/2009')).toBe('2009-05-14');
    expect(normalizeBirthDate('14-05-2009')).toBe('2009-05-14');
    expect(normalizeBirthDate(39947)).toBe('2009-05-14'); // Excel serial for 2009-05-14
    expect(normalizeBirthDate('31/02/2009')).toBe('');
    expect(normalizeBirthDate('-')).toBe('');
  });

  it('produces identical 64-char SHA-256 lookup hash across equivalent input formats and diverges on mismatch', async () => {
    const h1 = await buildParentLookupHash('0068492011', '2009-05-14');
    const h2 = await buildParentLookupHash(' 0068-492011 ', '14/05/2009');
    const hWrong = await buildParentLookupHash('0068492011', '2009-05-15');

    expect(h1).toMatch(/^[a-f0-9]{64}$/);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(hWrong);
  });

  it('masks NISN leaving only last 4 digits visible', () => {
    expect(maskNisn('0068492011')).toBe('••••••2011');
    expect(maskNisn('1234')).toBe('1234');
  });

  it('builds ParentAttendanceStatusDoc with today entry/exit, early checkout info, and 7-day history', async () => {
    const hash = await buildParentLookupHash(sampleStudent.nisn, sampleStudent.birthDate!);
    const records: AttendanceRecord[] = [
      {
        id: 'att_1',
        studentId: 'std_1',
        studentName: sampleStudent.name,
        studentClass: sampleStudent.class,
        rfidUid: sampleStudent.rfidUid,
        timestamp: '2026-12-19T00:25:00.000Z',
        dateFormatted: '2026-12-19',
        timeFormatted: '07:25:00',
        type: 'MASUK',
        status: 'TERLAMBAT',
        lateMinutes: 10,
        gateLocation: 'pintu_depan',
        gateName: 'Gerbang Depan'
      },
      {
        id: 'att_2',
        studentId: 'std_1',
        studentName: sampleStudent.name,
        studentClass: sampleStudent.class,
        rfidUid: sampleStudent.rfidUid,
        timestamp: '2026-12-19T04:15:00.000Z',
        dateFormatted: '2026-12-19',
        timeFormatted: '11:15:00',
        type: 'PULANG',
        status: 'PULANG_CEPAT',
        gateLocation: 'pintu_depan',
        gateName: 'Gerbang Depan',
        earlyCheckoutReason: 'Sakit',
        approvedBy: 'Ibu Sari'
      },
      {
        id: 'att_3',
        studentId: 'std_1',
        studentName: sampleStudent.name,
        studentClass: sampleStudent.class,
        rfidUid: sampleStudent.rfidUid,
        timestamp: '2026-12-18T00:00:00.000Z',
        dateFormatted: '2026-12-18',
        timeFormatted: '06:50:00',
        type: 'MASUK',
        status: 'TEPAT_WAKTU',
        gateLocation: 'pintu_depan',
        gateName: 'Gerbang Depan'
      }
    ];

    const doc = buildParentStatusDoc(sampleStudent, hash, records, '2026-12-19');
    expect(doc.lookupHash).toBe(hash);
    expect(doc.entryTime).toBe('07:25:00');
    expect(doc.entryStatus).toBe('TERLAMBAT');
    expect(doc.entryLateMinutes).toBe(10);
    expect(doc.exitTime).toBe('11:15:00');
    expect(doc.isEarlyCheckout).toBe(true);
    expect(doc.earlyCheckoutReason).toBe('Sakit');
    expect(doc.earlyCheckoutApprovedBy).toBe('Ibu Sari');
    expect(doc.recentHistory.length).toBe(2);
    expect(doc.recentHistory[0].date).toBe('2026-12-19');
  });

  it('enforces client-side rate limiting after 3 failed lookup attempts', () => {
    const now = 1_700_000_000_000;
    expect(checkParentLookupRateLimit(now).isBlocked).toBe(false);
    expect(recordParentLookupFailure(now).isBlocked).toBe(false);
    expect(recordParentLookupFailure(now + 500).isBlocked).toBe(false);
    const third = recordParentLookupFailure(now + 1000);
    expect(third.isBlocked).toBe(true);
    expect(third.remainingSeconds).toBe(10);
    expect(checkParentLookupRateLimit(now + 5000).isBlocked).toBe(true);
    expect(checkParentLookupRateLimit(now + 12_000).isBlocked).toBe(false);
  });
});
