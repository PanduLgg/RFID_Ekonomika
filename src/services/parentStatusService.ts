/**
 * Parent Status Hash Lookup Service (Fase 3 — Opsi 2)
 *
 * Menyediakan indeks kehadiran orang tua ter-hash `SHA-256(NISN|YYYY-MM-DD)` di koleksi
 * `parent_status/{lookupHash}` dengan aturan Firestore `allow get: if true; allow list: if false;`.
 *
 * ATURAN: Dilarang mengimpor ../lib/storage untuk mencegah circular dependency.
 */

import {
  AttendanceRecord,
  ParentAttendanceStatusDoc,
  ParentDailyHistoryItem,
  SavedParentChild,
  Student
} from '../types';
import {
  db,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
  isFirebaseConfigured,
  sanitizeForFirestore,
  resolveDocPath,
  resolveStorageKey,
  Unsubscribe
} from './firestoreCore';
import { getLocalTodayDateString } from '../lib/dateUtils';

export const PARENT_STATUS_COLLECTION = 'parent_status';

const SAVED_CHILDREN_KEY = resolveStorageKey('parent_saved_children_v1');
const RATE_LIMIT_KEY = resolveStorageKey('parent_lookup_rate_limit_v1');

const MAX_FAILED_ATTEMPTS = 3;
const COOLDOWN_MS = 10_000; // 10 detik

/**
 * Normalisasi NISN: hapus spasi dan karakter non-alfanumerik, uppercase
 */
export function normalizeNisn(raw?: string | number | null): string {
  if (raw === undefined || raw === null) return '';
  return String(raw).trim().replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
}

/**
 * Normalisasi Tanggal Lahir ke format kanonik `YYYY-MM-DD`.
 * Mendukung:
 * - ISO `YYYY-MM-DD` / `YYYY/MM/DD`
 * - Format Indonesia `DD/MM/YYYY` atau `DD-MM-YYYY`
 * - Excel serial date number (e.g. 39947 -> 2009-05-14)
 * - Objek Date
 */
export function normalizeBirthDate(raw?: string | number | Date | null): string {
  if (raw === undefined || raw === null || raw === '') return '';

  // Excel serial number (antara tahun 1950..2050 -> ~18264..55153)
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 15000 && raw < 65000) {
    const excelEpochMs = Date.UTC(1899, 11, 30);
    const d = new Date(excelEpochMs + Math.round(raw) * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) {
      const y = d.getUTCFullYear();
      const m = String(d.getUTCMonth() + 1).padStart(2, '0');
      const day = String(d.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    }
  }

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const day = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  const str = String(raw).trim();
  if (!str || str === '-') return '';

  // Numeric string Excel serial
  if (/^\d{5}$/.test(str)) {
    const num = Number(str);
    if (num > 15000 && num < 65000) {
      return normalizeBirthDate(num);
    }
  }

  // YYYY-MM-DD or YYYY/MM/DD (optionally with time part)
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (isValidCalendarDate(year, month, day)) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
    return '';
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const idMatch = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (idMatch) {
    const day = Number(idMatch[1]);
    const month = Number(idMatch[2]);
    const year = Number(idMatch[3]);
    if (isValidCalendarDate(year, month, day)) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
    return '';
  }

  return '';
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1950 || year > 2050) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

/**
 * Masking NISN untuk tampilan publik (hanya tampilkan 4 digit terakhir)
 */
export function maskNisn(nisn?: string | null): string {
  const clean = normalizeNisn(nisn);
  if (!clean) return '••••';
  if (clean.length <= 4) return clean;
  return `${'•'.repeat(Math.min(6, clean.length - 4))}${clean.slice(-4)}`;
}

/**
 * Pure-JS fallback SHA-256 (digunakan hanya jika crypto.subtle tidak tersedia, mis. HTTP LAN)
 */
