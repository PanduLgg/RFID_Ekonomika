import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  formatNameForSpeech,
  getStudentSpeechLabel,
  getTeacherSpeechSalutation,
  getTimeGreetingWib,
  formatTimeForSpeech,
  normalizeTextForSpeech,
  soundEngine
} from './audio';

describe('audio TTS normalization & hybrid speech helpers', () => {
  it('maps student gender L/P to siswa/siswi fallback labels', () => {
    expect(getStudentSpeechLabel('L')).toBe('siswa');
    expect(getStudentSpeechLabel('P')).toBe('siswi');
    expect(getStudentSpeechLabel('p')).toBe('siswi');
    expect(getStudentSpeechLabel(undefined)).toBe('siswa');
    expect(getStudentSpeechLabel('')).toBe('siswa');
  });

  it('maps teacher gender L/P to Bapak/Ibu salutations', () => {
    expect(getTeacherSpeechSalutation('L')).toBe('Bapak');
    expect(getTeacherSpeechSalutation('P')).toBe('Ibu');
    expect(getTeacherSpeechSalutation('l')).toBe('Bapak');
    expect(getTeacherSpeechSalutation(undefined)).toBe('');
  });

  it('cleans ALL-CAPS student names and strips teacher academic titles for natural speech', () => {
    expect(formatNameForSpeech('AHMAD RIZKY PRATAMA', { gender: 'L' })).toBe('Ahmad Rizky');
    expect(formatNameForSpeech('SITI NURHALIZA', { gender: 'P' })).toBe('Siti Nurhaliza');
    expect(formatNameForSpeech('', { gender: 'P' })).toBe('siswi');

    expect(
      formatNameForSpeech('Drs. H. Bambang Sujarwo, M.Pd.', { isTeacher: true, gender: 'L' })
    ).toBe('Bapak Bambang Sujarwo');
    expect(
      formatNameForSpeech('DRA. HJ. SITI AMINAH, S.PD., M.PD.', { isTeacher: true, gender: 'P' })
    ).toBe('Ibu Siti Aminah');
    expect(
      formatNameForSpeech('Budi Santoso S.Kom.', { isTeacher: true, gender: 'L' })
    ).toBe('Bapak Budi Santoso');
    expect(formatNameForSpeech('', { isTeacher: true, gender: 'P' })).toBe('Ibu');
  });

  it('computes dynamic WIB greeting for morning, afternoon, and late afternoon', () => {
    // 07:00 WIB = 00:00 UTC
    expect(getTimeGreetingWib(new Date('2026-12-28T00:00:00Z'))).toBe('Selamat pagi');
    // 13:00 WIB = 06:00 UTC
    expect(getTimeGreetingWib(new Date('2026-12-28T06:00:00Z'))).toBe('Selamat siang');
    // 15:30 WIB = 08:30 UTC
    expect(getTimeGreetingWib(new Date('2026-12-28T08:30:00Z'))).toBe('Selamat sore');
  });

  it('formats HH:MM times into natural Indonesian speech', () => {
    expect(formatTimeForSpeech('06:00')).toBe('6 pagi');
    expect(formatTimeForSpeech('06:30')).toBe('6 lewat 30 menit pagi');
    expect(formatTimeForSpeech('14:00')).toBe('2 siang');
    expect(formatTimeForSpeech('15:45')).toBe('3 lewat 45 menit sore');
    expect(formatTimeForSpeech('19:00')).toBe('7 malam');
  });

  it('normalizes hard-to-pronounce acronyms, terms, times, and ALL-CAPS words', () => {
    expect(normalizeTextForSpeech('Presensi Ditolak. Kartu RFID belum terdaftar di sistem.')).toBe(
      'Presensi Ditolak. Kartu presensi belum terdaftar di sistem.'
    );
    expect(normalizeTextForSpeech('Presensi Ditolak. Mesin Kiosk sedang ditutup.')).toBe(
      'Presensi Ditolak. Mesin presensi sedang ditutup.'
    );
    expect(normalizeTextForSpeech('Mohon tunggu sebelum tap ulang.')).toBe(
      'Mohon tunggu sebelum menempelkan kartu kembali.'
    );
    expect(normalizeTextForSpeech('Dibuka mulai pukul 06:00 WIB.')).toBe(
      'Dibuka mulai pukul 6 pagi.'
    );
    expect(normalizeTextForSpeech('Sesi pulang dibuka pukul 14:00 WIB.')).toBe(
      'Sesi pulang dibuka pukul 2 siang.'
    );
    expect(normalizeTextForSpeech('SELAMAT SIANG! Selamat PAGI!')).toBe(
      'Selamat siang! Selamat pagi!'
    );
  });

  describe('SoundEngine.speakText', () => {
    const mockCancel = vi.fn();
    const mockSpeak = vi.fn();
    const mockAddEventListener = vi.fn();
    const mockVoices: SpeechSynthesisVoice[] = [
      { name: 'Google US English', lang: 'en-US' } as SpeechSynthesisVoice,
      { name: 'Google Bahasa Indonesia', lang: 'id-ID' } as SpeechSynthesisVoice
    ];
    const mockGetVoices = vi.fn(() => mockVoices);

    class MockUtterance {
      text: string;
      lang = '';
      rate = 1;
      pitch = 1;
      voice: SpeechSynthesisVoice | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }

    beforeEach(() => {
      vi.useFakeTimers();
      vi.clearAllMocks();
      soundEngine.resetVoiceCache();
      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        value: {
          cancel: mockCancel,
          speak: mockSpeak,
          getVoices: mockGetVoices,
          addEventListener: mockAddEventListener
        }
      });
      (globalThis as unknown as { SpeechSynthesisUtterance: typeof MockUtterance }).SpeechSynthesisUtterance = MockUtterance;
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('normalizes speech text and selects preferred id-ID voice', () => {
      soundEngine.speakText('Kartu RFID belum terdaftar di Mesin Kiosk.');
      expect(mockCancel).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(50);

      expect(mockSpeak).toHaveBeenCalledTimes(1);
      const utterance = mockSpeak.mock.calls[0][0] as MockUtterance;
      expect(utterance.text).toBe('Kartu presensi belum terdaftar di mesin presensi.');
      expect(utterance.lang).toBe('id-ID');
      expect(utterance.rate).toBe(0.98);
      expect(utterance.voice?.name).toBe('Google Bahasa Indonesia');
    });
  });
});

