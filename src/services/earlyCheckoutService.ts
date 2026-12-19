/**
 * Early Checkout Service
 * Mengelola siklus tiket izin pulang cepat (Pre-Approval Ticket), otorisasi,
 * log historis, antrean sinkronisasi offline, dan analitik akumulasi bulanan siswa.
 *
 * ATURAN KERAS: File ini DILARANG mengimpor ../lib/storage untuk mencegah circular dependency.
 */

import { EarlyCheckoutTicket, EarlyCheckoutLog, EarlyCheckoutMethod } from '../types';
import { 
  db, 
  doc, 
  collection, 
  setDoc, 
  getDocs,
  deleteDoc,
  onSnapshot, 
  query,
  where,
  isFirebaseConfigured, 
  sanitizeForFirestore,
  resolveCollectionPath,
  resolveDocPath,
  resolveStorageKey,
  Unsubscribe 
} from './firestoreCore';
import { getLocalTodayDateString } from '../lib/dateUtils';

export const EARLY_CHECKOUT_COLLECTION = 'early_checkout_tickets';
export const EARLY_CHECKOUT_LOGS_COLLECTION = 'early_checkout_logs';

const LOCAL_STORAGE_KEY = resolveStorageKey('early_checkout_tickets');
const LOCAL_LOGS_STORAGE_KEY = resolveStorageKey('early_checkout_logs');
const PENDING_LOGS_STORAGE_KEY = resolveStorageKey('pending_early_checkout_logs');
const PENDING_TICKETS_STORAGE_KEY = resolveStorageKey('pending_early_checkout_tickets');

export interface PendingEarlyCheckoutTicketItem {
  id: string;
  action: 'UPSERT' | 'CANCEL' | 'CONSUME';
  ticket?: EarlyCheckoutTicket;
  usedGate?: string;
  timestamp: number;
}

export function getPendingEarlyCheckoutTickets(): PendingEarlyCheckoutTicketItem[] {
  try {
    const raw = localStorage.getItem(PENDING_TICKETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('[EarlyCheckout] Gagal membaca pending tickets:', err);
    return [];
  }
}

export function savePendingEarlyCheckoutTickets(items: PendingEarlyCheckoutTicketItem[]): void {
  try {
    localStorage.setItem(PENDING_TICKETS_STORAGE_KEY, JSON.stringify(items));
  } catch (err) {
    console.error('[EarlyCheckout] Gagal menyimpan pending tickets:', err);
  }
}

function addTicketToPending(item: PendingEarlyCheckoutTicketItem): void {
  const pending = getPendingEarlyCheckoutTickets().filter(p => p.id !== item.id);
  pending.push(item);
  savePendingEarlyCheckoutTickets(pending);
}

function removeTicketFromPending(ticketId: string): void {
  const pending = getPendingEarlyCheckoutTickets().filter(p => p.id !== ticketId);
  savePendingEarlyCheckoutTickets(pending);
}

export async function flushPendingEarlyCheckoutTickets(): Promise<number> {
  if (!isFirebaseConfigured || !db || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return 0;
  }

  const pending = getPendingEarlyCheckoutTickets();
  if (pending.length === 0) return 0;

  let successCount = 0;
  const remaining: PendingEarlyCheckoutTicketItem[] = [];

  for (const item of pending) {
    try {
      const docRef = doc(db, resolveDocPath(EARLY_CHECKOUT_COLLECTION, item.id));
      if (item.action === 'UPSERT' && item.ticket) {
        await setDoc(docRef, sanitizeForFirestore(item.ticket), { merge: true });
      } else if (item.action === 'CANCEL') {
        await setDoc(docRef, { status: 'cancelled' }, { merge: true });
      } else if (item.action === 'CONSUME') {
        await setDoc(
          docRef,
          {
            status: 'used',
            usedAt: item.timestamp,
            usedGate: item.usedGate || 'Pintu Kiosk'
          },
          { merge: true }
        );
      }
      successCount++;
    } catch (err) {
      console.warn('[EarlyCheckout] Gagal flush ticket pending:', item.id, err);
      remaining.push(item);
    }
  }

  savePendingEarlyCheckoutTickets(remaining);
  return successCount;
}

// ============================================================================
// HELPER PARSER JAM & DURASI TAHAN FORMAT LOKAL (HH.mm.ss maupun HH:mm:ss)
// ============================================================================

/**
 * Parsing string jam (HH:mm:ss atau HH.mm.ss) ke total menit sejak 00:00
 */
export function parseTimeToMinutesFlexible(timeStr?: string | null): number | null {
  if (!timeStr || timeStr === '-' || typeof timeStr !== 'string' || timeStr.trim() === '') {
    return null;
  }
  const normalized = timeStr.trim().replace(/\./g, ':');
  const parts = normalized.split(':');
  if (parts.length < 2) return null;
  const hours = parseInt(parts[0], 10);
  const minutes = parseInt(parts[1], 10);
  if (isNaN(hours) || isNaN(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }
  return hours * 60 + minutes;
}

/**
 * Menghitung durasi keberadaan siswa di sekolah dalam menit
 * Mengembalikan undefined jika jam masuk '-', tidak valid, atau hasil negatif
 */
export function calculateDurationAtSchoolMinutes(
  entryTime?: string | null, 
  checkoutTime?: string | null
): number | undefined {
  if (!entryTime || entryTime === '-' || !checkoutTime || checkoutTime === '-') {
    return undefined;
  }
  const entryMins = parseTimeToMinutesFlexible(entryTime);
  const exitMins = parseTimeToMinutesFlexible(checkoutTime);
  if (entryMins === null || exitMins === null) {
    return undefined;
  }
  const diff = exitMins - entryMins;
  if (diff < 0 || isNaN(diff)) {
    return undefined;
  }
  return diff;
}

// ============================================================================
// MODUL TIKET PRE-APPROVAL
// ============================================================================

/**
 * Membaca seluruh tiket dari penyimpanan lokal
 */
export function getAllTicketsFromLocal(): EarlyCheckoutTicket[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('[EarlyCheckout] Gagal membaca tiket lokal:', err);
    return [];
  }
}

/**
 * Menyimpan seluruh tiket ke penyimpanan lokal
 */
export function saveAllTicketsToLocal(tickets: EarlyCheckoutTicket[]): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(tickets));
  } catch (err) {
    console.error('[EarlyCheckout] Gagal menyimpan tiket lokal:', err);
  }
}

