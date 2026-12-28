/**
 * Kiosk Remote Control & Heartbeat Service (Fase 1)
 *
 * Memisahkan dokumen perintah remote (`kiosk_remote_control/active`) dari
 * dokumen jadwal/tampilan (`settings/school_schedule`) untuk mencegah
 * race-condition / last-write-wins, serta menyediakan heartbeat + ACK
 * dari PC Kiosk ke Dashboard Admin secara real-time.
 *
 * ATURAN: Dilarang mengimpor ../lib/storage untuk mencegah circular dependency.
 */

import {
  GateLocation,
  KioskHeartbeat,
  KioskRemoteCommandState,
  KioskRemoteMode,
  SchoolSchedule
} from '../types';
import {
  db,
  doc,
  collection,
  setDoc,
  onSnapshot,
  writeBatch,
  isFirebaseConfigured,
  sanitizeForFirestore,
  resolveCollectionPath,
  resolveDocPath,
  resolveStorageKey,
  Unsubscribe
} from './firestoreCore';

export const KIOSK_REMOTE_CONTROL_COLLECTION = 'kiosk_remote_control';
export const KIOSK_REMOTE_ACTIVE_DOC_ID = 'active';
export const KIOSK_HEARTBEATS_COLLECTION = 'kiosk_heartbeats';

export const KIOSK_HEARTBEAT_INTERVAL_MS = 120_000; // 2 menit (hemat kuota Firestore write ~83%)
export const KIOSK_ONLINE_THRESHOLD_MS = 270_000; // 4,5 menit (2x interval + 30 detik buffer jitter jaringan)

const LOCAL_REMOTE_CONTROL_KEY = resolveStorageKey('kiosk_remote_control_active');
const LOCAL_DEVICE_ID_KEY = resolveStorageKey('kiosk_device_id');

/**
 * Menghasilkan commandId unik untuk pelacakan ACK di PC Kiosk
 */
export function generateRemoteCommandId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `cmd_${Date.now()}_${rand}`;
}

/**
 * Mengembalikan ID dokumen terminal deterministik berdasarkan lokasi gerbang
 * sehingga browser reload / incognito / clear storage tidak menumpuk dokumen duplikat di Firestore.
 */
export function getGateTerminalDeviceId(gateLocation: GateLocation): string {
  return gateLocation === 'pintu_belakang' ? 'kiosk_pintu_belakang' : 'kiosk_pintu_depan';
}

/**
 * Mengambil atau membuat ID perangkat persisten untuk PC Kiosk (legacy fallback)
 */
