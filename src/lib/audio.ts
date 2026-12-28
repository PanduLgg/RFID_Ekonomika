/**
 * Audio Synthesis, Sound Effects, and Centralized Indonesian TTS Normalization
 * for RFID Attendance System
 */

export function getStudentSpeechLabel(gender?: 'L' | 'P' | string): 'siswa' | 'siswi' {
  return String(gender || '').trim().toUpperCase() === 'P' ? 'siswi' : 'siswa';
}

export function getTeacherSpeechSalutation(gender?: 'L' | 'P' | string): 'Bapak' | 'Ibu' | '' {
  const normalized = String(gender || '').trim().toUpperCase();
  if (normalized === 'P') return 'Ibu';
  if (normalized === 'L') return 'Bapak';
  return '';
}

const LEADING_TITLE_REGEX =
  /^(?:prof|dr|drs|dra|drg|ir|kh|hj|h|ust|ustadz|ustadzah|bpk|bapak|ibu|ns|apt)\.?\s+/i;

const TRAILING_DEGREE_REGEX =
  /\b(?:s\.?pd\.?i?|m\.?pd\.?i?|s\.?kom|m\.?kom|s\.?e|m\.?m|s\.?ag|m\.?ag|s\.?si|m\.?si|s\.?t|m\.?t|s\.?h|m\.?h|s\.?sos|s\.?psi|s\.?ak|m\.?ak|a\.?md|gr|ph\.?d)\.?(?=\s|$)/gi;

/**
 * Formats a student or teacher name for natural Indonesian TTS pronunciation:
 * - Removes academic degrees/titles (prefix like Drs./Hj. and suffix like , S.Pd., M.Pd.)
 * - Converts ALL-CAPS database names to Title Case so TTS never spells letters individually
 * - Shortens long names to `maxWords` (default 2) for snappy gate announcements
 * - Prepends Bapak/Ibu salutation for teachers based on gender
 */