/**
 * Mengambil tiket hari ini dari cache lokal
 */
export function getTodayEarlyCheckoutTicketsLocal(dateWIB?: string): EarlyCheckoutTicket[] {
  const targetDate = dateWIB || getLocalTodayDateString();
  const all = getAllTicketsFromLocal();
  return all.filter(t => t.date === targetDate);
}

/**
 * Mencari tiket aktif untuk siswa tertentu (berdasarkan ID Siswa atau UID RFID)
 */
export function findActiveTicketForStudent(
  tickets: EarlyCheckoutTicket[],
  studentId: string,
  rfidUid?: string
): EarlyCheckoutTicket | null {
  const now = Date.now();
  const cleanUid = (rfidUid || '').trim().toUpperCase();

  const match = tickets.find(ticket => {
    if (ticket.status !== 'active') return false;
    if (ticket.expiresAt && now > ticket.expiresAt) return false;

    // Cocokkan studentId
    if (ticket.studentId && studentId && ticket.studentId === studentId) {
      return true;
    }

    // Cocokkan UID RFID
    if (cleanUid && ticket.studentRfidUid) {
      return ticket.studentRfidUid.trim().toUpperCase() === cleanUid;
    }

    return false;
  });

  return match || null;
}

/**
 * Membuat tiket izin pulang cepat baru (Pre-Approval oleh Guru Piket / Admin)
 */