function sha256FallbackHex(input: string): string {
  const utf8 = unescape(encodeURIComponent(input));
  const bytes: number[] = [];
  for (let i = 0; i < utf8.length; i++) bytes.push(utf8.charCodeAt(i));

  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;

  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while ((bytes.length % 64) !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push((bitLen / Math.pow(2, i * 8)) & 0xff);

  const w = new Array<number>(64);
  for (let i = 0; i < bytes.length; i += 64) {
    for (let j = 0; j < 16; j++) {
      w[j] = (bytes[i + j * 4] << 24) | (bytes[i + j * 4 + 1] << 16) | (bytes[i + j * 4 + 2] << 8) | bytes[i + j * 4 + 3];
    }
    for (let j = 16; j < 64; j++) {
      const s0 = ((w[j - 15] >>> 7) | (w[j - 15] << 25)) ^ ((w[j - 15] >>> 18) | (w[j - 15] << 14)) ^ (w[j - 15] >>> 3);
      const s1 = ((w[j - 2] >>> 17) | (w[j - 2] << 15)) ^ ((w[j - 2] >>> 19) | (w[j - 2] << 13)) ^ (w[j - 2] >>> 10);
      w[j] = (w[j - 16] + s0 + w[j - 7] + s1) | 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let j = 0; j < 64; j++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[j] + w[j]) | 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + temp1) | 0;
      d = c; c = b; b = a; a = (temp1 + temp2) | 0;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map(n => (n >>> 0).toString(16).padStart(8, '0'))
    .join('');
}

/**
 * Menghasilkan hash SHA-256 deterministik untuk kunci dokumen `parent_status/{lookupHash}`
 * dari kombinasi `NISN` + `Tanggal Lahir (YYYY-MM-DD)`.
 */
export async function buildParentLookupHash(nisn: string, birthDate: string): Promise<string> {
  const cleanNisn = normalizeNisn(nisn);
  const cleanDob = normalizeBirthDate(birthDate);
  if (!cleanNisn || !cleanDob) return '';

  const canonical = `rfid_ekonomika_parent_v1:${cleanNisn}|${cleanDob}`;

  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    try {
      const encoded = new TextEncoder().encode(canonical);
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      return sha256FallbackHex(canonical);
    }
  }

  return sha256FallbackHex(canonical);
}

/**
 * Membentuk dokumen ringkas `ParentAttendanceStatusDoc` dari biodata siswa dan riwayat absensi.
 */
export function buildParentStatusDoc(
  student: Student,
  lookupHash: string,
  allAttendanceRecords: AttendanceRecord[],
  todayDateStr: string = getLocalTodayDateString()
): ParentAttendanceStatusDoc {
  const cleanUid = (student.rfidUid || '').trim().toUpperCase();
  const studentLogs = allAttendanceRecords.filter(r => {
    if (!r) return false;
    if (r.userType === 'TEACHER') return false;
    if (r.studentId && r.studentId === student.id) return true;
    if (cleanUid && r.rfidUid && r.rfidUid.trim().toUpperCase() === cleanUid) return true;
    return false;
  });

  const todayLogs = studentLogs.filter(r => r.dateFormatted === todayDateStr);
  const entryLog = todayLogs.find(r => r.type === 'MASUK') || todayLogs.find(r => ['SAKIT', 'IZIN', 'ALPHA'].includes(r.status));
  const exitLog = todayLogs.find(r => r.type === 'PULANG');

  // Ringkasan maksimal 7 hari terakhir (dikelompokkan per tanggal)
  const byDate = new Map<string, ParentDailyHistoryItem>();
  for (const r of studentLogs) {
    if (!r.dateFormatted) continue;
    const item = byDate.get(r.dateFormatted) || { date: r.dateFormatted };
    if (r.type === 'MASUK' || ['SAKIT', 'IZIN', 'ALPHA'].includes(r.status)) {
      item.entryTime = r.timeFormatted || '';
      item.entryStatus = r.status || '';
      if (typeof r.lateMinutes === 'number' && r.lateMinutes > 0) {
        item.lateMinutes = r.lateMinutes;
      }
    } else if (r.type === 'PULANG') {
      item.exitTime = r.timeFormatted || '';
      item.exitStatus = r.status || 'PULANG';
    }
    byDate.set(r.dateFormatted, item);
  }

  const recentHistory = Array.from(byDate.values())
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 7);

  return {
    lookupHash,
    studentId: student.id,
    studentName: (student.name || '').trim().slice(0, 200),
    studentClass: (student.class || '-').trim().slice(0, 100),
    nisnMasked: maskNisn(student.nisn),
    todayDate: todayDateStr,
    entryTime: entryLog?.timeFormatted || '',
    entryStatus: entryLog?.status || 'BELUM_MASUK',
    entryGate: entryLog?.gateName || entryLog?.gateLocation || '',
    entryLateMinutes: typeof entryLog?.lateMinutes === 'number' ? Math.max(0, Math.round(entryLog.lateMinutes)) : 0,
    exitTime: exitLog?.timeFormatted || '',
    exitStatus: exitLog?.status || 'BELUM_PULANG',
    exitGate: exitLog?.gateName || exitLog?.gateLocation || '',
    isEarlyCheckout: Boolean(exitLog && (exitLog.status === 'PULANG_CEPAT' || exitLog.earlyCheckoutReason)),
    earlyCheckoutReason: (exitLog?.earlyCheckoutReason || '').slice(0, 200),
    earlyCheckoutApprovedBy: (exitLog?.approvedBy || '').slice(0, 150),
    recentHistory,
    updatedAt: new Date().toISOString()
  };
}

