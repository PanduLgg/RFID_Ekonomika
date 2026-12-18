import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  formatLocalYYYYMMDD,
  formatToDDMMYYYY,
  formatToDayDate,
  formatToHHMMSS,
  formatToIndonesianDate,
  getLocalTodayDateString,
  parseDateInput,
} from './dateUtils';

describe('dateUtils (WIB local date handling)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('tidak mundur ke tanggal UTC kemarin pada jam 00:00 - 06:59 waktu lokal', () => {
    const earlyHours: Array<[number, number, number]> = [
      [0, 0, 0],
      [0, 15, 30],
      [3, 45, 0],
      [6, 59, 59],
    ];

    for (const [hour, minute, second] of earlyHours) {
      const localDate = new Date(2026, 11, 18, hour, minute, second); // 18 Des 2026 lokal
      expect(formatLocalYYYYMMDD(localDate)).toBe('2026-12-18');
      expect(formatToDDMMYYYY(localDate)).toBe('18-12-2026');
    }
  });

  it('getLocalTodayDateString mengembalikan tanggal lokal saat jam dini hari (00:30 & 06:59)', () => {
    vi.useFakeTimers();

    vi.setSystemTime(new Date(2026, 11, 18, 0, 30, 0));
    expect(getLocalTodayDateString()).toBe('2026-12-18');

    vi.setSystemTime(new Date(2026, 11, 18, 6, 59, 59));
    expect(getLocalTodayDateString()).toBe('2026-12-18');
  });

  it('parseDateInput menjaga tanggal YYYY-MM-DD dan DD-MM-YYYY tanpa pergeseran zona waktu', () => {
    const fromYmd = parseDateInput('2026-01-01');
    expect(formatLocalYYYYMMDD(fromYmd)).toBe('2026-01-01');
    expect(formatToDDMMYYYY(fromYmd)).toBe('01-01-2026');

    const fromDmy = parseDateInput('18-12-2026');
    expect(formatLocalYYYYMMDD(fromDmy)).toBe('2026-12-18');
    expect(formatToIndonesianDate(fromDmy)).toBe('18 Desember 2026');
    expect(formatToDayDate(fromDmy)).toBe('Jumat, 18 Desember 2026');
  });

  it('formatToHHMMSS memformat jam lokal dengan zero-padding 2 digit', () => {
    const morning = new Date(2026, 11, 18, 6, 5, 9);
    expect(formatToHHMMSS(morning)).toBe('06:05:09');
  });
});