export async function createEarlyCheckoutTicket(payload: {
  studentId: string;
  studentName: string;
  studentClass: string;
  studentRfidUid: string;
  date?: string;
  reason: 'Sakit' | 'Izin Keluarga' | 'Dispensasi Sekolah' | 'Keperluan Lainnya' | string;
  notes?: string;
  issuedBy: string;
  issuedByRole: string;
  approvedByTeacher?: string;
  recordedByAccount?: string;
  pickupBy?: string;
  parentVerified?: boolean;
  evidenceType?: string;
  entryTime?: string;
  entryStatus?: string;
  durationHours?: number;
  durationMinutes?: number;
}): Promise<EarlyCheckoutTicket> {
  const now = Date.now();
  const today = payload.date || getLocalTodayDateString();
  const durationMs = payload.durationMinutes
    ? payload.durationMinutes * 60 * 1000
    : (payload.durationHours || 12) * 3600 * 1000;
  const ticketId = `ticket_${now}_${Math.random().toString(36).substring(2, 8)}`;

  const newTicket: EarlyCheckoutTicket = {
    id: ticketId,
    studentId: payload.studentId,
    studentName: payload.studentName,
    studentClass: payload.studentClass,
    studentRfidUid: (payload.studentRfidUid || '').trim().toUpperCase(),
    date: today,
    reason: payload.reason,
    notes: payload.notes || '',
    issuedBy: payload.issuedBy,
    issuedByRole: payload.issuedByRole,
    approvedByTeacher: payload.approvedByTeacher || payload.issuedBy,
    recordedByAccount: payload.recordedByAccount,
    pickupBy: payload.pickupBy,
    parentVerified: payload.parentVerified,
    evidenceType: payload.evidenceType,
    entryTime: payload.entryTime,
    entryStatus: payload.entryStatus,
    createdAt: now,
    expiresAt: now + durationMs,
    status: 'active'
  };

  // Batalkan tiket aktif sebelumnya untuk siswa yang sama pada hari yang sama
  const allTickets = getAllTicketsFromLocal();
  const cancelledTicketIds: string[] = [];
  const updatedTickets = allTickets.map(t => {
    if (
      t.date === today &&
      t.studentId === payload.studentId &&
      t.status === 'active'
    ) {
      cancelledTicketIds.push(t.id);
      return { ...t, status: 'cancelled' as const };
    }
    return t;
  });

  updatedTickets.unshift(newTicket);
  saveAllTicketsToLocal(updatedTickets);

  // Simpan tiket baru & perbarui tiket lama di Firestore atau antrean pending jika offline
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  if (isOnline && isFirebaseConfigured && db) {
    try {
      const docRef = doc(db, resolveDocPath(EARLY_CHECKOUT_COLLECTION, ticketId));
      await setDoc(docRef, sanitizeForFirestore(newTicket), { merge: true });
      removeTicketFromPending(ticketId);

      // Wajib kirim pembatalan tiket lama ke cloud agar sinkron di seluruh perangkat
      for (const oldId of cancelledTicketIds) {
        const oldDocRef = doc(db, resolveDocPath(EARLY_CHECKOUT_COLLECTION, oldId));
        await setDoc(oldDocRef, { status: 'cancelled' }, { merge: true });
        removeTicketFromPending(oldId);
      }
    } catch (err) {
      console.warn('[EarlyCheckout] Gagal simpan tiket ke Firestore, tersimpan di pending:', err);
      addTicketToPending({ id: ticketId, action: 'UPSERT', ticket: newTicket, timestamp: now });
      for (const oldId of cancelledTicketIds) {
        addTicketToPending({ id: oldId, action: 'CANCEL', timestamp: now });
      }
    }
  } else {
    addTicketToPending({ id: ticketId, action: 'UPSERT', ticket: newTicket, timestamp: now });
    for (const oldId of cancelledTicketIds) {
      addTicketToPending({ id: oldId, action: 'CANCEL', timestamp: now });
    }
  }

  return newTicket;
}

/**
 * Membatalkan tiket izin pulang cepat
 */
export async function cancelEarlyCheckoutTicket(ticketId: string): Promise<boolean> {
  const allTickets = getAllTicketsFromLocal();
  let updated = false;

  const newTickets = allTickets.map(t => {
    if (t.id === ticketId) {
      updated = true;
      return { ...t, status: 'cancelled' as const };
    }
    return t;
  });

  if (updated) {
    saveAllTicketsToLocal(newTickets);

    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
    if (isOnline && isFirebaseConfigured && db) {
      try {
        const docRef = doc(db, resolveDocPath(EARLY_CHECKOUT_COLLECTION, ticketId));
        await setDoc(docRef, { status: 'cancelled' }, { merge: true });
        removeTicketFromPending(ticketId);
      } catch (err) {
        console.warn('[EarlyCheckout] Gagal update pembatalan tiket di Firestore, simpan ke pending:', err);
        addTicketToPending({ id: ticketId, action: 'CANCEL', timestamp: Date.now() });
      }
    } else {
      addTicketToPending({ id: ticketId, action: 'CANCEL', timestamp: Date.now() });
    }
  }

  return updated;
}

/**
 * Menandai tiket telah digunakan oleh siswa di gerbang Kiosk
 */