/**
 * Menyinkronkan 1 dokumen `parent_status/{lookupHash}` untuk siswa ke Firestore.
 * Jika `previousHash` berbeda dari hash baru, dokumen lama dibersihkan (hanya saat staf login).
 */
export async function upsertParentStatusForStudent(
  student: Student,
  allAttendanceRecords: AttendanceRecord[],
  options?: { previousHash?: string; todayDateStr?: string }
): Promise<string | null> {
  if (!isFirebaseConfigured || !db) return null;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;

  const lookupHash = await buildParentLookupHash(student.nisn || '', student.birthDate || '');
  if (!lookupHash) return null;

  const payload = buildParentStatusDoc(student, lookupHash, allAttendanceRecords, options?.todayDateStr);

  try {
    const docRef = doc(db, resolveDocPath(PARENT_STATUS_COLLECTION, lookupHash));
    await setDoc(docRef, sanitizeForFirestore(payload), { merge: true });

    if (options?.previousHash && options.previousHash !== lookupHash) {
      const oldRef = doc(db, resolveDocPath(PARENT_STATUS_COLLECTION, options.previousHash));
      await deleteDoc(oldRef).catch(() => {});
    }
    return lookupHash;
  } catch (err) {
    console.warn('[ParentStatus] Gagal menyinkronkan status orang tua:', err);
    return null;
  }
}

/**
 * Menghapus dokumen `parent_status/{lookupHash}` saat siswa dihapus oleh Admin.
 */
export async function deleteParentStatusForStudent(student: Pick<Student, 'nisn' | 'birthDate'>): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const lookupHash = await buildParentLookupHash(student.nisn || '', student.birthDate || '');
  if (!lookupHash) return;
  try {
    await deleteDoc(doc(db, resolveDocPath(PARENT_STATUS_COLLECTION, lookupHash)));
  } catch (err) {
    console.warn('[ParentStatus] Gagal menghapus indeks status orang tua:', err);
  }
}

/**
 * Membangun ulang seluruh indeks `parent_status/{lookupHash}` secara batch untuk seluruh siswa
 * yang sudah memiliki NISN dan Tanggal Lahir valid.
 */
export async function rebuildAllParentStatusIndex(
  students: Student[],
  allAttendanceRecords: AttendanceRecord[]
): Promise<{ indexed: number; skipped: number }> {
  if (!isFirebaseConfigured || !db) {
    return { indexed: 0, skipped: students.length };
  }

  let indexed = 0;
  let skipped = 0;
  const todayStr = getLocalTodayDateString();
  const docsToWrite: ParentAttendanceStatusDoc[] = [];

  for (const s of students) {
    const hash = await buildParentLookupHash(s.nisn || '', s.birthDate || '');
    if (!hash) {
      skipped++;
      continue;
    }
    docsToWrite.push(buildParentStatusDoc(s, hash, allAttendanceRecords, todayStr));
  }

  // Commit dalam batch @ 400 dokumen (di bawah batas 500 Firestore)
  const CHUNK_SIZE = 400;
  for (let i = 0; i < docsToWrite.length; i += CHUNK_SIZE) {
    const chunk = docsToWrite.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const item of chunk) {
      const ref = doc(db, resolveDocPath(PARENT_STATUS_COLLECTION, item.lookupHash));
      batch.set(ref, sanitizeForFirestore(item), { merge: true });
    }
    await batch.commit();
    indexed += chunk.length;
  }

  return { indexed, skipped };
}

export interface ParentLookupResult {
  status: 'found' | 'not_found' | 'error';
  data?: ParentAttendanceStatusDoc;
  lookupHash?: string;
  errorMessage?: string;
}

/**
 * Berlangganan real-time ke 1 dokumen `parent_status/{lookupHash}` (hanya `get`, tanpa `list`).
 */
