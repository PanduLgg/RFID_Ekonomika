import { 
  Student, 
  Teacher, 
  SchoolSchedule, 
  AttendanceRecord, 
  PairedDailyAttendance,
  AttendanceType,
  AttendanceStatus,
  GateLocation, 
  AttendanceAttemptResult, 
  AttendanceStats, 
  TeacherAttendanceStats, 
  StudentLateRankItem, 
  StudentEarlyRankItem, 
  TeacherLateRankItem,
  TeacherEarlyRankItem,
  Role,
  SystemUser, 
  LateFollowUpAction, 
  LateFollowUpStatus, 
  UserSession,
  DailyAttendanceRecap,
  ClassAttendanceSummary,
  OfflineSyncQueueItem,
  OfflineSyncStatus,
  OfflineSyncSummary,
  AlumniStudent,
  AcademicYearArchive,
  TeacherWorkSummary,
  TeacherMonthlyMatrixData,
  TeacherMonthlyAttendanceSummary,
  EarlyCheckoutMethod
} from '../types';
import { 
  db, 
  auth, 
  getSecondaryAuth, 
  usernameToAuthEmail, 
  handleFirestoreError, 
  OperationType, 
  sanitizeForFirestore, 
  isFirebaseConfigured 
} from './firebase';
import {
  signInWithEmailAndPassword,
  signOut,
  createUserWithEmailAndPassword,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider
} from 'firebase/auth';
import { createNewSession, detectDeviceInfo } from './deviceDetector';
import { getDefaultPermissionsForRole } from './permissions';
import { hashPasswordSHA256, verifyPasswordSHA256, hashKioskPin, verifyKioskPinHash } from './crypto';
import { checkStudentDuplicate, checkTeacherDuplicate, normalizeCode, normalizeName } from './duplicateValidator';
import { 
  collection, 
  doc, 
  setDoc, 
  updateDoc,
  deleteField,
  getDoc,
  getDocs,
  getDocFromServer,
  getDocsFromServer, 
  deleteDoc, 
  onSnapshot, 
  writeBatch,
  query,
  where,
  limit,
  Unsubscribe
} from 'firebase/firestore';
import { createEarlyCheckoutLog, deleteEarlyCheckoutLogByAttendanceId } from '../services/earlyCheckoutService';
import {
  buildParentLookupHash,
  deleteParentStatusForStudent,
  normalizeBirthDate,
  rebuildAllParentStatusIndex,
  upsertParentStatusForStudent
} from '../services/parentStatusService';
import { evaluateOperationalState } from '../services/scheduleService';
import { formatLocalYYYYMMDD } from './dateUtils';
import { initialSystemUsers, initialSchedule, getInitialAttendanceLogs } from '../data/initialData';

export type FirestoreBatchOp =
  | { type: 'set'; ref: any; data: Record<string, unknown>; merge?: boolean }
  | { type: 'delete'; ref: any };

const STORAGE_KEYS = {
  STUDENTS: 'rfid_app_students_v1',
  TEACHERS: 'rfid_app_teachers_v1',
  SCHEDULE: 'rfid_app_schedule_v1',
  ATTENDANCE: 'rfid_app_attendance_v1',
  CLASSES: 'rfid_app_classes_v1',
  SYSTEM_USERS: 'rfid_app_system_users_v1',
  LATE_FOLLOWUPS: 'rfid_app_late_followups_v1',
  DAILY_RECAPS: 'rfid_app_daily_recaps_v1',
  LAST_ACTIVE_DATE: 'rfid_app_last_active_date_v1',
  CLOUD_SYNC_STATUS: 'rfid_app_cloud_sync_v1',
  KIOSK_PIN: 'rfid_app_kiosk_pin_v1',
  KIOSK_LOCKED: 'rfid_app_kiosk_locked_v1',
  CURRENT_SESSION_ID: 'rfid_current_session_id',
  CURRENT_USER_ID: 'rfid_current_user_id',
  OFFLINE_PENDING_QUEUE: 'rfid_offline_pending_queue_v1',
  OFFLINE_SYNC_LOGS: 'rfid_offline_sync_logs_v1',
  SIMULATE_OFFLINE: 'rfid_simulate_offline_mode_v1',
  LAST_SYNC_TIME: 'rfid_last_sync_time_v1',
  ALUMNI: 'rfid_app_alumni_students_v1',
  ACADEMIC_ARCHIVES: 'rfid_app_academic_archives_v1',
  TEACHER_MONTHLY_MATRIX: 'rfid_app_teacher_monthly_matrix_v1',
  THEME: 'rfid_theme_preference_v1',
};

// Date helper for consistent local date calculation (WIB / Indonesian local timezone)
export function getLocalTodayDateString(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Formula ID Dokumen Presensi Deterministik:
 * att_${dateStr}_${rolePrefix}_${cleanEntityId}_${type}
 * Mencegah tap ganda lintas gerbang atau tabrakan ID secara multi-perangkat.
 */
export function buildDeterministicAttendanceId(
  dateStr: string,
  rolePrefix: 'STD' | 'TCH',
  entityId: string,
  type: string
): string {
  const cleanId = String(entityId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 80);
  const cleanType = String(type || '').toUpperCase();
  return `att_${dateStr}_${rolePrefix}_${cleanId}_${cleanType}`;
}

export function getIndonesianDayName(dateStr?: string): string {
  const d = dateStr ? new Date(dateStr + 'T00:00:00') : new Date();
  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  return days[d.getDay()] || 'Senin';
}

/**
 * Helper to identify if an attendance record belongs to a TEACHER / PTK.
 * Supports legacy data (backward-compatible) where userType wasn't explicitly saved.
 */
export function isTeacherAttendance(
  record: AttendanceRecord | { userType?: string; teacherId?: string; notes?: string; note?: string; studentName?: string; teacherPosition?: string; rfidUid?: string; studentId?: string } | null | undefined,
  teachers?: Teacher[]
): boolean {
  if (!record) return false;
  const uType = String(record.userType || '').toUpperCase();
  if (uType === 'STUDENT' || uType === 'SISWA') return false;
  if (record.studentId && !record.teacherId && uType !== 'TEACHER' && uType !== 'GURU') return false;
  if (uType === 'TEACHER' || uType === 'GURU') return true;
  if (record.teacherId) return true;

  const notesText = `${record.notes || ''} ${record.note || ''} ${record.studentName || ''} ${record.teacherPosition || ''}`;
  if (notesText.includes('Izin Pulang Awal') || notesText.includes('[Verifikasi:')) {
    return false;
  }
  if (
    notesText.includes('Guru / Tenaga Pendidik') ||
    notesText.includes('Presensi Masuk Guru') ||
    notesText.includes('Presensi Pulang Guru') ||
    notesText.includes('PTK')
  ) {
    return true;
  }

  if (teachers && teachers.length > 0) {
    const cleanUid = (record.rfidUid || '').trim().toUpperCase();
    if (record.teacherId && teachers.some(t => t.id === record.teacherId)) return true;
    if (cleanUid && teachers.some(t => t.rfidUid && t.rfidUid.trim().toUpperCase() === cleanUid)) return true;
  }

  return false;
}

/**
 * Helper to identify if an attendance record belongs to a STUDENT.
 * Guarantees that teacher records are strictly excluded even in legacy or unassigned states.
 */
export function isStudentAttendance(
  record: AttendanceRecord | { userType?: string; teacherId?: string; studentId?: string; nisn?: string; studentName?: string; notes?: string; note?: string; rfidUid?: string } | null | undefined,
  students?: Student[],
  teachers?: Teacher[]
): boolean {
  if (!record) return false;
  const uType = String(record.userType || '').toUpperCase();
  if ((uType === 'STUDENT' || uType === 'SISWA') && !record.teacherId) return true;
  // If it's a teacher record, it can NEVER be a student attendance record
  if (isTeacherAttendance(record, teachers)) return false;

  // Legacy data fallback without userType:
  // Must NOT have teacherId and must NOT have teacher note/indication
  const notesText = `${record.notes || ''} ${record.note || ''}`;
  if (
    notesText.includes('Guru / Tenaga Pendidik') ||
    notesText.includes('Presensi Masuk Guru') ||
    notesText.includes('Presensi Pulang Guru') ||
    notesText.includes('PTK')
  ) {
    return false;
  }

  if (record.studentId) {
    if (students && students.length > 0) {
      return students.some(s => s.id === record.studentId);
    }
    return true;
  }

  if (students && students.length > 0) {
    const cleanUid = (record.rfidUid || '').trim().toUpperCase();
    if (cleanUid && students.some(s => s.rfidUid && s.rfidUid.trim().toUpperCase() === cleanUid)) {
      return true;
    }
  }

  // If studentName exists and is not unknown / deleted student placeholder
  if (
    record.studentName &&
    record.studentName !== '(Data Siswa Kosong / Terhapus)' &&
    !record.studentName.toLowerCase().includes('guru')
  ) {
    return true;
  }

  return false;
}

// In-memory fallback for environments where window.localStorage is restricted or throws SecurityError
const inMemoryStorage = new Map<string, string>();

export function safeStorageGet(key: string): string | null {
  if (inMemoryStorage.has(key)) {
    return inMemoryStorage.get(key) || null;
  }
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(key);
    if (val !== null) {
      inMemoryStorage.set(key, val);
      return val;
    }
    return null;
  } catch {
    return null;
  }
}

export function safeStorageSet(key: string, value: string): void {
  inMemoryStorage.set(key, value);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Tangani QuotaExceededError (batas 5MB localStorage):
    // Jika key adalah ATTENDANCE, pangkas salinan localStorage ke 14 hari terakhir,
    // sementara RAM (inMemoryStorage) tetap menyimpan seluruh data lengkap tanpa kehilangan.
    if (key === STORAGE_KEYS.ATTENDANCE) {
      try {
        const parsed = JSON.parse(value);
        if (Array.isArray(parsed)) {
          const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
          const fourteenDaysAgoStr = getLocalTodayDateString(fourteenDaysAgo);
          const pruned = parsed.filter((r: any) => !r.dateFormatted || r.dateFormatted >= fourteenDaysAgoStr);
          window.localStorage.setItem(key, JSON.stringify(pruned));
        }
      } catch {
        // Tetap aman di inMemoryStorage
      }
    }
  }
}

export function safeStorageRemove(key: string): void {
  inMemoryStorage.delete(key);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {}
}

// BroadcastChannel for cross-tab & cross-window instant real-time synchronization with try-catch guard
let syncChannel: BroadcastChannel | null = null;
try {
  if (typeof window !== 'undefined' && typeof window.BroadcastChannel === 'function') {
    syncChannel = new BroadcastChannel('rfid_attendance_sync_channel');
  }
} catch (e) {
  console.warn('BroadcastChannel not available or restricted:', e);
  syncChannel = null;
}

export const SESSION_MAX_DURATION_MS = 60 * 60 * 1000; // 1 Jam Maksimal (60 menit)
export const MAX_ACTIVE_DEVICES_PER_ACCOUNT = 2; // Maksimal 2 perangkat per akun

let isFirestoreInitialized = false;
let currentSyncMode: 'none' | 'public_kiosk' | 'mobile_parent' | 'staff' = 'none';
let unsubscribers: Unsubscribe[] = [];
let activePublicSyncDate: string | null = null;
let publicRecordsUnsubscriber: Unsubscribe | null = null;
let lastPublicSyncCallback: ((status: 'connected' | 'offline' | 'synced') => void) | undefined;

export interface DatabaseBackup {
  appVersion: string;
  exportDate: string;
  schoolName: string;
  counts: {
    students: number;
    teachers: number;
    classes: number;
    attendanceRecords: number;
    systemUsers?: number;
  };
  data: {
    students: Student[];
    teachers: Teacher[];
    classes: string[];
    schedule: SchoolSchedule;
    attendanceRecords: AttendanceRecord[];
    systemUsers?: SystemUser[];
  };
}

export class AttendanceStorage {
  private static isCloudConnected = isFirebaseConfigured;
  private static autoRolloverLocks = new Set<string>();