export async function consumeEarlyCheckoutTicket(
  ticketId: string, 
  gateName: string
): Promise<boolean> {
  const now = Date.now();
  const allTickets = getAllTicketsFromLocal();
  let updated = false;

  const newTickets = allTickets.map(t => {
    if (t.id === ticketId) {
      updated = true;
      return {
        ...t,
        status: 'used' as const,
        usedAt: now,
        usedGate: gateName
      };
    }
    return t;
  });

  if (updated) {
    saveAllTicketsToLocal(newTickets);

    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
    if (isOnline && isFirebaseConfigured && db) {
      try {
        const docRef = doc(db, resolveDocPath(EARLY_CHECKOUT_COLLECTION, ticketId));
        await setDoc(
          docRef, 
          { 
            status: 'used',
            usedAt: now,
            usedGate: gateName
          }, 
          { merge: true }
        );
        removeTicketFromPending(ticketId);
      } catch (err) {
        console.warn('[EarlyCheckout] Gagal update konsumsi tiket di Firestore, simpan ke pending:', err);
        addTicketToPending({ id: ticketId, action: 'CONSUME', usedGate: gateName, timestamp: now });
      }
    } else {
      addTicketToPending({ id: ticketId, action: 'CONSUME', usedGate: gateName, timestamp: now });
    }
  }

  return updated;
}

/**
 * Helper murni untuk menggabungkan snapshot tiket cloud untuk tanggal tertentu
 * dengan antrean pending offline tanpa menghasilkan data zombie.
 */
export function mergeScopedTicketsWithPending(
  cloudTickets: EarlyCheckoutTicket[],
  pendingTickets: PendingEarlyCheckoutTicketItem[],
  dateWIB: string
): EarlyCheckoutTicket[] {
  const scopedCloud = cloudTickets.filter(t => t && t.date === dateWIB);
  const pendingMap = new Map(pendingTickets.map(p => [p.id, p]));

  const mergedToday = scopedCloud.map(cloudT => {
    const pend = pendingMap.get(cloudT.id);
    if (pend) {
      if (pend.action === 'CANCEL') return { ...cloudT, status: 'cancelled' as const };
      if (pend.action === 'CONSUME') {
        return {
          ...cloudT,
          status: 'used' as const,
          usedAt: pend.timestamp,
          usedGate: pend.usedGate || cloudT.usedGate
        };
      }
      if (pend.action === 'UPSERT' && pend.ticket) return pend.ticket;
    }
    return cloudT;
  });

  const cloudIdSet = new Set(scopedCloud.map(t => t.id));
  for (const pend of pendingTickets) {
    if (!cloudIdSet.has(pend.id) && pend.action === 'UPSERT' && pend.ticket && pend.ticket.date === dateWIB) {
      mergedToday.push(pend.ticket);
    }
  }

  return mergedToday.sort((a, b) => b.createdAt - a.createdAt);
}

/**
 * Helper murni untuk menggabungkan snapshot log cloud untuk bulan tertentu
 * dengan log bulan lain di cache lokal dan antrean pending offline.
 */
export function mergeScopedLogsWithPending(
  cloudMonthLogs: EarlyCheckoutLog[],
  localAllLogs: EarlyCheckoutLog[],
  pendingLogs: EarlyCheckoutLog[],
  monthKey: string
): EarlyCheckoutLog[] {
  const isInTargetMonth = (l: EarlyCheckoutLog) =>
    l.monthKey === monthKey || (typeof l.date === 'string' && l.date.startsWith(monthKey));

  const otherMonthLocal = localAllLogs.filter(l => l && l.id && !isInTargetMonth(l));
  const scopedCloud = cloudMonthLogs.filter(l => l && l.id && isInTargetMonth(l));
  const cloudIdSet = new Set(scopedCloud.map(l => l.id));

  const uncommittedPending = pendingLogs.filter(p => p && p.id && !cloudIdSet.has(p.id));
  const mergedMap = new Map<string, EarlyCheckoutLog>();

  for (const log of otherMonthLocal) mergedMap.set(log.id, log);
  for (const log of scopedCloud) mergedMap.set(log.id, log);
  for (const log of uncommittedPending) mergedMap.set(log.id, log);

  return Array.from(mergedMap.values()).sort(
    (a, b) => new Date(b.checkoutTimestamp).getTime() - new Date(a.checkoutTimestamp).getTime()
  );
}

/**
 * Berlangganan (realtime subscription) ke daftar tiket izin hari ini
 * menggunakan bounded query `where('date', '==', dateWIB)` untuk menghemat kuota Firestore Reads.
 */