export function subscribeParentStatusByHash(
  lookupHash: string,
  callback: (result: ParentLookupResult) => void
): Unsubscribe {
  if (!lookupHash || !isFirebaseConfigured || !db) {
    callback({ status: 'error', errorMessage: 'Koneksi database belum tersedia.' });
    return () => {};
  }

  try {
    const docRef = doc(db, resolveDocPath(PARENT_STATUS_COLLECTION, lookupHash));
    return onSnapshot(
      docRef,
      (docSnap) => {
        if (!docSnap.exists()) {
          callback({ status: 'not_found', lookupHash });
          return;
        }
        const data = docSnap.data() as ParentAttendanceStatusDoc;
        callback({ status: 'found', data, lookupHash });
      },
      (err) => {
        console.warn('[ParentStatus] Gagal membaca dokumen parent_status:', err);
        callback({
          status: 'error',
          lookupHash,
          errorMessage: 'Gagal memeriksa status kehadiran. Periksa koneksi internet Anda.'
        });
      }
    );
  } catch (err) {
    console.warn('[ParentStatus] Inisialisasi listener gagal:', err);
    callback({ status: 'error', errorMessage: 'Gagal menghubungkan ke layanan status orang tua.' });
    return () => {};
  }
}

/**
 * Menghitung hash dari input NISN + Tanggal Lahir lalu berlangganan real-time ke dokumen anak tersebut.
 */
export async function lookupAndSubscribeParentStatus(
  nisn: string,
  birthDate: string,
  callback: (result: ParentLookupResult) => void
): Promise<Unsubscribe> {
  const lookupHash = await buildParentLookupHash(nisn, birthDate);
  if (!lookupHash) {
    callback({
      status: 'error',
      errorMessage: 'NISN dan Tanggal Lahir harus diisi dengan format yang benar.'
    });
    return () => {};
  }
  return subscribeParentStatusByHash(lookupHash, callback);
}

// ============================================================================
// MULTI-ANAK TERSIMPAN DI HP ORANG TUA (localStorage)
// ============================================================================

export function getSavedParentChildren(): SavedParentChild[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SAVED_CHILDREN_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveParentChild(child: Omit<SavedParentChild, 'savedAt'>): SavedParentChild[] {
  if (typeof window === 'undefined') return [];
  const current = getSavedParentChildren().filter(c => c.lookupHash !== child.lookupHash);
  const updated: SavedParentChild[] = [
    { ...child, savedAt: new Date().toISOString() },
    ...current
  ].slice(0, 8);
  try {
    localStorage.setItem(SAVED_CHILDREN_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
  return updated;
}

export function removeParentChild(lookupHash: string): SavedParentChild[] {
  if (typeof window === 'undefined') return [];
  const updated = getSavedParentChildren().filter(c => c.lookupHash !== lookupHash);
  try {
    localStorage.setItem(SAVED_CHILDREN_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
  return updated;
}

// ============================================================================
// CLIENT-SIDE RATE LIMITER ANTI BRUTE-FORCE
// ============================================================================

interface RateLimitState {
  failedCount: number;
  lockedUntil: number;
}

function readRateLimitState(): RateLimitState {
  if (typeof window === 'undefined') return { failedCount: 0, lockedUntil: 0 };
  try {
    const raw = localStorage.getItem(RATE_LIMIT_KEY);
    if (!raw) return { failedCount: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<RateLimitState>;
    return {
      failedCount: typeof parsed.failedCount === 'number' ? parsed.failedCount : 0,
      lockedUntil: typeof parsed.lockedUntil === 'number' ? parsed.lockedUntil : 0
    };
  } catch {
    return { failedCount: 0, lockedUntil: 0 };
  }
}

function writeRateLimitState(state: RateLimitState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(RATE_LIMIT_KEY, JSON.stringify(state));
  } catch {
    // Ignore
  }
}

export function checkParentLookupRateLimit(nowMs: number = Date.now()): {
  isBlocked: boolean;
  remainingSeconds: number;
} {
  const state = readRateLimitState();
  if (state.lockedUntil > nowMs) {
    return {
      isBlocked: true,
      remainingSeconds: Math.ceil((state.lockedUntil - nowMs) / 1000)
    };
  }
  return { isBlocked: false, remainingSeconds: 0 };
}

export function recordParentLookupFailure(nowMs: number = Date.now()): {
  isBlocked: boolean;
  remainingSeconds: number;
  failedCount: number;
} {
  const state = readRateLimitState();
  const nextCount = state.lockedUntil <= nowMs && state.failedCount >= MAX_FAILED_ATTEMPTS ? 1 : state.failedCount + 1;
  const lockedUntil = nextCount >= MAX_FAILED_ATTEMPTS ? nowMs + COOLDOWN_MS : 0;
  writeRateLimitState({ failedCount: nextCount, lockedUntil });
  return {
    isBlocked: lockedUntil > nowMs,
    remainingSeconds: lockedUntil > nowMs ? Math.ceil((lockedUntil - nowMs) / 1000) : 0,
    failedCount: nextCount
  };
}

export function resetParentLookupRateLimit(): void {
  writeRateLimitState({ failedCount: 0, lockedUntil: 0 });
}