export function getOrCreateKioskDeviceId(): string {
  if (typeof window === 'undefined') return 'kiosk_ssr';
  try {
    const existing = localStorage.getItem(LOCAL_DEVICE_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,64}$/.test(existing)) {
      return existing;
    }
    const created = `kiosk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(LOCAL_DEVICE_ID_KEY, created);
    return created;
  } catch {
    return `kiosk_mem_${Date.now().toString(36)}`;
  }
}

/**
 * Membaca state remote control terakhir dari cache lokal
 */
export function getLocalRemoteControlState(): KioskRemoteCommandState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LOCAL_REMOTE_CONTROL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as KioskRemoteCommandState;
    if (!parsed || typeof parsed !== 'object' || !parsed.commandId) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Menyimpan state remote control ke cache lokal
 */
export function saveLocalRemoteControlState(state: KioskRemoteCommandState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_REMOTE_CONTROL_KEY, JSON.stringify(state));
  } catch {
    // Ignore localStorage quota/access errors
  }
}

/**
 * Menggabungkan state remote control yang otoritatif ke objek SchoolSchedule
 * tanpa menimpa pengaturan jadwal atau tampilan.
 */
export function mergeRemoteControlIntoSchedule(
  schedule: SchoolSchedule,
  remote: KioskRemoteCommandState | null
): SchoolSchedule {
  if (!remote) return schedule;
  return {
    ...schedule,
    manualScannerLock: Boolean(remote.manualScannerLock),
    manualGateOverride: Boolean(remote.manualGateOverride),
    isKioskLocked:
      remote.isKioskLocked !== undefined ? Boolean(remote.isKioskLocked) : schedule.isKioskLocked,
    kioskRemoteNote: remote.remoteNote !== undefined ? remote.remoteNote : schedule.kioskRemoteNote,
    kioskRemoteUpdatedAt: remote.updatedAt || schedule.kioskRemoteUpdatedAt,
    kioskRemoteUpdatedBy: remote.updatedBy || schedule.kioskRemoteUpdatedBy
  };
}

/**
 * Mengirim perintah remote terisolasi ke dokumen `kiosk_remote_control/active`
 * menggunakan partial merge sehingga tidak menimpa dokumen jadwal (`settings/school_schedule`).
 */
export async function sendKioskRemoteCommand(payload: {
  mode: KioskRemoteMode;
  remoteNote?: string;
  isKioskLocked?: boolean;
  updatedBy: string;
}): Promise<KioskRemoteCommandState> {
  const nowIso = new Date().toISOString();
  const cleanNote = (payload.remoteNote || '').trim();

  const nextState: KioskRemoteCommandState = {
    id: KIOSK_REMOTE_ACTIVE_DOC_ID,
    commandId: generateRemoteCommandId(),
    mode: payload.mode,
    manualScannerLock: payload.mode === 'close',
    manualGateOverride: payload.mode === 'override',
    ...(payload.isKioskLocked !== undefined ? { isKioskLocked: Boolean(payload.isKioskLocked) } : {}),
    remoteNote: cleanNote,
    updatedAt: nowIso,
    updatedBy: (payload.updatedBy || 'Admin').trim().slice(0, 100)
  };

  saveLocalRemoteControlState(nextState);

  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  if (isOnline && isFirebaseConfigured && db) {
    const docRef = doc(db, resolveDocPath(KIOSK_REMOTE_CONTROL_COLLECTION, KIOSK_REMOTE_ACTIVE_DOC_ID));
    await setDoc(docRef, sanitizeForFirestore(nextState), { merge: true });
  }

  return nextState;
}

/**
 * Memperbarui pesan pengumuman layar tutup remote tanpa mengubah mode gerbang.
 */
export async function updateKioskRemoteNote(payload: {
  remoteNote?: string;
  updatedBy: string;
  currentMode: KioskRemoteMode;
}): Promise<KioskRemoteCommandState> {
  return sendKioskRemoteCommand({
    mode: payload.currentMode,
    remoteNote: payload.remoteNote,
    updatedBy: payload.updatedBy
  });
}

/**
 * Berlangganan real-time ke dokumen `kiosk_remote_control/active`.
 */
export function subscribeKioskRemoteControl(
  callback: (state: KioskRemoteCommandState | null) => void
): Unsubscribe {
  const cached = getLocalRemoteControlState();
  if (cached) {
    callback(cached);
  }

  if (!isFirebaseConfigured || !db) {
    return () => {};
  }

  try {
    const docRef = doc(db, resolveDocPath(KIOSK_REMOTE_CONTROL_COLLECTION, KIOSK_REMOTE_ACTIVE_DOC_ID));
    return onSnapshot(
      docRef,
      (docSnap) => {
        if (!docSnap.exists()) {
          callback(null);
          return;
        }
        const raw = docSnap.data() as Partial<KioskRemoteCommandState>;
        if (!raw || !raw.commandId) {
          callback(null);
          return;
        }
        const mode: KioskRemoteMode =
          raw.mode === 'close' || raw.mode === 'override' || raw.mode === 'auto'
            ? raw.mode
            : raw.manualScannerLock
            ? 'close'
            : raw.manualGateOverride
            ? 'override'
            : 'auto';

        const state: KioskRemoteCommandState = {
          id: raw.id || KIOSK_REMOTE_ACTIVE_DOC_ID,
          commandId: String(raw.commandId),
          mode,
          manualScannerLock: Boolean(raw.manualScannerLock),
          manualGateOverride: Boolean(raw.manualGateOverride),
          ...(raw.isKioskLocked !== undefined ? { isKioskLocked: Boolean(raw.isKioskLocked) } : {}),
          remoteNote: typeof raw.remoteNote === 'string' ? raw.remoteNote : '',
          updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
          updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : 'Admin'
        };

        saveLocalRemoteControlState(state);
        callback(state);
      },
      (error) => {
        console.warn('[KioskRemote] Gagal mendengarkan kiosk_remote_control:', error);
      }
    );
  } catch (err) {
    console.warn('[KioskRemote] Gagal inisialisasi subscription remote control:', err);
    return () => {};
  }
}

/**
 * Mengirim heartbeat + ACK dari PC Kiosk ke koleksi `kiosk_heartbeats/{deviceId}`.
 */
export async function sendKioskHeartbeat(
  payload: Omit<KioskHeartbeat, 'lastSeenAt' | 'lastSeenIso'> & {
    lastSeenAt?: number;
    lastSeenIso?: string;
  }
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  const nowMs = payload.lastSeenAt ?? Date.now();
  const heartbeat: KioskHeartbeat = {
    deviceId: payload.deviceId,
    deviceLabel: payload.deviceLabel.slice(0, 120),
    gateLocation: payload.gateLocation,
    lastSeenAt: nowMs,
    lastSeenIso: payload.lastSeenIso ?? new Date(nowMs).toISOString(),
    lastAppliedCommandId: payload.lastAppliedCommandId || '',
    effectivePhase: payload.effectivePhase,
    isKioskClosed: Boolean(payload.isKioskClosed),
    isKioskLocked: Boolean(payload.isKioskLocked),
    manualScannerLock: Boolean(payload.manualScannerLock),
    manualGateOverride: Boolean(payload.manualGateOverride),
    localUnlockOverride: Boolean(payload.localUnlockOverride),
    isOnline: Boolean(payload.isOnline)
  };

  try {
    const docRef = doc(db, resolveDocPath(KIOSK_HEARTBEATS_COLLECTION, heartbeat.deviceId));
    await setDoc(docRef, sanitizeForFirestore(heartbeat), { merge: true });
  } catch (err) {
    // Jangan ganggu operasional scanner RFID jika heartbeat gagal sementara
    console.warn('[KioskHeartbeat] Gagal mengirim heartbeat:', err);
  }
}

/**
 * Berlangganan real-time ke seluruh terminal PC Kiosk di `kiosk_heartbeats`.
 */
export function subscribeKioskHeartbeats(
  callback: (heartbeats: KioskHeartbeat[]) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !db) {
    callback([]);
    return () => {};
  }

  try {
    const colRef = collection(db, resolveCollectionPath(KIOSK_HEARTBEATS_COLLECTION));
    return onSnapshot(
      colRef,
      (snapshot) => {
        const list: KioskHeartbeat[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as Partial<KioskHeartbeat>;
          if (!data || typeof data.lastSeenAt !== 'number') return;
          list.push({
            deviceId: data.deviceId || docSnap.id,
            deviceLabel: data.deviceLabel || 'Terminal Kiosk',
            gateLocation: (data.gateLocation as GateLocation) || 'pintu_depan',
            lastSeenAt: data.lastSeenAt,
            lastSeenIso: data.lastSeenIso || new Date(data.lastSeenAt).toISOString(),
            lastAppliedCommandId: data.lastAppliedCommandId || '',
            effectivePhase: data.effectivePhase || 'masuk',
            isKioskClosed: Boolean(data.isKioskClosed),
            isKioskLocked: Boolean(data.isKioskLocked),
            manualScannerLock: Boolean(data.manualScannerLock),
            manualGateOverride: Boolean(data.manualGateOverride),
            localUnlockOverride: Boolean(data.localUnlockOverride),
            isOnline: Boolean(data.isOnline)
          });
        });
        list.sort((a, b) => b.lastSeenAt - a.lastSeenAt);
        callback(list);
      },
      (error) => {
        console.warn('[KioskHeartbeat] Gagal mendengarkan heartbeats:', error);
        callback([]);
      }
    );
  } catch (err) {
    console.warn('[KioskHeartbeat] Gagal inisialisasi subscription heartbeats:', err);
    callback([]);
    return () => {};
  }
}

/**
 * Mengevaluasi apakah terminal Kiosk dianggap online berdasarkan threshold heartbeat
 */
export function isKioskHeartbeatOnline(
  heartbeat: Pick<KioskHeartbeat, 'lastSeenAt' | 'isOnline'>,
  nowMs: number = Date.now()
): boolean {
  if (!heartbeat.isOnline) return false;
  if (typeof heartbeat.lastSeenAt !== 'number' || Number.isNaN(heartbeat.lastSeenAt)) return false;
  return nowMs - heartbeat.lastSeenAt <= KIOSK_ONLINE_THRESHOLD_MS;
}

/**
 * Mengevaluasi apakah terminal Kiosk sudah menerima & menerapkan commandId terbaru
 */
export function isKioskCommandAcknowledged(
  heartbeat: Pick<KioskHeartbeat, 'lastAppliedCommandId'>,
  activeCommand: Pick<KioskRemoteCommandState, 'commandId'> | null
): boolean {
  if (!activeCommand || !activeCommand.commandId) return true;
  return Boolean(heartbeat.lastAppliedCommandId && heartbeat.lastAppliedCommandId === activeCommand.commandId);
}

/**
 * Mengkonsolidasi daftar heartbeat mentah menjadi maksimal 1 entri representatif per gerbang
 * (`pintu_depan` dan `pintu_belakang`). Prioritas: terminal online, lalu `lastSeenAt` terbaru.
 */
export function consolidateKioskHeartbeats(
  heartbeats: KioskHeartbeat[],
  nowMs: number = Date.now()
): KioskHeartbeat[] {
  const byGate = new Map<GateLocation, KioskHeartbeat>();

  for (const hb of heartbeats) {
    const gate: GateLocation =
      hb.gateLocation === 'pintu_belakang' ? 'pintu_belakang' : 'pintu_depan';
    const existing = byGate.get(gate);
    if (!existing) {
      byGate.set(gate, hb);
      continue;
    }

    const existingOnline = isKioskHeartbeatOnline(existing, nowMs);
    const candidateOnline = isKioskHeartbeatOnline(hb, nowMs);

    if (candidateOnline && !existingOnline) {
      byGate.set(gate, hb);
    } else if (candidateOnline === existingOnline && hb.lastSeenAt > existing.lastSeenAt) {
      byGate.set(gate, hb);
    }
  }

  const orderedGates: GateLocation[] = ['pintu_depan', 'pintu_belakang'];
  const consolidated: KioskHeartbeat[] = [];
  for (const gate of orderedGates) {
    const item = byGate.get(gate);
    if (item) consolidated.push(item);
  }
  return consolidated;
}

/**
 * Menghapus dokumen heartbeat duplikat / legacy yang sudah offline dari Firestore.
 * Aman dipanggil oleh Admin (diizinkan oleh firestore.rules: allow delete: if isAdmin()).
 */
export async function cleanupStaleKioskHeartbeats(
  rawHeartbeats: KioskHeartbeat[],
  nowMs: number = Date.now()
): Promise<number> {
  if (!isFirebaseConfigured || !db || rawHeartbeats.length <= 1) return 0;

  const consolidated = consolidateKioskHeartbeats(rawHeartbeats, nowMs);
  const keepIds = new Set<string>(consolidated.map((h) => h.deviceId));

  // Hapus semua dokumen yang bukan pemenang per gerbang dan sudah offline
  const staleDocs = rawHeartbeats.filter(
    (hb) => !keepIds.has(hb.deviceId) && !isKioskHeartbeatOnline(hb, nowMs)
  );

  if (staleDocs.length === 0) return 0;

  try {
    const batch = writeBatch(db);
    const targets = staleDocs.slice(0, 450);
    for (const stale of targets) {
      const ref = doc(db, resolveDocPath(KIOSK_HEARTBEATS_COLLECTION, stale.deviceId));
      batch.delete(ref);
    }
    await batch.commit();
    return targets.length;
  } catch (err) {
    console.warn('[KioskHeartbeat] Gagal membersihkan heartbeat duplikat:', err);
    return 0;
  }
}

/**
 * Memformat selisih waktu lastSeen menjadi teks relatif berbahasa Indonesia
 */
export function formatLastSeenRelative(lastSeenAt: number, nowMs: number = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - lastSeenAt) / 1000));
  if (diffSec < 10) return 'Baru saja';
  if (diffSec < 60) return `${diffSec} dtk lalu`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay} hari lalu`;
}