export function formatNameForSpeech(
  rawName?: string,
  options?: { isTeacher?: boolean; gender?: 'L' | 'P' | string; maxWords?: number }
): string {
  const isTeacher = Boolean(options?.isTeacher);
  const gender = options?.gender;
  const maxWords = options?.maxWords ?? 2;

  let cleaned = String(rawName || '').trim();

  // Remove comma-separated trailing academic titles (e.g., ", S.Pd., M.Pd.")
  if (cleaned.includes(',')) {
    cleaned = cleaned.split(',')[0].trim();
  }

  // Strip repeated leading titles/honorifics (e.g., "Prof. Dr. Drs. H.")
  let prev = '';
  while (cleaned && cleaned !== prev) {
    prev = cleaned;
    cleaned = cleaned.replace(LEADING_TITLE_REGEX, '').trim();
  }

  // Strip inline/trailing degree abbreviations without commas (e.g., "S.Kom.", "S.Pd")
  cleaned = cleaned.replace(TRAILING_DEGREE_REGEX, '').trim();

  // Remove stray punctuation and normalize spaces
  cleaned = cleaned
    .replace(/[.,;:!?()[\]{}"]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  const words = cleaned
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, maxWords)
    .map((word) => {
      if (word === word.toUpperCase() || word === word.toLowerCase()) {
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      }
      return word;
    });

  const formattedName = words.join(' ');

  if (isTeacher) {
    const salutation = getTeacherSpeechSalutation(gender);
    if (formattedName) {
      return salutation ? `${salutation} ${formattedName}` : formattedName;
    }
    return salutation || 'Anda';
  }

  return formattedName || getStudentSpeechLabel(gender);
}

export function getTimeGreetingWib(date: Date = new Date()): 'Selamat pagi' | 'Selamat siang' | 'Selamat sore' {
  const utcMs = date.getTime() + date.getTimezoneOffset() * 60_000;
  const wibDate = new Date(utcMs + 7 * 60 * 60_000);
  const hour = wibDate.getHours();
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  return 'Selamat sore';
}

export function formatTimeForSpeech(hhmm: string): string {
  const match = String(hhmm || '').trim().match(/^(\d{1,2})[:.](\d{2})$/);
  if (!match) return hhmm;

  const hour24 = parseInt(match[1], 10);
  const minute = parseInt(match[2], 10);
  if (isNaN(hour24) || isNaN(minute) || hour24 > 23 || minute > 59) {
    return hhmm;
  }

  let period = 'pagi';
  let hour12 = hour24;
  if (hour24 === 0) {
    hour12 = 12;
    period = 'malam';
  } else if (hour24 < 11) {
    hour12 = hour24;
    period = 'pagi';
  } else if (hour24 < 15) {
    hour12 = hour24 > 12 ? hour24 - 12 : hour24;
    period = 'siang';
  } else if (hour24 < 18) {
    hour12 = hour24 - 12;
    period = 'sore';
  } else {
    hour12 = hour24 - 12;
    period = 'malam';
  }

  if (minute === 0) {
    return `${hour12} ${period}`;
  }
  return `${hour12} lewat ${minute} menit ${period}`;
}

/**
 * Normalizes raw Indonesian UI strings into clear, natural phonetic text for
 * `id-ID` Web Speech API synthesis (prevents awkward pronunciations like
 * "RFID" -> "RF IDE", "Kiosk", "WIB", "tap", "06:00", or ALL-CAPS spelling).
 */
export function normalizeTextForSpeech(rawText: string): string {
  if (!rawText) return '';

  let text = String(rawText).trim();

  // 1. Replace hard-to-pronounce technical terms & acronyms
  text = text.replace(/\bkartu\s+rfid\b/gi, 'kartu presensi');
  text = text.replace(/\brfid\b/gi, 'kartu presensi');
  text = text.replace(/\bmesin\s+kiosk\b/gi, 'mesin presensi');
  text = text.replace(/\blayar\s+kiosk\b/gi, 'layar presensi');
  text = text.replace(/\bkiosk\b/gi, 'mesin presensi');
  text = text.replace(/\btap\s+ulang\b/gi, 'menempelkan kartu kembali');
  text = text.replace(/\btap\b/gi, 'menempelkan kartu');

  // 2. Convert HH:MM (with optional WIB) to natural Indonesian time phrasing
  text = text.replace(/\b(\d{1,2}[:.]\d{2})\s*(?:WIB)?\b/gi, (_m, timePart: string) => {
    return formatTimeForSpeech(timePart);
  });

  // 3. Remove standalone WIB tokens
  text = text.replace(/\bWIB\b/gi, '');

  // 4. Lowercase ALL-CAPS words (>= 2 letters) so TTS does not spell them letter-by-letter
  text = text.replace(/\b[A-Z]{2,}\b/g, (word) => word.toLowerCase());

  // 5. Tidy spacing and punctuation
  text = text
    .replace(/\s+([.,!?])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // Capitalize start of each sentence for clean intonation
  text = text.replace(/(^|[.!?]\s+)([a-z])/g, (_m, prefix: string, ch: string) => {
    return `${prefix}${ch.toUpperCase()}`;
  });

  return text;
}

class SoundEngine {
  private audioCtx: AudioContext | null = null;
  private cachedIndonesianVoice: SpeechSynthesisVoice | null = null;
  private speakTimer: ReturnType<typeof setTimeout> | null = null;
  private voicesListenerBound = false;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.audioCtx = new AudioCtx();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  private resolveIndonesianVoice(): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;

    if (!this.voicesListenerBound && typeof window.speechSynthesis.addEventListener === 'function') {
      this.voicesListenerBound = true;
      window.speechSynthesis.addEventListener('voiceschanged', () => {
        this.cachedIndonesianVoice = null;
        this.resolveIndonesianVoice();
      });
    }

    if (this.cachedIndonesianVoice) return this.cachedIndonesianVoice;

    const voices = typeof window.speechSynthesis.getVoices === 'function'
      ? window.speechSynthesis.getVoices()
      : [];
    if (!voices || voices.length === 0) return null;

    const idVoices = voices.filter((v) =>
      (v.lang || '').toLowerCase().replace('_', '-').startsWith('id')
    );
    if (idVoices.length === 0) return null;

    const preferred =
      idVoices.find((v) => /google\s+bahasa\s+indonesia/i.test(v.name)) ||
      idVoices.find((v) => /microsoft\s+gadis/i.test(v.name)) ||
      idVoices.find((v) => /microsoft\s+ardi/i.test(v.name)) ||
      idVoices[0];

    this.cachedIndonesianVoice = preferred || null;
    return this.cachedIndonesianVoice;
  }

  // Chime for Successful Attendance (Tepat Waktu)
  playSuccess() {
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;

      // Note 1: G5 (783.99 Hz)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(783.99, now);
      gain1.gain.setValueAtTime(0.3, now);
      gain1.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.25);

      // Note 2: C6 (1046.50 Hz)
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1046.50, now + 0.12);
      gain2.gain.setValueAtTime(0.4, now + 0.12);
      gain2.gain.exponentialRampToValueAtTime(0.01, now + 0.45);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.12);
      osc2.stop(now + 0.45);
    } catch {
      // Ignore audio autoplay restrictions
    }
  }

  // Chime for Late Attendance (Terlambat)
  playWarning() {
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      // Note 1: A4 (440 Hz)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(440, now);
      gain1.gain.setValueAtTime(0.35, now);
      gain1.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.3);

      // Note 2: F4 (349.23 Hz)
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(349.23, now + 0.2);
      gain2.gain.setValueAtTime(0.35, now + 0.2);
      gain2.gain.exponentialRampToValueAtTime(0.01, now + 0.55);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.2);
      osc2.stop(now + 0.55);
    } catch {
      // Ignore
    }
  }

  // Buzzer for Rejected Tap / Double Tap / Unknown Card
  playError() {
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.setValueAtTime(110, now + 0.15);
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
    } catch {
      // Ignore
    }
  }

  // Gentle Two-Tone Chime for Notifications / Dual-Tap Authorization State
  playNotification() {
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      // Note 1: C5 (523.25 Hz)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(523.25, now);
      gain1.gain.setValueAtTime(0.25, now);
      gain1.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.2);

      // Note 2: G5 (783.99 Hz)
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(783.99, now + 0.1);
      gain2.gain.setValueAtTime(0.3, now + 0.1);
      gain2.gain.exponentialRampToValueAtTime(0.01, now + 0.35);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.1);
      osc2.stop(now + 0.35);
    } catch {
      // Ignore
    }
  }

  // Centralized Text-To-Speech Feedback in Indonesian with automatic phonetic normalization
  speakText(text: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const normalized = normalizeTextForSpeech(text);
    if (!normalized) return;

    try {
      if (this.speakTimer) {
        clearTimeout(this.speakTimer);
        this.speakTimer = null;
      }
      window.speechSynthesis.cancel();

      const speakNow = () => {
        try {
          const utterance = new SpeechSynthesisUtterance(normalized);
          utterance.lang = 'id-ID';
          utterance.rate = 0.98;
          utterance.pitch = 1.0;

          const voice = this.resolveIndonesianVoice();
          if (voice) {
            utterance.voice = voice;
          }

          window.speechSynthesis.speak(utterance);
        } catch {
          // Speech synthesis not supported or blocked
        }
      };

      // Small delay after cancel() prevents Chrome from clipping the first syllable on rapid taps
      this.speakTimer = setTimeout(() => {
        this.speakTimer = null;
        speakNow();
      }, 40);
    } catch {
      // Speech synthesis not supported or blocked
    }
  }

  /** Reset cached voice (useful for tests) */
  resetVoiceCache() {
    this.cachedIndonesianVoice = null;
  }
}

export const soundEngine = new SoundEngine();