export function subscribeTodayEarlyCheckoutTickets(
  dateWIB: string,
  callback: (tickets: EarlyCheckoutTicket[]) => void
): Unsubscribe {
  // Panggil langsung dengan data lokal agar responsif seketika
  const initialTickets = getTodayEarlyCheckoutTicketsLocal(dateWIB);
  callback(initialTickets);

  if (!isFirebaseConfigured || !db) {
    return () => {};
  }

  try {
    const colRef = collection(db, resolveCollectionPath(EARLY_CHECKOUT_COLLECTION));
    const todayQuery = query(colRef, where('date', '==', dateWIB));
    const unsubscribe = onSnapshot(
      todayQuery,
      (snapshot) => {
        const cloudTickets: EarlyCheckoutTicket[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as EarlyCheckoutTicket;
          if (data && data.date === dateWIB) {
            cloudTickets.push(data);
          }
        });

        // Anti-zombie data: timpa tiket tanggal ini dengan data cloud yang valid
        const localAll = getAllTicketsFromLocal();
        const nonTodayLocal = localAll.filter(t => t.date !== dateWIB);
        const pendingTickets = getPendingEarlyCheckoutTickets();

        const sortedTodayCloud = mergeScopedTicketsWithPending(cloudTickets, pendingTickets, dateWIB);
        saveAllTicketsToLocal([...sortedTodayCloud, ...nonTodayLocal]);

        callback(sortedTodayCloud);
      },
      (error) => {
        console.warn('[EarlyCheckout] Gagal mendengarkan tiket Firestore, fallback ke lokal:', error);
      }
    );

    return unsubscribe;
  } catch (err) {
    console.warn('[EarlyCheckout] Subscription gagal diinisialisasi:', err);
    return () => {};
  }
}

// ============================================================================
// MODUL LOG PULANG CEPAT (early_checkout_logs) & SINKRONISASI OFFLINE
// ============================================================================

/**
 * Membaca seluruh log pulang cepat dari penyimpanan lokal
 */