  /**
   * Helper eksekusi batch Firestore bertahap (chunked batch).
   * Memecah operasi per 400 dokumen (di bawah batas keras 500 ops Firestore)
   * agar aman memproses ribuan data tanpa error quota / limit.
   */
  static async commitBatchOperations(ops: FirestoreBatchOp[], chunkSize: number = 400): Promise<void> {
    if (!isFirebaseConfigured || ops.length === 0 || !db) return;

    for (let i = 0; i < ops.length; i += chunkSize) {
      const chunk = ops.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const op of chunk) {
        if (op.type === 'delete') {
          batch.delete(op.ref);
        } else {
          batch.set(op.ref, op.data, { merge: op.merge ?? true });
        }
      }
      await batch.commit();
    }
  }

  /**
   * Operasi incremental upsert siswa aman untuk multi-admin (tidak menghapus siswa lain).
   */
  static async upsertStudentsBatch(targetStudents: Student[]): Promise<Student[]> {
    if (!targetStudents || targetStudents.length === 0) return this.getStudents();

    const timestamp = new Date().toISOString();
    const prepared = targetStudents.map(s => ({
      ...s,
      updatedAt: s.updatedAt || timestamp
    }));

    // Merge by id ke data lokal
    const currentStudents = this.getStudents();
    const updateMap = new Map(prepared.map(s => [s.id, s]));
    const merged: Student[] = [];

    for (const existing of currentStudents) {
      if (updateMap.has(existing.id)) {
        merged.push(updateMap.get(existing.id)!);
        updateMap.delete(existing.id);
      } else {
        merged.push(existing);
      }
    }
    for (const remaining of updateMap.values()) {
      merged.push(remaining);
    }

    safeStorageSet(STORAGE_KEYS.STUDENTS, JSON.stringify(merged));
    this.broadcastSync('STUDENTS_UPDATED');

    if (!this.isNetworkOnline()) {
      for (const s of prepared) {
        this.addToSyncQueue({
          id: s.id,
          entity: 'STUDENT',
          action: 'UPDATE',
          payload: s,
          timestamp: s.updatedAt || timestamp,
          retryCount: 0,
          isOfflineCreated: true
        });
      }
    } else {
      try {
        const ops: FirestoreBatchOp[] = prepared.map(s => ({
          type: 'set',
          ref: doc(db, 'students', s.id),
          data: sanitizeForFirestore(s),
          merge: true
        }));
        await this.commitBatchOperations(ops);
        void rebuildAllParentStatusIndex(prepared, this.getAttendanceRecords());
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'students/upsertBatch');
        for (const s of prepared) {
          this.addToSyncQueue({
            id: s.id,
            entity: 'STUDENT',
            action: 'UPDATE',
            payload: s,
            timestamp: s.updatedAt || timestamp,
            retryCount: 0,
            lastError: err instanceof Error ? err.message : String(err),
            isOfflineCreated: true
          });
        }
      }
    }

    return merged;
  }

  /**
   * Operasi incremental upsert guru aman untuk multi-admin (tidak menghapus guru lain).
   */
  static async upsertTeachersBatch(targetTeachers: Teacher[]): Promise<Teacher[]> {
    if (!targetTeachers || targetTeachers.length === 0) return this.getTeachers();

    const timestamp = new Date().toISOString();
    const prepared = targetTeachers.map(t => ({
      ...t,
      updatedAt: t.updatedAt || timestamp
    }));

    // Merge by id ke data lokal
    const currentTeachers = this.getTeachers();
    const updateMap = new Map(prepared.map(t => [t.id, t]));
    const merged: Teacher[] = [];

    for (const existing of currentTeachers) {
      if (updateMap.has(existing.id)) {
        merged.push(updateMap.get(existing.id)!);
        updateMap.delete(existing.id);
      } else {
        merged.push(existing);
      }
    }
    for (const remaining of updateMap.values()) {
      merged.push(remaining);
    }

    safeStorageSet(STORAGE_KEYS.TEACHERS, JSON.stringify(merged));
    this.broadcastSync('TEACHERS_UPDATED');

    if (!this.isNetworkOnline()) {
      for (const t of prepared) {
        this.addToSyncQueue({
          id: t.id,
          entity: 'TEACHER',
          action: 'UPDATE',
          payload: t,
          timestamp: t.updatedAt || timestamp,
          retryCount: 0,
          isOfflineCreated: true
        });
      }
    } else {
      try {
        const ops: FirestoreBatchOp[] = prepared.map(t => ({
          type: 'set',
          ref: doc(db, 'teachers', t.id),
          data: sanitizeForFirestore(t),
          merge: true
        }));
        await this.commitBatchOperations(ops);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'teachers/upsertBatch');
        for (const t of prepared) {
          this.addToSyncQueue({
            id: t.id,
            entity: 'TEACHER',
            action: 'UPDATE',
            payload: t,
            timestamp: t.updatedAt || timestamp,
            retryCount: 0,
            lastError: err instanceof Error ? err.message : String(err),
            isOfflineCreated: true
          });
        }
      }
    }

    return merged;
  }

  // --- STOP CLOUD SYNC (UNSUBSCRIBE ALL LISTENERS) ---
  static stopCloudSync() {
    if (publicRecordsUnsubscriber) {
      try {
        publicRecordsUnsubscriber();
      } catch (e) {
        console.warn('Error unsubscribing public records listener:', e);
      }
      publicRecordsUnsubscriber = null;
    }
    if (unsubscribers && unsubscribers.length > 0) {
      unsubscribers.forEach(unsub => {
        try {
          unsub();
        } catch (e) {
          console.warn('Error unsubscribing Firestore listener:', e);
        }
      });
      unsubscribers = [];
    }
    isFirestoreInitialized = false;
    currentSyncMode = 'none';
    activePublicSyncDate = null;
    this.isCloudConnected = false;
  }

  /**
   * Memasang listener real-time `attendance_records` khusus untuk 1 tanggal pada mode Kiosk Publik.
   * Dipisah agar dapat di-rebind otomatis saat pergantian hari (00:00) tanpa refresh browser.
   */
  private static attachPublicTodayRecordsListener(
    todayDateStr: string,
    onSyncChange?: (status: 'connected' | 'offline' | 'synced') => void
  ): void {
    if (!isFirebaseConfigured || !db) return;

    if (publicRecordsUnsubscriber) {
      try {
        publicRecordsUnsubscriber();
      } catch (e) {
        console.warn('Error detaching previous public records listener:', e);
      }
      publicRecordsUnsubscriber = null;
    }

    activePublicSyncDate = todayDateStr;
    const recordsCol = query(
      collection(db, 'attendance_records'),
      where('dateFormatted', '==', todayDateStr)
    );

    publicRecordsUnsubscriber = onSnapshot(recordsCol, (snapshot) => {
      if (!snapshot.metadata.fromCache && this.isCloudConnected === false) {
        this.isCloudConnected = true;
        this.broadcastSync('NETWORK_STATUS_CHANGED', { isOnline: true });
      }
      const cloudRecords: AttendanceRecord[] = [];
      if (!snapshot.empty) {
        snapshot.forEach(docSnap => {
          const data = docSnap.data() as AttendanceRecord;
          if (data && data.id) {
            cloudRecords.push(data);
          }
        });
      }

      const pendingQueue = this.getPendingSyncQueue();
      const pendingRecordIds = new Set(
        pendingQueue.filter(q => q.entity === 'ATTENDANCE_RECORD' && q.action !== 'DELETE').map(q => q.id)
      );
      const currentLocal = this.getAttendanceRecords();
      const pendingLocal = currentLocal.filter(
        r => r.dateFormatted === todayDateStr && pendingRecordIds.has(r.id)
      );

      const mergedMap = new Map<string, AttendanceRecord>();
      cloudRecords.forEach(r => mergedMap.set(r.id, r));
      pendingLocal.forEach(r => mergedMap.set(r.id, r));

      const finalList = Array.from(mergedMap.values());
      finalList.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      this.saveAttendanceRecords(finalList);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'attendance_records');
      this.isCloudConnected = false;
      if (onSyncChange) onSyncChange('offline');
    });
  }

  /**
   * Memperbarui listener tanggal aktif pada Kiosk Publik jika tanggal sudah berganti (midnight rollover).
   */
  static rebindPublicKioskDateIfNeeded(newDateStr?: string): boolean {
    if (typeof window === 'undefined' || !isFirebaseConfigured) return false;
    if (!isFirestoreInitialized || currentSyncMode !== 'public_kiosk') return false;

    const targetDate = newDateStr || getLocalTodayDateString();
    if (activePublicSyncDate === targetDate && publicRecordsUnsubscriber) {
      return false;
    }

    console.log(`[Public Kiosk Sync] Rebinding attendance_records listener: ${activePublicSyncDate || '-'} -> ${targetDate}`);
    this.attachPublicTodayRecordsListener(targetDate, lastPublicSyncCallback);
    return true;
  }

  /**
   * Memulihkan listener Kiosk Publik secara otomatis jika koneksi sempat jatuh ke offline/error
   * atau tanggal telah berganti tanpa refresh browser.
   */
  static ensureCloudSyncHealthy(): void {
    if (typeof window === 'undefined' || !isFirebaseConfigured || !this.isNetworkOnline()) return;

    if (currentSyncMode === 'public_kiosk' && isFirestoreInitialized) {
      const today = getLocalTodayDateString();
      if (activePublicSyncDate !== today) {
        this.rebindPublicKioskDateIfNeeded(today);
        return;
      }
      if (!this.isCloudConnected) {
        console.log('[Public Kiosk Sync] Recovering disconnected listeners after network restore...');
        const savedCb = lastPublicSyncCallback;
        this.stopCloudSync();
        this.initPublicKioskSync(savedCb);
      }
    }
  }

  /**
   * Mode Sinkronisasi Ringan untuk Portal Orang Tua di Mobile (`/kiosk` < 1024px):
   * Hanya mendengarkan `settings/school_schedule` (jadwal hari ini) tanpa mengunduh
   * daftar seluruh siswa, guru, maupun live feed absensi.
   */
  static initMobileParentSync(
    onSyncChange?: (status: 'connected' | 'offline' | 'synced') => void
  ) {
    if (typeof window === 'undefined') return;

    if (!isFirebaseConfigured) {
      this.isCloudConnected = false;
      this.checkAndProcessDayRollover();
      if (onSyncChange) onSyncChange('offline');
      return;
    }

    if (isFirestoreInitialized && (currentSyncMode === 'mobile_parent' || currentSyncMode === 'public_kiosk' || currentSyncMode === 'staff')) {
      return;
    }

    if (isFirestoreInitialized) {
      this.stopCloudSync();
    }
    isFirestoreInitialized = true;
    currentSyncMode = 'mobile_parent';

    try {
      const settingsDoc = doc(db, 'settings', 'school_schedule');
      const unsubSettings = onSnapshot(settingsDoc, (docSnap) => {
        const isFromCache = Boolean((docSnap as any)?.metadata?.fromCache);
        if (!isFromCache && this.isCloudConnected === false) {
          this.isCloudConnected = true;
          this.broadcastSync('NETWORK_STATUS_CHANGED', { isOnline: true });
        }
        if (docSnap.exists()) {
          const rawCloudSchedule = docSnap.data() as Partial<SchoolSchedule>;
          const normalizedCloudSchedule = this.normalizeSchedule(rawCloudSchedule);
          safeStorageSet(STORAGE_KEYS.SCHEDULE, JSON.stringify(normalizedCloudSchedule));
          this.broadcastSync('SCHEDULE_UPDATED', normalizedCloudSchedule);
          if (onSyncChange) onSyncChange('synced');
        }
      }, (err) => {
        handleFirestoreError(err, OperationType.GET, 'settings/school_schedule');
        this.isCloudConnected = false;
        if (onSyncChange) onSyncChange('offline');
      });

      unsubscribers = [unsubSettings];
      this.isCloudConnected = true;
      this.broadcastSync('NETWORK_STATUS_CHANGED', { isOnline: this.isNetworkOnline() });
      this.checkAndProcessDayRollover();
      if (onSyncChange) onSyncChange('connected');
    } catch (err) {
      console.warn('Mobile Parent Firestore sync fallback:', err);
      this.isCloudConnected = false;
      if (onSyncChange) onSyncChange('offline');
    }
  }

  /**
   * Memperbarui 1 dokumen `parent_status/{lookupHash}` berdasarkan record presensi siswa terbaru.
   */
  static syncParentStatusForRecord(record: AttendanceRecord): void {
    if (!record || record.userType === 'TEACHER') return;
    const students = this.getStudents();
    const cleanUid = (record.rfidUid || '').trim().toUpperCase();
    const student = students.find(
      s =>
        (record.studentId && s.id === record.studentId) ||
        (cleanUid && s.rfidUid && s.rfidUid.trim().toUpperCase() === cleanUid)
    );
    if (!student || !student.nisn || !student.birthDate) return;
    void upsertParentStatusForStudent(student, this.getAttendanceRecords(), {
      todayDateStr: record.dateFormatted || this.getTodayDate()
    });
  }

  // --- INITIALIZE PUBLIC KIOSK CLOUD SYNC (READ-ONLY COLLECTIONS, NO STAFF SESSION REQUIRED) ---
  static initPublicKioskSync(
    onSyncChange?: (status: 'connected' | 'offline' | 'synced') => void
  ) {
    if (typeof window === 'undefined') return;

    if (!isFirebaseConfigured) {
      this.isCloudConnected = false;
      this.checkAndProcessDayRollover();
      if (onSyncChange) onSyncChange('offline');
      return;
    }

    // Jika sudah berjalan dalam mode public_kiosk atau staff, jangan re-subscribe berulang
    if (isFirestoreInitialized && (currentSyncMode === 'public_kiosk' || currentSyncMode === 'staff')) {
      if (currentSyncMode === 'public_kiosk') {
        this.rebindPublicKioskDateIfNeeded();
      }
      return;
    }

    if (isFirestoreInitialized) {
      this.stopCloudSync();
    }
    isFirestoreInitialized = true;
    currentSyncMode = 'public_kiosk';
    lastPublicSyncCallback = onSyncChange;

    try {
      // 1. Subscribe to Students Collection (Read-Only, NO cloud seeding in public mode)
      const studentsCol = collection(db, 'students');
      const unsubStudents = onSnapshot(studentsCol, (snapshot) => {
        if (!snapshot.metadata.fromCache && this.isCloudConnected === false) {
          this.isCloudConnected = true;
          this.broadcastSync('NETWORK_STATUS_CHANGED', { isOnline: true });
        }
        if (!snapshot.empty) {
          const cloudStudents: Student[] = [];
          snapshot.forEach(docSnap => {
            const data = docSnap.data() as Student;
            const studentId = data?.id || docSnap.id;
            if (data && studentId && data.name) {
              cloudStudents.push({ ...data, id: studentId });
            }
          });
          safeStorageSet(STORAGE_KEYS.STUDENTS, JSON.stringify(cloudStudents));
          this.broadcastSync('STUDENTS_UPDATED');
          this.autoHealAttendanceRecords();
          if (onSyncChange) onSyncChange('synced');
        }
      }, (err) => {
        handleFirestoreError(err, OperationType.GET, 'students');
        this.isCloudConnected = false;
        if (onSyncChange) onSyncChange('offline');
      });

      // 2. Subscribe to Teachers Collection (Read-Only, NO cloud seeding in public mode)
      const teachersCol = collection(db, 'teachers');
      const unsubTeachers = onSnapshot(teachersCol, (snapshot) => {
        if (!snapshot.empty) {
          const cloudTeachers: Teacher[] = [];
          snapshot.forEach(docSnap => {
            const data = docSnap.data() as Teacher;
            const teacherId = data?.id || docSnap.id;
            if (data && teacherId && data.name) {
              cloudTeachers.push({ ...data, id: teacherId });
            }
          });
          safeStorageSet(STORAGE_KEYS.TEACHERS, JSON.stringify(cloudTeachers));
          this.broadcastSync('TEACHERS_UPDATED');
          this.autoHealAttendanceRecords();
        }
      }, (err) => {
        handleFirestoreError(err, OperationType.GET, 'teachers');
      });

      // 3. Subscribe to School Schedule Settings (Read-Only, NO cloud seeding in public mode)
      const settingsDoc = doc(db, 'settings', 'school_schedule');
      const unsubSettings = onSnapshot(settingsDoc, (docSnap) => {
        const isFromCache = Boolean((docSnap as any)?.metadata?.fromCache);
        if (!isFromCache && this.isCloudConnected === false) {
          this.isCloudConnected = true;
          this.broadcastSync('NETWORK_STATUS_CHANGED', { isOnline: true });
        }
        if (docSnap.exists()) {
          const rawCloudSchedule = docSnap.data() as Partial<SchoolSchedule>;
          const normalizedCloudSchedule = this.normalizeSchedule(rawCloudSchedule);
          safeStorageSet(STORAGE_KEYS.SCHEDULE, JSON.stringify(normalizedCloudSchedule));
          this.broadcastSync('SCHEDULE_UPDATED', normalizedCloudSchedule);
        }
      }, (err) => {
        handleFirestoreError(err, OperationType.GET, 'settings/school_schedule');
      });

      // 4. Subscribe to Today's Attendance Records Only (Live Feed Kiosk & Parent Monitor)
      const todayDateStr = getLocalTodayDateString();
      this.attachPublicTodayRecordsListener(todayDateStr, onSyncChange);

      // NOTE: Deliberately EXCLUDES system_users, late_followups, daily_attendance_recap,
      // alumni_data, academic_archives, and teacher_monthly_matrix in public kiosk mode.
      unsubscribers = [
        unsubStudents,
        unsubTeachers,
        unsubSettings
      ];
      this.isCloudConnected = true;
      this.broadcastSync('NETWORK_STATUS_CHANGED', { isOnline: this.isNetworkOnline() });
      this.checkAndProcessDayRollover();

      if (onSyncChange) onSyncChange('connected');
    } catch (err) {
      console.warn('Public Kiosk Firestore sync fallback:', err);
      this.isCloudConnected = false;
      if (onSyncChange) onSyncChange('offline');
    }
  }

  // --- INITIALIZE CLOUD SYNC WITH FIRESTORE (MULTI-DEVICE REAL-TIME PERSISTENCE) ---
  static initCloudSync(
    onSyncChange?: (status: 'connected' | 'offline' | 'synced') => void,
    authProfile?: { uid: string; role: Role }
  ) {
    if (typeof window === 'undefined') return;

    // Jika Firebase belum dikonfigurasi di environment variables, berjalan dalam mode lokal murni
    if (!isFirebaseConfigured) {
      this.isCloudConnected = false;
      this.checkAndProcessDayRollover();
      if (onSyncChange) onSyncChange('offline');
      return;
    }

    // JANGAN jalankan listener onSnapshot ke Firestore jika auth.currentUser bernilai null (agar tidak terjadi PERMISSION_DENIED sebelum login)
    if (!auth.currentUser) {
      return;
    }

    if (isFirestoreInitialized) {
      this.stopCloudSync();
    }
    isFirestoreInitialized = true;
    currentSyncMode = 'staff';

    try {
      // 1. Subscribe to Students Collection
      let hasSeededStudentsOnce = false;
      const studentsCol = collection(db, 'students');
      const unsubStudents = onSnapshot(studentsCol, (snapshot) => {
        if (!snapshot.metadata.fromCache && this.isCloudConnected === false) {
          this.isCloudConnected = true;
          this.broadcastSync('NETWORK_STATUS_CHANGED', { isOnline: true });
        }
        if (!snapshot.empty) {
          const cloudStudentsMap = new Map<string, Student>();
          snapshot.forEach(docSnap => {
            const data = docSnap.data() as Student;
            const studentId = data?.id || docSnap.id;
            if (data && studentId && data.name) {
              cloudStudentsMap.set(studentId, { ...data, id: studentId });
            }
          });

          // Smart merge: preserve local changes if pending sync or newer updatedAt
          const localStudents = this.getStudents();
          const pendingQueue = this.getPendingSyncQueue().filter(q => q.entity === 'STUDENT');
          const pendingUpsertIds = new Set(pendingQueue.filter(q => q.action !== 'DELETE').map(q => q.id));
          const pendingDeleteIds = new Set(pendingQueue.filter(q => q.action === 'DELETE').map(q => q.id));

          const merged: Student[] = [];
          for (const local of localStudents) {
            if (pendingDeleteIds.has(local.id)) continue;
            const cloud = cloudStudentsMap.get(local.id);
            if (!cloud) {
              if (pendingUpsertIds.has(local.id)) {
                merged.push(local);
              }
            } else {
              if (pendingUpsertIds.has(local.id)) {
                merged.push(local);
              } else if (local.updatedAt && cloud.updatedAt) {
                merged.push(new Date(local.updatedAt) >= new Date(cloud.updatedAt) ? local : cloud);
              } else {
                merged.push(cloud);
              }
              cloudStudentsMap.delete(local.id);
            }
          }

          for (const cloud of cloudStudentsMap.values()) {
            if (!pendingDeleteIds.has(cloud.id)) {
              merged.push(cloud);
            }
          }

          safeStorageSet(STORAGE_KEYS.STUDENTS, JSON.stringify(merged));
          this.broadcastSync('STUDENTS_UPDATED');
          this.autoHealAttendanceRecords();
          if (onSyncChange) onSyncChange('synced');
        } else if (!hasSeededStudentsOnce && !snapshot.metadata.fromCache) {
          hasSeededStudentsOnce = true;
          const localStudents = this.getStudents();
          if (localStudents.length > 0) {
            this.seedStudentsToCloud(localStudents);
          }
        }
      }, (err) => {
        handleFirestoreError(err, OperationType.GET, 'students');
        this.isCloudConnected = false;
        if (onSyncChange) onSyncChange('offline');
      });

      // 2. Subscribe to Teachers Collection
      let hasSeededTeachersOnce = false;
      const teachersCol = collection(db, 'teachers');
      const unsubTeachers = onSnapshot(teachersCol, (snapshot) => {
        if (!snapshot.empty) {
          const cloudTeachersMap = new Map<string, Teacher>();
          snapshot.forEach(docSnap => {
            const data = docSnap.data() as Teacher;
            const teacherId = data?.id || docSnap.id;
            if (data && teacherId && data.name) {
              cloudTeachersMap.set(teacherId, { ...data, id: teacherId });
            }
          });

          // Smart merge: preserve local changes if pending sync or newer updatedAt
          const localTeachers = this.getTeachers();
          const pendingQueue = this.getPendingSyncQueue().filter(q => q.entity === 'TEACHER');
          const pendingUpsertIds = new Set(pendingQueue.filter(q => q.action !== 'DELETE').map(q => q.id));
          const pendingDeleteIds = new Set(pendingQueue.filter(q => q.action === 'DELETE').map(q => q.id));

          const merged: Teacher[] = [];
          for (const local of localTeachers) {
            if (pendingDeleteIds.has(local.id)) continue;
            const cloud = cloudTeachersMap.get(local.id);
            if (!cloud) {
              if (pendingUpsertIds.has(local.id)) {
                merged.push(local);
              }
            } else {
              if (pendingUpsertIds.has(local.id)) {
                merged.push(local);
              } else if (local.updatedAt && cloud.updatedAt) {
                merged.push(new Date(local.updatedAt) >= new Date(cloud.updatedAt) ? local : cloud);
              } else {
                merged.push(cloud);
              }
              cloudTeachersMap.delete(local.id);
            }
          }

          for (const cloud of cloudTeachersMap.values()) {
            if (!pendingDeleteIds.has(cloud.id)) {
              merged.push(cloud);
            }
          }

          safeStorageSet(STORAGE_KEYS.TEACHERS, JSON.stringify(merged));
          this.broadcastSync('TEACHERS_UPDATED');
          this.autoHealAttendanceRecords();
        } else if (!hasSeededTeachersOnce && !snapshot.metadata.fromCache) {
          hasSeededTeachersOnce = true;
          const localTeachers = this.getTeachers();
          if (localTeachers.length > 0) {
            this.seedTeachersToCloud(localTeachers);
          }
        }
      }, (err) => {
        handleFirestoreError(err, OperationType.GET, 'teachers');
      });

      // 3. Subscribe to Classes Collection
      let hasSeededClassesOnce = false;
      const classesCol = collection(db, 'classes');
      const unsubClasses = onSnapshot(classesCol, (snapshot) => {
        if (!snapshot.empty) {
          const cloudClasses: string[] = [];
          snapshot.forEach(docSnap => {
            const data = docSnap.data();
            if (data?.name) cloudClasses.push(data.name);
          });
          const sorted = Array.from(new Set(cloudClasses)).sort();
          safeStorageSet(STORAGE_KEYS.CLASSES, JSON.stringify(sorted));
          this.broadcastSync('CLASSES_UPDATED', sorted);
        } else if (!hasSeededClassesOnce && !snapshot.metadata.fromCache) {
          hasSeededClassesOnce = true;
          const localClasses = this.getClasses();
          if (localClasses.length > 0) {
            this.seedClassesToCloud(localClasses);
          }
        }
      }, (err) => {
        handleFirestoreError(err, OperationType.GET, 'classes');
      });

      // 4. Subscribe to Settings / Schedule
      let hasSyncedScheduleOnce = false;
      const settingsDoc = doc(db, 'settings', 'school_schedule');
      const unsubSettings = onSnapshot(settingsDoc, (docSnap) => {
        const isFromCache = Boolean((docSnap as any)?.metadata?.fromCache);
        if (!isFromCache && this.isCloudConnected === false) {
          this.isCloudConnected = true;
          this.broadcastSync('NETWORK_STATUS_CHANGED', { isOnline: true });
        }
        if (docSnap.exists()) {
          const rawCloudSchedule = docSnap.data() as Partial<SchoolSchedule>;
          const normalizedCloudSchedule = this.normalizeSchedule(rawCloudSchedule);
          safeStorageSet(STORAGE_KEYS.SCHEDULE, JSON.stringify(normalizedCloudSchedule));
          this.broadcastSync('SCHEDULE_UPDATED', normalizedCloudSchedule);
        } else if (!hasSyncedScheduleOnce && !isFromCache) {
          hasSyncedScheduleOnce = true;
          getDocFromServer(settingsDoc).then(serverSnap => {
            if (!serverSnap.exists()) {
              const localSchedule = this.getSchedule();
              this.syncScheduleToCloud(localSchedule);
            }
          }).catch(() => {
            // Offline / error: do not overwrite
          });
        }
      }, (err) => {
        handleFirestoreError(err, OperationType.GET, 'settings/school_schedule');
      });

      // 5. Subscribe to Attendance Records (Real-time Tap Log Sync Across Devices - bounded to last 7 days)
      const cutoffDateStr = getLocalTodayDateString(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000));
      const recordsCol = query(
        collection(db, 'attendance_records'),
        where('dateFormatted', '>=', cutoffDateStr)
      );
      const unsubRecords = onSnapshot(recordsCol, (snapshot) => {
        if (!snapshot.metadata.fromCache && this.isCloudConnected === false) {
          this.isCloudConnected = true;
          this.broadcastSync('NETWORK_STATUS_CHANGED', { isOnline: true });
        }
        const cloudRecords: AttendanceRecord[] = [];
        if (!snapshot.empty) {
          snapshot.forEach(docSnap => {
            const data = docSnap.data() as AttendanceRecord;
            if (data && data.id) {
              cloudRecords.push(data);
            }
          });
        }

        // Merge with locally pending offline records and preserve older historical records
        const pendingQueue = this.getPendingSyncQueue();
        const pendingRecordIds = new Set(
          pendingQueue.filter(q => q.entity === 'ATTENDANCE_RECORD' && q.action !== 'DELETE').map(q => q.id)
        );
        const pendingDeleteRecordIds = new Set(
          pendingQueue.filter(q => q.entity === 'ATTENDANCE_RECORD' && q.action === 'DELETE').map(q => q.id)
        );

        const currentLocal = this.getAttendanceRecords();
        // Pertahankan record historis lokal di luar jendela 7 hari (yang dimuat on-demand)
        const historicalLocal = currentLocal.filter(
          r => r.dateFormatted && r.dateFormatted < cutoffDateStr && !pendingDeleteRecordIds.has(r.id)
        );
        const pendingLocal = currentLocal.filter(
          r => pendingRecordIds.has(r.id) && !pendingDeleteRecordIds.has(r.id)
        );

        const mergedMap = new Map<string, AttendanceRecord>();
        // Masukkan data historis yang sudah ada
        historicalLocal.forEach(r => mergedMap.set(r.id, r));
        // Masukkan record cloud 7 hari terakhir (kecuali yang sedang dalam antrean hapus)
        cloudRecords.forEach(r => {
          if (!pendingDeleteRecordIds.has(r.id)) {
            mergedMap.set(r.id, r);
          }
        });
        // Masukkan pending local records yang belum terkirim ke cloud
        pendingLocal.forEach(r => {
          if (!pendingDeleteRecordIds.has(r.id)) {
            mergedMap.set(r.id, r);
          }
        });

        const finalList = Array.from(mergedMap.values());
        finalList.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        this.saveAttendanceRecords(finalList);
      }, (err) => {
        handleFirestoreError(err, OperationType.GET, 'attendance_records');
        this.isCloudConnected = false;
        if (onSyncChange) onSyncChange('offline');
      });

      // 6. Subscribe to System Users (Admin gets full collection, Staff/Kiosk gets only own document)
      let unsubUsers: Unsubscribe;
      const activeUid = authProfile?.uid || auth.currentUser?.uid;
      const activeRole = authProfile?.role;

      if (activeRole === 'admin') {
        const usersCol = collection(db, 'system_users');
        unsubUsers = onSnapshot(usersCol, (snapshot) => {
          if (!snapshot.empty) {
            const cloudUsers: SystemUser[] = [];
            snapshot.forEach(docSnap => {
              const u = docSnap.data() as SystemUser;
              const perms = Array.isArray(u.permissions) && u.permissions.length > 0
                ? u.permissions
                : (Array.isArray(u.allowedFeatures) && u.allowedFeatures.length > 0
                    ? u.allowedFeatures
                    : getDefaultPermissionsForRole(u.role));
              cloudUsers.push({
                ...u,
                id: docSnap.id,
                permissions: perms,
                allowedFeatures: perms
              });
            });
            localStorage.setItem(STORAGE_KEYS.SYSTEM_USERS, JSON.stringify(cloudUsers));
            this.broadcastSync('USERS_UPDATED');
          }
        }, (err) => {
          handleFirestoreError(err, OperationType.GET, 'system_users');
        });
      } else if (activeUid) {
        const userDocRef = doc(db, 'system_users', activeUid);
        unsubUsers = onSnapshot(userDocRef, (docSnap) => {
          if (docSnap.exists()) {
            const u = docSnap.data() as SystemUser;
            const perms = Array.isArray(u.permissions) && u.permissions.length > 0
              ? u.permissions
              : (Array.isArray(u.allowedFeatures) && u.allowedFeatures.length > 0
                  ? u.allowedFeatures
                  : getDefaultPermissionsForRole(u.role));
            const singleUser: SystemUser = {
              ...u,
              id: docSnap.id,
              permissions: perms,
              allowedFeatures: perms
            };
            const localUsers = this.getSystemUsers();
            const updatedList = localUsers.some(lu => lu.id === docSnap.id)
              ? localUsers.map(lu => lu.id === docSnap.id ? singleUser : lu)
              : [singleUser];
            localStorage.setItem(STORAGE_KEYS.SYSTEM_USERS, JSON.stringify(updatedList));
            this.broadcastSync('USERS_UPDATED');
          }
        }, (err) => {
          handleFirestoreError(err, OperationType.GET, `system_users/${activeUid}`);
        });
      } else {
        unsubUsers = () => {};
      }

      // 7. Subscribe to Late Follow-ups Collection (Tindak Lanjut Siswa Terlambat)
      const followUpsCol = collection(db, 'late_followups');
      const unsubFollowUps = onSnapshot(followUpsCol, (snapshot) => {
        if (!snapshot.empty) {
          const map: Record<string, LateFollowUpAction> = {};
          snapshot.forEach(docSnap => {
            const data = docSnap.data() as LateFollowUpAction;
            if (data.studentId) {
              map[data.studentId] = data;
            }
          });
          localStorage.setItem(STORAGE_KEYS.LATE_FOLLOWUPS, JSON.stringify(map));
          this.broadcastSync('FOLLOWUPS_UPDATED');
        } else {
          localStorage.setItem(STORAGE_KEYS.LATE_FOLLOWUPS, JSON.stringify({}));
          this.broadcastSync('FOLLOWUPS_UPDATED');
        }
      }, (err) => {
        handleFirestoreError(err, OperationType.GET, 'late_followups');
      });

      // 8. Subscribe to Daily Attendance Recaps Collection (Arsip Rekap Harian Otomatis)
      const recapsCol = collection(db, 'daily_attendance_recap');
      const unsubRecaps = onSnapshot(recapsCol, (snapshot) => {
        if (!snapshot.empty) {
          const cloudRecaps: DailyAttendanceRecap[] = [];
          snapshot.forEach(docSnap => {
            cloudRecaps.push(docSnap.data() as DailyAttendanceRecap);
          });
          cloudRecaps.sort((a, b) => b.dateFormatted.localeCompare(a.dateFormatted));
          safeStorageSet(STORAGE_KEYS.DAILY_RECAPS, JSON.stringify(cloudRecaps));
          this.broadcastSync('DAILY_RECAPS_SYNCED');
        }
      }, (err) => {
        handleFirestoreError(err, OperationType.GET, 'daily_attendance_recap');
      });

      // 9. Subscribe to Alumni Archive (Siswa Lulus) via settings/alumni_data
      let hasSeededAlumniOnce = false;
      const alumniDoc = doc(db, 'settings', 'alumni_data');
      const unsubAlumni = onSnapshot(alumniDoc, (docSnap) => {
        const isFromCache = Boolean((docSnap as any)?.metadata?.fromCache);
        if (docSnap.exists()) {
          const data = docSnap.data();
          const cloudAlumni = (data?.list as AlumniStudent[]) || [];
          localStorage.setItem(STORAGE_KEYS.ALUMNI, JSON.stringify(cloudAlumni));
          this.broadcastSync('ALUMNI_UPDATED');
        } else if (!hasSeededAlumniOnce && !isFromCache) {
          hasSeededAlumniOnce = true;
          const localAlumni = this.getAlumniStudents();
          if (localAlumni.length > 0) {
            this.saveAlumniStudents(localAlumni);
          }
        }
      }, (err) => {
        handleFirestoreError(err, OperationType.GET, 'settings/alumni_data');
      });

      // 10. Subscribe to Academic Year Archives (Arsip Riwayat Tahun Ajaran) via settings/academic_archives
      let hasSeededArchivesOnce = false;
      const archivesDoc = doc(db, 'settings', 'academic_archives');
      const unsubArchives = onSnapshot(archivesDoc, (docSnap) => {
        const isFromCache = Boolean((docSnap as any)?.metadata?.fromCache);
        if (docSnap.exists()) {
          const data = docSnap.data();
          const cloudArchives = (data?.list as AcademicYearArchive[]) || [];
          localStorage.setItem(STORAGE_KEYS.ACADEMIC_ARCHIVES, JSON.stringify(cloudArchives));
          this.broadcastSync('ACADEMIC_ARCHIVES_UPDATED');
        } else if (!hasSeededArchivesOnce && !isFromCache) {
          hasSeededArchivesOnce = true;
          const localArchives = this.getAcademicYearArchives();
          if (localArchives.length > 0) {
            this.saveAcademicYearArchives(localArchives);
          }
        }
      }, (err) => {
        handleFirestoreError(err, OperationType.GET, 'settings/academic_archives');
      });

      // 11. Subscribe to Teacher Monthly Attendance Matrix Collection (Rekap Matriks Bulanan Guru & PTK)
      const teacherMatrixCol = collection(db, 'teacher_monthly_matrix');
      const unsubTeacherMatrix = onSnapshot(teacherMatrixCol, (snapshot) => {
        if (!snapshot.empty) {
          const cloudMatrices: Record<string, TeacherMonthlyMatrixData> = {};
          try {
            const raw = safeStorageGet(STORAGE_KEYS.TEACHER_MONTHLY_MATRIX);
            if (raw) Object.assign(cloudMatrices, JSON.parse(raw));
          } catch {}
          snapshot.forEach(docSnap => {
            const data = docSnap.data() as TeacherMonthlyMatrixData;
            if (data && data.id) {
              cloudMatrices[data.id] = data;
            }
          });
          safeStorageSet(STORAGE_KEYS.TEACHER_MONTHLY_MATRIX, JSON.stringify(cloudMatrices));
          this.broadcastSync('TEACHER_MONTHLY_MATRIX_UPDATED');
        }
      }, (err) => {
        handleFirestoreError(err, OperationType.GET, 'teacher_monthly_matrix');
      });

      unsubscribers = [
        unsubStudents,
        unsubTeachers,
        unsubClasses,
        unsubSettings,
        unsubRecords,
        unsubUsers,
        unsubFollowUps,
        unsubRecaps,
        unsubAlumni,
        unsubArchives,
        unsubTeacherMatrix
      ];
      this.isCloudConnected = true;
      this.broadcastSync('NETWORK_STATUS_CHANGED', { isOnline: this.isNetworkOnline() });

      // Check day rollover on sync initialization
      this.checkAndProcessDayRollover();

      // Register browser network event listeners
      if (typeof window !== 'undefined') {
        window.addEventListener('online', () => {
          this.isCloudConnected = true;
          this.broadcastSync('NETWORK_STATUS_CHANGED', { isOnline: true });
          if (onSyncChange) onSyncChange('connected');
          const pending = this.getPendingSyncQueue();
          if (pending.length > 0) {
            this.broadcastSync('OFFLINE_SYNC_CONFIRM_PROMPT', { count: pending.length });
          }
        });

        window.addEventListener('offline', () => {
          this.isCloudConnected = false;
          this.broadcastSync('NETWORK_STATUS_CHANGED', { isOnline: false });
          if (onSyncChange) onSyncChange('offline');
        });
      }

      if (onSyncChange) onSyncChange('connected');
    } catch (err) {
      console.warn('Firestore real-time sync initialization fallback:', err);
      this.isCloudConnected = false;
      if (onSyncChange) onSyncChange('offline');
    }
  }

  // --- OFFLINE AUTO-SAVE & BACKGROUND SYNC ENGINE ---
  static getPendingSyncQueue(): OfflineSyncQueueItem[] {
    if (typeof window === 'undefined') return [];
    const data = localStorage.getItem(STORAGE_KEYS.OFFLINE_PENDING_QUEUE);
    if (!data) return [];
    try {
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  static savePendingSyncQueue(queue: OfflineSyncQueueItem[]): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.OFFLINE_PENDING_QUEUE, JSON.stringify(queue));
    this.broadcastSync('OFFLINE_QUEUE_UPDATED', { count: queue.length });
  }

  static addToSyncQueue(item: OfflineSyncQueueItem): void {
    if (!isFirebaseConfigured) return;
    const queue = this.getPendingSyncQueue();
    const existingIdx = queue.findIndex(q => q.id === item.id && q.entity === item.entity);
    if (existingIdx >= 0) {
      queue[existingIdx] = {
        ...queue[existingIdx],
        ...item,
        retryCount: queue[existingIdx].retryCount + 1
      };
    } else {
      queue.push(item);
    }
    this.savePendingSyncQueue(queue);
  }

  static removeFromSyncQueue(id: string): void {
    const queue = this.getPendingSyncQueue();
    const filtered = queue.filter(q => q.id !== id);
    this.savePendingSyncQueue(filtered);
  }

  static clearSyncQueue(): void {
    this.savePendingSyncQueue([]);
  }

  static getSimulateOffline(): boolean {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(STORAGE_KEYS.SIMULATE_OFFLINE) === 'true';
  }

  static setSimulateOffline(simulate: boolean): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.SIMULATE_OFFLINE, simulate ? 'true' : 'false');
    this.broadcastSync('SIMULATE_OFFLINE_CHANGED', { simulate });
    this.broadcastSync('NETWORK_STATUS_CHANGED', { isOnline: this.isNetworkOnline() });
    if (!simulate && this.isNetworkOnline()) {
      const pending = this.getPendingSyncQueue();
      if (pending.length > 0) {
        this.broadcastSync('OFFLINE_SYNC_CONFIRM_PROMPT', { count: pending.length });
      }
    }
  }

  static isNetworkOnline(): boolean {
    if (!isFirebaseConfigured) return false;
    if (typeof window === 'undefined') return true;
    if (this.getSimulateOffline()) return false;
    const navOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    return navOnline && this.isCloudConnected;
  }

  static getLastSyncTime(): string {
    if (typeof window === 'undefined') return 'Belum ada';
    return localStorage.getItem(STORAGE_KEYS.LAST_SYNC_TIME) || 'Belum ada';
  }

  static setLastSyncTime(timeStr: string): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.LAST_SYNC_TIME, timeStr);
  }

  static getSyncSummary(): OfflineSyncSummary {
    const queue = this.getPendingSyncQueue();
    const isOnline = this.isNetworkOnline();
    const isSim = this.getSimulateOffline();

    let status: OfflineSyncStatus = 'online_synced';
    if (!isOnline) {
      status = 'offline_auto_save';
    } else if (queue.length > 0) {
      status = 'syncing';
    }

    return {
      isOnline,
      isSimulatedOffline: isSim,
      status,
      pendingQueueCount: queue.length,
      lastSyncTime: this.getLastSyncTime()
    };
  }

  static async processOfflineSyncQueue(): Promise<{
    success: boolean;
    total: number;
    syncedCount: number;
    failedCount: number;
    message: string;
  }> {
    const queue = this.getPendingSyncQueue();
    if (queue.length === 0) {
      return { success: true, total: 0, syncedCount: 0, failedCount: 0, message: 'Antrian offline kosong, semua data telah sinkron.' };
    }

    if (!this.isNetworkOnline()) {
      return { 
        success: false, 
        total: queue.length, 
        syncedCount: 0, 
        failedCount: queue.length, 
        message: 'Tidak dapat menyinkronkan: Perangkat sedang dalam mode offline.' 
      };
    }

    this.broadcastSync('OFFLINE_SYNC_STARTED', { count: queue.length });

    let syncedCount = 0;
    const remainingQueue: OfflineSyncQueueItem[] = [];

    for (const item of queue) {
      try {
        if (item.action === 'DELETE') {
          if (item.entity === 'STUDENT') {
            await deleteDoc(doc(db, 'students', item.id));
          } else if (item.entity === 'TEACHER') {
            await deleteDoc(doc(db, 'teachers', item.id));
          } else if (item.entity === 'CLASS') {
            await deleteDoc(doc(db, 'classes', item.id));
          } else if (item.entity === 'SYSTEM_USER') {
            await deleteDoc(doc(db, 'system_users', item.id));
          } else if (item.entity === 'FOLLOWUP') {
            await deleteDoc(doc(db, 'late_followups', item.id));
          }
          syncedCount++;
        } else {
          // CREATE / UPDATE
          if (item.entity === 'ATTENDANCE_RECORD') {
            await setDoc(doc(db, 'attendance_records', item.id), sanitizeForFirestore(item.payload));
          } else if (item.entity === 'STUDENT') {
            await setDoc(doc(db, 'students', item.id), sanitizeForFirestore(item.payload));
          } else if (item.entity === 'TEACHER') {
            await setDoc(doc(db, 'teachers', item.id), sanitizeForFirestore(item.payload));
          } else if (item.entity === 'CLASS') {
            await setDoc(doc(db, 'classes', item.id), sanitizeForFirestore(item.payload));
          } else if (item.entity === 'SYSTEM_USER') {
            await setDoc(doc(db, 'system_users', item.id), sanitizeForFirestore(item.payload));
          } else if (item.entity === 'SCHEDULE') {
            const queueSchedule = (item.payload || {}) as Partial<SchoolSchedule>;
            const queueUpdatedAt = queueSchedule.kioskRemoteUpdatedAt;
            let shouldSkipUpload = false;

            // 1. Cek terhadap cache jadwal lokal yang telah disinkronkan oleh onSnapshot Firestore
            const currentLocalSchedule = this.getSchedule();
            if (currentLocalSchedule?.kioskRemoteUpdatedAt && queueUpdatedAt) {
              const localTime = new Date(currentLocalSchedule.kioskRemoteUpdatedAt).getTime();
              const queueTime = new Date(queueUpdatedAt).getTime();
              if (localTime > queueTime) {
                shouldSkipUpload = true;
              }
            }

            // 2. Jika belum pasti dilewati, verifikasi langsung dengan snapshot server Firestore
            if (!shouldSkipUpload) {
              try {
                const serverDocSnap = await getDocFromServer(doc(db, 'settings', 'school_schedule'));
                if (serverDocSnap.exists()) {
                  const serverData = serverDocSnap.data() as Partial<SchoolSchedule>;
                  if (serverData.kioskRemoteUpdatedAt) {
                    const serverTime = new Date(serverData.kioskRemoteUpdatedAt).getTime();
                    const queueTime = queueUpdatedAt ? new Date(queueUpdatedAt).getTime() : 0;
                    if (serverTime > queueTime) {
                      shouldSkipUpload = true;
                      // Pastikan cache lokal diperbarui ke data server yang lebih baru
                      const normalized = this.normalizeSchedule(serverData);
                      safeStorageSet(STORAGE_KEYS.SCHEDULE, JSON.stringify(normalized));
                      this.broadcastSync('SCHEDULE_UPDATED', normalized);
                    }
                  }
                }
              } catch {
                // Abaikan jika server doc gagal diambil sementara
              }
            }

            if (!shouldSkipUpload) {
              await setDoc(doc(db, 'settings', 'school_schedule'), sanitizeForFirestore(item.payload), { merge: true });
            }
          } else if (item.entity === 'ALUMNI') {
            const list = Array.isArray(item.payload) ? item.payload : [];
            await setDoc(doc(db, 'settings', 'alumni_data'), {
              list: list.map(a => sanitizeForFirestore(a)),
              updatedAt: new Date().toISOString()
            });
          } else if (item.entity === 'DAILY_RECAP') {
            await setDoc(doc(db, 'daily_attendance_recap', item.id), sanitizeForFirestore(item.payload));
          } else if (item.entity === 'TEACHER_MONTHLY_MATRIX') {
            await setDoc(doc(db, 'teacher_monthly_matrix', item.id), sanitizeForFirestore(item.payload), { merge: true });
          } else if (item.entity === 'FOLLOWUP') {
            await setDoc(doc(db, 'late_followups', item.id), sanitizeForFirestore(item.payload));
          }
          syncedCount++;
        }
      } catch (err) {
        console.warn(`Failed to sync offline item ${item.id}:`, err);
        remainingQueue.push({
          ...item,
          retryCount: item.retryCount + 1,
          lastError: err instanceof Error ? err.message : String(err)
        });
      }
    }

    this.savePendingSyncQueue(remainingQueue);
    const nowStr = new Date().toLocaleTimeString('id-ID', { hour12: false }) + ' WIB';
    this.setLastSyncTime(nowStr);

    this.broadcastSync('OFFLINE_SYNC_COMPLETED', {
      syncedCount,
      remainingCount: remainingQueue.length,
      timestamp: nowStr
    });

    const msg = syncedCount > 0 
      ? `Sinkronisasi selesai: ${syncedCount} data offline berhasil diunggah ke database online.`
      : `Sinkronisasi tertunda: Terjadi kendala koneksi ke database online.`;

    return {
      success: remainingQueue.length === 0,
      total: queue.length,
      syncedCount,
      failedCount: remainingQueue.length,
      message: msg
    };
  }

  // Emergency Backup Export Utilities (Offline Data Safety)
  static exportOfflineBackupJson(): void {
    const backupData = {
      appVersion: '2.5.0-offline-autosave',
      exportDate: new Date().toISOString(),
      schoolName: this.getSchedule().schoolName,
      stats: {
        totalAttendance: this.getAttendanceRecords().length,
        pendingQueueCount: this.getPendingSyncQueue().length,
        totalStudents: this.getStudents().length,
        totalTeachers: this.getTeachers().length
      },
      pendingQueue: this.getPendingSyncQueue(),
      attendanceRecords: this.getAttendanceRecords(),
      students: this.getStudents(),
      teachers: this.getTeachers(),
      dailyRecaps: this.getDailyRecaps()
    };

    const jsonStr = JSON.stringify(backupData, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const dateStr = this.getTodayDate();
    link.download = `Backup_Data_Offline_RFID_${dateStr}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  static exportOfflinePendingCsv(): void {
    const queue = this.getPendingSyncQueue();
    const attendanceItems = queue.filter(q => q.entity === 'ATTENDANCE_RECORD');

    const headers = ['No', 'ID Catatan', 'Waktu Tap', 'Tipe', 'NISN / NIP', 'Nama', 'Kelas / Jabatan', 'Status', 'Pintu Gerbang', 'Keterangan'];
    const rows = attendanceItems.map((item, idx) => {
      const rec = item.payload as AttendanceRecord;
      return [
        idx + 1,
        `"${rec.id}"`,
        `"${rec.timestamp}"`,
        `"${rec.userType || 'STUDENT'}"`,
        `"${rec.nisn || rec.nip || '-'}"`,
        `"${rec.studentName || rec.teacherName || '-'}"`,
        `"${rec.studentClass || rec.teacherPosition || '-'}"`,
        `"${rec.status || '-'}"`,
        `"${rec.gateName || '-'}"`,
        `"${rec.notes || 'Dicatat dalam Mode Offline'}"`
      ];
    });

    const csvContent = '\uFEFF' + [
      headers.map(h => `"${h}"`).join(';'),
      ...rows.map(r => r.join(';'))
    ].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Antrian_Absensi_Offline_${this.getTodayDate()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  // Helper cloud seeders
  private static async seedSystemUsersToCloud() {
    if (!isFirebaseConfigured || !db) return;
    try {
      const snap = await getDocsFromServer(collection(db, 'system_users'));
      if (!snap.empty || snap.size > 0) {
        return;
      }
      const ops: FirestoreBatchOp[] = initialSystemUsers.slice(0, 2).map(u => {
        const { password, ...cleanUser } = u;
        return {
          type: 'set',
          ref: doc(db, 'system_users', u.id),
          data: sanitizeForFirestore(cleanUser),
          merge: true
        };
      });
      await this.commitBatchOperations(ops);
    } catch {
      // Jika terjadi error atau offline, jangan pernah melakukan seeding
      return;
    }
  }

  private static async seedStudentsToCloud(students: Student[]) {
    if (!isFirebaseConfigured || students.length === 0) return;
    try {
      const ops: FirestoreBatchOp[] = students.map(s => ({
        type: 'set',
        ref: doc(db, 'students', s.id),
        data: sanitizeForFirestore(s),
        merge: true
      }));
      await this.commitBatchOperations(ops);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'students');
    }
  }

  private static async seedTeachersToCloud(teachers: Teacher[]) {
    if (!isFirebaseConfigured || teachers.length === 0) return;
    try {
      const ops: FirestoreBatchOp[] = teachers.map(t => ({
        type: 'set',
        ref: doc(db, 'teachers', t.id),
        data: sanitizeForFirestore(t),
        merge: true
      }));
      await this.commitBatchOperations(ops);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'teachers');
    }
  }

  private static async seedClassesToCloud(classes: string[]) {
    if (!isFirebaseConfigured) return;
    try {
      const snap = await getDocs(collection(db, 'classes'));
      const cleanLower = new Set(classes.map(c => c.trim().toLowerCase()));
      const ops: FirestoreBatchOp[] = [];

      snap.forEach(docSnap => {
        const data = docSnap.data();
        const docName = (data.name || '').trim().toLowerCase();
        const docId = docSnap.id.toLowerCase();
        if (!cleanLower.has(docName) && !cleanLower.has(docId)) {
          ops.push({ type: 'delete', ref: docSnap.ref });
        }
      });

      for (const c of classes) {
        const id = c.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
        const ref = doc(db, 'classes', id);
        ops.push({
          type: 'set',
          ref,
          data: sanitizeForFirestore({ id, name: c }),
          merge: true
        });
      }
      await this.commitBatchOperations(ops);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'classes');
    }
  }

  private static async seedAttendanceToCloud(records: AttendanceRecord[]) {
    if (!isFirebaseConfigured || records.length === 0) return;
    try {
      const ops: FirestoreBatchOp[] = records.map(r => ({
        type: 'set',
        ref: doc(db, 'attendance_records', r.id),
        data: sanitizeForFirestore(r),
        merge: true
      }));
      await this.commitBatchOperations(ops);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'attendance_records');
    }
  }

  private static async syncScheduleToCloud(schedule: SchoolSchedule) {
    if (!this.isNetworkOnline()) {
      this.addToSyncQueue({
        id: 'school_schedule',
        entity: 'SCHEDULE',
        action: 'UPDATE',
        payload: schedule,
        timestamp: new Date().toISOString(),
        retryCount: 0,
        isOfflineCreated: true
      });
      return;
    }

    try {
      await setDoc(doc(db, 'settings', 'school_schedule'), sanitizeForFirestore(schedule), { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/school_schedule');
      this.addToSyncQueue({
        id: 'school_schedule',
        entity: 'SCHEDULE',
        action: 'UPDATE',
        payload: schedule,
        timestamp: new Date().toISOString(),
        retryCount: 0,
        lastError: err instanceof Error ? err.message : String(err),
        isOfflineCreated: true
      });
    }
  }

  // --- STUDENTS MANAGEMENT ---
  static getStudents(): Student[] {
    if (typeof window === 'undefined') return [];
    const data = localStorage.getItem(STORAGE_KEYS.STUDENTS);
    if (!data) return [];
    try {
      const parsed: Student[] = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  static async saveStudents(students: Student[]) {
    if (typeof window === 'undefined') return;
    safeStorageSet(STORAGE_KEYS.STUDENTS, JSON.stringify(students));
    this.broadcastSync('STUDENTS_UPDATED');

    if (!isFirebaseConfigured || students.length === 0 || !this.isNetworkOnline()) {
      return;
    }

    // Chunked incremental upsert only - TIDAK PERNAH menghapus dokumen siswa milik admin lain!
    try {
      const ops: FirestoreBatchOp[] = students.map(s => ({
        type: 'set',
        ref: doc(db, 'students', s.id),
        data: sanitizeForFirestore(s),
        merge: true
      }));
      await this.commitBatchOperations(ops);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'students');
    }
  }

  static addStudent(student: Student) {
    const students = this.getStudents();
    const teachers = this.getTeachers();

    const dupCheck = checkStudentDuplicate(student, students, teachers);
    if (dupCheck.blocked) {
      throw new Error(dupCheck.blockingMessage || 'Gagal menyimpan siswa: Data memiliki kode unik duplikat!');
    }

    const cleanStudent: Student = {
      ...student,
      nis: student.nis ? normalizeCode(student.nis) : undefined,
      nisn: normalizeCode(student.nisn),
      birthDate: normalizeBirthDate(student.birthDate) || undefined,
      rfidUid: normalizeCode(student.rfidUid)
    };

    const updated = [cleanStudent, ...students];
    localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(updated));
    this.broadcastSync('STUDENTS_UPDATED');

    if (cleanStudent.nisn && cleanStudent.birthDate) {
      void upsertParentStatusForStudent(cleanStudent, this.getAttendanceRecords());
    }

    if (!this.isNetworkOnline()) {
      this.addToSyncQueue({
        id: cleanStudent.id,
        entity: 'STUDENT',
        action: 'CREATE',
        payload: cleanStudent,
        timestamp: new Date().toISOString(),
        retryCount: 0,
        isOfflineCreated: true
      });
    } else {
      setDoc(doc(db, 'students', cleanStudent.id), sanitizeForFirestore(cleanStudent)).catch(err => {
        handleFirestoreError(err, OperationType.CREATE, `students/${cleanStudent.id}`);
        this.addToSyncQueue({
          id: cleanStudent.id,
          entity: 'STUDENT',
          action: 'CREATE',
          payload: cleanStudent,
          timestamp: new Date().toISOString(),
          retryCount: 0,
          lastError: err instanceof Error ? err.message : String(err),
          isOfflineCreated: true
        });
      });
    }

    return updated;
  }

  static updateStudent(student: Student) {
    const students = this.getStudents();
    const teachers = this.getTeachers();

    const dupCheck = checkStudentDuplicate(student, students, teachers, student.id);
    if (dupCheck.blocked) {
      throw new Error(dupCheck.blockingMessage || 'Gagal memperbarui siswa: Data memiliki kode unik duplikat!');
    }

    const previousStudent = students.find(s => s.id === student.id);
    const studentWithTimestamp: Student = {
      ...student,
      nis: student.nis ? normalizeCode(student.nis) : undefined,
      nisn: normalizeCode(student.nisn),
      birthDate: normalizeBirthDate(student.birthDate) || undefined,
      rfidUid: normalizeCode(student.rfidUid),
      updatedAt: new Date().toISOString()
    };
    const updated = students.map(s => s.id === student.id ? studentWithTimestamp : s);
    localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(updated));
    this.broadcastSync('STUDENTS_UPDATED');

    // Sinkronkan indeks parent_status (hapus hash lama jika NISN atau Tanggal Lahir berubah)
    void (async () => {
      const prevHash = previousStudent
        ? await buildParentLookupHash(previousStudent.nisn || '', previousStudent.birthDate || '')
        : '';
      if (studentWithTimestamp.nisn && studentWithTimestamp.birthDate) {
        await upsertParentStatusForStudent(studentWithTimestamp, this.getAttendanceRecords(), {
          previousHash: prevHash || undefined
        });
      } else if (prevHash && previousStudent) {
        await deleteParentStatusForStudent(previousStudent);
      }
    })();

    // Cascade update to attendance records (auto-heal typos in existing attendance logs)
    try {
      const records = this.getAttendanceRecords();
      let recordsModified = false;
      const cleanRfid = (student.rfidUid || '').trim().toUpperCase();
      const updatedRecords = records.map(r => {
        const isMatch = (r.studentId && r.studentId === student.id) ||
                        (cleanRfid && r.rfidUid && r.rfidUid.trim().toUpperCase() === cleanRfid);
        if (isMatch && r.userType !== 'TEACHER') {
          recordsModified = true;
          return {
            ...r,
            studentId: student.id,
            studentName: student.name,
            studentClass: student.class || r.studentClass,
            nisn: student.nisn || r.nisn,
            nis: student.nis || r.nis
          };
        }
        return r;
      });

      if (recordsModified) {
        this.saveAttendanceRecords(updatedRecords);
      }
    } catch (e) {
      console.warn('Could not cascade student update to records:', e);
    }

    if (!this.isNetworkOnline()) {
      this.addToSyncQueue({
        id: studentWithTimestamp.id,
        entity: 'STUDENT',
        action: 'UPDATE',
        payload: studentWithTimestamp,
        timestamp: studentWithTimestamp.updatedAt || new Date().toISOString(),
        retryCount: 0,
        isOfflineCreated: true
      });
    } else {
      setDoc(doc(db, 'students', studentWithTimestamp.id), sanitizeForFirestore(studentWithTimestamp), { merge: true }).catch(err => {
        handleFirestoreError(err, OperationType.UPDATE, `students/${studentWithTimestamp.id}`);
        this.addToSyncQueue({
          id: studentWithTimestamp.id,
          entity: 'STUDENT',
          action: 'UPDATE',
          payload: studentWithTimestamp,
          timestamp: studentWithTimestamp.updatedAt || new Date().toISOString(),
          retryCount: 0,
          lastError: err instanceof Error ? err.message : String(err),
          isOfflineCreated: true
        });
      });
    }

    return updated;
  }

  static deleteStudent(studentId: string) {
    const students = this.getStudents();
    const removedStudent = students.find(s => s.id === studentId);
    const updated = students.filter(s => s.id !== studentId);
    localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(updated));
    this.broadcastSync('STUDENTS_UPDATED');

    if (removedStudent) {
      void deleteParentStatusForStudent(removedStudent);
    }

    if (!this.isNetworkOnline()) {
      this.addToSyncQueue({
        id: studentId,
        entity: 'STUDENT',
        action: 'DELETE',
        payload: null,
        timestamp: new Date().toISOString(),
        retryCount: 0,
        isOfflineCreated: true
      });
    } else {
      deleteDoc(doc(db, 'students', studentId)).catch(err => {
        handleFirestoreError(err, OperationType.DELETE, `students/${studentId}`);
        this.addToSyncQueue({
          id: studentId,
          entity: 'STUDENT',
          action: 'DELETE',
          payload: null,
          timestamp: new Date().toISOString(),
          retryCount: 0,
          lastError: err instanceof Error ? err.message : String(err),
          isOfflineCreated: true
        });
      });
    }

    return updated;
  }

  static bulkDeleteStudents(studentIds: string[]) {
    const idSet = new Set(studentIds);
    const students = this.getStudents();
    const updated = students.filter(s => !idSet.has(s.id));
    safeStorageSet(STORAGE_KEYS.STUDENTS, JSON.stringify(updated));
    this.broadcastSync('STUDENTS_UPDATED');

    if (!this.isNetworkOnline()) {
      for (const id of studentIds) {
        this.addToSyncQueue({
          id,
          entity: 'STUDENT',
          action: 'DELETE',
          payload: null,
          timestamp: new Date().toISOString(),
          retryCount: 0,
          isOfflineCreated: true
        });
      }
    } else {
      const ops: FirestoreBatchOp[] = studentIds.map(id => ({
        type: 'delete',
        ref: doc(db, 'students', id)
      }));
      this.commitBatchOperations(ops).catch(err => {
        handleFirestoreError(err, OperationType.DELETE, 'students/bulk');
        for (const id of studentIds) {
          this.addToSyncQueue({
            id,
            entity: 'STUDENT',
            action: 'DELETE',
            payload: null,
            timestamp: new Date().toISOString(),
            retryCount: 0,
            lastError: err instanceof Error ? err.message : String(err),
            isOfflineCreated: true
          });
        }
      });
    }

    return updated;
  }

  static async clearAllStudents() {
    safeStorageSet(STORAGE_KEYS.STUDENTS, JSON.stringify([]));
    this.broadcastSync('STUDENTS_UPDATED');

    if (!isFirebaseConfigured || !this.isNetworkOnline()) return [];

    try {
      const snap = await getDocs(collection(db, 'students'));
      const ops: FirestoreBatchOp[] = [];
      snap.forEach(docSnap => {
        ops.push({ type: 'delete', ref: docSnap.ref });
      });
      await this.commitBatchOperations(ops);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'students/all');
    }
    return [];
  }

  // --- TEACHERS MANAGEMENT ---
  static getTeachers(): Teacher[] {
    if (typeof window === 'undefined') return [];
    const data = localStorage.getItem(STORAGE_KEYS.TEACHERS);
    if (!data) return [];
    try {
      const parsed: Teacher[] = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  static async saveTeachers(teachers: Teacher[]) {
    if (typeof window === 'undefined') return;
    safeStorageSet(STORAGE_KEYS.TEACHERS, JSON.stringify(teachers));
    this.broadcastSync('TEACHERS_UPDATED');

    if (!isFirebaseConfigured || teachers.length === 0 || !this.isNetworkOnline()) {
      return;
    }

    // Chunked incremental upsert only - TIDAK PERNAH menghapus dokumen guru milik admin lain!
    try {
      const ops: FirestoreBatchOp[] = teachers.map(t => ({
        type: 'set',
        ref: doc(db, 'teachers', t.id),
        data: sanitizeForFirestore(t),
        merge: true
      }));
      await this.commitBatchOperations(ops);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'teachers');
    }
  }

  static addTeacher(teacher: Teacher) {
    const teachers = this.getTeachers();
    const students = this.getStudents();

    const dupCheck = checkTeacherDuplicate(teacher, teachers, students);
    if (dupCheck.blocked) {
      throw new Error(dupCheck.blockingMessage || 'Gagal menyimpan guru: Data memiliki kode unik duplikat!');
    }

    const cleanTeacher: Teacher = {
      ...teacher,
      nip: normalizeCode(teacher.nip),
      rfidUid: normalizeCode(teacher.rfidUid)
    };

    const updated = [cleanTeacher, ...teachers];
    safeStorageSet(STORAGE_KEYS.TEACHERS, JSON.stringify(updated));
    this.broadcastSync('TEACHERS_UPDATED');

    if (!this.isNetworkOnline()) {
      this.addToSyncQueue({
        id: cleanTeacher.id,
        entity: 'TEACHER',
        action: 'CREATE',
        payload: cleanTeacher,
        timestamp: new Date().toISOString(),
        retryCount: 0,
        isOfflineCreated: true
      });
    } else {
      setDoc(doc(db, 'teachers', cleanTeacher.id), sanitizeForFirestore(cleanTeacher)).catch(err => {
        handleFirestoreError(err, OperationType.CREATE, `teachers/${cleanTeacher.id}`);
        this.addToSyncQueue({
          id: cleanTeacher.id,
          entity: 'TEACHER',
          action: 'CREATE',
          payload: cleanTeacher,
          timestamp: new Date().toISOString(),
          retryCount: 0,
          lastError: err instanceof Error ? err.message : String(err),
          isOfflineCreated: true
        });
      });
    }

    return updated;
  }

  static updateTeacher(teacher: Teacher) {
    const teachers = this.getTeachers();
    const students = this.getStudents();

    const dupCheck = checkTeacherDuplicate(teacher, teachers, students, teacher.id);
    if (dupCheck.blocked) {
      throw new Error(dupCheck.blockingMessage || 'Gagal memperbarui guru: Data memiliki kode unik duplikat!');
    }

    const teacherWithTimestamp: Teacher = {
      ...teacher,
      nip: normalizeCode(teacher.nip),
      rfidUid: normalizeCode(teacher.rfidUid),
      updatedAt: new Date().toISOString()
    };
    const updated = teachers.map(t => t.id === teacher.id ? teacherWithTimestamp : t);
    safeStorageSet(STORAGE_KEYS.TEACHERS, JSON.stringify(updated));
    this.broadcastSync('TEACHERS_UPDATED');

    // Cascade update to attendance records (auto-heal typos in existing attendance logs)
    try {
      const records = this.getAttendanceRecords();
      let recordsModified = false;
      const cleanRfid = (teacher.rfidUid || '').trim().toUpperCase();
      const updatedRecords = records.map(r => {
        const isMatch = (r.teacherId && r.teacherId === teacher.id) ||
                        (cleanRfid && r.rfidUid && r.rfidUid.trim().toUpperCase() === cleanRfid);
        if (isMatch || (r.userType === 'TEACHER' && r.teacherId === teacher.id)) {
          recordsModified = true;
          return {
            ...r,
            teacherId: teacher.id,
            teacherName: teacher.name,
            nip: teacher.nip || r.nip,
            teacherPosition: teacher.position || r.teacherPosition
          };
        }
        return r;
      });

      if (recordsModified) {
        this.saveAttendanceRecords(updatedRecords);
      }
    } catch (e) {
      console.warn('Could not cascade teacher update to records:', e);
    }

    if (!this.isNetworkOnline()) {
      this.addToSyncQueue({
        id: teacherWithTimestamp.id,
        entity: 'TEACHER',
        action: 'UPDATE',
        payload: teacherWithTimestamp,
        timestamp: teacherWithTimestamp.updatedAt || new Date().toISOString(),
        retryCount: 0,
        isOfflineCreated: true
      });
    } else {
      setDoc(doc(db, 'teachers', teacherWithTimestamp.id), sanitizeForFirestore(teacherWithTimestamp), { merge: true }).catch(err => {
        handleFirestoreError(err, OperationType.UPDATE, `teachers/${teacherWithTimestamp.id}`);
        this.addToSyncQueue({
          id: teacherWithTimestamp.id,
          entity: 'TEACHER',
          action: 'UPDATE',
          payload: teacherWithTimestamp,
          timestamp: teacherWithTimestamp.updatedAt || new Date().toISOString(),
          retryCount: 0,
          lastError: err instanceof Error ? err.message : String(err),
          isOfflineCreated: true
        });
      });
    }

    return updated;
  }

  static deleteTeacher(teacherId: string) {
    const teachers = this.getTeachers();
    const updated = teachers.filter(t => t.id !== teacherId);
    safeStorageSet(STORAGE_KEYS.TEACHERS, JSON.stringify(updated));
    this.broadcastSync('TEACHERS_UPDATED');

    if (!this.isNetworkOnline()) {
      this.addToSyncQueue({
        id: teacherId,
        entity: 'TEACHER',
        action: 'DELETE',
        payload: null,
        timestamp: new Date().toISOString(),
        retryCount: 0,
        isOfflineCreated: true
      });
    } else {
      deleteDoc(doc(db, 'teachers', teacherId)).catch(err => {
        handleFirestoreError(err, OperationType.DELETE, `teachers/${teacherId}`);
        this.addToSyncQueue({
          id: teacherId,
          entity: 'TEACHER',
          action: 'DELETE',
          payload: null,
          timestamp: new Date().toISOString(),
          retryCount: 0,
          lastError: err instanceof Error ? err.message : String(err),
          isOfflineCreated: true
        });
      });
    }

    return updated;
  }

  static bulkDeleteTeachers(teacherIds: string[]) {
    const idSet = new Set(teacherIds);
    const teachers = this.getTeachers();
    const updated = teachers.filter(t => !idSet.has(t.id));
    safeStorageSet(STORAGE_KEYS.TEACHERS, JSON.stringify(updated));
    this.broadcastSync('TEACHERS_UPDATED');

    if (!this.isNetworkOnline()) {
      for (const id of teacherIds) {
        this.addToSyncQueue({
          id,
          entity: 'TEACHER',
          action: 'DELETE',
          payload: null,
          timestamp: new Date().toISOString(),
          retryCount: 0,
          isOfflineCreated: true
        });
      }
    } else {
      const ops: FirestoreBatchOp[] = teacherIds.map(id => ({
        type: 'delete',
        ref: doc(db, 'teachers', id)
      }));
      this.commitBatchOperations(ops).catch(err => {
        handleFirestoreError(err, OperationType.DELETE, 'teachers/bulk');
        for (const id of teacherIds) {
          this.addToSyncQueue({
            id,
            entity: 'TEACHER',
            action: 'DELETE',
            payload: null,
            timestamp: new Date().toISOString(),
            retryCount: 0,
            lastError: err instanceof Error ? err.message : String(err),
            isOfflineCreated: true
          });
        }
      });
    }

    return updated;
  }

  static async clearAllTeachers() {
    safeStorageSet(STORAGE_KEYS.TEACHERS, JSON.stringify([]));
    this.broadcastSync('TEACHERS_UPDATED');

    if (!isFirebaseConfigured || !this.isNetworkOnline()) {
      return [];
    }

    try {
      const snap = await getDocs(collection(db, 'teachers'));
      const ops: FirestoreBatchOp[] = [];
      snap.forEach(docSnap => {
        ops.push({
          type: 'delete',
          ref: docSnap.ref
        });
      });
      await this.commitBatchOperations(ops);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'teachers/all');
    }
    return [];
  }

  // --- RFID DUAL-ROLE CONFLICT CHECKER ---
  static isRfidUidTaken(
    uid: string,
    targetType: 'student' | 'teacher',
    excludeId?: string
  ): { taken: boolean; ownerType?: 'TEACHER' | 'STUDENT'; ownerName?: string; reason?: string } {
    const cleanUid = normalizeCode(uid);
    if (!cleanUid) return { taken: false };

    const students = this.getStudents();
    const teachers = this.getTeachers();

    // Check collision in teachers collection
    const excludeTeacherId = targetType === 'teacher' ? excludeId : undefined;
    const matchedTeacher = teachers.find(t => 
      normalizeCode(t.rfidUid) === cleanUid && t.id !== excludeTeacherId
    );
    if (matchedTeacher) {
      return {
        taken: true,
        ownerType: 'TEACHER',
        ownerName: matchedTeacher.name,
        reason: `UID [${cleanUid}] sudah terdaftar sebagai Guru/Pegawai: "${matchedTeacher.name}" (${matchedTeacher.position || 'Guru'})`
      };
    }

    // Check collision in students collection
    const excludeStudentId = targetType === 'student' ? excludeId : undefined;
    const matchedStudent = students.find(s => 
      normalizeCode(s.rfidUid) === cleanUid && s.id !== excludeStudentId
    );
    if (matchedStudent) {
      return {
        taken: true,
        ownerType: 'STUDENT',
        ownerName: matchedStudent.name,
        reason: `UID [${cleanUid}] sudah terdaftar sebagai Siswa: "${matchedStudent.name}" (${matchedStudent.class})`
      };
    }

    return { taken: false };
  }

  // --- CLASSES MANAGEMENT ---
  static getClasses(): string[] {
    if (typeof window === 'undefined') {
      return [];
    }
    const data = safeStorageGet(STORAGE_KEYS.CLASSES);
    if (!data) return [];
    try {
      const parsed: string[] = JSON.parse(data);
      if (!Array.isArray(parsed)) return [];
      return Array.from(new Set(parsed.map(c => typeof c === 'string' ? c.trim() : '').filter(Boolean))).sort();
    } catch {
      return [];
    }
  }

  static saveClasses(classes: string[]) {
    if (typeof window === 'undefined') return [];
    const cleanList = Array.from(new Set(classes.map(c => typeof c === 'string' ? c.trim() : '').filter(Boolean))).sort();
    safeStorageSet(STORAGE_KEYS.CLASSES, JSON.stringify(cleanList));
    this.broadcastSync('CLASSES_UPDATED', cleanList);

    // Sync to Firestore
    this.seedClassesToCloud(cleanList);
    return cleanList;
  }

  static addClass(className: string): { success: boolean; message: string; classes: string[] } {
    const clean = className.trim();
    if (!clean) {
      return { success: false, message: 'Nama kelas tidak boleh kosong!', classes: this.getClasses() };
    }
    const current = this.getClasses();
    if (current.some(c => c.trim().toLowerCase() === clean.toLowerCase())) {
      return { success: false, message: `Kelas "${clean}" sudah ada dalam database!`, classes: current };
    }
    const updated = Array.from(new Set([...current, clean])).sort();
    this.saveClasses(updated);

    const classId = clean.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
    if (!this.isNetworkOnline()) {
      this.addToSyncQueue({
        id: classId,
        entity: 'CLASS',
        action: 'CREATE',
        payload: { id: classId, name: clean },
        timestamp: new Date().toISOString(),
        retryCount: 0,
        isOfflineCreated: true
      });
    } else {
      setDoc(doc(db, 'classes', classId), { id: classId, name: clean }).catch(err => {
        handleFirestoreError(err, OperationType.CREATE, `classes/${classId}`);
        this.addToSyncQueue({
          id: classId,
          entity: 'CLASS',
          action: 'CREATE',
          payload: { id: classId, name: clean },
          timestamp: new Date().toISOString(),
          retryCount: 0,
          lastError: err instanceof Error ? err.message : String(err),
          isOfflineCreated: true
        });
      });
    }

    return { success: true, message: `Kelas "${clean}" berhasil ditambahkan!`, classes: updated };
  }

  static addClasses(classNames: string[]): { success: boolean; addedCount: number; message: string; classes: string[] } {
    const current = this.getClasses();
    const currentLower = new Set(current.map(c => c.trim().toLowerCase()));
    let addedCount = 0;
    const toAdd: string[] = [];

    for (const raw of classNames) {
      const clean = (typeof raw === 'string' ? raw : '').trim();
      if (clean && !currentLower.has(clean.toLowerCase()) && !toAdd.some(t => t.toLowerCase() === clean.toLowerCase())) {
        toAdd.push(clean);
        addedCount++;
      }
    }

    if (toAdd.length === 0) {
      return { success: false, addedCount: 0, message: 'Tidak ada kelas baru yang valid atau kelas sudah ada!', classes: current };
    }

    const updated = Array.from(new Set([...current, ...toAdd])).sort();
    this.saveClasses(updated);

    for (const c of toAdd) {
      const classId = c.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
      if (!this.isNetworkOnline()) {
        this.addToSyncQueue({
          id: classId,
          entity: 'CLASS',
          action: 'CREATE',
          payload: { id: classId, name: c },
          timestamp: new Date().toISOString(),
          retryCount: 0,
          isOfflineCreated: true
        });
      } else {
        setDoc(doc(db, 'classes', classId), { id: classId, name: c }).catch(err => {
          handleFirestoreError(err, OperationType.CREATE, `classes/${classId}`);
          this.addToSyncQueue({
            id: classId,
            entity: 'CLASS',
            action: 'CREATE',
            payload: { id: classId, name: c },
            timestamp: new Date().toISOString(),
            retryCount: 0,
            lastError: err instanceof Error ? err.message : String(err),
            isOfflineCreated: true
          });
        });
      }
    }

    return { success: true, addedCount, message: `Berhasil menambahkan ${addedCount} kelas baru!`, classes: updated };
  }

  static updateClass(oldName: string, newName: string): { success: boolean; message: string; classes: string[] } {
    const cleanOld = oldName.trim();
    const cleanNew = newName.trim();
    if (!cleanNew) {
      return { success: false, message: 'Nama kelas baru tidak boleh kosong!', classes: this.getClasses() };
    }

    const current = this.getClasses();
    if (cleanOld.toLowerCase() !== cleanNew.toLowerCase() && current.some(c => c.trim().toLowerCase() === cleanNew.toLowerCase())) {
      return { success: false, message: `Kelas dengan nama "${cleanNew}" sudah ada!`, classes: current };
    }

    const updatedClasses = Array.from(new Set(current.map(c => c.trim().toLowerCase() === cleanOld.toLowerCase() ? cleanNew : c.trim()))).sort();
    this.saveClasses(updatedClasses);

    // Update in Firestore
    const oldId = cleanOld.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
    const newId = cleanNew.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();

    if (!this.isNetworkOnline()) {
      this.addToSyncQueue({
        id: oldId,
        entity: 'CLASS',
        action: 'DELETE',
        payload: null,
        timestamp: new Date().toISOString(),
        retryCount: 0,
        isOfflineCreated: true
      });
      this.addToSyncQueue({
        id: newId,
        entity: 'CLASS',
        action: 'CREATE',
        payload: { id: newId, name: cleanNew },
        timestamp: new Date().toISOString(),
        retryCount: 0,
        isOfflineCreated: true
      });
    } else {
      deleteDoc(doc(db, 'classes', oldId)).catch(() => {
        this.addToSyncQueue({
          id: oldId,
          entity: 'CLASS',
          action: 'DELETE',
          payload: null,
          timestamp: new Date().toISOString(),
          retryCount: 0,
          isOfflineCreated: true
        });
      });
      setDoc(doc(db, 'classes', newId), { id: newId, name: cleanNew }).catch(err => {
        handleFirestoreError(err, OperationType.UPDATE, `classes/${newId}`);
        this.addToSyncQueue({
          id: newId,
          entity: 'CLASS',
          action: 'CREATE',
          payload: { id: newId, name: cleanNew },
          timestamp: new Date().toISOString(),
          retryCount: 0,
          isOfflineCreated: true
        });
      });
    }

    // Also update all students with old class name
    const students = this.getStudents();
    const changedStudents: Student[] = [];
    const updatedStudents = students.map(s => {
      if ((s.class || '').trim().toLowerCase() === cleanOld.toLowerCase()) {
        const mod = { ...s, class: cleanNew };
        changedStudents.push(mod);
        return mod;
      }
      return s;
    });

    if (changedStudents.length > 0) {
      safeStorageSet(STORAGE_KEYS.STUDENTS, JSON.stringify(updatedStudents));
      this.broadcastSync('STUDENTS_UPDATED');
      this.upsertStudentsBatch(changedStudents);
    }

    // Also update attendance records with old class name
    const records = this.getAttendanceRecords();
    let recordsUpdated = false;
    const updatedRecords = records.map(r => {
      if ((r.studentClass || '').trim().toLowerCase() === cleanOld.toLowerCase()) {
        recordsUpdated = true;
        return { ...r, studentClass: cleanNew };
      }
      return r;
    });

    if (recordsUpdated) {
      this.saveAttendanceRecords(updatedRecords);
    }

    return { success: true, message: `Kelas "${cleanOld}" berhasil diubah menjadi "${cleanNew}"!`, classes: updatedClasses };
  }

  // Backward-compatible alias for updateClass
  static renameClass = AttendanceStorage.updateClass;

  static deleteClass(className: string, options?: { deleteStudents?: boolean }): { success: boolean; message: string; classes: string[] } {
    const clean = className.trim();
    const current = this.getClasses();
    const updated = current.filter(c => c.trim().toLowerCase() !== clean.toLowerCase());
    
    // Save to local storage & broadcast immediately
    safeStorageSet(STORAGE_KEYS.CLASSES, JSON.stringify(updated));
    this.broadcastSync('CLASSES_UPDATED', updated);

    // Sync cloud immediately (removes class doc from Firestore)
    const classId = clean.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
    if (!this.isNetworkOnline()) {
      this.addToSyncQueue({
        id: classId,
        entity: 'CLASS',
        action: 'DELETE',
        payload: null,
        timestamp: new Date().toISOString(),
        retryCount: 0,
        isOfflineCreated: true
      });
    } else {
      deleteDoc(doc(db, 'classes', classId)).catch(err => {
        handleFirestoreError(err, OperationType.DELETE, `classes/${classId}`);
        this.addToSyncQueue({
          id: classId,
          entity: 'CLASS',
          action: 'DELETE',
          payload: null,
          timestamp: new Date().toISOString(),
          retryCount: 0,
          lastError: err instanceof Error ? err.message : String(err),
          isOfflineCreated: true
        });
      });
    }
    this.seedClassesToCloud(updated);

    const students = this.getStudents();
    if (options?.deleteStudents) {
      const studentsToDelete = students.filter(s => (s.class || '').trim().toLowerCase() === clean.toLowerCase());
      if (studentsToDelete.length > 0) {
        this.bulkDeleteStudents(studentsToDelete.map(s => s.id));
      }
    } else {
      const changedStudents: Student[] = [];
      const modifiedStudents = students.map(s => {
        if ((s.class || '').trim().toLowerCase() === clean.toLowerCase()) {
          const mod = { ...s, class: '' };
          changedStudents.push(mod);
          return mod;
        }
        return s;
      });
      if (changedStudents.length > 0) {
        safeStorageSet(STORAGE_KEYS.STUDENTS, JSON.stringify(modifiedStudents));
        this.broadcastSync('STUDENTS_UPDATED');
        this.upsertStudentsBatch(changedStudents);
      }
    }

    return { success: true, message: `Kelas "${clean}" berhasil dihapus secara permanen!`, classes: updated };
  }

  static bulkDeleteClasses(classNames: string[], options?: { deleteStudents?: boolean }): { success: boolean; deletedCount: number; message: string; classes: string[] } {
    const targets = new Set(classNames.map(c => c.trim().toLowerCase()));
    const current = this.getClasses();
    const updated = current.filter(c => !targets.has(c.trim().toLowerCase()));
    const deletedCount = current.length - updated.length;

    // Save to local storage & broadcast immediately
    safeStorageSet(STORAGE_KEYS.CLASSES, JSON.stringify(updated));
    this.broadcastSync('CLASSES_UPDATED', updated);

    // Delete each class from Firestore / sync queue
    for (const raw of classNames) {
      const c = (typeof raw === 'string' ? raw : '').trim();
      if (c) {
        const classId = c.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
        if (!this.isNetworkOnline()) {
          this.addToSyncQueue({
            id: classId,
            entity: 'CLASS',
            action: 'DELETE',
            payload: null,
            timestamp: new Date().toISOString(),
            retryCount: 0,
            isOfflineCreated: true
          });
        } else {
          deleteDoc(doc(db, 'classes', classId)).catch(err => {
            handleFirestoreError(err, OperationType.DELETE, `classes/${classId}`);
            this.addToSyncQueue({
              id: classId,
              entity: 'CLASS',
              action: 'DELETE',
              payload: null,
              timestamp: new Date().toISOString(),
              retryCount: 0,
              lastError: err instanceof Error ? err.message : String(err),
              isOfflineCreated: true
            });
          });
        }
      }
    }
    this.seedClassesToCloud(updated);

    const students = this.getStudents();
    if (options?.deleteStudents) {
      const studentsToDelete = students.filter(s => targets.has((s.class || '').trim().toLowerCase()));
      if (studentsToDelete.length > 0) {
        this.bulkDeleteStudents(studentsToDelete.map(s => s.id));
      }
    } else {
      const changedStudents: Student[] = [];
      const modifiedStudents = students.map(s => {
        if (targets.has((s.class || '').trim().toLowerCase())) {
          const mod = { ...s, class: '' };
          changedStudents.push(mod);
          return mod;
        }
        return s;
      });
      if (changedStudents.length > 0) {
        safeStorageSet(STORAGE_KEYS.STUDENTS, JSON.stringify(modifiedStudents));
        this.broadcastSync('STUDENTS_UPDATED');
        this.upsertStudentsBatch(changedStudents);
      }
    }

    return {
      success: true,
      deletedCount,
      message: `Berhasil menghapus ${deletedCount} kelas terpilih!`,
      classes: updated
    };
  }

  // --- SYSTEM USERS & AUTHENTICATION MANAGEMENT ---
  static getSystemUsers(options?: { includeDeleted?: boolean }): SystemUser[] {
    const includeDeleted = Boolean(options?.includeDeleted);
    if (typeof window === 'undefined') {
      return includeDeleted ? initialSystemUsers : initialSystemUsers.filter(u => !u.deletedAt);
    }
    const data = localStorage.getItem(STORAGE_KEYS.SYSTEM_USERS);
    if (!data) {
      return includeDeleted ? initialSystemUsers : initialSystemUsers.filter(u => !u.deletedAt);
    }
    try {
      const parsed: SystemUser[] = JSON.parse(data);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const normalized = parsed.map(u => {
          const perms = Array.isArray(u.permissions) && u.permissions.length > 0
            ? u.permissions
            : (Array.isArray(u.allowedFeatures) && u.allowedFeatures.length > 0
                ? u.allowedFeatures
                : getDefaultPermissionsForRole(u.role));
          return {
            ...u,
            permissions: perms,
            allowedFeatures: perms
          };
        });
        return includeDeleted ? normalized : normalized.filter(u => !u.deletedAt);
      }
      return includeDeleted ? initialSystemUsers : initialSystemUsers.filter(u => !u.deletedAt);
    } catch {
      return includeDeleted ? initialSystemUsers : initialSystemUsers.filter(u => !u.deletedAt);
    }
  }

  static async saveSystemUsers(users: SystemUser[]) {
    if (typeof window === 'undefined') return;
    safeStorageSet(STORAGE_KEYS.SYSTEM_USERS, JSON.stringify(users));
    this.broadcastSync('USERS_UPDATED');

    if (!isFirebaseConfigured || users.length === 0 || !this.isNetworkOnline()) {
      return;
    }

    // Sync in background to Cloud Firestore using chunked batch operations
    try {
      const ops: FirestoreBatchOp[] = users.map(u => ({
        type: 'set',
        ref: doc(db, 'system_users', u.id),
        data: sanitizeForFirestore(u),
        merge: true
      }));
      await this.commitBatchOperations(ops);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'system_users');
    }
  }

  static async addSystemUser(userData: Omit<SystemUser, 'id' | 'createdAt' | 'updatedAt'> & { plainPassword?: string }): Promise<{ success: boolean; message: string; user?: SystemUser }> {
    const cleanUsername = userData.username.trim().toLowerCase();
    if (!cleanUsername) {
      return { success: false, message: 'Username tidak boleh kosong!' };
    }
    const rawPass = (userData.plainPassword || userData.password || '').trim();
    if (!rawPass || rawPass.length < 6) {
      return { success: false, message: 'Kata sandi minimal 6 karakter (syarat autentikasi Firebase)!' };
    }
    if (!userData.name || userData.name.trim().length === 0) {
      return { success: false, message: 'Nama lengkap wajib diisi!' };
    }

    const allUsers = this.getSystemUsers({ includeDeleted: true });
    const existingActive = allUsers.find(u => !u.deletedAt && u.username.toLowerCase() === cleanUsername);
    if (existingActive) {
      return { success: false, message: `Username "${cleanUsername}" sudah digunakan oleh akun lain!` };
    }
    const existingDeleted = allUsers.find(u => Boolean(u.deletedAt) && u.username.toLowerCase() === cleanUsername);
    if (isFirebaseConfigured && existingDeleted) {
      return {
        success: false,
        message: `Username "${cleanUsername}" masih terdaftar di Firebase Authentication dari akun yang pernah dihapus. Gunakan username lain atau hapus akun lama terlebih dahulu di Firebase Console (Authentication -> Users).`
      };
    }

    let newUid = `usr-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    let localPasswordHash: string | undefined;

    if (isFirebaseConfigured && this.isNetworkOnline()) {
      try {
        const secAuth = getSecondaryAuth();
        const authEmail = usernameToAuthEmail(cleanUsername);
        const cred = await createUserWithEmailAndPassword(secAuth, authEmail, rawPass);
        newUid = cred.user.uid;
        await signOut(secAuth);
      } catch (authErr: any) {
        console.error('Firebase Auth user creation error:', authErr);
        if (authErr?.code === 'auth/email-already-in-use') {
          return {
            success: false,
            message: `Username "${cleanUsername}" sudah terdaftar di Firebase Authentication! Gunakan username lain atau hapus akun lama di Firebase Console (Authentication -> Users).`
          };
        }
        return { success: false, message: `Gagal membuat akun di Firebase Auth: ${authErr?.message || authErr}` };
      }
    } else if (!isFirebaseConfigured) {
      localPasswordHash = await hashPasswordSHA256(rawPass);
    }

    const effectivePerms = Array.isArray(userData.permissions) && userData.permissions.length > 0
      ? userData.permissions
      : (Array.isArray(userData.allowedFeatures) && userData.allowedFeatures.length > 0
          ? userData.allowedFeatures
          : getDefaultPermissionsForRole(userData.role));

    const now = new Date().toISOString();

    const newUser: SystemUser = {
      id: newUid,
      username: cleanUsername,
      ...(localPasswordHash ? { passwordHash: localPasswordHash } : {}),
      name: userData.name.trim(),
      role: userData.role,
      permissions: effectivePerms,
      allowedFeatures: effectivePerms,
      phone: userData.phone?.trim() || undefined,
      email: userData.email?.trim() || undefined,
      isActive: userData.isActive !== false,
      createdAt: now,
      updatedAt: now
    };

    const updatedList = [newUser, ...allUsers];
    localStorage.setItem(STORAGE_KEYS.SYSTEM_USERS, JSON.stringify(updatedList));
    this.broadcastSync('USERS_UPDATED');

    if (isFirebaseConfigured && this.isNetworkOnline()) {
      setDoc(doc(db, 'system_users', newUser.id), sanitizeForFirestore(newUser)).catch(err => {
        handleFirestoreError(err, OperationType.CREATE, `system_users/${newUser.id}`);
      });
    }

    return { success: true, message: `Akun "${newUser.name}" (@${newUser.username}) berhasil ditambahkan!`, user: newUser };
  }

  static async updateSystemUser(user: SystemUser, newPlainPassword?: string): Promise<{ success: boolean; message: string }> {
    const cleanUsername = user.username.trim().toLowerCase();
    if (!cleanUsername) {
      return { success: false, message: 'Username tidak boleh kosong!' };
    }
    if (!user.name || user.name.trim().length === 0) {
      return { success: false, message: 'Nama pengguna wajib diisi!' };
    }

    const allUsers = this.getSystemUsers({ includeDeleted: true });
    const existingTarget = allUsers.find(u => u.id === user.id);

    // Prevent username change in Firebase Auth mode (would desync from Firebase Auth email)
    if (isFirebaseConfigured && existingTarget && existingTarget.username.toLowerCase() !== cleanUsername) {
      return {
        success: false,
        message: 'Username tidak dapat diubah pada mode Firebase Authentication karena terikat dengan kredensial login. Buat akun baru jika ingin mengganti username.'
      };
    }

    const duplicate = allUsers.find(u => !u.deletedAt && u.id !== user.id && u.username.toLowerCase() === cleanUsername);
    if (duplicate) {
      return { success: false, message: `Username "${cleanUsername}" sudah dipakai oleh pengguna lain!` };
    }

    const effectivePerms = Array.isArray(user.permissions) && user.permissions.length > 0
      ? user.permissions
      : (Array.isArray(user.allowedFeatures) && user.allowedFeatures.length > 0
          ? user.allowedFeatures
          : getDefaultPermissionsForRole(user.role));

    const now = new Date().toISOString();
    let newPasswordHash = isFirebaseConfigured ? undefined : user.passwordHash;
    const cleanNewPass = newPlainPassword?.trim() || '';

    if (cleanNewPass.length > 0) {
      if (cleanNewPass.length < 6) {
        return { success: false, message: 'Kata sandi baru minimal 6 karakter (syarat autentikasi Firebase)!' };
      }

      if (isFirebaseConfigured) {
        if (!auth.currentUser || auth.currentUser.uid !== user.id) {
          return {
            success: false,
            message: 'Kata sandi akun pengguna lain tidak dapat diubah langsung dari browser (batasan Firebase Auth Client SDK). Ubah melalui Firebase Console (Authentication -> Users) atau biarkan kolom sandi kosong untuk menyimpan perubahan profil saja.'
          };
        }
        try {
          await updatePassword(auth.currentUser, cleanNewPass);
        } catch (authErr: any) {
          if (authErr?.code === 'auth/requires-recent-login') {
            return {
              success: false,
              message: 'Sesi login terlalu lama untuk ganti sandi langsung. Gunakan tombol "Ubah Kata Sandi" (ikon kunci) untuk verifikasi sandi lama terlebih dahulu.'
            };
          }
          return {
            success: false,
            message: `Gagal memperbarui kata sandi di Firebase Auth: ${authErr?.message || authErr}`
          };
        }
      } else {
        newPasswordHash = await hashPasswordSHA256(cleanNewPass);
      }
    }

    const updatedUser: SystemUser = {
      ...user,
      id: user.id,
      username: cleanUsername,
      name: user.name.trim(),
      ...(newPasswordHash ? { passwordHash: newPasswordHash } : {}),
      permissions: effectivePerms,
      allowedFeatures: effectivePerms,
      phone: user.phone?.trim() || undefined,
      email: user.email?.trim() || undefined,
      updatedAt: now
    };
    delete updatedUser.password;
    if (isFirebaseConfigured) {
      delete updatedUser.passwordHash;
    }

    const updatedList = allUsers.map(u => u.id === user.id ? updatedUser : u);
    localStorage.setItem(STORAGE_KEYS.SYSTEM_USERS, JSON.stringify(updatedList));
    this.broadcastSync('USERS_UPDATED');

    if (isFirebaseConfigured && this.isNetworkOnline()) {
      try {
        const updatePayload: Record<string, any> = {
          username: cleanUsername,
          name: updatedUser.name,
          role: updatedUser.role,
          permissions: effectivePerms,
          allowedFeatures: effectivePerms,
          isActive: updatedUser.isActive,
          updatedAt: now,
          password: deleteField(),
          passwordHash: deleteField()
        };
        if (updatedUser.phone !== undefined) updatePayload.phone = updatedUser.phone;
        if (updatedUser.email !== undefined) updatePayload.email = updatedUser.email;

        await updateDoc(doc(db, 'system_users', user.id), updatePayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `system_users/${user.id}`);
      }
    }

    return { success: true, message: `Data akun "${updatedUser.name}" berhasil diperbarui!` };
  }

  static async resetUserPasswordWithAdminCheck(params: {
    targetUserId: string;
    adminUsername: string;
    adminPasswordPlain: string;
    newPasswordPlain: string;
  }): Promise<{ success: boolean; message: string }> {
    const { targetUserId, adminUsername, adminPasswordPlain, newPasswordPlain } = params;

    if (!adminPasswordPlain || !newPasswordPlain) {
      return { success: false, message: 'Kata sandi verifikasi dan kata sandi baru wajib diisi!' };
    }
    const cleanNewPass = newPasswordPlain.trim();
    if (cleanNewPass.length < 6) {
      return { success: false, message: 'Kata sandi baru minimal 6 karakter (syarat autentikasi Firebase)!' };
    }

    const allUsers = this.getSystemUsers({ includeDeleted: true });
    const target = allUsers.find(u => u.id === targetUserId && !u.deletedAt);
    if (!target) {
      return { success: false, message: 'Akun target tidak ditemukan!' };
    }

    const now = new Date().toISOString();

    if (isFirebaseConfigured) {
      const currentFbUser = auth.currentUser;
      if (!currentFbUser || currentFbUser.uid !== targetUserId) {
        return {
          success: false,
          message: 'Firebase Auth Client SDK tidak dapat mereset kata sandi akun pengguna lain secara langsung tanpa server Admin SDK. Silakan ubah kata sandi akun ini di Firebase Console (Authentication -> Users), atau nonaktifkan akun lama dan buat akun baru.'
        };
      }

      try {
        const authEmail = currentFbUser.email || usernameToAuthEmail(target.username || adminUsername);
        const credential = EmailAuthProvider.credential(authEmail, adminPasswordPlain.trim());
        await reauthenticateWithCredential(currentFbUser, credential);
        await updatePassword(currentFbUser, cleanNewPass);
      } catch (authErr: any) {
        const code = authErr?.code || '';
        if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
          return { success: false, message: 'Verifikasi kata sandi saat ini salah!' };
        }
        if (code === 'auth/weak-password') {
          return { success: false, message: 'Kata sandi baru terlalu lemah. Gunakan minimal 6 karakter.' };
        }
        return { success: false, message: `Gagal memperbarui kata sandi di Firebase Auth: ${authErr?.message || authErr}` };
      }

      if (this.isNetworkOnline()) {
        try {
          await updateDoc(doc(db, 'system_users', targetUserId), {
            password: deleteField(),
            passwordHash: deleteField(),
            updatedAt: now
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `system_users/${targetUserId}`);
        }
      }

      const updatedUser: SystemUser = {
        ...target,
        updatedAt: now
      };
      delete updatedUser.password;
      delete updatedUser.passwordHash;

      const updatedList = allUsers.map(u => u.id === targetUserId ? updatedUser : u);
      localStorage.setItem(STORAGE_KEYS.SYSTEM_USERS, JSON.stringify(updatedList));
      this.broadcastSync('USERS_UPDATED');

      return {
        success: true,
        message: `Kata sandi akun "${target.name}" (@${target.username}) berhasil diperbarui di Firebase Authentication!`
      };
    }

    // Local mode (!isFirebaseConfigured): verify admin password hash without mutating sessions
    const adminUser = allUsers.find(u => !u.deletedAt && u.username.toLowerCase() === adminUsername.trim().toLowerCase());
    if (!adminUser || adminUser.role !== 'admin' || !adminUser.passwordHash) {
      return { success: false, message: 'Verifikasi kata sandi Admin gagal! Akun bukan Administrator.' };
    }
    const isAdminPassValid = await verifyPasswordSHA256(adminPasswordPlain.trim(), adminUser.passwordHash);
    if (!isAdminPassValid) {
      return { success: false, message: 'Verifikasi kata sandi Admin gagal! Kata sandi salah.' };
    }

    const newHash = await hashPasswordSHA256(cleanNewPass);
    const updatedUser: SystemUser = {
      ...target,
      passwordHash: newHash,
      updatedAt: now
    };
    delete updatedUser.password;

    const updatedList = allUsers.map(u => u.id === targetUserId ? updatedUser : u);
    localStorage.setItem(STORAGE_KEYS.SYSTEM_USERS, JSON.stringify(updatedList));
    this.broadcastSync('USERS_UPDATED');

    return {
      success: true,
      message: `Kata sandi akun "${target.name}" (@${target.username}) berhasil diperbarui (mode lokal)!`
    };
  }

  static deleteSystemUser(userId: string, currentLoggedInUsername?: string): { success: boolean; message: string } {
    const allUsers = this.getSystemUsers({ includeDeleted: true });
    const activeUsers = allUsers.filter(u => !u.deletedAt);
    const target = activeUsers.find(u => u.id === userId);
    if (!target) {
      return { success: false, message: 'Akun tidak ditemukan!' };
    }

    // Protection: cannot delete own logged-in account
    if (currentLoggedInUsername && target.username.toLowerCase() === currentLoggedInUsername.toLowerCase()) {
      return { success: false, message: 'Anda tidak dapat menghapus akun Anda sendiri yang sedang aktif digunakan login!' };
    }

    // Protection: ensure at least one active Admin exists
    const activeAdmins = activeUsers.filter(u => u.role === 'admin' && u.isActive && u.id !== userId);
    if (target.role === 'admin' && activeAdmins.length === 0) {
      return { success: false, message: 'Gagal: Sistem harus memiliki minimal satu akun Administrator yang aktif!' };
    }

    if (isFirebaseConfigured) {
      // Soft-delete & revoke all sessions in Firestore so active sessions are kicked immediately
      // and the record prevents silent auth/email-already-in-use confusion.
      const now = new Date().toISOString();
      const archivedUser: SystemUser = {
        ...target,
        isActive: false,
        deletedAt: now,
        activeSessions: [],
        updatedAt: now
      };
      delete archivedUser.password;
      delete archivedUser.passwordHash;

      const updatedList = allUsers.map(u => u.id === userId ? archivedUser : u);
      localStorage.setItem(STORAGE_KEYS.SYSTEM_USERS, JSON.stringify(updatedList));
      this.broadcastSync('USERS_UPDATED');

      if (!this.isNetworkOnline()) {
        this.addToSyncQueue({
          id: userId,
          entity: 'SYSTEM_USER',
          action: 'UPDATE',
          payload: archivedUser,
          timestamp: now,
          retryCount: 0,
          isOfflineCreated: true
        });
      } else {
        setDoc(doc(db, 'system_users', userId), sanitizeForFirestore(archivedUser), { merge: true }).catch(err => {
          handleFirestoreError(err, OperationType.UPDATE, `system_users/${userId}`);
          this.addToSyncQueue({
            id: userId,
            entity: 'SYSTEM_USER',
            action: 'UPDATE',
            payload: archivedUser,
            timestamp: now,
            retryCount: 0,
            lastError: err instanceof Error ? err.message : String(err),
            isOfflineCreated: true
          });
        });
      }

      return {
        success: true,
        message: `Akun "${target.name}" (@${target.username}) berhasil dihapus dari daftar aktif dan seluruh sesinya diputus. Untuk membebaskan username secara permanen, hapus juga di Firebase Console (Authentication).`
      };
    }

    const updatedList = allUsers.filter(u => u.id !== userId);
    localStorage.setItem(STORAGE_KEYS.SYSTEM_USERS, JSON.stringify(updatedList));
    this.broadcastSync('USERS_UPDATED');

    return { success: true, message: `Akun "${target.name}" (@${target.username}) berhasil dihapus permanen!` };
  }

  static toggleUserStatus(userId: string, currentLoggedInUsername?: string): { success: boolean; message: string } {
    const allUsers = this.getSystemUsers({ includeDeleted: true });
    const currentUsers = allUsers.filter(u => !u.deletedAt);
    const target = currentUsers.find(u => u.id === userId);
    if (!target) return { success: false, message: 'Akun tidak ditemukan!' };

    if (currentLoggedInUsername && target.username.toLowerCase() === currentLoggedInUsername.toLowerCase()) {
      return { success: false, message: 'Anda tidak dapat menonaktifkan akun Anda sendiri yang sedang digunakan!' };
    }

    if (target.role === 'admin' && target.isActive) {
      const otherActiveAdmins = currentUsers.filter(u => u.role === 'admin' && u.isActive && u.id !== userId);
      if (otherActiveAdmins.length === 0) {
        return { success: false, message: 'Tidak dapat menonaktifkan satu-satunya Administrator yang aktif!' };
      }
    }

    const newStatus = !target.isActive;
    const now = new Date().toISOString();
    const updatedUser: SystemUser = {
      ...target,
      isActive: newStatus,
      ...(newStatus ? {} : { activeSessions: [] }),
      updatedAt: now
    };

    const updatedList = allUsers.map(u => u.id === userId ? updatedUser : u);
    localStorage.setItem(STORAGE_KEYS.SYSTEM_USERS, JSON.stringify(updatedList));
    this.broadcastSync('USERS_UPDATED');

    if (!this.isNetworkOnline()) {
      this.addToSyncQueue({
        id: userId,
        entity: 'SYSTEM_USER',
        action: 'UPDATE',
        payload: updatedUser,
        timestamp: new Date().toISOString(),
        retryCount: 0,
        isOfflineCreated: true
      });
    } else {
      setDoc(doc(db, 'system_users', userId), sanitizeForFirestore(updatedUser)).catch(err => {
        handleFirestoreError(err, OperationType.UPDATE, `system_users/${userId}`);
        this.addToSyncQueue({
          id: userId,
          entity: 'SYSTEM_USER',
          action: 'UPDATE',
          payload: updatedUser,
          timestamp: new Date().toISOString(),
          retryCount: 0,
          lastError: err instanceof Error ? err.message : String(err),
          isOfflineCreated: true
        });
      });
    }

    return { 
      success: true, 
      message: `Akun "${target.name}" berhasil ${newStatus ? 'diaktifkan' : 'dinonaktifkan'}!` 
    };
  }

  // --- DEVICE & SESSION MANAGEMENT (MAX 2 DEVICES PER ACCOUNT & 1-HOUR EXPIRY) ---
  static async authenticateUser(username: string, password: string): Promise<{ 
    success: boolean; 
    user?: SystemUser; 
    session?: UserSession; 
    message: string;
    displacedSessionName?: string;
  }> {
    const cleanUser = username.trim().toLowerCase();
    const cleanPass = password.trim();

    if (!cleanUser || !cleanPass) {
      return { success: false, message: 'Username dan kata sandi wajib diisi!' };
    }

    let found: SystemUser | null = null;
    const canReachFirebase = isFirebaseConfigured && (typeof navigator === 'undefined' || navigator.onLine) && !this.getSimulateOffline();

    if (!isFirebaseConfigured) {
      // Fallback mode lokal jika konfigurasi Firebase belum ada
      const localUsers = this.getSystemUsers();
      const localFound = localUsers.find(u => u.username && u.username.toLowerCase() === cleanUser);
      if (!localFound || !localFound.isActive || localFound.deletedAt) {
        return { success: false, message: 'Username atau kata sandi yang Anda masukkan salah.' };
      }
      if (!localFound.passwordHash) {
        return { success: false, message: 'Akun lokal tidak memiliki kredensial yang valid.' };
      }
      const isPasswordValid = await verifyPasswordSHA256(cleanPass, localFound.passwordHash);
      if (!isPasswordValid) {
        return { success: false, message: 'Username atau kata sandi yang Anda masukkan salah.' };
      }
      found = localFound;
    } else {
      let uid: string;
      try {
        const authEmail = usernameToAuthEmail(cleanUser);
        const cred = await signInWithEmailAndPassword(auth, authEmail, cleanPass);
        uid = cred.user.uid;
      } catch (authErr: any) {
        console.warn('Firebase signInWithEmailAndPassword note:', authErr);
        const errCode = authErr?.code || '';
        if (errCode === 'auth/user-not-found' || errCode === 'auth/wrong-password' || errCode === 'auth/invalid-credential') {
          return { success: false, message: 'Username atau kata sandi yang Anda masukkan salah.' };
        }
        if (errCode === 'auth/too-many-requests') {
          return { success: false, message: 'Terlalu banyak percobaan gagal. Akses login dikunci sementara oleh server.' };
        }
        return { success: false, message: `Autentikasi gagal: ${authErr?.message || 'Periksa kembali kredensial Anda.'}` };
      }

      // Ambil profil user langsung dari dokumen doc(db, 'system_users', uid) (server-first saat online)
      let firestoreResponded = false;
      let firestoreUnreachable = !canReachFirebase;
      const userDocRef = doc(db, 'system_users', uid);

      try {
        let docSnap = canReachFirebase ? await getDocFromServer(userDocRef) : undefined;
        if (!docSnap) {
          docSnap = await getDoc(userDocRef);
        }
        if (docSnap) {
          firestoreResponded = true;
          if (docSnap.exists()) {
            found = { ...(docSnap.data() as SystemUser), id: docSnap.id };
          }
        }
      } catch (dbErr: any) {
        const code = dbErr?.code || '';
        console.warn('Failed to fetch system_user document from Firestore:', dbErr);
        if (code === 'unavailable' || code === 'failed-precondition') {
          firestoreUnreachable = true;
          try {
            const cachedSnap = await getDoc(userDocRef);
            if (cachedSnap && cachedSnap.exists()) {
              found = { ...(cachedSnap.data() as SystemUser), id: cachedSnap.id };
            }
          } catch {
            // Abaikan error cache, lanjut ke fallback localStorage berdasarkan UID
          }
        } else if (code === 'permission-denied') {
          await signOut(auth).catch(() => {});
          safeStorageRemove(STORAGE_KEYS.CURRENT_SESSION_ID);
          safeStorageRemove(STORAGE_KEYS.CURRENT_USER_ID);
          return {
            success: false,
            message: 'Akses profil pengguna ditolak oleh server (permission-denied). Periksa dokumen system_users dan Firestore Rules.'
          };
        } else {
          firestoreUnreachable = true;
        }
      }

      // Fallback cache lokal HANYA jika Firestore tidak dapat dijangkau, dan WAJIB cocok berdasarkan UID (bukan username)
      if (!found && firestoreUnreachable && !firestoreResponded) {
        const localUsers = this.getSystemUsers({ includeDeleted: true });
        found = localUsers.find(u => u.id === uid) || null;
      }

      if (!found) {
        await signOut(auth).catch(() => {});
        safeStorageRemove(STORAGE_KEYS.CURRENT_SESSION_ID);
        safeStorageRemove(STORAGE_KEYS.CURRENT_USER_ID);
        return {
          success: false,
          message: firestoreResponded
            ? `Profil pengguna tidak ditemukan di database untuk UID akun ini (${uid}). Pastikan ID dokumen di koleksi system_users sama dengan User UID di Firebase Authentication.`
            : 'Profil pengguna tidak ditemukan dalam database sistem.'
        };
      }

      // Pastikan ID profil selalu konsisten dengan UID Firebase Auth
      found = {
        ...found,
        id: uid,
        username: (found.username || (cleanUser.includes('@') ? cleanUser.split('@')[0] : cleanUser)).trim().toLowerCase()
      };
    }

    if (!found.isActive || found.deletedAt) {
      if (isFirebaseConfigured) {
        await signOut(auth).catch(() => {});
      }
      safeStorageRemove(STORAGE_KEYS.CURRENT_SESSION_ID);
      safeStorageRemove(STORAGE_KEYS.CURRENT_USER_ID);
      return {
        success: false,
        message: 'Akun Anda telah dihapus atau sedang dinonaktifkan oleh Administrator. Silakan hubungi admin sekolah.'
      };
    }

    const now = new Date().toISOString();
    const newSession = createNewSession(found.id);
    const effectivePerms = Array.isArray(found.permissions) && found.permissions.length > 0
      ? found.permissions
      : (Array.isArray(found.allowedFeatures) && found.allowedFeatures.length > 0
          ? found.allowedFeatures
          : getDefaultPermissionsForRole(found.role));

    let updatedSessions: UserSession[];
    let displacedSessionName: string | undefined;
    let successMessage: string;

    // KIOSK ROLE SPECIAL RULE: Lewati aturan batas 2 perangkat & batas 1 jam (sesi terminal Kiosk bersifat permanen)
    if (found.role === 'kiosk') {
      updatedSessions = [newSession];
      successMessage = isFirebaseConfigured
        ? 'Login PC Kiosk Gerbang berhasil (Sesi Kiosk Permanen).'
        : 'Login mode lokal PC Kiosk berhasil.';
    } else {
      // ROLE STAF (admin, guru_piket, kesiswaan): Batas maksimal 2 perangkat & 1-jam sesi
      const nowMs = Date.now();
      const validExistingSessions = (found.activeSessions || []).filter(s => {
        if (s.deviceId === newSession.deviceId) return false;
        const loginTime = new Date(s.loginAt).getTime();
        return (nowMs - loginTime) < SESSION_MAX_DURATION_MS;
      });

      validExistingSessions.sort((a, b) => new Date(a.loginAt).getTime() - new Date(b.loginAt).getTime());

      let retainedSessions = validExistingSessions;
      if (validExistingSessions.length >= MAX_ACTIVE_DEVICES_PER_ACCOUNT) {
        const oldest = validExistingSessions[0];
        displacedSessionName = oldest.deviceName;
        retainedSessions = validExistingSessions.slice(validExistingSessions.length - (MAX_ACTIVE_DEVICES_PER_ACCOUNT - 1));
      }

      updatedSessions = [...retainedSessions, newSession];
      successMessage = isFirebaseConfigured ? 'Login Berhasil' : 'Login mode lokal berhasil.';
    }

    const sanitizedSessions = sanitizeForFirestore(updatedSessions);
    const updatedUser: SystemUser = {
      ...found,
      permissions: effectivePerms,
      allowedFeatures: effectivePerms,
      lastLogin: now,
      updatedAt: now,
      activeSessions: updatedSessions
    };
    if (isFirebaseConfigured) {
      delete updatedUser.password;
      delete updatedUser.passwordHash;
    }

    if (canReachFirebase) {
      try {
        await updateDoc(doc(db, 'system_users', found.id), {
          lastLogin: now,
          updatedAt: now,
          activeSessions: sanitizedSessions,
          password: deleteField(),
          passwordHash: deleteField()
        });
        this.isCloudConnected = true;
      } catch (err: any) {
        const errCode = err?.code || '';
        handleFirestoreError(err, OperationType.UPDATE, `system_users/${found.id}`);
        if (errCode !== 'unavailable') {
          await signOut(auth).catch(() => {});
          safeStorageRemove(STORAGE_KEYS.CURRENT_SESSION_ID);
          safeStorageRemove(STORAGE_KEYS.CURRENT_USER_ID);
          return {
            success: false,
            message: errCode === 'permission-denied'
              ? 'Login berhasil di Firebase Auth, tetapi gagal memperbarui sesi di database (izin ditolak). Pastikan dokumen system_users sesuai dengan UID akun dan Firestore Rules aktif.'
              : 'Login berhasil di Firebase Auth, tetapi gagal menyimpan sesi ke database. Silakan coba kembali.'
          };
        }
      }
    }

    const currentUsers = this.getSystemUsers({ includeDeleted: true });
    const updatedList = currentUsers.some(u => u.id === found!.id)
      ? currentUsers.map(u => u.id === found!.id ? updatedUser : u)
      : [...currentUsers, updatedUser];

    safeStorageSet(STORAGE_KEYS.SYSTEM_USERS, JSON.stringify(updatedList));
    safeStorageSet(STORAGE_KEYS.CURRENT_SESSION_ID, newSession.sessionId);
    safeStorageSet(STORAGE_KEYS.CURRENT_USER_ID, found.id);

    this.broadcastSync('USERS_UPDATED');

    return {
      success: true,
      user: updatedUser,
      session: newSession,
      displacedSessionName,
      message: successMessage
    };
  }

  static getCurrentSessionId(): string | null {
    if (typeof window === 'undefined') return null;
    return safeStorageGet(STORAGE_KEYS.CURRENT_SESSION_ID);
  }

  static getCurrentUserId(): string | null {
    if (typeof window === 'undefined') return null;
    return safeStorageGet(STORAGE_KEYS.CURRENT_USER_ID);
  }

  static getActiveAuthUser(): { id: string; username: string; role: Role; name: string; permissions?: string[]; allowedFeatures?: string[] } | null {
    if (typeof window === 'undefined') return null;
    const uid = this.getCurrentUserId();
    const sid = this.getCurrentSessionId();
    if (!uid || !sid) return null;

    const validation = this.validateActiveSession(uid, sid);
    if (!validation.isValid || !validation.user) return null;

    const perms = Array.isArray(validation.user.permissions) && validation.user.permissions.length > 0
      ? validation.user.permissions
      : (Array.isArray(validation.user.allowedFeatures) && validation.user.allowedFeatures.length > 0
          ? validation.user.allowedFeatures
          : getDefaultPermissionsForRole(validation.user.role));

    return {
      id: validation.user.id,
      username: validation.user.username,
      role: validation.user.role as Role,
      name: validation.user.name,
      permissions: perms,
      allowedFeatures: perms
    };
  }

  static validateActiveSession(userId: string, sessionId: string): {
    isValid: boolean;
    user?: SystemUser;
    isDisplaced?: boolean;
    isExpired?: boolean;
    isDeactivated?: boolean;
    reason?: string;
  } {
    const users = this.getSystemUsers();
    const user = users.find(u => u.id === userId);

    if (!user) {
      return { isValid: false, isDeactivated: true, reason: 'Pengguna tidak ditemukan dalam sistem.' };
    }

    if (!user.isActive || user.deletedAt) {
      return { isValid: false, isDeactivated: true, reason: 'Akun telah dihapus atau dinonaktifkan oleh Administrator.' };
    }

    // Role kiosk memiliki sesi permanen tanpa rotasi/kedaluwarsa sesi
    if (user.role === 'kiosk') {
      return { isValid: true, user };
    }

    // Check if session ID still exists in user.activeSessions
    const activeSessions = user.activeSessions || [];
    const targetSession = activeSessions.find(s => s.sessionId === sessionId);

    if (!targetSession) {
      return {
        isValid: false,
        isDisplaced: true,
        reason: 'Sesi Anda telah berakhir karena akun ini telah login di perangkat baru atau diputus oleh Admin. (Batas maksimal 2 perangkat per akun).'
      };
    }

    // Check 1-Hour Session Expiration Limit
    const loginTime = new Date(targetSession.loginAt).getTime();
    const now = Date.now();
    if (now - loginTime > SESSION_MAX_DURATION_MS) {
      this.revokeUserSession(userId, sessionId);
      return {
        isValid: false,
        isExpired: true,
        reason: 'Sesi login Anda telah berakhir (Maksimal durasi sesi 1 Jam). Silakan masuk kembali.'
      };
    }

    // Update last seen heartbeat (touch activity)
    this.touchSessionActivity(userId, sessionId);

    return { isValid: true, user };
  }

  static touchSessionActivity(userId: string, sessionId: string) {
    const users = this.getSystemUsers();
    const user = users.find(u => u.id === userId);
    if (!user || !user.activeSessions) return;

    const targetSession = user.activeSessions.find(s => s.sessionId === sessionId);
    if (targetSession) {
      const now = new Date().toISOString();
      const lastSeenMs = targetSession.lastSeenAt ? new Date(targetSession.lastSeenAt).getTime() : 0;
      // Only throttle updates to every 30 seconds
      if (Date.now() - lastSeenMs > 30000) {
        targetSession.lastSeenAt = now;
        localStorage.setItem(STORAGE_KEYS.SYSTEM_USERS, JSON.stringify(users));
      }
    }
  }

  static recordUserLogin(userId: string) {
    const users = this.getSystemUsers();
    const user = users.find(u => u.id === userId);
    if (user) {
      user.lastLogin = new Date().toISOString();
      this.saveSystemUsers(users);
    }
  }

  static async logoutCurrentUser(userId?: string, sessionId?: string): Promise<void> {
    const uid = userId || this.getCurrentUserId();
    const sid = sessionId || this.getCurrentSessionId();

    // Clear local session markers FIRST before revoking the session in storage/Firestore
    // so same-tab USERS_UPDATED sync listeners never misclassify voluntary logout as a forced displacement.
    safeStorageRemove(STORAGE_KEYS.CURRENT_SESSION_ID);
    safeStorageRemove(STORAGE_KEYS.CURRENT_USER_ID);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('rfid_app_current_session_id_v1');
      localStorage.removeItem('rfid_app_current_user_id_v1');
    }

    this.stopCloudSync();

    if (uid && sid) {
      this.revokeUserSession(uid, sid, { silentBroadcast: true });
    }

    try {
      await signOut(auth);
    } catch (e) {
      console.warn('Firebase signOut note:', e);
    }
  }

  static revokeUserSession(
    userId: string,
    sessionId: string,
    options?: { silentBroadcast?: boolean }
  ): { success: boolean; message: string } {
    const users = this.getSystemUsers();
    const user = users.find(u => u.id === userId);
    if (!user) return { success: false, message: 'User tidak ditemukan.' };

    const filteredSessions = (user.activeSessions || []).filter(s => s.sessionId !== sessionId);
    const updatedUser: SystemUser = {
      ...user,
      activeSessions: filteredSessions,
      updatedAt: new Date().toISOString()
    };

    const updatedList = users.map(u => u.id === userId ? updatedUser : u);
    localStorage.setItem(STORAGE_KEYS.SYSTEM_USERS, JSON.stringify(updatedList));
    if (!options?.silentBroadcast) {
      this.broadcastSync('USERS_UPDATED');
    }

    setDoc(doc(db, 'system_users', userId), sanitizeForFirestore(updatedUser)).catch(err => {
      handleFirestoreError(err, OperationType.UPDATE, `system_users/${userId}`);
    });

    return { success: true, message: 'Sesi perangkat berhasil diputus.' };
  }

  static getUserActiveSessions(userId: string): UserSession[] {
    const users = this.getSystemUsers();
    const user = users.find(u => u.id === userId);
    return user?.activeSessions || [];
  }

  // --- LATE FOLLOW-UPS MANAGEMENT (TINDAK LANJUT SISWA TERLAMBAT) ---
  static getLateFollowUps(): Record<string, LateFollowUpAction> {
    if (typeof window === 'undefined') return {};
    const data = localStorage.getItem(STORAGE_KEYS.LATE_FOLLOWUPS);
    if (!data) return {};
    try {
      return JSON.parse(data);
    } catch {
      return {};
    }
  }

  static getLateFollowUpForStudent(studentId: string): LateFollowUpAction | undefined {
    const all = this.getLateFollowUps();
    return all[studentId];
  }

  static setLateFollowUp(followUp: LateFollowUpAction): { success: boolean; message: string } {
    if (!followUp.studentId) {
      return { success: false, message: 'ID Siswa wajib ada.' };
    }

    const map = this.getLateFollowUps();
    const now = new Date().toISOString();
    const cleanAction: LateFollowUpAction = {
      ...followUp,
      id: followUp.id || `fu-${followUp.studentId}-${Date.now()}`,
      updatedAt: now
    };

    map[followUp.studentId] = cleanAction;
    localStorage.setItem(STORAGE_KEYS.LATE_FOLLOWUPS, JSON.stringify(map));
    this.broadcastSync('FOLLOWUPS_UPDATED');

    if (!this.isNetworkOnline()) {
      this.addToSyncQueue({
        id: followUp.studentId,
        entity: 'FOLLOWUP',
        action: 'CREATE',
        payload: cleanAction,
        timestamp: new Date().toISOString(),
        retryCount: 0,
        isOfflineCreated: true
      });
    } else {
      setDoc(doc(db, 'late_followups', followUp.studentId), sanitizeForFirestore(cleanAction)).catch(err => {
        handleFirestoreError(err, OperationType.WRITE, `late_followups/${followUp.studentId}`);
        this.addToSyncQueue({
          id: followUp.studentId,
          entity: 'FOLLOWUP',
          action: 'CREATE',
          payload: cleanAction,
          timestamp: new Date().toISOString(),
          retryCount: 0,
          lastError: err instanceof Error ? err.message : String(err),
          isOfflineCreated: true
        });
      });
    }

    return { success: true, message: 'Tindak lanjut siswa berhasil dicatat & disinkronkan.' };
  }

  static deleteLateFollowUp(studentId: string): { success: boolean; message: string } {
    const map = this.getLateFollowUps();
    if (map[studentId]) {
      delete map[studentId];
      localStorage.setItem(STORAGE_KEYS.LATE_FOLLOWUPS, JSON.stringify(map));
      this.broadcastSync('FOLLOWUPS_UPDATED');

      if (!this.isNetworkOnline()) {
        this.addToSyncQueue({
          id: studentId,
          entity: 'FOLLOWUP',
          action: 'DELETE',
          payload: null,
          timestamp: new Date().toISOString(),
          retryCount: 0,
          isOfflineCreated: true
        });
      } else {
        deleteDoc(doc(db, 'late_followups', studentId)).catch(err => {
          handleFirestoreError(err, OperationType.DELETE, `late_followups/${studentId}`);
          this.addToSyncQueue({
            id: studentId,
            entity: 'FOLLOWUP',
            action: 'DELETE',
            payload: null,
            timestamp: new Date().toISOString(),
            retryCount: 0,
            lastError: err instanceof Error ? err.message : String(err),
            isOfflineCreated: true
          });
        });
      }
    }
    return { success: true, message: 'Data tindak lanjut berhasil direset.' };
  }

  // --- SCHEDULE & SETTINGS ---
  static normalizeSchedule(raw: Partial<SchoolSchedule> | null | undefined): SchoolSchedule {
    const base = raw || {};
    const effectiveCooldown = Number(base.cooldownSeconds ?? base.antiSpamCooldownSeconds ?? 60);
    return {
      ...initialSchedule,
      ...base,
      schoolName: base.schoolName && base.schoolName !== "SMK / SMA UTAMA MANDIRI" ? base.schoolName : "SMK EKONOMIKA DEPOK",
      schoolAddress: base.schoolAddress || "Jl. Raya Sawangan No. 45, Pancoran Mas, Kota Depok, Jawa Barat",
      academicYear: (!base.academicYear || base.academicYear === '2024/2025' || base.academicYear === '2025/2026') ? '2026/2027' : base.academicYear,
      entryStartTime: base.entryStartTime || '06:00',
      entryDeadlineTime: base.entryDeadlineTime || '07:15',
      entryEndTime: base.entryEndTime || '08:30',
      exitStartTime: base.exitStartTime || '14:00',
      exitEndTime: base.exitEndTime || '17:00',
      cooldownSeconds: effectiveCooldown,
      antiSpamCooldownSeconds: effectiveCooldown,
      marqueeSpeed: base.marqueeSpeed || 'normal',
      marqueeTheme: base.marqueeTheme || 'emerald',
      marqueeDisplayMode: base.marqueeDisplayMode || 'marquee_scroll',
      marqueeFontSize: base.marqueeFontSize || 'base',
      nightLockEnabled: base.nightLockEnabled !== false,
      nightLockStart: base.nightLockStart || '20:00',
      nightLockEnd: base.nightLockEnd || '05:00',
      manualGateOverride: Boolean(base.manualGateOverride),
      manualScannerLock: Boolean(base.manualScannerLock),
      isKioskLocked: Boolean(base.isKioskLocked),
      kioskRemoteNote: base.kioskRemoteNote !== undefined ? String(base.kioskRemoteNote) : undefined,
      kioskRemoteUpdatedAt: base.kioskRemoteUpdatedAt !== undefined ? String(base.kioskRemoteUpdatedAt) : undefined,
      kioskRemoteUpdatedBy: base.kioskRemoteUpdatedBy !== undefined ? String(base.kioskRemoteUpdatedBy) : undefined
    };
  }

  static getSchedule(): SchoolSchedule {
    if (typeof window === 'undefined') return initialSchedule;
    const data = safeStorageGet(STORAGE_KEYS.SCHEDULE);
    if (!data) {
      const normalized = this.normalizeSchedule(initialSchedule);
      safeStorageSet(STORAGE_KEYS.SCHEDULE, JSON.stringify(normalized));
      return normalized;
    }
    try {
      const parsed = JSON.parse(data);
      return this.normalizeSchedule(parsed);
    } catch {
      return initialSchedule;
    }
  }

  static saveSchedule(schedule: SchoolSchedule) {
    if (typeof window === 'undefined') return;
    const normalizedSchedule = this.normalizeSchedule(schedule);
    safeStorageSet(STORAGE_KEYS.SCHEDULE, JSON.stringify(normalizedSchedule));
    this.broadcastSync('SCHEDULE_UPDATED', normalizedSchedule);
    this.syncScheduleToCloud(normalizedSchedule);
  }

  /**
   * Cloud-First Strict Save untuk Profil Sekolah & Identitas (settings/school_schedule).
   * Menunggu konfirmasi penulisan ke Firebase Cloud Firestore terlebih dahulu sebelum
   * memperbarui cache lokal, sehingga kegagalan cloud tidak pernah dianggap sukses.
   */
  static async saveScheduleAndAwaitCloud(schedule: SchoolSchedule): Promise<SchoolSchedule> {
    const normalizedSchedule = this.normalizeSchedule(schedule);

    if (isFirebaseConfigured) {
      if (!this.isNetworkOnline()) {
        throw new Error('Koneksi internet sedang offline. Perubahan Profil Sekolah wajib terhubung ke Firebase Cloud.');
      }
      await setDoc(
        doc(db, 'settings', 'school_schedule'),
        sanitizeForFirestore(normalizedSchedule),
        { merge: true }
      );
    }

    if (typeof window !== 'undefined') {
      safeStorageSet(STORAGE_KEYS.SCHEDULE, JSON.stringify(normalizedSchedule));
      this.broadcastSync('SCHEDULE_UPDATED', normalizedSchedule);
    }
    return normalizedSchedule;
  }

  // --- DEVICE AUTHORIZATION (DEPRECATED / REMOVED) ---
  static isDeviceVerifiedToday(): boolean {
    return true;
  }

  static verifyDevicePin(_pin: string): { success: boolean; message: string } {
    return { success: true, message: 'Terminal absensi aktif.' };
  }

  static deauthorizeDevice(): void {
    // No-op (fitur otorisasi perangkat dihapus)
  }

  static getDeviceVerificationInfo(): { isVerified: boolean; verifiedDate?: string; verifiedAt?: string } {
    return { isVerified: true };
  }

  private static loadedHistoricalRanges = new Set<string>();

  /**
   * Mengambil data absensi historis berdasarkan rentang tanggal dari Firestore secara on-demand.
   * Jika rentang tanggal berada di dalam 7 hari terakhir, data sudah berada di listener realtime.
   */
  static async fetchAttendanceByDateRange(startDate: string, endDate: string): Promise<AttendanceRecord[]> {
    const currentRecords = this.getAttendanceRecords();
    if (!isFirebaseConfigured || !this.isNetworkOnline() || !db) {
      return currentRecords;
    }

    const cutoffDateStr = getLocalTodayDateString(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000));
    // Jika seluruh rentang berada dalam 7 hari terakhir, data sudah pasti disinkronkan oleh realtime listener
    if (startDate >= cutoffDateStr) {
      return currentRecords;
    }

    const rangeKey = `${startDate}_${endDate}`;
    if (this.loadedHistoricalRanges.has(rangeKey)) {
      return currentRecords;
    }

    try {
      const q = query(
        collection(db, 'attendance_records'),
        where('dateFormatted', '>=', startDate),
        where('dateFormatted', '<=', endDate)
      );
      const snap = await getDocs(q);
      this.loadedHistoricalRanges.add(rangeKey);

      if (!snap.empty) {
        const fetched: AttendanceRecord[] = [];
        snap.forEach(d => {
          const data = d.data() as AttendanceRecord;
          if (data && data.id) {
            fetched.push(data);
          }
        });

        const pendingQueue = this.getPendingSyncQueue();
        const pendingDeleteRecordIds = new Set(
          pendingQueue.filter(q => q.entity === 'ATTENDANCE_RECORD' && q.action === 'DELETE').map(q => q.id)
        );

        const recordMap = new Map<string, AttendanceRecord>();
        currentRecords.forEach(r => recordMap.set(r.id, r));
        fetched.forEach(r => {
          if (!pendingDeleteRecordIds.has(r.id)) {
            recordMap.set(r.id, r);
          }
        });

        const updated = Array.from(recordMap.values()).sort(
          (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        );
        this.saveAttendanceRecords(updated);
        return updated;
      }

      return currentRecords;
    } catch (err) {
      console.warn('[AttendanceStorage] Error fetching historical attendance by range:', err);
      return currentRecords;
    }
  }

  // --- ATTENDANCE RECORDS ---
  static getAttendanceRecords(): AttendanceRecord[] {
    if (typeof window === 'undefined') return [];
    const data = safeStorageGet(STORAGE_KEYS.ATTENDANCE);
    if (!data) {
      const initialLogs = getInitialAttendanceLogs(this.getStudents());
      this.saveAttendanceRecords(initialLogs);
      return initialLogs;
    }
    try {
      const parsed: AttendanceRecord[] = JSON.parse(data);
      if (Array.isArray(parsed)) {
        // Filter out legacy dummy initial log entries (att-1001 s/d att-1005)
        const cleaned = parsed.filter(r => !['att-1001', 'att-1002', 'att-1003', 'att-1004', 'att-1005'].includes(r.id));
        if (cleaned.length !== parsed.length) {
          this.saveAttendanceRecords(cleaned);
        }
        return cleaned;
      }
      return [];
    } catch {
      return [];
    }
  }

  static isStudentAttendance(record: AttendanceRecord | PairedDailyAttendance | any, students?: Student[]): boolean {
    return isStudentAttendance(record, students || this.getStudents());
  }

  static isTeacherAttendance(record: AttendanceRecord | PairedDailyAttendance | any, teachers?: Teacher[]): boolean {
    return isTeacherAttendance(record, teachers || this.getTeachers());
  }

  static getStudentAttendanceRecords(): AttendanceRecord[] {
    const students = this.getStudents();
    return this.getAttendanceRecords().filter(r => isStudentAttendance(r, students));
  }

  static getTeacherAttendanceRecords(): AttendanceRecord[] {
    const teachers = this.getTeachers();
    return this.getAttendanceRecords().filter(r => isTeacherAttendance(r, teachers));
  }

  static saveAttendanceRecords(records: AttendanceRecord[]) {
    if (typeof window === 'undefined') return;
    safeStorageSet(STORAGE_KEYS.ATTENDANCE, JSON.stringify(records));
    this.broadcastSync('ATTENDANCE_UPDATED');
  }

  static async clearAllAttendanceData(): Promise<{ success: boolean; message: string }> {
    return {
      success: false,
      message: 'Penghapusan data presensi dinonaktifkan demi keamanan integritas data.'
    };
  }

  static async deleteAttendanceRecordByIds(_recordIds: string[]): Promise<{ success: boolean; deletedCount: number; message: string }> {
    return {
      success: false,
      deletedCount: 0,
      message: 'Penghapusan data presensi dinonaktifkan demi keamanan integritas data.'
    };
  }

  static cleanOrphanAttendanceRecords(): { success: boolean; deletedCount: number; message: string } {
    return {
      success: false,
      deletedCount: 0,
      message: 'Penghapusan data presensi dinonaktifkan demi keamanan integritas data.'
    };
  }

  static autoHealAttendanceRecords(): { healedCount: number } {
    const students = this.getStudents();
    const teachers = this.getTeachers();
    const records = this.getAttendanceRecords();

    let healedCount = 0;
    const healedRecords: AttendanceRecord[] = [];
    const updated = records.map(r => {
      let changed = false;
      const cleanUid = (r.rfidUid || '').trim().toUpperCase();

      if (isTeacherAttendance(r, teachers)) {
        // Check teacher match: fix missing OR outdated typo names/nip/position
        const match = teachers.find(t => (t.id && r.teacherId && t.id === r.teacherId) || (cleanUid && t.rfidUid && t.rfidUid.trim().toUpperCase() === cleanUid));
        if (match) {
          if (r.teacherId !== match.id || r.teacherName !== match.name || (match.nip && r.nip !== match.nip) || (match.position && r.teacherPosition !== match.position) || r.userType !== 'TEACHER') {
            r.teacherId = match.id;
            r.teacherName = match.name;
            r.nip = match.nip || r.nip;
            r.teacherPosition = match.position || r.teacherPosition;
            r.userType = 'TEACHER';
            changed = true;
          }
        } else if (r.userType !== 'TEACHER') {
          r.userType = 'TEACHER';
          changed = true;
        }
      } else {
        // Check student match: fix missing OR outdated typo names/class/nisn
        const match = students.find(s => (s.id && r.studentId && s.id === r.studentId) || (cleanUid && s.rfidUid && s.rfidUid.trim().toUpperCase() === cleanUid));
        if (match) {
          if (r.studentId !== match.id || r.studentName !== match.name || r.studentClass !== match.class || (match.nisn && r.nisn !== match.nisn) || r.userType !== 'STUDENT') {
            r.studentId = match.id;
            r.studentName = match.name;
            r.nisn = match.nisn || r.nisn;
            r.studentClass = match.class || r.studentClass;
            r.userType = 'STUDENT';
            changed = true;
          }
        } else if (r.userType !== 'STUDENT') {
          r.userType = 'STUDENT';
          changed = true;
        }
      }

      if (changed) {
        healedCount++;
        healedRecords.push(r);
      }
      return r;
    });

    if (healedCount > 0) {
      this.saveAttendanceRecords(updated);
      // Update in cloud using chunked batch operations
      if (isFirebaseConfigured && this.isNetworkOnline()) {
        const ops: FirestoreBatchOp[] = healedRecords.map(r => ({
          type: 'set',
          ref: doc(db, 'attendance_records', r.id),
          data: sanitizeForFirestore(r),
          merge: true
        }));
        this.commitBatchOperations(ops).catch(err => {
          console.warn('Error saving healed records to cloud:', err);
        });
      }
    }

    return { healedCount };
  }

  static getTodayDate(): string {
    return getLocalTodayDateString();
  }

  // In-memory cache helper for daily recaps
  private static cacheDailyRecapLocally(recap: DailyAttendanceRecap) {
    if (typeof window === 'undefined') return;
    const currentRecaps = this.getDailyRecaps();
    const existingIndex = currentRecaps.findIndex(r => r.dateFormatted === recap.dateFormatted);
    let updatedRecaps: DailyAttendanceRecap[];
    if (existingIndex >= 0) {
      updatedRecaps = [...currentRecaps];
      updatedRecaps[existingIndex] = recap;
    } else {
      updatedRecaps = [recap, ...currentRecaps];
    }
    safeStorageSet(STORAGE_KEYS.DAILY_RECAPS, JSON.stringify(updatedRecaps));
  }

  // --- AUTOMATED DAILY ATTENDANCE RESET & SNAPSHOT ARCHIVING ---
  static checkAndProcessDayRollover(): { rolledOver: boolean; previousDate?: string; newDate: string } {
    if (typeof window === 'undefined') return { rolledOver: false, newDate: this.getTodayDate() };
    const today = this.getTodayDate();
    const lastActive = localStorage.getItem(STORAGE_KEYS.LAST_ACTIVE_DATE);

    if (!lastActive) {
      safeStorageSet(STORAGE_KEYS.LAST_ACTIVE_DATE, today);
      return { rolledOver: false, newDate: today };
    }

    if (lastActive !== today) {
      // Cegah duplikasi eksekusi pada tab/sesi yang sama dengan in-memory lock
      if (this.autoRolloverLocks.has(lastActive)) {
        return { rolledOver: false, newDate: today };
      }
      this.autoRolloverLocks.add(lastActive);

      console.log(`[Day Rollover] Previous Date: ${lastActive} -> Today: ${today}. Auto-archiving recap and resetting daily view to 0.`);
      
      // Update active date marker to today first to prevent duplicate trigger
      safeStorageSet(STORAGE_KEYS.LAST_ACTIVE_DATE, today);
      // Otomatis pindahkan listener attendance_records Kiosk Publik ke tanggal hari baru tanpa refresh
      this.rebindPublicKioskDateIfNeeded(today);

      // Jika offline dan Firebase aktif, lewati simpan cloud agar tidak menimpa rekap cloud lengkap
      if (isFirebaseConfigured && !this.isNetworkOnline()) {
        this.broadcastSync('DAY_CHANGED', { previousDate: lastActive, newDate: today });
        this.broadcastSync('ATTENDANCE_UPDATED');
        return { rolledOver: true, previousDate: lastActive, newDate: today };
      }

      // Auto-save snapshot of previous day's attendance to Database and Local storage
      this.saveDailyRecapSnapshot(lastActive, 'AUTO_DAY_ROLLOVER').then(res => {
        // Broadcast day change event with archived recap across tabs
        this.broadcastSync('DAY_CHANGED', { 
          previousDate: lastActive, 
          newDate: today,
          recap: res.recap
        });
        this.broadcastSync('ATTENDANCE_UPDATED');
      }).catch(err => {
        console.warn('Auto-archive on day rollover error:', err);
        this.broadcastSync('DAY_CHANGED', { previousDate: lastActive, newDate: today });
        this.broadcastSync('ATTENDANCE_UPDATED');
      });

      return { rolledOver: true, previousDate: lastActive, newDate: today };
    }

    return { rolledOver: false, newDate: today };
  }

  static async triggerManualArchiveAndReset(targetDateStr?: string): Promise<{ success: boolean; recap: DailyAttendanceRecap; message: string }> {
    const targetDate = targetDateStr || this.getTodayDate();
    const saveRes = await this.saveDailyRecapSnapshot(targetDate, 'MANUAL_BY_ADMIN');
    
    // Broadcast notification
    this.broadcastSync('DAY_CHANGED', {
      previousDate: targetDate,
      newDate: this.getTodayDate(),
      recap: saveRes.recap
    });
    this.broadcastSync('ATTENDANCE_UPDATED');

    return {
      success: true,
      recap: saveRes.recap,
      message: `Berhasil mengarsipkan rekap absensi tanggal ${targetDate} ke database Firestore!`
    };
  }

  static async saveDailyRecapSnapshot(
    targetDateStr?: string, 
    savedBy: string = 'MANUAL_SESSION_CLOSE'
  ): Promise<{ success: boolean; recap: DailyAttendanceRecap; message: string }> {
    const dateFormatted = targetDateStr || this.getTodayDate();
    const dayName = getIndonesianDayName(dateFormatted);
    const students = this.getStudents();
    const teachers = this.getTeachers();
    const classes = this.getClasses();

    // 1. Kumpulkan seluruh record untuk target date.
    // Jika online & Firestore aktif, ambil record resmi dari server agar rekapitulasi multi-device akurat!
    let dateRecords: AttendanceRecord[] = [];
    const localRecords = this.getAttendanceRecords().filter(r => r.dateFormatted === dateFormatted);

    if (isFirebaseConfigured && this.isNetworkOnline()) {
      try {
        const q = query(collection(db, 'attendance_records'), where('dateFormatted', '==', dateFormatted));
        const cloudSnap = await getDocs(q);
        const recordMap = new Map<string, AttendanceRecord>();
        cloudSnap.forEach(d => {
          recordMap.set(d.id, d.data() as AttendanceRecord);
        });
        for (const lr of localRecords) {
          recordMap.set(lr.id, lr);
        }
        dateRecords = Array.from(recordMap.values());
      } catch (err) {
        console.warn('Could not fetch server attendance records for daily recap:', err);
        dateRecords = localRecords;
      }
    } else {
      dateRecords = localRecords;
    }

    // Student statistics on target date
    const studentRecords = dateRecords.filter(r => r.userType === 'STUDENT' || (!r.userType && !r.teacherId));
    const studentCheckIns = studentRecords.filter(r => r.type === 'MASUK');
    const studentCheckOuts = studentRecords.filter(r => r.type === 'PULANG');
    const studentOnTime = studentCheckIns.filter(r => r.status === 'TEPAT_WAKTU').length;
    const studentLate = studentCheckIns.filter(r => r.status === 'TERLAMBAT').length;
    const totalPresentToday = studentCheckIns.length;
    const totalStudents = students.length;
    const totalAlpha = Math.max(0, totalStudents - totalPresentToday);
    const frontGateCount = dateRecords.filter(r => r.gateLocation === 'pintu_depan').length;
    const backGateCount = dateRecords.filter(r => r.gateLocation === 'pintu_belakang').length;

    const studentStats: AttendanceStats = {
      totalStudents,
      totalPresentToday,
      totalOnTime: studentOnTime,
      totalLate: studentLate,
      totalCheckoutsToday: studentCheckOuts.length,
      totalAlpha,
      frontGateCount,
      backGateCount
    };

    // Teacher statistics on target date
    const teacherRecords = dateRecords.filter(r => r.userType === 'TEACHER' || !!r.teacherId);
    const teacherCheckIns = teacherRecords.filter(r => r.type === 'MASUK');
    const teacherCheckOuts = teacherRecords.filter(r => r.type === 'PULANG');
    const teacherStats: TeacherAttendanceStats = {
      totalTeachers: teachers.length,
      totalPresentToday: teacherCheckIns.length,
      totalOnTime: teacherCheckIns.filter(r => r.status === 'TEPAT_WAKTU').length,
      totalLate: teacherCheckIns.filter(r => r.status === 'TERLAMBAT').length,
      totalCheckoutsToday: teacherCheckOuts.length,
      frontGateCount: teacherRecords.filter(r => r.gateLocation === 'pintu_depan').length,
      backGateCount: teacherRecords.filter(r => r.gateLocation === 'pintu_belakang').length
    };

    // Per class summary breakdown
    const classSummaries: ClassAttendanceSummary[] = classes.map(cls => {
      const classStudents = students.filter(s => s.class === cls);
      const totalClassStudents = classStudents.length;
      const classStudentIds = new Set(classStudents.map(s => s.id));
      const classUids = new Set(classStudents.map(s => s.rfidUid));

      const classEntries = studentCheckIns.filter(r => 
        (r.studentClass === cls) || 
        (r.studentId && classStudentIds.has(r.studentId)) ||
        (r.rfidUid && classUids.has(r.rfidUid))
      );

      const presentCount = classEntries.length;
      const onTimeCount = classEntries.filter(r => r.status === 'TEPAT_WAKTU').length;
      const lateCount = classEntries.filter(r => r.status === 'TERLAMBAT').length;
      const alphaCount = Math.max(0, totalClassStudents - presentCount);
      const attendanceRate = totalClassStudents > 0 ? Number(((presentCount / totalClassStudents) * 100).toFixed(1)) : 0;

      return {
        className: cls,
        totalStudents: totalClassStudents,
        presentCount,
        onTimeCount,
        lateCount,
        alphaCount,
        attendanceRate
      };
    });

    const recap: DailyAttendanceRecap = {
      id: `recap-${dateFormatted}`,
      dateFormatted,
      dayName,
      timestamp: new Date().toISOString(),
      savedBy,
      studentStats,
      teacherStats,
      classSummaries,
      totalRecordsCount: dateRecords.length
    };

    // 2. Anti-timpa guard pada Cloud Firestore (hanya untuk sesi staff terautentikasi)
    if (isFirebaseConfigured && this.isNetworkOnline() && auth.currentUser) {
      try {
        const recapDocRef = doc(db, 'daily_attendance_recap', recap.id);
        const existingSnap = await getDoc(recapDocRef);
        if (existingSnap.exists()) {
          const existingRecap = existingSnap.data() as DailyAttendanceRecap;
          const isExistingManual = existingRecap.savedBy === 'MANUAL_BY_ADMIN' || existingRecap.savedBy === 'MANUAL_BEFORE_RESET';
          const existingHasMoreOrEqual = (existingRecap.totalRecordsCount || 0) >= dateRecords.length;

          // Jika otomatis dan rekap di cloud sudah dibuat manual atau memiliki record lebih banyak/sama, jangan timpa!
          if (savedBy === 'AUTO_DAY_ROLLOVER' && (isExistingManual || existingHasMoreOrEqual)) {
            this.cacheDailyRecapLocally(existingRecap);
            return {
              success: true,
              recap: existingRecap,
              message: `Rekap absensi tanggal ${dateFormatted} (${dayName}) sudah tersimpan secara lengkap di cloud.`
            };
          }
        }

        await setDoc(recapDocRef, sanitizeForFirestore(recap), { merge: true });
      } catch (err) {
        console.warn('Error saving daily recap to Firestore:', err);
        if (savedBy === 'MANUAL_BY_ADMIN' || savedBy === 'MANUAL_BEFORE_RESET') {
          this.addToSyncQueue({
            id: recap.id,
            entity: 'DAILY_RECAP',
            action: 'UPDATE',
            payload: recap,
            timestamp: new Date().toISOString(),
            retryCount: 0,
            isOfflineCreated: true
          });
        }
      }
    }

    // 3. Simpan ke local storage
    this.cacheDailyRecapLocally(recap);
    this.broadcastSync('DAILY_RECAP_SAVED', recap);

    return {
      success: true,
      recap,
      message: `Rekap absensi harian tanggal ${dateFormatted} (${dayName}) berhasil disimpan ke database untuk laporan!`
    };
  }

  static getDailyRecaps(): DailyAttendanceRecap[] {
    if (typeof window === 'undefined') return [];
    const data = localStorage.getItem(STORAGE_KEYS.DAILY_RECAPS);
    if (!data) return [];
    try {
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  static getDailyRecapByDate(dateStr: string): DailyAttendanceRecap | null {
    const recaps = this.getDailyRecaps();
    return recaps.find(r => r.dateFormatted === dateStr) || null;
  }

  static async resetTodayAttendance(_targetDateStr?: string): Promise<{ success: boolean; message: string; deletedCount: number }> {
    return {
      success: false,
      deletedCount: 0,
      message: 'Penghapusan data presensi dinonaktifkan demi keamanan integritas data.'
    };
  }

  // --- REALTIME EVENT BROADCASTING ---
  private static broadcastSync(type: string, payload?: unknown) {
    const data = { type, payload, timestamp: Date.now() };
    if (syncChannel) {
      try {
        syncChannel.postMessage(data);
      } catch {
        // Fallback
      }
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('rfid_sync', { detail: data }));
    }
  }

  static subscribeToSync(callback: (event: { type: string; payload?: unknown }) => void) {
    let lastEventKey = '';
    let lastEventTime = 0;

    const safeCallback = (data: { type: string; payload?: unknown }) => {
      const now = Date.now();
      const key = `${data.type}_${typeof data.payload === 'string' ? data.payload : ''}`;
      // Debounce duplicate events within 150ms
      if (key === lastEventKey && now - lastEventTime < 150) {
        return;
      }
      lastEventKey = key;
      lastEventTime = now;
      setTimeout(() => {
        try {
          callback(data);
        } catch (err) {
          console.warn('[Sync] Error in sync callback:', err);
        }
      }, 0);
    };

    const channelHandler = (e: MessageEvent) => {
      if (e.data && e.data.type) {
        safeCallback(e.data);
      }
    };

    const windowHandler = (e: Event) => {
      const customEvt = e as CustomEvent;
      if (customEvt.detail && customEvt.detail.type) {
        safeCallback(customEvt.detail);
      }
    };

    const storageHandler = (e: StorageEvent) => {
      if (e.key && e.key.startsWith('rfid_app_')) {
        safeCallback({ type: 'STORAGE_UPDATED', payload: e.key });
      }
    };

    if (syncChannel) {
      syncChannel.addEventListener('message', channelHandler);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('rfid_sync', windowHandler);
      window.addEventListener('storage', storageHandler);
    }

    return () => {
      if (syncChannel) {
        syncChannel.removeEventListener('message', channelHandler);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('rfid_sync', windowHandler);
        window.removeEventListener('storage', storageHandler);
      }
    };
  }

  static onSyncEvent(callback: (type: string, payload?: unknown) => void): () => void {
    return this.subscribeToSync((evt) => {
      callback(evt.type, evt.payload);
    });
  }

  // Helper to determine gender-based teacher salutation ('Bapak' / 'Ibu' / direct name)
  static getTeacherSalutation(teacher?: { gender?: string } | null): string {
    if (!teacher || !teacher.gender) return '';
    const g = teacher.gender.trim().toUpperCase();
    if (g === 'L' || g === 'LAKI-LAKI') return 'Bapak';
    if (g === 'P' || g === 'PEREMPUAN') return 'Ibu';
    return '';
  }

  static formatTeacherNameWithTitle(teacher?: { name: string; gender?: string } | null): string {
    if (!teacher) return '';
    const salutation = AttendanceStorage.getTeacherSalutation(teacher);
    return salutation ? `${salutation} ${teacher.name}` : teacher.name;
  }

  // --- CORE ATTENDANCE TAP PROCESSING ENGINE ---
  static processRfidTap(
    rfidUidClean: string,
    gateLocation: GateLocation,
    options?: { localUnlockOverride?: boolean; now?: Date }
  ): AttendanceAttemptResult {
    const cleanUid = rfidUidClean.trim().toUpperCase();
    const teachers = this.getTeachers();
    const students = this.getStudents();
    const schedule = this.getSchedule();
    const records = this.getAttendanceRecords();

    const now = options?.now || new Date();
    const todayStr = this.getTodayDate();
    const timeFormatted = now.toTimeString().split(' ')[0]; // "HH:mm:ss"
    const scanTime = `${timeFormatted} WIB`;
    const gateName = gateLocation === 'pintu_depan' ? 'Pintu Depan' : 'Pintu Belakang';

    // Single source of truth for time evaluation
    const opState = evaluateOperationalState(schedule, options);

    // GUARD 0: MESIN TERKUNCI (KUNCI SCANNER MANUAL / KUNCI MALAM)
    if (opState.isKioskClosed) {
      const lockMsg = opState.lockReason === 'manual_scanner_lock'
        ? 'Presensi Ditolak: Kiosk sedang dikunci manual oleh petugas.'
        : `Presensi Ditolak: Kiosk sedang tutup (Mode Kunci Malam). Dibuka otomatis pukul ${schedule.nightLockEnd || '05:00'} WIB.`;
      return {
        success: false,
        reason: 'KIOSK_CLOSED',
        rfidUid: cleanUid,
        scanTime,
        message: lockMsg
      };
    }

    // 1. Check if UID belongs to a TEACHER
    const teacher = teachers.find(t => t.rfidUid && t.rfidUid.trim().toUpperCase() === cleanUid);
    if (teacher) {
      // Teacher cooldown check
      const recentRecordsForTeacher = records.filter(r => r.teacherId === teacher.id);
      if (recentRecordsForTeacher.length > 0) {
        const lastRecord = recentRecordsForTeacher[0];
        const lastTime = new Date(lastRecord.timestamp).getTime();
        const diffSeconds = Math.floor((now.getTime() - lastTime) / 1000);

        if (diffSeconds < schedule.cooldownSeconds) {
          return {
            success: false,
            userType: 'TEACHER',
            teacher,
            rfidUid: cleanUid,
            scanTime,
            message: `DITOLAK: Mohon tunggu ${schedule.cooldownSeconds - diffSeconds} detik untuk memindai ulang kartu.`,
            reason: 'COOLDOWN_ACTIVE'
          };
        }
      }

      // Teacher Attendance Type & Daily Flow Enforcement:
      // 1. Cek riwayat presensi guru pada hari ini
      const todayRecords = records
        .filter(r => r.teacherId === teacher.id && r.dateFormatted === todayStr)
        .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

      const todayEntry = todayRecords.find(r => r.type === 'MASUK');
      const todayExit = todayRecords.find(r => r.type === 'PULANG');
      const teacherDisplayName = formatTeacherNameWithTitle(teacher);

      // KASUS 1: Guru sudah absen MASUK dan sudah absen PULANG hari ini -> TOLAK (hari ini sudah lengkap)
      if (todayEntry && todayExit) {
        return {
          success: false,
          userType: 'TEACHER',
          teacher,
          rfidUid: cleanUid,
          scanTime,
          reason: 'ALREADY_COMPLETED_TODAY',
          message: `Presensi Ditolak: ${teacherDisplayName} sudah melakukan presensi Masuk (${todayEntry.timeFormatted}) dan Pulang (${todayExit.timeFormatted}) hari ini.`
        };
      }

      // KASUS 2: Guru sudah absen MASUK hari ini -> HANYA BISA ABSEN PULANG
      // KASUS 3: Guru belum absen MASUK hari ini -> ABSEN MASUK (Tap pertama hari ini)
      const type: AttendanceType = todayEntry ? 'PULANG' : 'MASUK';
      const status: AttendanceStatus = 'HADIR';

      let workDurationMinutes: number | undefined = undefined;
      let notes: string | undefined = undefined;

      if (type === 'PULANG' && todayEntry) {
        const entryTimeMs = new Date(todayEntry.timestamp).getTime();
        const diffMins = Math.max(1, Math.round((now.getTime() - entryTimeMs) / 60000));
        workDurationMinutes = diffMins;
        const durHours = Math.floor(diffMins / 60);
        const durMins = diffMins % 60;
        notes = `Presensi Pulang Guru. Durasi kerja: ${durHours > 0 ? `${durHours} jam ` : ''}${durMins} menit`;
      } else {
        notes = `Presensi Masuk Guru / Tenaga Pendidik (${teacher.position})`;
      }

      // Create New Attendance Record for Teacher with deterministic ID
      const newRecordId = buildDeterministicAttendanceId(todayStr, 'TCH', teacher.id, type);
      const newRecord: AttendanceRecord = {
        id: newRecordId,
        userType: 'TEACHER',
        teacherId: teacher.id,
        teacherName: teacher.name,
        nip: teacher.nip,
        teacherPosition: teacher.position,
        rfidUid: teacher.rfidUid,
        timestamp: now.toISOString(),
        timeFormatted,
        dateFormatted: todayStr,
        type,
        status,
        gateLocation,
        gateName,
        lateMinutes: undefined,
        workDurationMinutes,
        notes
      };

      const existingIndex = records.findIndex(r => r.id === newRecord.id);
      let updatedRecords: AttendanceRecord[];
      if (existingIndex >= 0) {
        updatedRecords = [...records];
        updatedRecords[existingIndex] = newRecord;
      } else {
        updatedRecords = [newRecord, ...records];
      }
      this.saveAttendanceRecords(updatedRecords);

      // Otomatis sinkronkan dan simpan pembaruan matriks bulanan guru ke Cloud Firestore
      try {
        const dObj = new Date(todayStr + 'T00:00:00');
        const syncY = dObj.getFullYear();
        const syncM = dObj.getMonth() + 1;
        this.syncTeacherMonthlyMatrix(syncY, syncM).catch(err => {
          console.warn('Auto-sync teacher monthly matrix error:', err);
        });
      } catch {}

      const isOffline = !this.isNetworkOnline();
      if (isOffline) {
        this.addToSyncQueue({
          id: newRecord.id,
          entity: 'ATTENDANCE_RECORD',
          action: 'CREATE',
          payload: newRecord,
          timestamp: new Date().toISOString(),
          retryCount: 0,
          isOfflineCreated: true
        });
      } else {
        setDoc(doc(db, 'attendance_records', newRecord.id), sanitizeForFirestore(newRecord), { merge: true }).catch(err => {
          handleFirestoreError(err, OperationType.CREATE, `attendance_records/${newRecord.id}`);
          this.addToSyncQueue({
            id: newRecord.id,
            entity: 'ATTENDANCE_RECORD',
            action: 'CREATE',
            payload: newRecord,
            timestamp: new Date().toISOString(),
            retryCount: 0,
            lastError: err instanceof Error ? err.message : String(err),
            isOfflineCreated: true
          });
        });
        this.syncParentStatusForRecord(newRecord);
      }

      const todayTeacherEntries = records.filter(r => r.dateFormatted === todayStr && r.type === 'MASUK' && (r.userType === 'TEACHER' || !!r.teacherId));
      const arrivalRank = type === 'MASUK' ? todayTeacherEntries.length + 1 : undefined;
      const arrivalRankText = arrivalRank ? `Guru Ke-${arrivalRank}` : undefined;

      const durStr = workDurationMinutes ? `${Math.floor(workDurationMinutes / 60)} jam ${workDurationMinutes % 60} menit` : '';
      const message = type === 'MASUK'
        ? `Presensi Masuk Berhasil: Selamat datang dan selamat bertugas, ${teacherDisplayName} (${teacher.position}).`
        : `Presensi Pulang Berhasil: Terima kasih atas dedikasi Anda, ${teacherDisplayName} (${teacher.position}). Durasi kerja: ${durStr || '-'}.`;

      return {
        success: true,
        userType: 'TEACHER',
        teacher,
        message,
        status,
        type,
        record: newRecord,
        lateMinutes: undefined,
        workDurationMinutes,
        rfidUid: cleanUid,
        scanTime,
        arrivalRank,
        arrivalRankText,
        isOfflineSaved: isOffline
      };
    }

    // 2. Check if UID belongs to a STUDENT
    const student = students.find(s => s.rfidUid && s.rfidUid.trim().toUpperCase() === cleanUid);
    if (!student) {
      return {
        success: false,
        message: `KARTU DITOLAK: UID RFID [${cleanUid}] Tidak Terdaftar!`,
        reason: 'UNREGISTERED_CARD',
        rfidUid: cleanUid,
        scanTime
      };
    }

    // Student cooldown check
    const recentRecordsForStudent = records.filter(r => r.studentId === student.id);
    if (recentRecordsForStudent.length > 0) {
      const lastRecord = recentRecordsForStudent[0];
      const lastTime = new Date(lastRecord.timestamp).getTime();
      const diffSeconds = Math.floor((now.getTime() - lastTime) / 1000);

      if (diffSeconds < schedule.cooldownSeconds) {
        return {
          success: false,
          userType: 'STUDENT',
          student,
          rfidUid: cleanUid,
          scanTime,
          message: `DITOLAK: Mohon tunggu ${schedule.cooldownSeconds - diffSeconds} detik untuk tap ulang kartu.`,
          reason: 'COOLDOWN_ACTIVE'
        };
      }
    }

    // ATURAN SISWA: CEK APAKAH PRA-MASUK (SESI BELUM DIBUKA)
    if (opState.isBeforeStudentEntryOpen) {
      return {
        success: false,
        userType: 'STUDENT',
        student,
        rfidUid: cleanUid,
        scanTime,
        reason: 'BEFORE_ENTRY_OPEN',
        message: `Sesi absen masuk siswa belum dibuka. Dibuka mulai pukul ${schedule.entryStartTime || '06:00'} WIB.`
      };
    }

    // Duplicate Check for Student (1 Day = Max 1 Masuk & 1 Pulang)
    const todayRecords = records.filter(r => r.studentId === student.id && r.dateFormatted === todayStr);
    const todayEntry = todayRecords.find(r => r.type === 'MASUK');
    const todayExit = todayRecords.find(r => r.type === 'PULANG');

    // KASUS 1: Siswa sudah memiliki Masuk dan Pulang hari ini (Tap ke-3 dst.)
    if (todayEntry && todayExit) {
      return {
        success: false,
        userType: 'STUDENT',
        student,
        rfidUid: cleanUid,
        scanTime,
        reason: 'ALREADY_COMPLETED_TODAY',
        message: `Absensi Hari Ini Sudah Lengkap (Masuk & Pulang). Masuk: ${todayEntry.timeFormatted}, Pulang: ${todayExit.timeFormatted}.`
      };
    }

    let type: 'MASUK' | 'PULANG' = 'MASUK';
    let workDurationMinutes: number | undefined = undefined;

    // KASUS 2: Sesi Masuk (!opState.isStudentExitWindow)
    if (!opState.isStudentExitWindow) {
      if (todayEntry) {
        return {
          success: false,
          userType: 'STUDENT',
          student,
          rfidUid: cleanUid,
          scanTime,
          reason: 'ALREADY_CHECKED_IN',
          message: `Anda Sudah Absen Masuk. Sesi Pulang dibuka pukul ${schedule.exitStartTime || '14:00'} WIB.`
        };
      }
      type = 'MASUK';
    } else {
      // KASUS 3: Sesi Pulang (opState.isStudentExitWindow)
      if (!todayEntry) {
        // Siswa belum punya absen masuk pagi
        return {
          success: false,
          userType: 'STUDENT',
          student,
          rfidUid: cleanUid,
          scanTime,
          reason: 'NO_CHECKIN_FOUND',
          message: 'Data Absen Masuk Pagi Tidak Ditemukan. Silakan Lapor Guru Piket.'
        };
      }
      if (todayExit) {
        return {
          success: false,
          userType: 'STUDENT',
          student,
          rfidUid: cleanUid,
          scanTime,
          reason: 'ALREADY_CHECKED_OUT',
          message: `Absensi Anda DITOLAK karena sudah absen PULANG hari ini pada pukul ${todayExit.timeFormatted} (${todayExit.gateName}).`
        };
      }
      type = 'PULANG';
      const entryTimeMs = new Date(todayEntry.timestamp).getTime();
      const diffMins = Math.max(1, Math.round((now.getTime() - entryTimeMs) / 60000));
      workDurationMinutes = diffMins;
    }

    // Calculate Status & Late Minutes
    let status: 'TEPAT_WAKTU' | 'TERLAMBAT' | 'PULANG' = 'TEPAT_WAKTU';
    let lateMinutes = 0;

    if (type === 'MASUK') {
      if (opState.isStudentLateWindow) {
        status = 'TERLAMBAT';
        lateMinutes = opState.currentMins - opState.entryDeadlineMins;
      } else {
        status = 'TEPAT_WAKTU';
      }
    } else {
      status = 'PULANG';
    }

    let studentNotes: string | undefined = undefined;
    if (type === 'MASUK') {
      if (status === 'TERLAMBAT') {
        studentNotes = `Terlambat ${lateMinutes} Menit (Batas ${schedule.entryDeadlineTime})`;
      }
    } else if (type === 'PULANG' && workDurationMinutes) {
      const durHours = Math.floor(workDurationMinutes / 60);
      const durMins = workDurationMinutes % 60;
      studentNotes = `Presensi Pulang Siswa. Durasi di sekolah: ${durHours > 0 ? `${durHours} jam ` : ''}${durMins} menit`;
    }

    // Create New Attendance Record for Student with deterministic ID
    const newRecordId = buildDeterministicAttendanceId(todayStr, 'STD', student.id, type);
    const newRecord: AttendanceRecord = {
      id: newRecordId,
      userType: 'STUDENT',
      studentId: student.id,
      studentName: student.name,
      nis: student.nis,
      nisn: student.nisn,
      studentClass: student.class,
      rfidUid: student.rfidUid,
      timestamp: now.toISOString(),
      timeFormatted,
      dateFormatted: todayStr,
      type,
      status,
      gateLocation,
      gateName,
      lateMinutes: lateMinutes > 0 ? lateMinutes : undefined,
      workDurationMinutes,
      notes: studentNotes
    };

    const existingIndex = records.findIndex(r => r.id === newRecord.id);
    let updatedRecords: AttendanceRecord[];
    if (existingIndex >= 0) {
      updatedRecords = [...records];
      updatedRecords[existingIndex] = newRecord;
    } else {
      updatedRecords = [newRecord, ...records];
    }
    this.saveAttendanceRecords(updatedRecords);

    const isOffline = !this.isNetworkOnline();
    if (isOffline) {
      this.addToSyncQueue({
        id: newRecord.id,
        entity: 'ATTENDANCE_RECORD',
        action: 'CREATE',
        payload: newRecord,
        timestamp: new Date().toISOString(),
        retryCount: 0,
        isOfflineCreated: true
      });
    } else {
      setDoc(doc(db, 'attendance_records', newRecord.id), sanitizeForFirestore(newRecord), { merge: true }).catch(err => {
        handleFirestoreError(err, OperationType.CREATE, `attendance_records/${newRecord.id}`);
        this.addToSyncQueue({
          id: newRecord.id,
          entity: 'ATTENDANCE_RECORD',
          action: 'CREATE',
          payload: newRecord,
          timestamp: new Date().toISOString(),
          retryCount: 0,
          lastError: err instanceof Error ? err.message : String(err),
          isOfflineCreated: true
        });
      });
      this.syncParentStatusForRecord(newRecord);
    }

    const todayStudentEntries = records.filter(r => r.dateFormatted === todayStr && r.type === 'MASUK' && (r.userType === 'STUDENT' || (!r.userType && r.studentId)));
    const arrivalRank = type === 'MASUK' ? todayStudentEntries.length + 1 : undefined;
    const arrivalRankText = arrivalRank ? `Siswa Ke-${arrivalRank}` : undefined;

    const message = type === 'MASUK'
      ? (status === 'TERLAMBAT' 
          ? `ABSEN MASUK TERLAMBAT: ${student.name} (${student.class}) - Terlambat ${lateMinutes} Menit` 
          : `ABSEN MASUK DITERIMA: ${student.name} (${student.class}) - Tepat Waktu`)
      : `ABSEN PULANG DITERIMA: ${student.name} (${student.class})`;

    return {
      success: true,
      userType: 'STUDENT',
      message,
      status,
      record: newRecord,
      student,
      lateMinutes,
      workDurationMinutes,
      rfidUid: cleanUid,
      scanTime,
      arrivalRank,
      arrivalRankText,
      isOfflineSaved: isOffline
    };
  }

  // --- IZIN PULANG LEBIH AWAL SEBELUM JAM PULANG KBM DIBUKA ---
  static recordEarlyCheckout(params: {
    studentId: string;
    rfidUid?: string;
    reason: string;
    notes?: string;
    gateLocation: GateLocation;
    officerName?: string;
    earlyCheckoutMethod?: EarlyCheckoutMethod;
    approvedBy?: string;
    approvedByTeacher?: string;
    recordedByAccount?: string;
    pickupBy?: string;
    parentVerified?: boolean;
    evidenceType?: string;
    ticketId?: string;
  }): AttendanceAttemptResult {
    const students = this.getStudents();
    const records = this.getAttendanceRecords();
    const student = students.find(s => s.id === params.studentId || (params.rfidUid && s.rfidUid.trim().toUpperCase() === params.rfidUid.trim().toUpperCase()));

    if (!student) {
      return {
        success: false,
        message: 'Data siswa tidak ditemukan untuk izin pulang lebih awal.',
        reason: 'STUDENT_NOT_FOUND'
      };
    }

    const now = new Date();
    const todayStr = this.getTodayDate();
    const timeFormatted = now.toTimeString().split(' ')[0];
    const scanTime = `${timeFormatted} WIB`;
    const gateName = params.gateLocation === 'pintu_depan' ? 'Pintu Depan' : 'Pintu Belakang';

    // Cek jika siswa sudah absen pulang sebelumnya
    const existingExit = records.find(r => r.studentId === student.id && r.dateFormatted === todayStr && r.type === 'PULANG');
    if (existingExit) {
      return {
        success: false,
        userType: 'STUDENT',
        student,
        scanTime,
        message: `Siswa "${student.name}" sudah tercatat absen PULANG hari ini pada pukul ${existingExit.timeFormatted}.`,
        reason: 'ALREADY_CHECKED_OUT'
      };
    }

    // Temukan record MASUK siswa hari ini dari records
    const todayCheckin = records.find(r => r.studentId === student.id && r.dateFormatted === todayStr && r.type === 'MASUK');
    const entryTime = todayCheckin ? todayCheckin.timeFormatted : '-';
    const entryStatus = todayCheckin 
      ? (todayCheckin.status === 'TERLAMBAT' ? 'TERLAMBAT' : 'TEPAT_WAKTU') 
      : 'BELUM_TAP_MASUK';

    const cleanReason = params.reason.trim();
    const cleanNotes = params.notes?.trim() || '';
    const isRedundantApprovalNote = /^disetujui\s+oleh\s*:/i.test(cleanNotes);
    const effectiveNotes = isRedundantApprovalNote ? '' : cleanNotes;
    const fullReason = effectiveNotes
      ? `${cleanReason} (${effectiveNotes})`
      : cleanReason;

    const approvedByTeacher = params.approvedByTeacher || params.approvedBy || params.officerName || 'Guru Piket';
    const approvedBy = approvedByTeacher;
    const earlyCheckoutMethod = params.earlyCheckoutMethod || 'manual_piket';

    const newRecordId = buildDeterministicAttendanceId(todayStr, 'STD', student.id, 'PULANG');
    const newRecord: AttendanceRecord = {
      id: newRecordId,
      userType: 'STUDENT',
      studentId: student.id,
      studentName: student.name,
      nis: student.nis,
      nisn: student.nisn,
      studentClass: student.class,
      rfidUid: student.rfidUid,
      timestamp: now.toISOString(),
      timeFormatted,
      dateFormatted: todayStr,
      type: 'PULANG',
      status: 'PULANG_CEPAT',
      gateLocation: params.gateLocation,
      gateName,
      isEarlyCheckout: true,
      earlyCheckoutReason: cleanReason,
      earlyCheckoutMethod,
      earlyCheckoutNotes: effectiveNotes,
      approvedBy,
      notes: `Izin Pulang Awal: ${fullReason}${approvedBy ? ` [Verifikasi: ${approvedBy}]` : ''}`
    };

    const existingIndex = records.findIndex(r => r.id === newRecord.id);
    let updatedRecords: AttendanceRecord[];
    if (existingIndex >= 0) {
      updatedRecords = [...records];
      updatedRecords[existingIndex] = newRecord;
    } else {
      updatedRecords = [newRecord, ...records];
    }
    this.saveAttendanceRecords(updatedRecords);

    const isOffline = !this.isNetworkOnline();
    if (isOffline) {
      this.addToSyncQueue({
        id: newRecord.id,
        entity: 'ATTENDANCE_RECORD',
        action: 'CREATE',
        payload: newRecord,
        timestamp: new Date().toISOString(),
        retryCount: 0,
        isOfflineCreated: true
      });
    } else {
      setDoc(doc(db, 'attendance_records', newRecord.id), sanitizeForFirestore(newRecord), { merge: true }).catch(err => {
        handleFirestoreError(err, OperationType.CREATE, `attendance_records/${newRecord.id}`);
        this.addToSyncQueue({
          id: newRecord.id,
          entity: 'ATTENDANCE_RECORD',
          action: 'CREATE',
          payload: newRecord,
          timestamp: new Date().toISOString(),
          retryCount: 0,
          lastError: err instanceof Error ? err.message : String(err),
          isOfflineCreated: true
        });
      });
      this.syncParentStatusForRecord(newRecord);
    }

    // Catat secara otomatis ke koleksi early_checkout_logs untuk analitik & rekap
    createEarlyCheckoutLog({
      id: `ecl_${student.id}_${todayStr}`,
      attendanceRecordId: newRecord.id,
      studentId: student.id,
      studentName: student.name,
      nis: student.nis,
      nisn: student.nisn,
      studentClass: student.class,
      studentRfidUid: student.rfidUid,
      date: todayStr,
      entryTime,
      entryStatus,
      checkoutTimestamp: now.toISOString(),
      checkoutTime: timeFormatted,
      reason: params.reason.trim(),
      notes: params.notes?.trim() || '',
      pickupBy: params.pickupBy,
      parentVerified: params.parentVerified,
      evidenceType: params.evidenceType,
      approvedByTeacher,
      recordedByAccount: params.recordedByAccount,
      method: earlyCheckoutMethod,
      gateName,
      ticketId: params.ticketId
    }).catch(err => {
      console.warn('[Storage] Gagal simpan early checkout log:', err);
    });

    return {
      success: true,
      userType: 'STUDENT',
      student,
      record: newRecord,
      status: 'PULANG_CEPAT',
      scanTime,
      rfidUid: student.rfidUid,
      message: `IZIN PULANG AWAL DITERIMA: ${student.name} (${student.class}) - Alasan: ${fullReason}`,
      isOfflineSaved: isOffline,
      isEarlyCheckout: true,
      earlyCheckoutMethod,
      earlyCheckoutReason: fullReason,
      earlyCheckoutNotes: params.notes,
      approvedBy
    };
  }

  static processEarlyCheckout = AttendanceStorage.recordEarlyCheckout;

  // --- MANUAL ATTENDANCE OVERRIDE BY GURU/ADMIN ---
  static createManualAttendance(
    studentId: string, 
    type: 'MASUK' | 'PULANG', 
    status: 'TEPAT_WAKTU' | 'TERLAMBAT' | 'IZIN' | 'SAKIT' | 'ALPHA',
    gateLocation: GateLocation,
    notes: string
  ): AttendanceAttemptResult {
    const students = this.getStudents();
    const student = students.find(s => s.id === studentId);
    if (!student) {
      return { success: false, message: 'Siswa tidak ditemukan' };
    }

    const now = new Date();
    const todayStr = this.getTodayDate();
    const timeFormatted = now.toTimeString().split(' ')[0];
    const records = this.getAttendanceRecords();

    const gateName = gateLocation === 'pintu_depan' ? 'Pintu Depan' : 'Pintu Belakang';

    const newRecordId = buildDeterministicAttendanceId(todayStr, 'STD', student.id, type);
    const newRecord: AttendanceRecord = {
      id: newRecordId,
      userType: 'STUDENT',
      studentId: student.id,
      studentName: student.name,
      nisn: student.nisn,
      studentClass: student.class,
      rfidUid: student.rfidUid,
      timestamp: now.toISOString(),
      timeFormatted,
      dateFormatted: todayStr,
      type,
      status,
      gateLocation,
      gateName,
      notes: notes || `Manual oleh Guru Piket (${status})`,
      isManualOverride: true
    };

    const existingIndex = records.findIndex(r => r.id === newRecord.id);
    let updated: AttendanceRecord[];
    if (existingIndex >= 0) {
      updated = [...records];
      updated[existingIndex] = newRecord;
    } else {
      updated = [newRecord, ...records];
    }
    this.saveAttendanceRecords(updated);

    const isOffline = !this.isNetworkOnline();
    if (isOffline) {
      this.addToSyncQueue({
        id: newRecord.id,
        entity: 'ATTENDANCE_RECORD',
        action: 'CREATE',
        payload: newRecord,
        timestamp: new Date().toISOString(),
        retryCount: 0,
        isOfflineCreated: true
      });
    } else {
      setDoc(doc(db, 'attendance_records', newRecord.id), sanitizeForFirestore(newRecord), { merge: true }).catch(err => {
        handleFirestoreError(err, OperationType.CREATE, `attendance_records/${newRecord.id}`);
        this.addToSyncQueue({
          id: newRecord.id,
          entity: 'ATTENDANCE_RECORD',
          action: 'CREATE',
          payload: newRecord,
          timestamp: new Date().toISOString(),
          retryCount: 0,
          lastError: err instanceof Error ? err.message : String(err),
          isOfflineCreated: true
        });
      });
      this.syncParentStatusForRecord(newRecord);
    }

    return {
      success: true,
      userType: 'STUDENT',
      message: `Manual Absensi Berhasil untuk ${student.name} ${isOffline ? '(Tersimpan Offline)' : ''}`,
      record: newRecord,
      student,
      isOfflineSaved: isOffline
    };
  }

  // --- BACKUP & RESTORE DATABASE ---
  static generateBackupData(): DatabaseBackup {
    const students = this.getStudents();
    const teachers = this.getTeachers();
    const classes = this.getClasses();
    const schedule = this.getSchedule();
    const attendanceRecords = this.getAttendanceRecords();
    const systemUsers = this.getSystemUsers();

    return {
      appVersion: '2.0-cloud',
      exportDate: new Date().toISOString(),
      schoolName: schedule.schoolName || 'SMK EKONOMIKA DEPOK',
      counts: {
        students: students.length,
        teachers: teachers.length,
        classes: classes.length,
        attendanceRecords: attendanceRecords.length,
        systemUsers: systemUsers.length
      },
      data: {
        students,
        teachers,
        classes,
        schedule,
        attendanceRecords,
        systemUsers
      }
    };
  }

  static downloadBackupFile() {
    const backup = this.generateBackupData();
    const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(backup, null, 2))}`;
    const downloadAnchor = document.createElement('a');
    const today = formatLocalYYYYMMDD();
    downloadAnchor.setAttribute('href', jsonString);
    downloadAnchor.setAttribute('download', `BACKUP_ABSENSI_SMK_EKONOMIKA_${today}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  }

  static async restoreBackupData(backupJson: DatabaseBackup): Promise<{ success: boolean; message: string; counts?: { students: number; teachers?: number; classes: number; attendance: number; systemUsers?: number } }> {
    try {
      if (!backupJson || !backupJson.data) {
        return { success: false, message: 'Format file cadangan tidak valid (Struktur data kosong)!' };
      }

      const { students, teachers, classes, schedule, attendanceRecords, systemUsers } = backupJson.data;

      if (!Array.isArray(students) || !Array.isArray(classes)) {
        return { success: false, message: 'File cadangan rusak: Siswa atau Kelas tidak berupa daftar yang valid.' };
      }

      // 1. Update local storage with safe quota management
      if (students) safeStorageSet(STORAGE_KEYS.STUDENTS, JSON.stringify(students));
      if (teachers && Array.isArray(teachers)) safeStorageSet(STORAGE_KEYS.TEACHERS, JSON.stringify(teachers));
      if (classes) safeStorageSet(STORAGE_KEYS.CLASSES, JSON.stringify(classes));
      if (schedule) safeStorageSet(STORAGE_KEYS.SCHEDULE, JSON.stringify(schedule));
      if (attendanceRecords) safeStorageSet(STORAGE_KEYS.ATTENDANCE, JSON.stringify(attendanceRecords));
      if (systemUsers && Array.isArray(systemUsers) && systemUsers.length > 0) {
        safeStorageSet(STORAGE_KEYS.SYSTEM_USERS, JSON.stringify(systemUsers));
      }

      // 2. Chunked batch write to Firestore Cloud
      if (isFirebaseConfigured && this.isNetworkOnline()) {
        try {
          const ops: FirestoreBatchOp[] = [];

          // Restore students
          for (const s of students) {
            ops.push({
              type: 'set',
              ref: doc(db, 'students', s.id),
              data: sanitizeForFirestore(s),
              merge: true
            });
          }

          // Restore teachers
          if (teachers && Array.isArray(teachers)) {
            for (const t of teachers) {
              ops.push({
                type: 'set',
                ref: doc(db, 'teachers', t.id),
                data: sanitizeForFirestore(t),
                merge: true
              });
            }
          }

          // Restore classes
          for (const c of classes) {
            const id = c.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
            ops.push({
              type: 'set',
              ref: doc(db, 'classes', id),
              data: sanitizeForFirestore({ id, name: c }),
              merge: true
            });
          }

          // Restore schedule
          if (schedule) {
            ops.push({
              type: 'set',
              ref: doc(db, 'settings', 'school_schedule'),
              data: sanitizeForFirestore(schedule),
              merge: true
            });
          }

          // Restore attendance records (ALL records via chunked batches, no 400 truncation)
          if (attendanceRecords && Array.isArray(attendanceRecords)) {
            for (const r of attendanceRecords) {
              ops.push({
                type: 'set',
                ref: doc(db, 'attendance_records', r.id),
                data: sanitizeForFirestore(r),
                merge: true
              });
            }
          }

          // Restore system users
          if (systemUsers && Array.isArray(systemUsers) && systemUsers.length > 0) {
            for (const u of systemUsers) {
              ops.push({
                type: 'set',
                ref: doc(db, 'system_users', u.id),
                data: sanitizeForFirestore(u),
                merge: true
              });
            }
          }

          await this.commitBatchOperations(ops);
        } catch (cloudErr) {
          console.warn('Error syncing restored backup data to Firestore cloud:', cloudErr);
        }
      }

      // 3. Broadcast sync
      this.broadcastSync('BACKUP_RESTORED');

      return {
        success: true,
        message: `Database berhasil dipulihkan! (${students.length} Siswa, ${(teachers || []).length} Guru, ${classes.length} Kelas, ${(attendanceRecords || []).length} Riwayat Presensi, ${(systemUsers || []).length} Akun Pengguna)`,
        counts: {
          students: students.length,
          teachers: (teachers || []).length,
          classes: classes.length,
          attendance: (attendanceRecords || []).length,
          systemUsers: (systemUsers || []).length
        }
      };
    } catch (err) {
      console.error('Error during database restore:', err);
      return {
        success: false,
        message: `Gagal memulihkan database: ${err instanceof Error ? err.message : 'Kesalahan internal'}`
      };
    }
  }

  // --- STATS CALCULATOR FOR STUDENTS ---
  static getStatsToday(): AttendanceStats {
    const students = this.getStudents();
    const records = this.getAttendanceRecords();
    const todayStr = this.getTodayDate();

    // Filter student records only
    const todayRecords = records.filter(r => r.dateFormatted === todayStr && isStudentAttendance(r, students));

    const checkIns = todayRecords.filter(r => r.type === 'MASUK');
    const checkOuts = todayRecords.filter(r => r.type === 'PULANG');

    const totalOnTime = checkIns.filter(r => r.status === 'TEPAT_WAKTU').length;
    const totalLate = checkIns.filter(r => r.status === 'TERLAMBAT').length;
    const totalPresentToday = checkIns.length;

    const frontGateCount = todayRecords.filter(r => r.gateLocation === 'pintu_depan').length;
    const backGateCount = todayRecords.filter(r => r.gateLocation === 'pintu_belakang').length;

    const recordedStudentIds = new Set<string>();
    todayRecords.forEach(r => {
      const id = r.studentId || r.rfidUid;
      if (id) recordedStudentIds.add(id);
    });

    const totalStudents = students.length;
    const totalAlpha = Math.max(0, totalStudents - recordedStudentIds.size);

    return {
      totalStudents,
      totalPresentToday,
      totalOnTime,
      totalLate,
      totalCheckoutsToday: checkOuts.length,
      totalAlpha,
      frontGateCount,
      backGateCount
    };
  }

  // --- STATS CALCULATOR FOR TEACHERS ---
  static getTeacherStatsToday(): TeacherAttendanceStats {
    const teachers = this.getTeachers();
    const records = this.getAttendanceRecords();
    const todayStr = this.getTodayDate();

    // Filter teacher records only
    const todayRecords = records.filter(r => r.dateFormatted === todayStr && isTeacherAttendance(r, teachers));

    const checkIns = todayRecords.filter(r => r.type === 'MASUK');
    const checkOuts = todayRecords.filter(r => r.type === 'PULANG');

    const totalOnTime = checkIns.filter(r => r.status === 'TEPAT_WAKTU').length;
    const totalLate = checkIns.filter(r => r.status === 'TERLAMBAT').length;
    const totalPresentToday = checkIns.length;

    const frontGateCount = todayRecords.filter(r => r.gateLocation === 'pintu_depan').length;
    const backGateCount = todayRecords.filter(r => r.gateLocation === 'pintu_belakang').length;

    return {
      totalTeachers: teachers.length,
      totalPresentToday,
      totalOnTime,
      totalLate,
      totalCheckoutsToday: checkOuts.length,
      frontGateCount,
      backGateCount
    };
  }

  // --- LEADERBOARD & CHRONOLOGICAL ARRIVAL RANKING FOR TODAY ---
  static getArrivalRankingToday(filterType: 'ALL' | 'STUDENT' | 'TEACHER' = 'ALL') {
    const records = this.getAttendanceRecords();
    const todayStr = this.getTodayDate();
    
    let todayCheckIns = records.filter(r => r.dateFormatted === todayStr && r.type === 'MASUK');
    if (filterType === 'STUDENT') {
      const students = this.getStudents();
      todayCheckIns = todayCheckIns.filter(r => isStudentAttendance(r, students));
    } else if (filterType === 'TEACHER') {
      const teachers = this.getTeachers();
      todayCheckIns = todayCheckIns.filter(r => isTeacherAttendance(r, teachers));
    }

    const sorted = [...todayCheckIns].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    return sorted.map((rec, index) => ({
      rank: index + 1,
      record: rec,
      isEarlyBird: index === 0,
      isTopThree: index < 3,
      isLate: rec.status === 'TERLAMBAT'
    }));
  }

  // --- KIOSK LOCK SCREEN & SECURITY PIN ---
  static getKioskPin(): string {
    if (typeof window === 'undefined') return '1234';
    const schedule = this.getSchedule();
    if (schedule.kioskPin && schedule.kioskPin.trim().length >= 4) {
      return schedule.kioskPin.trim();
    }
    const stored = localStorage.getItem(STORAGE_KEYS.KIOSK_PIN);
    return stored && stored.trim().length >= 4 ? stored.trim() : '1234';
  }

  static async setKioskPin(pin: string): Promise<{ success: boolean; message: string }> {
    if (!pin || pin.trim().length < 4) {
      return { success: false, message: 'PIN Kiosk minimal 4 angka!' };
    }
    const cleanPin = pin.trim();
    const pinHash = await hashKioskPin(cleanPin);

    const schedule = this.getSchedule();
    schedule.kioskPinHash = pinHash;
    delete schedule.kioskPin;
    this.saveSchedule(schedule);

    if (typeof window !== 'undefined') {
      localStorage.removeItem(STORAGE_KEYS.KIOSK_PIN);
    }

    if (isFirebaseConfigured && this.isNetworkOnline()) {
      try {
        await updateDoc(doc(db, 'settings', 'school_schedule'), {
          kioskPinHash: pinHash,
          kioskPin: deleteField(),
          updatedAt: new Date().toISOString()
        });
      } catch (err) {
        console.warn('Failed to update kioskPinHash to Firestore:', err);
      }
    }

    return { success: true, message: 'PIN Keamanan Kiosk berhasil dienkripsi dan diperbarui!' };
  }

  static isKioskLocked(): boolean {
    if (typeof window === 'undefined') return false;
    const schedule = this.getSchedule();
    if (schedule.isKioskLocked !== undefined) {
      return Boolean(schedule.isKioskLocked);
    }
    const stored = localStorage.getItem(STORAGE_KEYS.KIOSK_LOCKED);
    return stored === 'true';
  }

  static setKioskLocked(locked: boolean) {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.KIOSK_LOCKED, locked ? 'true' : 'false');
    this.broadcastSync('KIOSK_LOCK_CHANGED');
    const schedule = this.getSchedule();
    schedule.isKioskLocked = locked;
    this.saveSchedule(schedule);

    const nowIso = new Date().toISOString();
    if (isFirebaseConfigured && this.isNetworkOnline()) {
      updateDoc(doc(db, 'settings', 'school_schedule'), {
        manualScannerLock: Boolean(schedule.manualScannerLock),
        manualGateOverride: Boolean(schedule.manualGateOverride),
        isKioskLocked: locked,
        kioskRemoteUpdatedAt: nowIso,
        kioskRemoteUpdatedBy: 'PC Kiosk'
      }).catch(err => {
        console.warn('Failed to update isKioskLocked to Firestore:', err);
      });
    }
  }

  static async updateKioskLockStatus(fields: {
    manualScannerLock?: boolean;
    manualGateOverride?: boolean;
    isKioskLocked?: boolean;
    kioskRemoteUpdatedAt: string;
    kioskRemoteUpdatedBy: string;
  }): Promise<void> {
    const schedule = this.getSchedule();
    const updatedSchedule: SchoolSchedule = {
      ...schedule,
      ...fields
    };
    safeStorageSet(STORAGE_KEYS.SCHEDULE, JSON.stringify(updatedSchedule));
    this.broadcastSync('SCHEDULE_UPDATED', updatedSchedule);

    if (isFirebaseConfigured && this.isNetworkOnline() && auth.currentUser) {
      try {
        await updateDoc(doc(db, 'settings', 'school_schedule'), {
          manualScannerLock: fields.manualScannerLock ?? schedule.manualScannerLock ?? false,
          manualGateOverride: fields.manualGateOverride ?? schedule.manualGateOverride ?? false,
          isKioskLocked: fields.isKioskLocked ?? schedule.isKioskLocked ?? false,
          kioskRemoteUpdatedAt: fields.kioskRemoteUpdatedAt,
          kioskRemoteUpdatedBy: fields.kioskRemoteUpdatedBy
        });
      } catch (err) {
        console.warn('Failed to update kiosk lock status to Firestore:', err);
      }
    }
  }

  static async verifyKioskPinAsync(inputPin: string): Promise<boolean> {
    const schedule = this.getSchedule();
    const cleanInput = (inputPin || '').trim();
    if (!cleanInput) return false;

    if (schedule.kioskPinHash) {
      return verifyKioskPinHash(cleanInput, schedule.kioskPinHash);
    }
    const legacyPin = schedule.kioskPin || localStorage.getItem(STORAGE_KEYS.KIOSK_PIN) || '1234';
    return cleanInput === legacyPin;
  }

  static verifyKioskPin(inputPin: string): boolean {
    const schedule = this.getSchedule();
    const cleanInput = (inputPin || '').trim();
    if (!cleanInput) return false;

    if (schedule.kioskPin) {
      return cleanInput === schedule.kioskPin;
    }
    return cleanInput === '1234';
  }

  // --- LEADERBOARD: PERINGKAT SISWA PALING SERING TERLAMBAT (KHUSUS MURID SAJA TANPA GURU) ---
  static getStudentLateRankings(options?: {
    period?: 'today' | 'this_week' | 'this_month' | 'this_semester' | 'all_time' | 'custom';
    startDate?: string;
    endDate?: string;
    classFilter?: string;
  }): StudentLateRankItem[] {
    const students = this.getStudents();
    const records = this.getAttendanceRecords();
    const now = new Date();
    const todayStr = this.getTodayDate();
    const period = options?.period || 'this_month';
    const classFilter = options?.classFilter || 'ALL';

    let start = '1970-01-01';
    let end = '2099-12-31';

    if (period === 'today') {
      start = todayStr;
      end = todayStr;
    } else if (period === 'this_week') {
      const current = new Date();
      const day = current.getDay(); // 0 is Sunday
      const diff = current.getDate() - day + (day === 0 ? -6 : 1); // Monday as first day
      const monday = new Date(current.setDate(diff));
      start = formatLocalYYYYMMDD(monday);
      end = todayStr;
    } else if (period === 'this_month') {
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const lastDay = new Date(year, now.getMonth() + 1, 0).getDate();
      start = `${year}-${month}-01`;
      end = `${year}-${month}-${String(lastDay).padStart(2, '0')}`;
    } else if (period === 'this_semester') {
      const year = now.getFullYear();
      const month = now.getMonth() + 1;
      if (month >= 7) {
        start = `${year}-07-01`;
        end = `${year}-12-31`;
      } else {
        start = `${year}-01-01`;
        end = `${year}-06-30`;
      }
    } else if (period === 'custom' && options?.startDate && options?.endDate) {
      start = options.startDate;
      end = options.endDate;
    }

    // STRICT FILTER: Siswa saja, type MASUK, status TERLAMBAT (atau lateMinutes > 0), dalam rentang tanggal
    const lateStudentRecords = records.filter(r => {
      // Exclude teachers strictly
      if (!isStudentAttendance(r, students)) return false;
      if (r.type !== 'MASUK') return false;
      if (r.status !== 'TERLAMBAT' && (!r.lateMinutes || r.lateMinutes <= 0)) return false;
      
      const recDate = r.dateFormatted || r.timestamp?.split('T')[0];
      if (recDate < start || recDate > end) return false;

      if (classFilter !== 'ALL' && (r.studentClass || '').trim() !== classFilter.trim()) {
        return false;
      }
      return true;
    });

    // Group by studentId / studentName
    const studentMap = new Map<string, {
      student: Student;
      records: AttendanceRecord[];
      totalLateMinutes: number;
      maxLateMinutes: number;
      latestDate: string;
      latestTime: string;
    }>();

    // Map of existing students for quick lookup
    const studentsById = new Map<string, Student>();
    students.forEach(s => studentsById.set(s.id, s));

    lateStudentRecords.forEach(rec => {
      const stdId = rec.studentId || rec.rfidUid || rec.studentName || 'unknown';
      let student = studentsById.get(rec.studentId || '');
      if (!student) {
        student = students.find(s => s.name.toLowerCase() === (rec.studentName || '').toLowerCase()) || {
          id: stdId,
          name: rec.studentName || 'Siswa',
          nisn: rec.nisn || '-',
          class: rec.studentClass || '-',
          rfidUid: rec.rfidUid
        };
      }

      if (classFilter !== 'ALL' && student.class !== classFilter) {
        return;
      }

      const existing = studentMap.get(stdId) || {
        student,
        records: [],
        totalLateMinutes: 0,
        maxLateMinutes: 0,
        latestDate: '',
        latestTime: ''
      };

      const lateMins = rec.lateMinutes || 1;
      existing.records.push(rec);
      existing.totalLateMinutes += lateMins;
      if (lateMins > existing.maxLateMinutes) {
        existing.maxLateMinutes = lateMins;
      }

      if (!existing.latestDate || rec.dateFormatted > existing.latestDate) {
        existing.latestDate = rec.dateFormatted;
        existing.latestTime = rec.timeFormatted;
      }

      studentMap.set(stdId, existing);
    });

    // Sort items by lateCount DESC, then totalLateMinutes DESC
    const followUpsMap = this.getLateFollowUps();
    const sortedList = Array.from(studentMap.values())
      .map(item => {
        const lateCount = item.records.length;
        const avgLateMinutes = Math.round(item.totalLateMinutes / lateCount);
        let severity: 'CRITICAL' | 'WARNING' | 'CAUTION' = 'CAUTION';
        if (lateCount >= 5 || item.totalLateMinutes >= 120) {
          severity = 'CRITICAL';
        } else if (lateCount >= 3 || item.totalLateMinutes >= 60) {
          severity = 'WARNING';
        }

        const followUp = followUpsMap[item.student.id] || followUpsMap[item.student.nisn] || undefined;

        return {
          student: item.student,
          studentId: item.student.id,
          studentName: item.student.name,
          nis: item.student.nis,
          nisn: item.student.nisn,
          studentClass: item.student.class,
          lateCount,
          totalLateMinutes: item.totalLateMinutes,
          avgLateMinutes,
          maxLateMinutes: item.maxLateMinutes,
          latestLateDate: item.latestDate,
          latestLateTime: item.latestTime,
          severity,
          records: item.records.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
          followUp
        };
      })
      .sort((a, b) => {
        if (b.lateCount !== a.lateCount) {
          return b.lateCount - a.lateCount;
        }
        return b.totalLateMinutes - a.totalLateMinutes;
      });

    return sortedList.map((item, idx) => ({
      ...item,
      rank: idx + 1
    }));
  }

  // --- LEADERBOARD: PERINGKAT SISWA PALING AWAL / TERPAGI & RAJIN (KHUSUS MURID TANPA GURU) ---
  static getStudentEarlyRankings(options?: {
    period?: 'today' | 'this_week' | 'this_month' | 'this_semester' | 'all_time' | 'custom';
    startDate?: string;
    endDate?: string;
    classFilter?: string;
  }): StudentEarlyRankItem[] {
    const students = this.getStudents();
    const records = this.getAttendanceRecords();
    const now = new Date();
    const todayStr = this.getTodayDate();
    const period = options?.period || 'this_month';
    const classFilter = options?.classFilter || 'ALL';

    let start = '1970-01-01';
    let end = '2099-12-31';

    if (period === 'today') {
      start = todayStr;
      end = todayStr;
    } else if (period === 'this_week') {
      const current = new Date();
      const day = current.getDay();
      const diff = current.getDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(current.setDate(diff));
      start = formatLocalYYYYMMDD(monday);
      end = todayStr;
    } else if (period === 'this_month') {
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const lastDay = new Date(year, now.getMonth() + 1, 0).getDate();
      start = `${year}-${month}-01`;
      end = `${year}-${month}-${String(lastDay).padStart(2, '0')}`;
    } else if (period === 'this_semester') {
      const year = now.getFullYear();
      const month = now.getMonth() + 1;
      if (month >= 7) {
        start = `${year}-07-01`;
        end = `${year}-12-31`;
      } else {
        start = `${year}-01-01`;
        end = `${year}-06-30`;
      }
    } else if (period === 'custom' && options?.startDate && options?.endDate) {
      start = options.startDate;
      end = options.endDate;
    }

    // STRICT FILTER: Siswa saja, type MASUK, dalam rentang tanggal
    const checkInRecords = records.filter(r => {
      if (!isStudentAttendance(r, students)) return false;
      if (r.type !== 'MASUK') return false;
      
      const recDate = r.dateFormatted || r.timestamp?.split('T')[0];
      if (recDate < start || recDate > end) return false;

      if (classFilter !== 'ALL' && (r.studentClass || '').trim() !== classFilter.trim()) {
        return false;
      }
      return true;
    });

    const studentMap = new Map<string, {
      student: Student;
      records: AttendanceRecord[];
      onTimeCount: number;
      totalPresent: number;
      earliestTime: string;
      earliestDate: string;
      totalMinutesSum: number;
      topRankCount: number;
    }>();

    const studentsById = new Map<string, Student>();
    students.forEach(s => studentsById.set(s.id, s));

    checkInRecords.forEach(rec => {
      const stdId = rec.studentId || rec.rfidUid || rec.studentName || 'unknown';
      let student = studentsById.get(rec.studentId || '');
      if (!student) {
        student = students.find(s => s.name.toLowerCase() === (rec.studentName || '').toLowerCase()) || {
          id: stdId,
          name: rec.studentName || 'Siswa',
          nisn: rec.nisn || '-',
          class: rec.studentClass || '-',
          rfidUid: rec.rfidUid
        };
      }

      if (classFilter !== 'ALL' && student.class !== classFilter) {
        return;
      }

      const existing = studentMap.get(stdId) || {
        student,
        records: [],
        onTimeCount: 0,
        totalPresent: 0,
        earliestTime: '23:59:59',
        earliestDate: '',
        totalMinutesSum: 0,
        topRankCount: 0
      };

      existing.records.push(rec);
      existing.totalPresent += 1;

      if (rec.status === 'TEPAT_WAKTU') {
        existing.onTimeCount += 1;
      }

      if (rec.arrivalRank && rec.arrivalRank <= 3) {
        existing.topRankCount += 1;
      }

      const timeStr = rec.timeFormatted || '07:00';
      const [hh, mm] = timeStr.split(':').map(Number);
      const minutesOfDay = (isNaN(hh) ? 7 : hh) * 60 + (isNaN(mm) ? 0 : mm);
      existing.totalMinutesSum += minutesOfDay;

      if (timeStr < existing.earliestTime) {
        existing.earliestTime = timeStr;
        existing.earliestDate = rec.dateFormatted;
      }

      studentMap.set(stdId, existing);
    });

    const sortedList = Array.from(studentMap.values())
      .map(item => {
        const count = item.totalPresent;
        const avgMinutes = count > 0 ? Math.round(item.totalMinutesSum / count) : 420;
        const avgH = String(Math.floor(avgMinutes / 60)).padStart(2, '0');
        const avgM = String(avgMinutes % 60).padStart(2, '0');
        const avgArrivalTime = `${avgH}:${avgM}`;

        return {
          student: item.student,
          studentId: item.student.id,
          studentName: item.student.name,
          nis: item.student.nis,
          nisn: item.student.nisn,
          studentClass: item.student.class,
          onTimeCount: item.onTimeCount,
          totalPresent: item.totalPresent,
          earliestTime: item.earliestTime === '23:59:59' ? '-' : item.earliestTime,
          earliestDate: item.earliestDate,
          avgArrivalTime,
          topRankCount: item.topRankCount,
          records: item.records.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
        };
      })
      .sort((a, b) => {
        if (options?.period === 'today') {
          return a.earliestTime.localeCompare(b.earliestTime);
        }
        // Periode bulan: rata-rata waktu kedatangan
        if (a.avgArrivalTime !== b.avgArrivalTime) {
          return a.avgArrivalTime.localeCompare(b.avgArrivalTime);
        }
        return b.onTimeCount - a.onTimeCount;
      });

    return sortedList.map((item, idx) => ({
      ...item,
      rank: idx + 1
    }));
  }

  // --- LEADERBOARD: PERINGKAT GURU & KARYAWAN PALING SERING TERLAMBAT ---
  static getTeacherLateRankings(options?: {
    period?: 'today' | 'this_week' | 'this_month' | 'this_semester' | 'all_time' | 'custom';
    startDate?: string;
    endDate?: string;
  }): TeacherLateRankItem[] {
    const teachers = this.getTeachers();
    const records = this.getAttendanceRecords();
    const now = new Date();
    const todayStr = this.getTodayDate();
    const period = options?.period || 'this_month';

    let start = '1970-01-01';
    let end = '2099-12-31';

    if (period === 'today') {
      start = todayStr;
      end = todayStr;
    } else if (period === 'this_week') {
      const current = new Date();
      const day = current.getDay();
      const diff = current.getDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(current.setDate(diff));
      start = formatLocalYYYYMMDD(monday);
      end = todayStr;
    } else if (period === 'this_month') {
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const lastDay = new Date(year, now.getMonth() + 1, 0).getDate();
      start = `${year}-${month}-01`;
      end = `${year}-${month}-${String(lastDay).padStart(2, '0')}`;
    } else if (period === 'this_semester') {
      const year = now.getFullYear();
      const month = now.getMonth() + 1;
      if (month >= 7) {
        start = `${year}-07-01`;
        end = `${year}-12-31`;
      } else {
        start = `${year}-01-01`;
        end = `${year}-06-30`;
      }
    } else if (period === 'custom' && options?.startDate && options?.endDate) {
      start = options.startDate;
      end = options.endDate;
    }

    // STRICT: Hanya Guru, MASUK, status TERLAMBAT atau lateMinutes > 0
    const lateTeacherRecords = records.filter(r => {
      if (!isTeacherAttendance(r, teachers)) return false;
      if (r.type !== 'MASUK') return false;
      if (r.status !== 'TERLAMBAT' && (!r.lateMinutes || r.lateMinutes <= 0)) return false;

      const recDate = r.dateFormatted || r.timestamp?.split('T')[0];
      return recDate >= start && recDate <= end;
    });

    const teacherMap = new Map<string, {
      teacher: Teacher;
      records: AttendanceRecord[];
      totalLateMinutes: number;
      maxLateMinutes: number;
      latestDate: string;
      latestTime: string;
      totalMinutesSum: number;
    }>();

    const teachersById = new Map<string, Teacher>();
    teachers.forEach(t => teachersById.set(t.id, t));

    lateTeacherRecords.forEach(rec => {
      const tchId = rec.teacherId || rec.rfidUid || rec.teacherName || 'unknown';
      let teacher = teachersById.get(rec.teacherId || '');
      if (!teacher) {
        teacher = teachers.find(t => t.name.toLowerCase() === (rec.teacherName || '').toLowerCase()) || {
          id: tchId,
          name: rec.teacherName || 'Guru',
          nip: rec.nip || '-',
          position: rec.teacherPosition || 'Tenaga Pendidik',
          rfidUid: rec.rfidUid
        };
      }

      const existing = teacherMap.get(tchId) || {
        teacher,
        records: [],
        totalLateMinutes: 0,
        maxLateMinutes: 0,
        latestDate: '',
        latestTime: '',
        totalMinutesSum: 0
      };

      const lateMins = rec.lateMinutes || 1;
      existing.records.push(rec);
      existing.totalLateMinutes += lateMins;
      if (lateMins > existing.maxLateMinutes) {
        existing.maxLateMinutes = lateMins;
      }

      const timeStr = rec.timeFormatted || '07:16';
      const [hh, mm] = timeStr.split(':').map(Number);
      const minutesOfDay = (isNaN(hh) ? 7 : hh) * 60 + (isNaN(mm) ? 16 : mm);
      existing.totalMinutesSum += minutesOfDay;

      if (!existing.latestDate || rec.dateFormatted > existing.latestDate) {
        existing.latestDate = rec.dateFormatted;
        existing.latestTime = rec.timeFormatted;
      }

      teacherMap.set(tchId, existing);
    });

    const sortedList = Array.from(teacherMap.values())
      .map(item => {
        const lateCount = item.records.length;
        const avgLateMinutes = Math.round(item.totalLateMinutes / lateCount);
        const avgMinutes = lateCount > 0 ? Math.round(item.totalMinutesSum / lateCount) : 435;
        const avgH = String(Math.floor(avgMinutes / 60)).padStart(2, '0');
        const avgM = String(avgMinutes % 60).padStart(2, '0');
        const avgArrivalTime = `${avgH}:${avgM}`;

        return {
          teacher: item.teacher,
          teacherId: item.teacher.id,
          teacherName: item.teacher.name,
          nip: item.teacher.nip,
          position: item.teacher.position,
          lateCount,
          totalLateMinutes: item.totalLateMinutes,
          avgLateMinutes,
          maxLateMinutes: item.maxLateMinutes,
          latestLateDate: item.latestDate,
          latestLateTime: item.latestTime,
          avgArrivalTime,
          records: item.records.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
        };
      })
      .sort((a, b) => {
        if (b.lateCount !== a.lateCount) {
          return b.lateCount - a.lateCount;
        }
        return b.totalLateMinutes - a.totalLateMinutes;
      });

    return sortedList.map((item, idx) => ({
      ...item,
      rank: idx + 1
    }));
  }

  // --- LEADERBOARD: PERINGKAT GURU & KARYAWAN PALING AWAL / TERPAGI & DISIPLIN ---
  static getTeacherEarlyRankings(options?: {
    period?: 'today' | 'this_week' | 'this_month' | 'this_semester' | 'all_time' | 'custom';
    startDate?: string;
    endDate?: string;
  }): TeacherEarlyRankItem[] {
    const teachers = this.getTeachers();
    const records = this.getAttendanceRecords();
    const now = new Date();
    const todayStr = this.getTodayDate();
    const period = options?.period || 'this_month';

    let start = '1970-01-01';
    let end = '2099-12-31';

    if (period === 'today') {
      start = todayStr;
      end = todayStr;
    } else if (period === 'this_week') {
      const current = new Date();
      const day = current.getDay();
      const diff = current.getDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(current.setDate(diff));
      start = formatLocalYYYYMMDD(monday);
      end = todayStr;
    } else if (period === 'this_month') {
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const lastDay = new Date(year, now.getMonth() + 1, 0).getDate();
      start = `${year}-${month}-01`;
      end = `${year}-${month}-${String(lastDay).padStart(2, '0')}`;
    } else if (period === 'this_semester') {
      const year = now.getFullYear();
      const month = now.getMonth() + 1;
      if (month >= 7) {
        start = `${year}-07-01`;
        end = `${year}-12-31`;
      } else {
        start = `${year}-01-01`;
        end = `${year}-06-30`;
      }
    } else if (period === 'custom' && options?.startDate && options?.endDate) {
      start = options.startDate;
      end = options.endDate;
    }

    const checkInRecords = records.filter(r => {
      if (!isTeacherAttendance(r, teachers)) return false;
      if (r.type !== 'MASUK') return false;

      const recDate = r.dateFormatted || r.timestamp?.split('T')[0];
      return recDate >= start && recDate <= end;
    });

    const teacherMap = new Map<string, {
      teacher: Teacher;
      records: AttendanceRecord[];
      onTimeCount: number;
      totalPresent: number;
      earliestTime: string;
      earliestDate: string;
      totalMinutesSum: number;
      topRankCount: number;
    }>();

    const teachersById = new Map<string, Teacher>();
    teachers.forEach(t => teachersById.set(t.id, t));

    checkInRecords.forEach(rec => {
      const tchId = rec.teacherId || rec.rfidUid || rec.teacherName || 'unknown';
      let teacher = teachersById.get(rec.teacherId || '');
      if (!teacher) {
        teacher = teachers.find(t => t.name.toLowerCase() === (rec.teacherName || '').toLowerCase()) || {
          id: tchId,
          name: rec.teacherName || 'Guru',
          nip: rec.nip || '-',
          position: rec.teacherPosition || 'Tenaga Pendidik',
          rfidUid: rec.rfidUid
        };
      }

      const existing = teacherMap.get(tchId) || {
        teacher,
        records: [],
        onTimeCount: 0,
        totalPresent: 0,
        earliestTime: '23:59:59',
        earliestDate: '',
        totalMinutesSum: 0,
        topRankCount: 0
      };

      existing.records.push(rec);
      existing.totalPresent += 1;

      if (rec.status === 'TEPAT_WAKTU') {
        existing.onTimeCount += 1;
      }

      if (rec.arrivalRank && rec.arrivalRank <= 3) {
        existing.topRankCount += 1;
      }

      const timeStr = rec.timeFormatted || '06:45';
      const [hh, mm] = timeStr.split(':').map(Number);
      const minutesOfDay = (isNaN(hh) ? 6 : hh) * 60 + (isNaN(mm) ? 45 : mm);
      existing.totalMinutesSum += minutesOfDay;

      if (timeStr < existing.earliestTime) {
        existing.earliestTime = timeStr;
        existing.earliestDate = rec.dateFormatted;
      }

      teacherMap.set(tchId, existing);
    });

    const sortedList = Array.from(teacherMap.values())
      .map(item => {
        const count = item.totalPresent;
        const avgMinutes = count > 0 ? Math.round(item.totalMinutesSum / count) : 420;
        const avgH = String(Math.floor(avgMinutes / 60)).padStart(2, '0');
        const avgM = String(avgMinutes % 60).padStart(2, '0');
        const avgArrivalTime = `${avgH}:${avgM}`;

        return {
          teacher: item.teacher,
          teacherId: item.teacher.id,
          teacherName: item.teacher.name,
          nip: item.teacher.nip,
          position: item.teacher.position,
          onTimeCount: item.onTimeCount,
          totalPresent: item.totalPresent,
          earliestTime: item.earliestTime === '23:59:59' ? '-' : item.earliestTime,
          earliestDate: item.earliestDate,
          avgArrivalTime,
          topRankCount: item.topRankCount,
          records: item.records.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
        };
      })
      .sort((a, b) => {
        if (options?.period === 'today') {
          return a.earliestTime.localeCompare(b.earliestTime);
        }
        if (a.avgArrivalTime !== b.avgArrivalTime) {
          return a.avgArrivalTime.localeCompare(b.avgArrivalTime);
        }
        return b.onTimeCount - a.onTimeCount;
      });

    return sortedList.map((item, idx) => ({
      ...item,
      rank: idx + 1
    }));
  }

  // --- REKAPITULASI KEHADIRAN & AKUMULASI JAM KERJA GURU (MINGGUAN & BULANAN) ---
  static getTeacherWorkAnalytics(options?: {
    period?: 'this_week' | 'this_month' | 'custom';
    selectedMonth?: number;
    selectedYear?: number;
    startDate?: string;
    endDate?: string;
  }): TeacherWorkSummary[] {
    const teachers = this.getTeachers();
    const records = this.getAttendanceRecords();
    const now = new Date();
    const todayStr = this.getTodayDate();
    const period = options?.period || 'this_month';

    let start = '1970-01-01';
    let end = '2099-12-31';

    if (period === 'this_week') {
      const current = new Date();
      const day = current.getDay();
      const diff = current.getDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(current.setDate(diff));
      start = formatLocalYYYYMMDD(monday);
      end = todayStr;
    } else if (period === 'this_month') {
      const year = options?.selectedYear || now.getFullYear();
      const monthNum = options?.selectedMonth || (now.getMonth() + 1);
      const monthStr = String(monthNum).padStart(2, '0');
      const lastDay = new Date(year, monthNum, 0).getDate();
      start = `${year}-${monthStr}-01`;
      end = `${year}-${monthStr}-${String(lastDay).padStart(2, '0')}`;
    } else if (period === 'custom' && options?.startDate && options?.endDate) {
      start = options.startDate;
      end = options.endDate;
    }

    const teacherRecords = records.filter(r => {
      if (!isTeacherAttendance(r, teachers)) return false;
      const recDate = r.dateFormatted || r.timestamp?.split('T')[0];
      return recDate >= start && recDate <= end;
    });

    return teachers.map(t => {
      const recordsForTeacher = teacherRecords.filter(r => r.teacherId === t.id);
      const dateMap = new Map<string, { masuk?: AttendanceRecord; pulang?: AttendanceRecord }>();
      
      recordsForTeacher.forEach(r => {
        const d = r.dateFormatted;
        const entry = dateMap.get(d) || {};
        if (r.type === 'MASUK') {
          entry.masuk = r;
        } else if (r.type === 'PULANG') {
          entry.pulang = r;
        }
        dateMap.set(d, entry);
      });

      let totalWorkingMinutes = 0;
      let earliestEntryTime = '-';
      let latestExitTime = '-';

      dateMap.forEach(({ masuk, pulang }) => {
        if (masuk && pulang) {
          const entryMs = new Date(masuk.timestamp).getTime();
          const exitMs = new Date(pulang.timestamp).getTime();
          const diffMins = Math.max(1, Math.round((exitMs - entryMs) / 60000));
          totalWorkingMinutes += (pulang.workDurationMinutes || diffMins);
        } else if (pulang && pulang.workDurationMinutes) {
          totalWorkingMinutes += pulang.workDurationMinutes;
        }

        if (masuk && masuk.timeFormatted) {
          if (earliestEntryTime === '-' || masuk.timeFormatted < earliestEntryTime) {
            earliestEntryTime = masuk.timeFormatted;
          }
        }
        if (pulang && pulang.timeFormatted) {
          if (latestExitTime === '-' || pulang.timeFormatted > latestExitTime) {
            latestExitTime = pulang.timeFormatted;
          }
        }
      });

      const totalPresentDays = dateMap.size;
      const avgDailyMinutes = totalPresentDays > 0 ? Math.round(totalWorkingMinutes / totalPresentDays) : 0;

      return {
        teacherId: t.id,
        teacherName: t.name,
        nip: t.nip,
        position: t.position,
        phone: t.phone,
        avatarUrl: t.avatarUrl,
        totalPresentDays,
        totalWorkingMinutes,
        avgDailyMinutes,
        earliestEntryTime,
        latestExitTime
      };
    }).sort((a, b) => {
      if (b.totalPresentDays !== a.totalPresentDays) {
        return b.totalPresentDays - a.totalPresentDays;
      }
      return b.totalWorkingMinutes - a.totalWorkingMinutes;
    });
  }

  // --- RIWAYAT HARIAN & RENTANG TANGGAL KEHADIRAN GURU UNTUK MONITORING DETAIL ---
  static getTeacherDailyHistory(param?: string | { date?: string; startDate?: string; endDate?: string }) {
    let startDate: string;
    let endDate: string;
    let isSingleDay = true;

    if (typeof param === 'string') {
      startDate = param || this.getTodayDate();
      endDate = startDate;
    } else if (param && (param.startDate || param.endDate)) {
      startDate = param.startDate || this.getTodayDate();
      endDate = param.endDate || startDate;
      isSingleDay = startDate === endDate;
    } else if (param && param.date) {
      startDate = param.date;
      endDate = param.date;
    } else {
      startDate = this.getTodayDate();
      endDate = startDate;
    }

    const teachers = this.getTeachers();
    const records = this.getAttendanceRecords();

    if (isSingleDay) {
      const targetDate = startDate;
      const dateRecords = records.filter(r => 
        isTeacherAttendance(r, teachers) && 
        (r.dateFormatted === targetDate || r.timestamp?.startsWith(targetDate))
      );

      return teachers.map(t => {
        const tRecords = dateRecords
          .filter(r => r.teacherId === t.id)
          .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
        
        const masuk = tRecords.find(r => r.type === 'MASUK');
        // Latest PULANG record after MASUK
        const pulang = [...tRecords].reverse().find(r => r.type === 'PULANG');

        let durationMinutes = 0;
        if (masuk && pulang) {
          const entryMs = new Date(masuk.timestamp).getTime();
          const exitMs = new Date(pulang.timestamp).getTime();
          durationMinutes = Math.max(1, Math.round((exitMs - entryMs) / 60000));
        } else if (pulang && pulang.workDurationMinutes) {
          durationMinutes = pulang.workDurationMinutes;
        }

        const status: 'HADIR_LENGKAP' | 'HADIR_MASUK' | 'BELUM_HADIR' = masuk 
          ? (pulang ? 'HADIR_LENGKAP' : 'HADIR_MASUK') 
          : 'BELUM_HADIR';

        return {
          id: `hist_${targetDate}_${t.id}`,
          teacher: t,
          dateFormatted: targetDate,
          hasCheckedIn: !!masuk,
          hasCheckedOut: !!pulang,
          entryTime: masuk?.timeFormatted || '-',
          exitTime: pulang?.timeFormatted || '-',
          entryGate: masuk?.gateName || '-',
          exitGate: pulang?.gateName || '-',
          durationMinutes,
          status,
          totalTapsToday: tRecords.length
        };
      });
    }

    // Multi-Day Range: Collect all unique dates with teacher attendance or current dates
    const rangeRecords = records.filter(r => {
      if (!isTeacherAttendance(r, teachers)) return false;
      const recDate = r.dateFormatted || r.timestamp?.split('T')[0];
      return recDate >= startDate && recDate <= endDate;
    });

    const uniqueDates = Array.from(new Set(rangeRecords.map(r => r.dateFormatted))).sort().reverse();
    if (uniqueDates.length === 0) {
      uniqueDates.push(startDate);
    }

    const results: Array<{
      id: string;
      teacher: typeof teachers[0];
      dateFormatted: string;
      hasCheckedIn: boolean;
      hasCheckedOut: boolean;
      entryTime: string;
      exitTime: string;
      entryGate: string;
      exitGate: string;
      durationMinutes: number;
      status: 'HADIR_LENGKAP' | 'HADIR_MASUK' | 'BELUM_HADIR';
      totalTapsToday: number;
    }> = [];

    uniqueDates.forEach(dateStr => {
      const dayRecords = rangeRecords.filter(r => r.dateFormatted === dateStr);
      teachers.forEach(t => {
        const tRecords = dayRecords
          .filter(r => r.teacherId === t.id)
          .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

        if (tRecords.length === 0) return; // In multi-day mode, only show teachers who had activity

        const masuk = tRecords.find(r => r.type === 'MASUK');
        const pulang = [...tRecords].reverse().find(r => r.type === 'PULANG');

        let durationMinutes = 0;
        if (masuk && pulang) {
          const entryMs = new Date(masuk.timestamp).getTime();
          const exitMs = new Date(pulang.timestamp).getTime();
          durationMinutes = Math.max(1, Math.round((exitMs - entryMs) / 60000));
        } else if (pulang && pulang.workDurationMinutes) {
          durationMinutes = pulang.workDurationMinutes;
        }

        const status: 'HADIR_LENGKAP' | 'HADIR_MASUK' | 'BELUM_HADIR' = masuk 
          ? (pulang ? 'HADIR_LENGKAP' : 'HADIR_MASUK') 
          : 'BELUM_HADIR';

        results.push({
          id: `hist_${dateStr}_${t.id}`,
          teacher: t,
          dateFormatted: dateStr,
          hasCheckedIn: !!masuk,
          hasCheckedOut: !!pulang,
          entryTime: masuk?.timeFormatted || '-',
          exitTime: pulang?.timeFormatted || '-',
          entryGate: masuk?.gateName || '-',
          exitGate: pulang?.gateName || '-',
          durationMinutes,
          status,
          totalTapsToday: tRecords.length
        });
      });
    });

    return results;
  }

  // =========================================================================
  // ALUMNI & ACADEMIC YEAR ROLLOVER MANAGEMENT
  // =========================================================================

  static getAlumniStudents(): AlumniStudent[] {
    if (typeof window === 'undefined') return [];
    const data = localStorage.getItem(STORAGE_KEYS.ALUMNI);
    if (!data) return [];
    try {
      const parsed: AlumniStudent[] = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  static async saveAlumniStudents(alumni: AlumniStudent[]) {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.ALUMNI, JSON.stringify(alumni));
    this.broadcastSync('ALUMNI_UPDATED');

    if (!this.isNetworkOnline()) {
      this.addToSyncQueue({
        id: 'alumni_data',
        entity: 'ALUMNI',
        action: 'UPDATE',
        payload: alumni,
        timestamp: new Date().toISOString(),
        retryCount: 0,
        isOfflineCreated: true
      });
      return;
    }

    // Sync in background to Cloud Firestore settings/alumni_data
    try {
      await setDoc(doc(db, 'settings', 'alumni_data'), {
        list: alumni.map(a => sanitizeForFirestore(a)),
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/alumni_data');
      this.addToSyncQueue({
        id: 'alumni_data',
        entity: 'ALUMNI',
        action: 'UPDATE',
        payload: alumni,
        timestamp: new Date().toISOString(),
        retryCount: 0,
        lastError: err instanceof Error ? err.message : String(err),
        isOfflineCreated: true
      });
    }
  }

  static addAlumniStudent(student: AlumniStudent): AlumniStudent[] {
    const list = this.getAlumniStudents();
    const updated = [student, ...list];
    this.saveAlumniStudents(updated);
    return updated;
  }

  static deleteAlumniStudent(id: string): AlumniStudent[] {
    const list = this.getAlumniStudents();
    const updated = list.filter(a => a.id !== id);
    this.saveAlumniStudents(updated);
    return updated;
  }

  static getAcademicYearArchives(): AcademicYearArchive[] {
    if (typeof window === 'undefined') return [];
    const data = localStorage.getItem(STORAGE_KEYS.ACADEMIC_ARCHIVES);
    if (!data) return [];
    try {
      const parsed: AcademicYearArchive[] = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  static async saveAcademicYearArchives(archives: AcademicYearArchive[]) {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.ACADEMIC_ARCHIVES, JSON.stringify(archives));
    this.broadcastSync('ACADEMIC_ARCHIVES_UPDATED');

    if (!this.isNetworkOnline()) return;

    // Sync in background to Cloud Firestore settings/academic_archives
    try {
      await setDoc(doc(db, 'settings', 'academic_archives'), {
        list: archives.map(a => sanitizeForFirestore(a)),
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/academic_archives');
    }
  }

  // Otomatis ubah tingkat romawi dari X ke XI dan XI ke XII; Kelas XII Lulus
  static promoteClassName(currentClass: string): { newClass: string; isGraduated: boolean } {
    const trimmed = (currentClass || '').trim();
    if (!trimmed) {
      return { newClass: '-', isGraduated: false };
    }

    // 1. Cek Kelas XII / Tingkat 12 (Siswa Lulus)
    if (/^(XII|12)\b/i.test(trimmed)) {
      return { newClass: trimmed, isGraduated: true };
    }

    // 2. Cek Kelas XI / Tingkat 11 -> Naik ke Kelas XII
    if (/^XI\b/i.test(trimmed)) {
      return { newClass: trimmed.replace(/^XI\b/i, 'XII'), isGraduated: false };
    }
    if (/^11\b/i.test(trimmed)) {
      return { newClass: trimmed.replace(/^11\b/i, '12'), isGraduated: false };
    }

    // 3. Cek Kelas X / Tingkat 10 -> Naik ke Kelas XI
    if (/^X\b/i.test(trimmed)) {
      return { newClass: trimmed.replace(/^X\b/i, 'XI'), isGraduated: false };
    }
    if (/^10\b/i.test(trimmed)) {
      return { newClass: trimmed.replace(/^10\b/i, '11'), isGraduated: false };
    }

    // Fallback regex jika terdapat di tengah kata rombel
    if (/\bXII\b/i.test(trimmed) || /\b12\b/i.test(trimmed)) {
      return { newClass: trimmed, isGraduated: true };
    }
    if (/\bXI\b/i.test(trimmed)) {
      return { newClass: trimmed.replace(/\bXI\b/i, 'XII'), isGraduated: false };
    }
    if (/\bX\b/i.test(trimmed)) {
      return { newClass: trimmed.replace(/\bX\b/i, 'XI'), isGraduated: false };
    }

    return { newClass: trimmed, isGraduated: false };
  }

  // Pratinjau kenaikan kelas dan kelulusan tahun ajaran baru tanpa mengubah data
  static previewAcademicRollover(nextAcademicYear: string) {
    const students = this.getStudents();
    const schedule = this.getSchedule();
    const currentAcademicYear = schedule.academicYear || '2026/2027';
    const promotions: Array<{
      student: Student;
      oldClass: string;
      newClass: string;
      isGraduated: boolean;
    }> = [];

    let toPromoteXI = 0;
    let toPromoteXII = 0;
    let toGraduate = 0;
    const neededClasses = new Set<string>();

    for (const s of students) {
      const res = this.promoteClassName(s.class);
      promotions.push({
        student: s,
        oldClass: s.class,
        newClass: res.newClass,
        isGraduated: res.isGraduated
      });
      if (res.isGraduated) {
        toGraduate++;
      } else {
        if (res.newClass.startsWith('XII') || res.newClass.startsWith('12')) {
          toPromoteXII++;
        } else if (res.newClass.startsWith('XI') || res.newClass.startsWith('11')) {
          toPromoteXI++;
        }
        neededClasses.add(res.newClass);
      }
    }

    const records = this.getAttendanceRecords();

    return {
      currentAcademicYear,
      nextAcademicYear,
      totalActiveStudents: students.length,
      promotions,
      toPromoteXI,
      toPromoteXII,
      toGraduate,
      totalRecordsToArchive: records.length,
      neededClasses: Array.from(neededClasses).sort()
    };
  }

  // Eksekusi Kenaikan Kelas, Kelulusan Kelas XII, Pembekuan Rekap 1 Tahun & Reset Bersih Presensi
  static async executeAcademicYearRollover(params: {
    nextAcademicYear: string;
    adminName: string;
    notes?: string;
  }): Promise<{
    success: boolean;
    message: string;
    promotedCount: number;
    graduatedCount: number;
    archivedCount: number;
  }> {
    try {
      const students = this.getStudents();
      const records = this.getAttendanceRecords();
      const schedule = this.getSchedule();
      const existingAlumni = this.getAlumniStudents();
      const existingArchives = this.getAcademicYearArchives();
      const existingClasses = this.getClasses();

      const currentAcademicYear = schedule.academicYear || '2026/2027';
      const cleanNextYear = params.nextAcademicYear.trim() || '2027/2028';

      const promotedStudents: Student[] = [];
      const newAlumniList: AlumniStudent[] = [];
      const graduatedStudentIds: string[] = [];
      const updatedClassesSet = new Set<string>(existingClasses);

      for (const s of students) {
        const promo = this.promoteClassName(s.class);
        if (promo.isGraduated) {
          graduatedStudentIds.push(s.id);
          newAlumniList.push({
            id: `alm-${s.id}-${Date.now()}`,
            name: s.name,
            nisn: s.nisn,
            lastClass: s.class,
            graduationYear: currentAcademicYear,
            graduatedAt: new Date().toISOString(),
            rfidUid: s.rfidUid,
            phone: s.phone,
            gender: s.gender,
            notes: `Lulus resmi pada evaluasi akhir Tahun Ajaran ${currentAcademicYear}.`
          });
        } else {
          promotedStudents.push({
            ...s,
            class: promo.newClass
          });
          updatedClassesSet.add(promo.newClass);
        }
      }

      // 1. Simpan Arsip Riwayat Akademik 1 Tahun Ajaran Lampau
      const archiveRecord: AcademicYearArchive = {
        id: `archive-ta-${currentAcademicYear.replace(/[^a-zA-Z0-9]/g, '-')}-${Date.now()}`,
        academicYear: currentAcademicYear,
        nextAcademicYear: cleanNextYear,
        archivedAt: new Date().toISOString(),
        archivedBy: params.adminName || 'Super Administrator',
        totalStudentsActive: students.length,
        totalPromoted: promotedStudents.length,
        totalGraduated: newAlumniList.length,
        totalArchivedRecords: records.length,
        studentRecordsSummary: {
          totalPresent: records.filter(r => (r.userType === 'STUDENT' || !r.teacherId) && r.type === 'MASUK').length,
          totalLate: records.filter(r => (r.userType === 'STUDENT' || !r.teacherId) && r.status === 'TERLAMBAT').length,
          totalAlpha: 0,
          totalPermission: records.filter(r => (r.userType === 'STUDENT' || !r.teacherId) && r.status === 'IZIN').length,
          totalSick: records.filter(r => (r.userType === 'STUDENT' || !r.teacherId) && r.status === 'SAKIT').length
        },
        teacherRecordsSummary: {
          totalPresent: records.filter(r => (r.userType === 'TEACHER' || !!r.teacherId) && r.type === 'MASUK').length,
          totalLate: records.filter(r => (r.userType === 'TEACHER' || !!r.teacherId) && r.status === 'TERLAMBAT').length
        },
        graduatedStudents: newAlumniList,
        notes: params.notes || `Kenaikan rombel X ke XI, XI ke XII, kelulusan XII, dan pembekuan rekapitulasi presensi TA ${currentAcademicYear}.`
      };

      const updatedArchives = [archiveRecord, ...existingArchives];
      await this.saveAcademicYearArchives(updatedArchives);

      // 2. Simpan Data Alumni (Siswa Kelas XII yang Lulus)
      const updatedAlumni = [...newAlumniList, ...existingAlumni];
      await this.saveAlumniStudents(updatedAlumni);

      // 3. Hapus Siswa yang Lulus dari Siswa Aktif & Simpan Siswa yang Naik Kelas via batch upsert
      if (graduatedStudentIds.length > 0) {
        this.bulkDeleteStudents(graduatedStudentIds);
      }
      await this.upsertStudentsBatch(promotedStudents);

      // 4. Update Daftar Kelas (pastikan kelas baru terdaftar)
      const finalClasses = Array.from(updatedClassesSet).sort();
      await this.saveClasses(finalClasses);

      // 5. Bersihkan Log Presensi Harian Siswa Aktif (Fresh Start untuk Tahun Ajaran Baru)
      await this.saveAttendanceRecords([]);

      // 6. Perbarui Tahun Ajaran di Jadwal Sekolah
      const updatedSchedule: SchoolSchedule = {
        ...schedule,
        academicYear: cleanNextYear
      };
      await this.saveSchedule(updatedSchedule);

      // 7. Siarkan event sinkronisasi
      this.broadcastSync('ACADEMIC_ROLLOVER_COMPLETED', {
        academicYear: cleanNextYear,
        promotedCount: promotedStudents.length,
        graduatedCount: newAlumniList.length
      });

      return {
        success: true,
        message: `Tahun Ajaran Baru ${cleanNextYear} berhasil dimulai! ${promotedStudents.length} siswa naik kelas, ${newAlumniList.length} siswa kelas XII lulus ke Alumni, dan ${records.length} rekaman presensi dibekukan ke arsip.`,
        promotedCount: promotedStudents.length,
        graduatedCount: newAlumniList.length,
        archivedCount: records.length
      };
    } catch (err: any) {
      console.error('Error during academic rollover execution:', err);
      return {
        success: false,
        message: `Gagal memproses pergantian tahun ajaran: ${err.message || 'Terjadi kesalahan sistem'}`,
        promotedCount: 0,
        graduatedCount: 0,
        archivedCount: 0
      };
    }
  }

  // =========================================================================
  // TEACHER MONTHLY ATTENDANCE MATRIX (BLANGKO MATRIKS BULANAN GURU & PTK)
  // =========================================================================

  static calculateTeacherMonthlyMatrix(year: number, month: number): TeacherMonthlyMatrixData {
    const monthNames = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    const monthName = monthNames[month - 1] || 'Bulan';
    const totalDays = new Date(year, month, 0).getDate();
    const teachers = this.getTeachers();
    const allRecords = this.getAttendanceRecords();
    const schedule = this.getSchedule();
    const activeDays = schedule.activeDays && schedule.activeDays.length > 0 
      ? schedule.activeDays 
      : ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];

    const today = new Date();
    const currentY = today.getFullYear();
    const currentM = today.getMonth() + 1;
    const currentD = today.getDate();

    // Hitung jumlah hari kerja efektif pada bulan terpilih
    let effectiveWorkDays = 0;
    for (let d = 1; d <= totalDays; d++) {
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dayName = getIndonesianDayName(dateStr);
      if (activeDays.includes(dayName)) {
        effectiveWorkDays++;
      }
    }

    const teacherSummaries: TeacherMonthlyAttendanceSummary[] = teachers.map(teacher => {
      const cleanUid = (teacher.rfidUid || '').trim().toUpperCase();
      const teacherRecords = allRecords.filter(r => {
        const isTch = r.userType === 'TEACHER' || !!r.teacherId;
        const matchesId = r.teacherId && r.teacherId === teacher.id;
        const matchesNip = teacher.nip && r.nip && r.nip.trim() === teacher.nip.trim();
        const matchesUid = cleanUid && r.rfidUid && r.rfidUid.trim().toUpperCase() === cleanUid;
        const matchesName = r.teacherName && r.teacherName.trim().toLowerCase() === teacher.name.trim().toLowerCase();
        return isTch && (matchesId || matchesNip || matchesUid || matchesName);
      });

      const dailyStatus: Record<number, { attended: boolean; status?: AttendanceStatus; checkInTime?: string; checkOutTime?: string; lateMinutes?: number }> = {};
      let totalPresent = 0;
      let totalAbsent = 0;
      let totalLate = 0;

      for (let day = 1; day <= totalDays; day++) {
        const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const dayName = getIndonesianDayName(dateStr);
        const isSchoolDay = activeDays.includes(dayName);

        const isPastOrToday = (year < currentY) || 
          (year === currentY && month < currentM) || 
          (year === currentY && month === currentM && day <= currentD);

        const dayRecords = teacherRecords.filter(r => r.dateFormatted === dateStr);
        const entryRec = dayRecords.find(r => r.type === 'MASUK') || dayRecords[0];
        const exitRec = dayRecords.find(r => r.type === 'PULANG');

        const attended = dayRecords.length > 0;

        if (attended) {
          totalPresent++;
          const isLate = dayRecords.some(r => r.status === 'TERLAMBAT' || (r.lateMinutes && r.lateMinutes > 0));
          if (isLate) totalLate++;

          dailyStatus[day] = {
            attended: true,
            status: entryRec?.status || 'TEPAT_WAKTU',
            checkInTime: entryRec?.timeFormatted || '',
            checkOutTime: exitRec?.timeFormatted || '',
            lateMinutes: typeof entryRec?.lateMinutes === 'number' ? entryRec.lateMinutes : 0
          };
        } else {
          if (isSchoolDay && isPastOrToday) {
            totalAbsent++;
          }
          dailyStatus[day] = {
            attended: false
          };
        }
      }

      return {
        teacherId: teacher.id,
        teacherName: teacher.name,
        nip: teacher.nip || '-',
        position: teacher.position || 'Guru',
        gender: teacher.gender || 'L',
        phone: teacher.phone || '',
        dailyStatus,
        totalPresent,
        totalAbsent,
        totalLate
      };
    });

    teacherSummaries.sort((a, b) => (a.teacherName || '').localeCompare(b.teacherName || '', 'id'));

    const docId = `${year}_${String(month).padStart(2, '0')}`;
    return {
      id: docId,
      year,
      month,
      monthName,
      totalTeachers: teachers.length,
      effectiveWorkDays,
      teachers: teacherSummaries,
      lastUpdated: new Date().toISOString()
    };
  }

  static getTeacherMonthlyMatrix(year: number, month: number): TeacherMonthlyMatrixData {
    const docId = `${year}_${String(month).padStart(2, '0')}`;
    const raw = safeStorageGet(STORAGE_KEYS.TEACHER_MONTHLY_MATRIX);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && parsed[docId]) {
          return parsed[docId] as TeacherMonthlyMatrixData;
        }
      } catch {}
    }
    return this.calculateTeacherMonthlyMatrix(year, month);
  }

  static async saveTeacherMonthlyMatrix(matrixData: TeacherMonthlyMatrixData): Promise<void> {
    const raw = safeStorageGet(STORAGE_KEYS.TEACHER_MONTHLY_MATRIX);
    let allMatrices: Record<string, TeacherMonthlyMatrixData> = {};
    if (raw) {
      try {
        allMatrices = JSON.parse(raw) || {};
      } catch {}
    }
    allMatrices[matrixData.id] = matrixData;
    safeStorageSet(STORAGE_KEYS.TEACHER_MONTHLY_MATRIX, JSON.stringify(allMatrices));
    this.broadcastSync('TEACHER_MONTHLY_MATRIX_UPDATED', matrixData);

    if (!this.isNetworkOnline() || !isFirebaseConfigured) {
      this.addToSyncQueue({
        id: matrixData.id,
        entity: 'TEACHER_MONTHLY_MATRIX',
        action: 'UPDATE',
        payload: matrixData,
        timestamp: new Date().toISOString(),
        retryCount: 0,
        isOfflineCreated: true
      });
      return;
    }

    try {
      await setDoc(
        doc(db, 'teacher_monthly_matrix', matrixData.id), 
        sanitizeForFirestore(matrixData), 
        { merge: true }
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `teacher_monthly_matrix/${matrixData.id}`);
      this.addToSyncQueue({
        id: matrixData.id,
        entity: 'TEACHER_MONTHLY_MATRIX',
        action: 'UPDATE',
        payload: matrixData,
        timestamp: new Date().toISOString(),
        retryCount: 0,
        lastError: err instanceof Error ? err.message : String(err),
        isOfflineCreated: true
      });
    }
  }

  static async syncTeacherMonthlyMatrix(year: number, month: number): Promise<TeacherMonthlyMatrixData> {
    const data = this.calculateTeacherMonthlyMatrix(year, month);
    await this.saveTeacherMonthlyMatrix(data);
    return data;
  }

  // =========================================================================
  // THEME PREFERENCE (DARK / LIGHT MODE)
  // =========================================================================
  static getTheme(): 'dark' | 'light' {
    const saved = safeStorageGet(STORAGE_KEYS.THEME);
    const currentTheme: 'dark' | 'light' = (saved === 'light' || saved === 'dark') ? saved : 'dark';
    if (typeof document !== 'undefined') {
      const root = document.documentElement;
      if (currentTheme === 'dark') {
        root.classList.add('dark');
        root.classList.remove('light');
        root.setAttribute('data-theme', 'dark');
        root.style.colorScheme = 'dark';
      } else {
        root.classList.remove('dark');
        root.classList.add('light');
        root.setAttribute('data-theme', 'light');
        root.style.colorScheme = 'light';
      }
    }
    return currentTheme;
  }

  static setTheme(theme: 'dark' | 'light'): void {
    safeStorageSet(STORAGE_KEYS.THEME, theme);
    if (typeof document !== 'undefined') {
      const root = document.documentElement;
      if (theme === 'dark') {
        root.classList.add('dark');
        root.classList.remove('light');
        root.setAttribute('data-theme', 'dark');
        root.style.colorScheme = 'dark';
      } else {
        root.classList.remove('dark');
        root.classList.add('light');
        root.setAttribute('data-theme', 'light');
        root.style.colorScheme = 'light';
      }
    }
    this.broadcastSync('THEME_CHANGED', theme);
  }
}

// Standalone exports for convenient imports across components
export function getTeacherSalutation(teacher?: { gender?: string } | null): string {
  return AttendanceStorage.getTeacherSalutation(teacher);
}

export function formatTeacherNameWithTitle(teacher?: { name: string; gender?: string } | null): string {
  return AttendanceStorage.formatTeacherNameWithTitle(teacher);
}