export function getAllEarlyCheckoutLogsFromLocal(): EarlyCheckoutLog[] {
  try {
    const raw = localStorage.getItem(LOCAL_LOGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('[EarlyCheckout] Gagal membaca log lokal:', err);
    return [];
  }
}

/**
 * Menyimpan seluruh log pulang cepat ke penyimpanan lokal
 */
export function saveAllEarlyCheckoutLogsToLocal(logs: EarlyCheckoutLog[]): void {
  try {
    localStorage.setItem(LOCAL_LOGS_STORAGE_KEY, JSON.stringify(logs));
  } catch (err) {
    console.error('[EarlyCheckout] Gagal menyimpan log lokal:', err);
  }
}

/**
 * Membaca antrean log offline yang pending
 */
export function getPendingEarlyCheckoutLogs(): EarlyCheckoutLog[] {
  try {
    const raw = localStorage.getItem(PENDING_LOGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('[EarlyCheckout] Gagal membaca pending logs:', err);
    return [];
  }
}

/**
 * Menyimpan antrean log offline yang pending
 */
export function savePendingEarlyCheckoutLogs(logs: EarlyCheckoutLog[]): void {
  try {
    localStorage.setItem(PENDING_LOGS_STORAGE_KEY, JSON.stringify(logs));
  } catch (err) {
    console.error('[EarlyCheckout] Gagal menyimpan pending logs:', err);
  }
}

function addLogToPending(log: EarlyCheckoutLog): void {
  const pending = getPendingEarlyCheckoutLogs().filter(p => p.id !== log.id);
  pending.push(log);
  savePendingEarlyCheckoutLogs(pending);
}

function removeLogFromPending(logId: string): void {
  const pending = getPendingEarlyCheckoutLogs().filter(p => p.id !== logId);
  savePendingEarlyCheckoutLogs(pending);
}

/**
 * Membuat entri log pulang cepat baru secara deterministik & otomatis sinkron
 */
export async function createEarlyCheckoutLog(payload: {
  id?: string;
  attendanceRecordId?: string;
  studentId: string;
  studentName: string;
  nis?: string;
  nisn?: string;
  studentClass: string;
  studentRfidUid?: string;
  date: string;
  entryTime: string;
  entryStatus: 'TEPAT_WAKTU' | 'TERLAMBAT' | 'BELUM_TAP_MASUK' | string;
  checkoutTimestamp: string;
  checkoutTime: string;
  reason: string;
  notes?: string;
  pickupBy?: string;
  parentVerified?: boolean;
  evidenceType?: string;
  approvedByTeacher: string;
  recordedByAccount?: string;
  method: EarlyCheckoutMethod;
  gateName?: string;
  ticketId?: string;
}): Promise<EarlyCheckoutLog> {
  const logId = payload.id || `ecl_${payload.studentId}_${payload.date}`;
  const monthKey = payload.date.slice(0, 7);
  const durationAtSchoolMinutes = calculateDurationAtSchoolMinutes(payload.entryTime, payload.checkoutTime);

  const log: EarlyCheckoutLog = {
    id: logId,
    attendanceRecordId: payload.attendanceRecordId,
    studentId: payload.studentId,
    studentName: payload.studentName,
    nis: payload.nis,
    nisn: payload.nisn,
    studentClass: payload.studentClass,
    studentRfidUid: payload.studentRfidUid,
    date: payload.date,
    monthKey,
    entryTime: payload.entryTime || '-',
    entryStatus: payload.entryStatus,
    checkoutTimestamp: payload.checkoutTimestamp,
    checkoutTime: payload.checkoutTime,
    durationAtSchoolMinutes,
    reason: payload.reason,
    notes: payload.notes || '',
    pickupBy: payload.pickupBy,
    parentVerified: payload.parentVerified,
    evidenceType: payload.evidenceType,
    approvedByTeacher: payload.approvedByTeacher,
    recordedByAccount: payload.recordedByAccount,
    method: payload.method,
    gateName: payload.gateName,
    ticketId: payload.ticketId
  };

  // Simpan ke cache lokal
  const allLogs = getAllEarlyCheckoutLogsFromLocal();
  const updatedLogs = [log, ...allLogs.filter(l => l.id !== log.id)];
  saveAllEarlyCheckoutLogsToLocal(updatedLogs);

  // Simpan ke Firestore atau antrean offline
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  if (isOnline && isFirebaseConfigured && db) {
    try {
      const docRef = doc(db, resolveDocPath(EARLY_CHECKOUT_LOGS_COLLECTION, log.id));
      await setDoc(docRef, sanitizeForFirestore(log), { merge: true });
      removeLogFromPending(log.id);
    } catch (err) {
      console.warn('[EarlyCheckout] Gagal simpan log ke Firestore, simpan ke pending:', err);
      addLogToPending(log);
    }
  } else {
    addLogToPending(log);
  }

  return log;
}

/**
 * Mengirim ulang seluruh log pulang cepat di antrean pending ke Firestore saat online
 */
export async function flushPendingEarlyCheckoutLogs(): Promise<number> {
  if (!isFirebaseConfigured || !db || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return 0;
  }

  const pending = getPendingEarlyCheckoutLogs();
  if (pending.length === 0) return 0;

  let successCount = 0;
  const remaining: EarlyCheckoutLog[] = [];

  for (const log of pending) {
    try {
      const docRef = doc(db, resolveDocPath(EARLY_CHECKOUT_LOGS_COLLECTION, log.id));
      await setDoc(docRef, sanitizeForFirestore(log), { merge: true });
      successCount++;
    } catch (err) {
      console.warn('[EarlyCheckout] Gagal flush log pending:', log.id, err);
      remaining.push(log);
    }
  }

  savePendingEarlyCheckoutLogs(remaining);
  return successCount;
}

// Inisialisasi listener koneksi online satu kali secara aman
let isOnlineListenerAttached = false;
export function initEarlyCheckoutSyncListener(): void {
  if (typeof window === 'undefined' || isOnlineListenerAttached) return;
  isOnlineListenerAttached = true;
  window.addEventListener('online', () => {
    flushPendingEarlyCheckoutTickets().catch(err => {
      console.warn('[EarlyCheckout] Flush pending tickets on online event error:', err);
    });
    flushPendingEarlyCheckoutLogs().catch(err => {
      console.warn('[EarlyCheckout] Flush pending logs on online event error:', err);
    });
  });
}

// Otomatis jalankan inisialisasi listener di lingkungan browser
if (typeof window !== 'undefined') {
  initEarlyCheckoutSyncListener();
}

/**
 * Menghapus log pulang cepat dinonaktifkan demi integritas data presensi
 */
export async function deleteEarlyCheckoutLog(_logId: string): Promise<boolean> {
  return false;
}

/**
 * Menghapus log pulang cepat berdasarkan tautan attendanceRecordId dinonaktifkan demi integritas data presensi
 */
export async function deleteEarlyCheckoutLogByAttendanceId(_attendanceRecordId: string): Promise<boolean> {
  return false;
}

const loadedEarlyCheckoutLogMonths = new Set<string>();

/**
 * Memuat log pulang cepat historis untuk bulan tertentu secara on-demand (`where('monthKey', '==', monthKey)`).
 * Menggabungkan hasil ke cache lokal tanpa membebani listener real-time.
 */
export async function fetchEarlyCheckoutLogsByMonth(
  monthKey: string,
  options?: { force?: boolean }
): Promise<EarlyCheckoutLog[]> {
  const cleanMonth = (monthKey || '').trim().slice(0, 7);
  const currentLocal = getAllEarlyCheckoutLogsFromLocal();
  if (!cleanMonth || !/^\d{4}-\d{2}$/.test(cleanMonth)) {
    return currentLocal;
  }

  if (
    !isFirebaseConfigured ||
    !db ||
    (typeof navigator !== 'undefined' && !navigator.onLine) ||
    (!options?.force && loadedEarlyCheckoutLogMonths.has(cleanMonth))
  ) {
    return currentLocal;
  }

  try {
    const colRef = collection(db, resolveCollectionPath(EARLY_CHECKOUT_LOGS_COLLECTION));
    const monthQuery = query(colRef, where('monthKey', '==', cleanMonth));
    const snapshot = await getDocs(monthQuery);
    const cloudLogs: EarlyCheckoutLog[] = [];
    snapshot.forEach((docSnap) => {
      const data = docSnap.data() as EarlyCheckoutLog;
      if (data && data.id) {
        cloudLogs.push(data);
      }
    });

    loadedEarlyCheckoutLogMonths.add(cleanMonth);
    const merged = mergeScopedLogsWithPending(
      cloudLogs,
      getAllEarlyCheckoutLogsFromLocal(),
      getPendingEarlyCheckoutLogs(),
      cleanMonth
    );
    saveAllEarlyCheckoutLogsToLocal(merged);
    return merged;
  } catch (err) {
    console.warn('[EarlyCheckout] Gagal memuat log bulan historis:', cleanMonth, err);
    return currentLocal;
  }
}

/**
 * Berlangganan (realtime subscription) ke koleksi log pulang cepat untuk bulan aktif
 * menggunakan bounded query `where('monthKey', '==', targetMonthKey)` untuk hemat kuota Firestore Reads.
 */
export function subscribeEarlyCheckoutLogs(
  callback: (logs: EarlyCheckoutLog[]) => void,
  monthKey?: string
): Unsubscribe {
  const targetMonthKey = (monthKey || getLocalTodayDateString().slice(0, 7)).slice(0, 7);

  // Panggil langsung dengan data lokal agar responsif seketika
  const initialLogs = getAllEarlyCheckoutLogsFromLocal();
  callback(initialLogs);

  if (!isFirebaseConfigured || !db) {
    return () => {};
  }

  try {
    const colRef = collection(db, resolveCollectionPath(EARLY_CHECKOUT_LOGS_COLLECTION));
    const monthQuery = query(colRef, where('monthKey', '==', targetMonthKey));
    const unsubscribe = onSnapshot(
      monthQuery,
      (snapshot) => {
        const cloudLogs: EarlyCheckoutLog[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as EarlyCheckoutLog;
          if (data && data.id) {
            cloudLogs.push(data);
          }
        });

        loadedEarlyCheckoutLogMonths.add(targetMonthKey);
        const merged = mergeScopedLogsWithPending(
          cloudLogs,
          getAllEarlyCheckoutLogsFromLocal(),
          getPendingEarlyCheckoutLogs(),
          targetMonthKey
        );

        saveAllEarlyCheckoutLogsToLocal(merged);
        callback(merged);
      },
      (error) => {
        console.warn('[EarlyCheckout] Gagal mendengarkan logs Firestore, fallback ke lokal:', error);
      }
    );

    return unsubscribe;
  } catch (err) {
    console.warn('[EarlyCheckout] Subscription logs gagal diinisialisasi:', err);
    return () => {};
  }
}

// ============================================================================
// MODUL FILTER & ANALITIK AKUMULASI BULANAN
// ============================================================================

/**
 * Filter log berdasarkan tanggal tertentu (YYYY-MM-DD)
 */
export function getEarlyCheckoutLogsByDate(logs: EarlyCheckoutLog[], date: string): EarlyCheckoutLog[] {
  return logs.filter(l => l.date === date);
}

/**
 * Filter log berdasarkan bulan tertentu (YYYY-MM)
 */
export function getEarlyCheckoutLogsByMonth(logs: EarlyCheckoutLog[], monthKey: string): EarlyCheckoutLog[] {
  return logs.filter(l => l.monthKey === monthKey || l.date.startsWith(monthKey));
}

export interface StudentEarlyCheckoutAccumulation {
  studentId: string;
  studentName: string;
  studentClass: string;
  nis?: string;
  nisn?: string;
  totalCount: number;
  riskLevel: 'normal' | 'pantau' | 'evaluasi_bk';
  entries: {
    date: string;
    checkoutTime: string;
    entryTime: string;
    reason: string;
    approvedByTeacher: string;
    method: EarlyCheckoutMethod;
    notes?: string;
  }[];
}

/**
 * Menghitung akumulasi kepulangan awal per siswa dalam satu bulan
 * Menentukan riskLevel:
 * - 'normal' (1x)
 * - 'pantau' (2x)
 * - 'evaluasi_bk' (>= 3x)
 * Diurutkan dari totalCount terbanyak
 */
export function getMonthlyEarlyCheckoutAccumulation(
  logs: EarlyCheckoutLog[], 
  monthKey: string
): StudentEarlyCheckoutAccumulation[] {
  const monthLogs = getEarlyCheckoutLogsByMonth(logs, monthKey);
  const groupMap = new Map<string, StudentEarlyCheckoutAccumulation>();

  for (const log of monthLogs) {
    if (!groupMap.has(log.studentId)) {
      groupMap.set(log.studentId, {
        studentId: log.studentId,
        studentName: log.studentName,
        studentClass: log.studentClass,
        nis: log.nis,
        nisn: log.nisn,
        totalCount: 0,
        riskLevel: 'normal',
        entries: []
      });
    }

    const item = groupMap.get(log.studentId)!;
    item.totalCount += 1;
    item.entries.push({
      date: log.date,
      checkoutTime: log.checkoutTime,
      entryTime: log.entryTime,
      reason: log.reason,
      approvedByTeacher: log.approvedByTeacher,
      method: log.method,
      notes: log.notes
    });
  }

  const result = Array.from(groupMap.values()).map(item => {
    let riskLevel: 'normal' | 'pantau' | 'evaluasi_bk' = 'normal';
    if (item.totalCount >= 3) {
      riskLevel = 'evaluasi_bk';
    } else if (item.totalCount === 2) {
      riskLevel = 'pantau';
    } else {
      riskLevel = 'normal';
    }
    // Urutkan riwayat siswa dari tanggal terbaru
    item.entries.sort((a, b) => `${b.date} ${b.checkoutTime}`.localeCompare(`${a.date} ${a.checkoutTime}`));
    return { ...item, riskLevel };
  });

  return result.sort((a, b) => b.totalCount - a.totalCount);
}

export const earlyCheckoutService = {
  // Tiket
  createEarlyCheckoutTicket,
  cancelEarlyCheckoutTicket,
  consumeEarlyCheckoutTicket,
  subscribeTodayEarlyCheckoutTickets,
  findActiveTicketForStudent,
  getTodayEarlyCheckoutTicketsLocal,
  getAllTicketsFromLocal,
  saveAllTicketsToLocal,
  getPendingEarlyCheckoutTickets,
  savePendingEarlyCheckoutTickets,
  flushPendingEarlyCheckoutTickets,
  // Logs
  createEarlyCheckoutLog,
  deleteEarlyCheckoutLog,
  deleteEarlyCheckoutLogByAttendanceId,
  subscribeEarlyCheckoutLogs,
  flushPendingEarlyCheckoutLogs,
  getAllEarlyCheckoutLogsFromLocal,
  saveAllEarlyCheckoutLogsToLocal,
  getPendingEarlyCheckoutLogs,
  savePendingEarlyCheckoutLogs,
  // Analitik & Filter
  getEarlyCheckoutLogsByDate,
  getEarlyCheckoutLogsByMonth,
  getMonthlyEarlyCheckoutAccumulation,
  calculateDurationAtSchoolMinutes,
  parseTimeToMinutesFlexible
};
