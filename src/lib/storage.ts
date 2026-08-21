import { Student, Teacher, SchoolSchedule, AttendanceRecord, GateLocation, AttendanceAttemptResult, AttendanceStats, TeacherAttendanceStats } from '../types';
import { initialSchedule, initialStudents, initialTeachers, getInitialAttendanceLogs } from '../data/initialData';
import { db, handleFirestoreError, OperationType, sanitizeForFirestore } from './firebase';
import { 
  collection, 
  doc, 
  setDoc, 
  getDocs, 
  deleteDoc, 
  onSnapshot, 
  writeBatch,
  query,
  limit,
  Unsubscribe
} from 'firebase/firestore';

const STORAGE_KEYS = {
  STUDENTS: 'rfid_app_students_v1',
  TEACHERS: 'rfid_app_teachers_v1',
  SCHEDULE: 'rfid_app_schedule_v1',
  ATTENDANCE: 'rfid_app_attendance_v1',
  CLASSES: 'rfid_app_classes_v1',
  CLOUD_SYNC_STATUS: 'rfid_app_cloud_sync_v1',
};

// BroadcastChannel for cross-tab & cross-window instant real-time synchronization
const syncChannel = typeof window !== 'undefined' && 'BroadcastChannel' in window 
  ? new BroadcastChannel('rfid_attendance_sync_channel') 
  : null;

let isFirestoreInitialized = false;
let unsubscribers: Unsubscribe[] = [];

export interface DatabaseBackup {
  appVersion: string;
  exportDate: string;
  schoolName: string;
  counts: {
    students: number;
    teachers: number;
    classes: number;
    attendanceRecords: number;
  };
  data: {
    students: Student[];
    teachers: Teacher[];
    classes: string[];
    schedule: SchoolSchedule;
    attendanceRecords: AttendanceRecord[];
  };
}

export class AttendanceStorage {
  private static isCloudConnected = true;

  // --- INITIALIZE CLOUD SYNC WITH FIRESTORE (MULTI-DEVICE REAL-TIME PERSISTENCE) ---
  static initCloudSync(onSyncChange?: (status: 'connected' | 'offline' | 'synced') => void) {
    if (typeof window === 'undefined' || isFirestoreInitialized) return;
    isFirestoreInitialized = true;

    try {
      // 1. Subscribe to Students Collection
      const studentsCol = collection(db, 'students');
      const unsubStudents = onSnapshot(studentsCol, (snapshot) => {
        if (!snapshot.empty) {
          const cloudStudents: Student[] = [];
          snapshot.forEach(docSnap => {
            cloudStudents.push(docSnap.data() as Student);
          });
          localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(cloudStudents));
          this.broadcastSync('STUDENTS_UPDATED');
          if (onSyncChange) onSyncChange('synced');
        } else {
          const localStudents = this.getStudents();
          this.seedStudentsToCloud(localStudents);
        }
      }, (err) => {
        handleFirestoreError(err, OperationType.GET, 'students');
        this.isCloudConnected = false;
        if (onSyncChange) onSyncChange('offline');
      });

      // 2. Subscribe to Teachers Collection
      const teachersCol = collection(db, 'teachers');
      const unsubTeachers = onSnapshot(teachersCol, (snapshot) => {
        if (!snapshot.empty) {
          const cloudTeachers: Teacher[] = [];
          snapshot.forEach(docSnap => {
            cloudTeachers.push(docSnap.data() as Teacher);
          });
          localStorage.setItem(STORAGE_KEYS.TEACHERS, JSON.stringify(cloudTeachers));
          this.broadcastSync('TEACHERS_UPDATED');
        } else {
          const localTeachers = this.getTeachers();
          this.seedTeachersToCloud(localTeachers);
        }
      }, (err) => {
        handleFirestoreError(err, OperationType.GET, 'teachers');
      });

      // 3. Subscribe to Classes Collection
      const classesCol = collection(db, 'classes');
      const unsubClasses = onSnapshot(classesCol, (snapshot) => {
        if (!snapshot.empty) {
          const cloudClasses: string[] = [];
          snapshot.forEach(docSnap => {
            const data = docSnap.data();
            if (data.name) cloudClasses.push(data.name);
          });
          const sorted = Array.from(new Set(cloudClasses)).sort();
          localStorage.setItem(STORAGE_KEYS.CLASSES, JSON.stringify(sorted));
          this.broadcastSync('CLASSES_UPDATED', sorted);
        } else {
          const localClasses = this.getClasses();
          this.seedClassesToCloud(localClasses);
        }
      }, (err) => {
        handleFirestoreError(err, OperationType.GET, 'classes');
      });

      // 4. Subscribe to Settings / Schedule
      const settingsDoc = doc(db, 'settings', 'school_schedule');
      const unsubSettings = onSnapshot(settingsDoc, (docSnap) => {
        if (docSnap.exists()) {
          const cloudSchedule = docSnap.data() as SchoolSchedule;
          localStorage.setItem(STORAGE_KEYS.SCHEDULE, JSON.stringify(cloudSchedule));
          this.broadcastSync('SCHEDULE_UPDATED');
        } else {
          const localSchedule = this.getSchedule();
          this.syncScheduleToCloud(localSchedule);
        }
      }, (err) => {
        handleFirestoreError(err, OperationType.GET, 'settings/school_schedule');
      });

      // 5. Subscribe to Attendance Records (Real-time Tap Log Sync Across Devices)
      const recordsCol = collection(db, 'attendance_records');
      const unsubRecords = onSnapshot(recordsCol, (snapshot) => {
        if (!snapshot.empty) {
          const cloudRecords: AttendanceRecord[] = [];
          snapshot.forEach(docSnap => {
            cloudRecords.push(docSnap.data() as AttendanceRecord);
          });
          cloudRecords.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
          localStorage.setItem(STORAGE_KEYS.ATTENDANCE, JSON.stringify(cloudRecords));
          this.broadcastSync('ATTENDANCE_UPDATED');
        } else {
          const localRecords = this.getAttendanceRecords();
          if (localRecords.length > 0) {
            this.seedAttendanceToCloud(localRecords);
          }
        }
      }, (err) => {
        handleFirestoreError(err, OperationType.GET, 'attendance_records');
      });

      unsubscribers = [unsubStudents, unsubTeachers, unsubClasses, unsubSettings, unsubRecords];
      this.isCloudConnected = true;
      if (onSyncChange) onSyncChange('connected');
    } catch (err) {
      console.warn('Firestore real-time sync initialization fallback:', err);
      this.isCloudConnected = false;
      if (onSyncChange) onSyncChange('offline');
    }
  }

  // Helper cloud seeders
  private static async seedStudentsToCloud(students: Student[]) {
    try {
      const batch = writeBatch(db);
      for (const s of students) {
        const ref = doc(db, 'students', s.id);
        batch.set(ref, sanitizeForFirestore(s));
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'students');
    }
  }

  private static async seedTeachersToCloud(teachers: Teacher[]) {
    try {
      const batch = writeBatch(db);
      for (const t of teachers) {
        const ref = doc(db, 'teachers', t.id);
        batch.set(ref, sanitizeForFirestore(t));
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'teachers');
    }
  }

  private static async seedClassesToCloud(classes: string[]) {
    try {
      const snap = await getDocs(collection(db, 'classes'));
      const batch = writeBatch(db);
      const cleanLower = new Set(classes.map(c => c.trim().toLowerCase()));

      snap.forEach(docSnap => {
        const data = docSnap.data();
        const docName = (data.name || '').trim().toLowerCase();
        const docId = docSnap.id.toLowerCase();
        if (!cleanLower.has(docName) && !cleanLower.has(docId)) {
          batch.delete(docSnap.ref);
        }
      });

      for (const c of classes) {
        const id = c.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
        const ref = doc(db, 'classes', id);
        batch.set(ref, sanitizeForFirestore({ id, name: c }));
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'classes');
    }
  }

  private static async seedAttendanceToCloud(records: AttendanceRecord[]) {
    try {
      const batch = writeBatch(db);
      const slice = records.slice(0, 400);
      for (const r of slice) {
        const ref = doc(db, 'attendance_records', r.id);
        batch.set(ref, sanitizeForFirestore(r));
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'attendance_records');
    }
  }

  private static async syncScheduleToCloud(schedule: SchoolSchedule) {
    try {
      await setDoc(doc(db, 'settings', 'school_schedule'), sanitizeForFirestore(schedule));
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/school_schedule');
    }
  }

  // --- STUDENTS MANAGEMENT ---
  static getStudents(): Student[] {
    if (typeof window === 'undefined') return initialStudents;
    const data = localStorage.getItem(STORAGE_KEYS.STUDENTS);
    if (!data) {
      this.saveStudents(initialStudents);
      return initialStudents;
    }
    try {
      const parsed: Student[] = JSON.parse(data);
      // Auto-upgrade legacy RFID-100X format or missing NISN if present
      let upgraded = false;
      const updated = parsed.map((s, idx) => {
        let changed = false;
        let rfidUid = s.rfidUid;
        let nisn = s.nisn;

        if (s.rfidUid && s.rfidUid.startsWith('RFID-')) {
          rfidUid = initialStudents[idx]?.rfidUid || `000${Math.floor(10000000 + Math.random() * 90000000)}`;
          changed = true;
        }

        if (!nisn) {
          nisn = initialStudents[idx]?.nisn || `00${Math.floor(10000000 + Math.random() * 90000000)}`;
          changed = true;
        }

        if (changed) {
          upgraded = true;
          return { ...s, rfidUid, nisn };
        }
        return s;
      });
      if (upgraded) {
        this.saveStudents(updated);
        return updated;
      }
      return parsed;
    } catch {
      return initialStudents;
    }
  }

  static async saveStudents(students: Student[]) {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(students));
    this.broadcastSync('STUDENTS_UPDATED');

    // Sync in background to Cloud Firestore
    try {
      const batch = writeBatch(db);
      for (const s of students) {
        batch.set(doc(db, 'students', s.id), sanitizeForFirestore(s));
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'students');
    }
  }

  static addStudent(student: Student) {
    const students = this.getStudents();
    const updated = [student, ...students];
    localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(updated));
    this.broadcastSync('STUDENTS_UPDATED');

    // Write to Firestore
    setDoc(doc(db, 'students', student.id), sanitizeForFirestore(student)).catch(err => {
      handleFirestoreError(err, OperationType.CREATE, `students/${student.id}`);
    });

    return updated;
  }

  static updateStudent(student: Student) {
    const students = this.getStudents();
    const updated = students.map(s => s.id === student.id ? student : s);
    localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(updated));
    this.broadcastSync('STUDENTS_UPDATED');

    // Write to Firestore
    setDoc(doc(db, 'students', student.id), sanitizeForFirestore(student)).catch(err => {
      handleFirestoreError(err, OperationType.UPDATE, `students/${student.id}`);
    });

    return updated;
  }

  static deleteStudent(studentId: string) {
    const students = this.getStudents();
    const updated = students.filter(s => s.id !== studentId);
    localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(updated));
    this.broadcastSync('STUDENTS_UPDATED');

    // Delete from Firestore
    deleteDoc(doc(db, 'students', studentId)).catch(err => {
      handleFirestoreError(err, OperationType.DELETE, `students/${studentId}`);
    });

    return updated;
  }

  // --- TEACHERS MANAGEMENT ---
  static getTeachers(): Teacher[] {
    if (typeof window === 'undefined') return initialTeachers;
    const data = localStorage.getItem(STORAGE_KEYS.TEACHERS);
    if (!data) {
      this.saveTeachers(initialTeachers);
      return initialTeachers;
    }
    try {
      const parsed: Teacher[] = JSON.parse(data);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : initialTeachers;
    } catch {
      return initialTeachers;
    }
  }

  static async saveTeachers(teachers: Teacher[]) {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.TEACHERS, JSON.stringify(teachers));
    this.broadcastSync('TEACHERS_UPDATED');

    // Sync to Cloud Firestore
    try {
      const batch = writeBatch(db);
      for (const t of teachers) {
        batch.set(doc(db, 'teachers', t.id), sanitizeForFirestore(t));
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'teachers');
    }
  }

  static addTeacher(teacher: Teacher) {
    const teachers = this.getTeachers();
    const updated = [teacher, ...teachers];
    localStorage.setItem(STORAGE_KEYS.TEACHERS, JSON.stringify(updated));
    this.broadcastSync('TEACHERS_UPDATED');

    setDoc(doc(db, 'teachers', teacher.id), sanitizeForFirestore(teacher)).catch(err => {
      handleFirestoreError(err, OperationType.CREATE, `teachers/${teacher.id}`);
    });

    return updated;
  }

  static updateTeacher(teacher: Teacher) {
    const teachers = this.getTeachers();
    const updated = teachers.map(t => t.id === teacher.id ? teacher : t);
    localStorage.setItem(STORAGE_KEYS.TEACHERS, JSON.stringify(updated));
    this.broadcastSync('TEACHERS_UPDATED');

    setDoc(doc(db, 'teachers', teacher.id), sanitizeForFirestore(teacher)).catch(err => {
      handleFirestoreError(err, OperationType.UPDATE, `teachers/${teacher.id}`);
    });

    return updated;
  }

  static deleteTeacher(teacherId: string) {
    const teachers = this.getTeachers();
    const updated = teachers.filter(t => t.id !== teacherId);
    localStorage.setItem(STORAGE_KEYS.TEACHERS, JSON.stringify(updated));
    this.broadcastSync('TEACHERS_UPDATED');

    deleteDoc(doc(db, 'teachers', teacherId)).catch(err => {
      handleFirestoreError(err, OperationType.DELETE, `teachers/${teacherId}`);
    });

    return updated;
  }

  // --- CLASSES MANAGEMENT ---
  static getClasses(): string[] {
    if (typeof window === 'undefined') {
      return ["X MIPA 1", "X MIPA 2", "XI IPS 1", "XI IPS 2", "XII MIPA 1", "XII MIPA 2"];
    }
    const data = localStorage.getItem(STORAGE_KEYS.CLASSES);
    if (!data) {
      const currentStudents = this.getStudents();
      const extracted = Array.from(new Set(currentStudents.map(s => s.class?.trim()).filter(Boolean)));
      const defaultList = extracted.length > 0 ? extracted : ["X MIPA 1", "X MIPA 2", "XI IPS 1", "XI IPS 2", "XII MIPA 1", "XII MIPA 2"];
      const sorted = defaultList.sort();
      this.saveClasses(sorted);
      return sorted;
    }
    try {
      const parsed: string[] = JSON.parse(data);
      return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
    } catch {
      return ["X MIPA 1", "X MIPA 2", "XI IPS 1", "XI IPS 2", "XII MIPA 1", "XII MIPA 2"];
    }
  }

  static saveClasses(classes: string[]) {
    if (typeof window === 'undefined') return;
    const cleanList = Array.from(new Set(classes.map(c => c.trim()).filter(Boolean))).sort();
    localStorage.setItem(STORAGE_KEYS.CLASSES, JSON.stringify(cleanList));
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
    if (current.some(c => c.toLowerCase() === clean.toLowerCase())) {
      return { success: false, message: `Kelas "${clean}" sudah ada dalam database!`, classes: current };
    }
    const updated = [...current, clean].sort();
    this.saveClasses(updated);

    // Write to Firestore
    const classId = clean.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
    setDoc(doc(db, 'classes', classId), { id: classId, name: clean }).catch(err => {
      handleFirestoreError(err, OperationType.CREATE, `classes/${classId}`);
    });

    return { success: true, message: `Kelas "${clean}" berhasil ditambahkan!`, classes: updated };
  }

  static addClasses(classNames: string[]): { success: boolean; addedCount: number; message: string; classes: string[] } {
    const current = this.getClasses();
    const currentLower = new Set(current.map(c => c.toLowerCase()));
    let addedCount = 0;
    const toAdd: string[] = [];

    for (const raw of classNames) {
      const clean = raw.trim();
      if (clean && !currentLower.has(clean.toLowerCase()) && !toAdd.some(t => t.toLowerCase() === clean.toLowerCase())) {
        toAdd.push(clean);
        addedCount++;
      }
    }

    if (toAdd.length === 0) {
      return { success: false, addedCount: 0, message: 'Tidak ada kelas baru yang valid atau kelas sudah ada!', classes: current };
    }

    const updated = [...current, ...toAdd].sort();
    this.saveClasses(updated);
    return { success: true, addedCount, message: `Berhasil menambahkan ${addedCount} kelas baru!`, classes: updated };
  }

  static updateClass(oldName: string, newName: string): { success: boolean; message: string; classes: string[] } {
    const cleanOld = oldName.trim();
    const cleanNew = newName.trim();
    if (!cleanNew) {
      return { success: false, message: 'Nama kelas baru tidak boleh kosong!', classes: this.getClasses() };
    }

    const current = this.getClasses();
    if (cleanOld.toLowerCase() !== cleanNew.toLowerCase() && current.some(c => c.toLowerCase() === cleanNew.toLowerCase())) {
      return { success: false, message: `Kelas dengan nama "${cleanNew}" sudah ada!`, classes: current };
    }

    const updatedClasses = current.map(c => c === cleanOld ? cleanNew : c).sort();
    this.saveClasses(updatedClasses);

    // Update in Firestore
    const oldId = cleanOld.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
    const newId = cleanNew.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
    deleteDoc(doc(db, 'classes', oldId)).catch(() => {});
    setDoc(doc(db, 'classes', newId), { id: newId, name: cleanNew }).catch(() => {});

    // Also update all students with old class name
    const students = this.getStudents();
    let studentsUpdated = false;
    const updatedStudents = students.map(s => {
      if (s.class === cleanOld) {
        studentsUpdated = true;
        return { ...s, class: cleanNew };
      }
      return s;
    });

    if (studentsUpdated) {
      this.saveStudents(updatedStudents);
    }

    // Also update attendance records with old class name
    const records = this.getAttendanceRecords();
    let recordsUpdated = false;
    const updatedRecords = records.map(r => {
      if (r.studentClass === cleanOld) {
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

  static deleteClass(className: string, options?: { deleteStudents?: boolean }): { success: boolean; message: string; classes: string[] } {
    const clean = className.trim();
    const current = this.getClasses();
    const updated = current.filter(c => c.toLowerCase() !== clean.toLowerCase());
    this.saveClasses(updated);

    const classId = clean.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
    deleteDoc(doc(db, 'classes', classId)).catch(() => {});

    const students = this.getStudents();
    let studentsUpdated = false;
    let modifiedStudents: Student[] = [];

    if (options?.deleteStudents) {
      modifiedStudents = students.filter(s => (s.class || '').trim().toLowerCase() !== clean.toLowerCase());
      studentsUpdated = modifiedStudents.length !== students.length;
    } else {
      modifiedStudents = students.map(s => {
        if ((s.class || '').trim().toLowerCase() === clean.toLowerCase()) {
          studentsUpdated = true;
          return { ...s, class: '' };
        }
        return s;
      });
    }

    if (studentsUpdated) {
      this.saveStudents(modifiedStudents);
    }

    return { success: true, message: `Kelas "${clean}" berhasil dihapus secara permanen!`, classes: updated };
  }

  static bulkDeleteClasses(classNames: string[], options?: { deleteStudents?: boolean }): { success: boolean; deletedCount: number; message: string; classes: string[] } {
    const targets = new Set(classNames.map(c => c.trim().toLowerCase()));
    const current = this.getClasses();
    const updated = current.filter(c => !targets.has(c.trim().toLowerCase()));
    const deletedCount = current.length - updated.length;

    this.saveClasses(updated);

    for (const raw of classNames) {
      const classId = raw.trim().replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
      deleteDoc(doc(db, 'classes', classId)).catch(() => {});
    }

    const students = this.getStudents();
    let studentsUpdated = false;
    let modifiedStudents: Student[] = [];

    if (options?.deleteStudents) {
      modifiedStudents = students.filter(s => !targets.has((s.class || '').trim().toLowerCase()));
      studentsUpdated = modifiedStudents.length !== students.length;
    } else {
      modifiedStudents = students.map(s => {
        if (targets.has((s.class || '').trim().toLowerCase())) {
          studentsUpdated = true;
          return { ...s, class: '' };
        }
        return s;
      });
    }

    if (studentsUpdated) {
      this.saveStudents(modifiedStudents);
    }

    return {
      success: true,
      deletedCount,
      message: `Berhasil menghapus ${deletedCount} kelas terpilih!`,
      classes: updated
    };
  }

  // --- SCHEDULE & SETTINGS ---
  static getSchedule(): SchoolSchedule {
    if (typeof window === 'undefined') return initialSchedule;
    const data = localStorage.getItem(STORAGE_KEYS.SCHEDULE);
    if (!data) {
      this.saveSchedule(initialSchedule);
      return initialSchedule;
    }
    try {
      const parsed = JSON.parse(data);
      if (parsed.schoolName === "SMK / SMA UTAMA MANDIRI" || !parsed.schoolName) {
        parsed.schoolName = "SMK EKONOMIKA DEPOK";
        parsed.schoolAddress = "Jl. Raya Sawangan No. 45, Pancoran Mas, Kota Depok, Jawa Barat";
        this.saveSchedule(parsed);
      }
      return parsed;
    } catch {
      return initialSchedule;
    }
  }

  static saveSchedule(schedule: SchoolSchedule) {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.SCHEDULE, JSON.stringify(schedule));
    this.broadcastSync('SCHEDULE_UPDATED');
    this.syncScheduleToCloud(schedule);
  }

  // --- ATTENDANCE RECORDS ---
  static getAttendanceRecords(): AttendanceRecord[] {
    if (typeof window === 'undefined') return [];
    const data = localStorage.getItem(STORAGE_KEYS.ATTENDANCE);
    if (!data) {
      const initialLogs = getInitialAttendanceLogs(this.getStudents());
      this.saveAttendanceRecords(initialLogs);
      return initialLogs;
    }
    try {
      return JSON.parse(data);
    } catch {
      return [];
    }
  }

  static saveAttendanceRecords(records: AttendanceRecord[]) {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.ATTENDANCE, JSON.stringify(records));
    this.broadcastSync('ATTENDANCE_UPDATED');
  }

  static clearAllAttendanceData() {
    this.saveAttendanceRecords([]);
    // Clear in cloud
    getDocs(collection(db, 'attendance_records')).then(snapshot => {
      const batch = writeBatch(db);
      snapshot.forEach(docSnap => batch.delete(docSnap.ref));
      batch.commit();
    }).catch(err => {
      handleFirestoreError(err, OperationType.DELETE, 'attendance_records');
    });
  }

  static deleteAttendanceRecordByIds(recordIds: string[]): { success: boolean; deletedCount: number; message: string } {
    if (!recordIds || recordIds.length === 0) return { success: false, deletedCount: 0, message: 'Tidak ada data log yang dipilih' };
    const idSet = new Set(recordIds);
    const allRecords = this.getAttendanceRecords();
    const remaining = allRecords.filter(r => !idSet.has(r.id));
    const deletedCount = allRecords.length - remaining.length;

    this.saveAttendanceRecords(remaining);
    this.broadcastSync('ATTENDANCE_UPDATED');

    // Remove from Firestore
    try {
      const batch = writeBatch(db);
      for (const id of recordIds) {
        batch.delete(doc(db, 'attendance_records', id));
      }
      batch.commit().catch(err => {
        handleFirestoreError(err, OperationType.DELETE, 'attendance_records');
      });
    } catch (err) {
      console.warn('Error deleting records from cloud:', err);
    }

    return {
      success: true,
      deletedCount,
      message: `Berhasil menghapus ${deletedCount} riwayat log absensi.`
    };
  }

  static cleanOrphanAttendanceRecords(): { success: boolean; deletedCount: number; message: string } {
    const students = this.getStudents();
    const teachers = this.getTeachers();
    const validStudentUids = new Set(students.map(s => s.rfidUid.trim().toUpperCase()));
    const validStudentIds = new Set(students.map(s => s.id));
    const validTeacherUids = new Set(teachers.map(t => t.rfidUid.trim().toUpperCase()));
    const validTeacherIds = new Set(teachers.map(t => t.id));

    const allRecords = this.getAttendanceRecords();
    const orphanIds: string[] = [];

    const validRecords = allRecords.filter(r => {
      const uid = (r.rfidUid || '').trim().toUpperCase();
      const hasValidStudent = (r.studentId && validStudentIds.has(r.studentId)) || (uid && validStudentUids.has(uid)) || (r.studentName && r.studentName.trim().length > 0);
      const hasValidTeacher = (r.teacherId && validTeacherIds.has(r.teacherId)) || (uid && validTeacherUids.has(uid)) || (r.teacherName && r.teacherName.trim().length > 0);
      
      const isOrphan = !hasValidStudent && !hasValidTeacher;
      if (isOrphan) {
        orphanIds.push(r.id);
        return false;
      }
      return true;
    });

    const deletedCount = orphanIds.length;
    if (deletedCount > 0) {
      this.saveAttendanceRecords(validRecords);
      this.broadcastSync('ATTENDANCE_UPDATED');
      // Delete in Firestore
      try {
        const batch = writeBatch(db);
        for (const id of orphanIds.slice(0, 400)) {
          batch.delete(doc(db, 'attendance_records', id));
        }
        batch.commit().catch(() => {});
      } catch (err) {
        console.warn('Error deleting orphan records from cloud:', err);
      }
    }

    return {
      success: true,
      deletedCount,
      message: deletedCount > 0 
        ? `Berhasil membersihkan ${deletedCount} log absensi tidak bertuan / data kosong!`
        : 'Semua data absensi sudah bersih dan valid!'
    };
  }

  static autoHealAttendanceRecords(): { healedCount: number } {
    const students = this.getStudents();
    const teachers = this.getTeachers();
    const records = this.getAttendanceRecords();

    let healedCount = 0;
    const updated = records.map(r => {
      let changed = false;
      const cleanUid = (r.rfidUid || '').trim().toUpperCase();

      // Check student match if studentName is missing
      if (!r.studentName || r.studentName.trim() === '' || r.studentName === '-') {
        const match = students.find(s => (s.id && s.id === r.studentId) || (cleanUid && s.rfidUid.trim().toUpperCase() === cleanUid));
        if (match) {
          r.studentId = match.id;
          r.studentName = match.name;
          r.nisn = match.nisn || r.nisn;
          r.studentClass = match.class || r.studentClass;
          r.userType = 'STUDENT';
          changed = true;
        }
      }

      // Check teacher match if teacherName is missing
      const isTeacherOrUnknown = r.userType === 'TEACHER' || (!r.studentName && r.userType !== 'STUDENT');
      if (isTeacherOrUnknown) {
        if (!r.teacherName || r.teacherName.trim() === '' || r.teacherName === '-') {
          const match = teachers.find(t => (t.id && t.id === r.teacherId) || (cleanUid && t.rfidUid.trim().toUpperCase() === cleanUid));
          if (match) {
            r.teacherId = match.id;
            r.teacherName = match.name;
            r.nip = match.nip || r.nip;
            r.teacherPosition = match.position || r.teacherPosition;
            r.userType = 'TEACHER';
            changed = true;
          }
        }
      }

      if (changed) healedCount++;
      return r;
    });

    if (healedCount > 0) {
      this.saveAttendanceRecords(updated);
      // Update in cloud
      try {
        const batch = writeBatch(db);
        for (const r of updated.slice(0, 400)) {
          batch.set(doc(db, 'attendance_records', r.id), sanitizeForFirestore(r));
        }
        batch.commit().catch(() => {});
      } catch (err) {
        console.warn('Error saving healed records to cloud:', err);
      }
    }

    return { healedCount };
  }

  static resetTodayAttendance(targetDateStr?: string): { success: boolean; message: string; deletedCount: number } {
    const dateToReset = targetDateStr || new Date().toISOString().split('T')[0];
    const allRecords = this.getAttendanceRecords();
    const recordsToKeep = allRecords.filter(r => r.dateFormatted !== dateToReset);
    const deletedCount = allRecords.length - recordsToKeep.length;

    this.saveAttendanceRecords(recordsToKeep);
    this.broadcastSync('ATTENDANCE_UPDATED');

    // Also remove today's records from Firestore
    try {
      getDocs(collection(db, 'attendance_records')).then(snapshot => {
        const batch = writeBatch(db);
        let count = 0;
        snapshot.forEach(docSnap => {
          const data = docSnap.data() as AttendanceRecord;
          if (data.dateFormatted === dateToReset) {
            batch.delete(docSnap.ref);
            count++;
          }
        });
        if (count > 0) {
          batch.commit();
        }
      }).catch(err => {
        handleFirestoreError(err, OperationType.DELETE, 'attendance_records');
      });
    } catch (err) {
      console.warn('Error resetting cloud attendance for today:', err);
    }

    return {
      success: true,
      deletedCount,
      message: `Berhasil mereset seluruh data absensi hari ini (${dateToReset}). Total ${deletedCount} log tap absensi dibersihkan.`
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
    const channelHandler = (e: MessageEvent) => {
      if (e.data && e.data.type) {
        callback(e.data);
      }
    };

    const windowHandler = (e: Event) => {
      const customEvt = e as CustomEvent;
      if (customEvt.detail && customEvt.detail.type) {
        callback(customEvt.detail);
      }
    };

    const storageHandler = (e: StorageEvent) => {
      if (e.key && e.key.startsWith('rfid_app_')) {
        callback({ type: 'STORAGE_UPDATED', payload: e.key });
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

  // --- CORE ATTENDANCE TAP PROCESSING ENGINE ---
  static processRfidTap(rfidUidClean: string, gateLocation: GateLocation): AttendanceAttemptResult {
    const cleanUid = rfidUidClean.trim().toUpperCase();
    const teachers = this.getTeachers();
    const students = this.getStudents();
    const schedule = this.getSchedule();
    const records = this.getAttendanceRecords();

    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    const timeFormatted = now.toTimeString().split(' ')[0]; // "HH:mm:ss"
    const scanTime = `${timeFormatted} WIB`;
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const gateName = gateLocation === 'pintu_depan' ? 'Pintu Depan' : 'Pintu Belakang';

    // 1. Check if UID belongs to a TEACHER
    const teacher = teachers.find(t => t.rfidUid.trim().toUpperCase() === cleanUid);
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
            message: `DITOLAK: Mohon tunggu ${schedule.cooldownSeconds - diffSeconds} detik untuk tap ulang kartu.`,
            reason: 'COOLDOWN_ACTIVE'
          };
        }
      }

      // Determine Attendance Type (MASUK vs PULANG)
      const [exitStartH, exitStartM] = schedule.exitStartTime.split(':').map(Number);
      const exitStartMins = exitStartH * 60 + exitStartM;
      let type: 'MASUK' | 'PULANG' = currentMinutes >= exitStartMins ? 'PULANG' : 'MASUK';

      // Duplicate Check for Teacher
      const todayRecords = records.filter(r => r.teacherId === teacher.id && r.dateFormatted === todayStr);
      const todayEntry = todayRecords.find(r => r.type === 'MASUK');
      const todayExit = todayRecords.find(r => r.type === 'PULANG');

      if (type === 'MASUK') {
        if (todayEntry) {
          return {
            success: false,
            userType: 'TEACHER',
            teacher,
            rfidUid: cleanUid,
            scanTime,
            message: `DOUBLE ABSENSI DITOLAK: ${teacher.name} sudah absen MASUK hari ini pada pkl ${todayEntry.timeFormatted} (${todayEntry.gateName}).`,
            reason: 'ALREADY_CHECKED_IN'
          };
        }
      } else {
        if (todayExit) {
          return {
            success: false,
            userType: 'TEACHER',
            teacher,
            rfidUid: cleanUid,
            scanTime,
            message: `DOUBLE ABSENSI DITOLAK: ${teacher.name} sudah absen PULANG hari ini pada pkl ${todayExit.timeFormatted} (${todayExit.gateName}).`,
            reason: 'ALREADY_CHECKED_OUT'
          };
        }
      }

      // Calculate Status & Late Minutes
      const [deadlineH, deadlineM] = schedule.entryDeadlineTime.split(':').map(Number);
      const deadlineMins = deadlineH * 60 + deadlineM;
      let status: 'TEPAT_WAKTU' | 'TERLAMBAT' | 'PULANG' = 'TEPAT_WAKTU';
      let lateMinutes = 0;

      if (type === 'MASUK') {
        if (currentMinutes > deadlineMins) {
          status = 'TERLAMBAT';
          lateMinutes = currentMinutes - deadlineMins;
        } else {
          status = 'TEPAT_WAKTU';
        }
      } else {
        status = 'PULANG';
      }

      // Create New Attendance Record for Teacher
      const newRecord: AttendanceRecord = {
        id: `att-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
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
        lateMinutes: lateMinutes > 0 ? lateMinutes : undefined,
        notes: status === 'TERLAMBAT' ? `Terlambat ${lateMinutes} Menit (Batas ${schedule.entryDeadlineTime})` : undefined
      };

      const updatedRecords = [newRecord, ...records];
      this.saveAttendanceRecords(updatedRecords);

      setDoc(doc(db, 'attendance_records', newRecord.id), sanitizeForFirestore(newRecord)).catch(err => {
        handleFirestoreError(err, OperationType.CREATE, `attendance_records/${newRecord.id}`);
      });

      const todayTeacherEntries = records.filter(r => r.dateFormatted === todayStr && r.type === 'MASUK' && (r.userType === 'TEACHER' || !!r.teacherId));
      const arrivalRank = type === 'MASUK' ? todayTeacherEntries.length + 1 : undefined;
      const arrivalRankText = arrivalRank ? `Guru Ke-${arrivalRank}` : undefined;

      const message = type === 'MASUK'
        ? (status === 'TERLAMBAT' 
            ? `ABSEN GURU TERLAMBAT: ${teacher.name} (${teacher.position}) - Terlambat ${lateMinutes} Menit` 
            : `ABSEN GURU DITERIMA: ${teacher.name} (${teacher.position}) - Tepat Waktu`)
        : `ABSEN PULANG GURU DITERIMA: ${teacher.name} (${teacher.position})`;

      return {
        success: true,
        userType: 'TEACHER',
        teacher,
        message,
        status,
        record: newRecord,
        lateMinutes,
        rfidUid: cleanUid,
        scanTime,
        arrivalRank,
        arrivalRankText
      };
    }

    // 2. Check if UID belongs to a STUDENT
    const student = students.find(s => s.rfidUid.trim().toUpperCase() === cleanUid);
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

    // Determine Attendance Type (MASUK vs PULANG)
    const [entryStartH, entryStartM] = schedule.entryStartTime.split(':').map(Number);
    const [deadlineH, deadlineM] = schedule.entryDeadlineTime.split(':').map(Number);
    const [exitStartH, exitStartM] = schedule.exitStartTime.split(':').map(Number);

    const deadlineMins = deadlineH * 60 + deadlineM;
    const exitStartMins = exitStartH * 60 + exitStartM;

    let type: 'MASUK' | 'PULANG' = 'MASUK';
    if (currentMinutes >= exitStartMins) {
      type = 'PULANG';
    }

    // Duplicate Check for Student
    const todayRecords = records.filter(r => r.studentId === student.id && r.dateFormatted === todayStr);
    const todayEntry = todayRecords.find(r => r.type === 'MASUK');
    const todayExit = todayRecords.find(r => r.type === 'PULANG');

    if (type === 'MASUK') {
      if (todayEntry) {
        return {
          success: false,
          userType: 'STUDENT',
          student,
          rfidUid: cleanUid,
          scanTime,
          message: `DOUBLE ABSENSI DITOLAK: ${student.name} sudah absen MASUK hari ini pada pkl ${todayEntry.timeFormatted} (${todayEntry.gateName}).`,
          reason: 'ALREADY_CHECKED_IN'
        };
      }
    } else {
      if (todayExit) {
        return {
          success: false,
          userType: 'STUDENT',
          student,
          rfidUid: cleanUid,
          scanTime,
          message: `DOUBLE ABSENSI DITOLAK: ${student.name} sudah absen PULANG hari ini pada pkl ${todayExit.timeFormatted} (${todayExit.gateName}).`,
          reason: 'ALREADY_CHECKED_OUT'
        };
      }
    }

    // Calculate Status & Late Minutes
    let status: 'TEPAT_WAKTU' | 'TERLAMBAT' | 'PULANG' = 'TEPAT_WAKTU';
    let lateMinutes = 0;

    if (type === 'MASUK') {
      if (currentMinutes > deadlineMins) {
        status = 'TERLAMBAT';
        lateMinutes = currentMinutes - deadlineMins;
      } else {
        status = 'TEPAT_WAKTU';
      }
    } else {
      status = 'PULANG';
    }

    // Create New Attendance Record for Student
    const newRecord: AttendanceRecord = {
      id: `att-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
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
      lateMinutes: lateMinutes > 0 ? lateMinutes : undefined,
      notes: status === 'TERLAMBAT' ? `Terlambat ${lateMinutes} Menit (Batas ${schedule.entryDeadlineTime})` : undefined
    };

    const updatedRecords = [newRecord, ...records];
    this.saveAttendanceRecords(updatedRecords);

    setDoc(doc(db, 'attendance_records', newRecord.id), sanitizeForFirestore(newRecord)).catch(err => {
      handleFirestoreError(err, OperationType.CREATE, `attendance_records/${newRecord.id}`);
    });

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
      rfidUid: cleanUid,
      scanTime,
      arrivalRank,
      arrivalRankText
    };
  }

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
    const todayStr = now.toISOString().split('T')[0];
    const timeFormatted = now.toTimeString().split(' ')[0];
    const records = this.getAttendanceRecords();

    const gateName = gateLocation === 'pintu_depan' ? 'Pintu Depan' : 'Pintu Belakang';

    const newRecord: AttendanceRecord = {
      id: `att-manual-${Date.now()}`,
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

    const updated = [newRecord, ...records];
    this.saveAttendanceRecords(updated);

    // Save to Firestore
    setDoc(doc(db, 'attendance_records', newRecord.id), sanitizeForFirestore(newRecord)).catch(err => {
      handleFirestoreError(err, OperationType.CREATE, `attendance_records/${newRecord.id}`);
    });

    return {
      success: true,
      userType: 'STUDENT',
      message: `Manual Absensi Berhasil untuk ${student.name}`,
      record: newRecord,
      student
    };
  }

  // --- BACKUP & RESTORE DATABASE ---
  static generateBackupData(): DatabaseBackup {
    const students = this.getStudents();
    const teachers = this.getTeachers();
    const classes = this.getClasses();
    const schedule = this.getSchedule();
    const attendanceRecords = this.getAttendanceRecords();

    return {
      appVersion: '2.0-cloud',
      exportDate: new Date().toISOString(),
      schoolName: schedule.schoolName || 'SMK EKONOMIKA DEPOK',
      counts: {
        students: students.length,
        teachers: teachers.length,
        classes: classes.length,
        attendanceRecords: attendanceRecords.length
      },
      data: {
        students,
        teachers,
        classes,
        schedule,
        attendanceRecords
      }
    };
  }

  static downloadBackupFile() {
    const backup = this.generateBackupData();
    const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(backup, null, 2))}`;
    const downloadAnchor = document.createElement('a');
    const today = new Date().toISOString().split('T')[0];
    downloadAnchor.setAttribute('href', jsonString);
    downloadAnchor.setAttribute('download', `BACKUP_ABSENSI_SMK_EKONOMIKA_${today}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  }

  static async restoreBackupData(backupJson: DatabaseBackup): Promise<{ success: boolean; message: string; counts?: { students: number; teachers?: number; classes: number; attendance: number } }> {
    try {
      if (!backupJson || !backupJson.data) {
        return { success: false, message: 'Format file cadangan tidak valid (Struktur data kosong)!' };
      }

      const { students, teachers, classes, schedule, attendanceRecords } = backupJson.data;

      if (!Array.isArray(students) || !Array.isArray(classes)) {
        return { success: false, message: 'File cadangan rusak: Siswa atau Kelas tidak berupa daftar yang valid.' };
      }

      // 1. Update local storage
      if (students) localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(students));
      if (teachers && Array.isArray(teachers)) localStorage.setItem(STORAGE_KEYS.TEACHERS, JSON.stringify(teachers));
      if (classes) localStorage.setItem(STORAGE_KEYS.CLASSES, JSON.stringify(classes));
      if (schedule) localStorage.setItem(STORAGE_KEYS.SCHEDULE, JSON.stringify(schedule));
      if (attendanceRecords) localStorage.setItem(STORAGE_KEYS.ATTENDANCE, JSON.stringify(attendanceRecords));

      // 2. Batch write to Firestore Cloud
      const batch = writeBatch(db);

      // Restore students
      for (const s of students) {
        batch.set(doc(db, 'students', s.id), sanitizeForFirestore(s));
      }

      // Restore teachers
      if (teachers && Array.isArray(teachers)) {
        for (const t of teachers) {
          batch.set(doc(db, 'teachers', t.id), sanitizeForFirestore(t));
        }
      }

      // Restore classes
      for (const c of classes) {
        const id = c.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
        batch.set(doc(db, 'classes', id), sanitizeForFirestore({ id, name: c }));
      }

      // Restore schedule
      if (schedule) {
        batch.set(doc(db, 'settings', 'school_schedule'), sanitizeForFirestore(schedule));
      }

      // Restore records (up to 400 records per batch)
      if (attendanceRecords && Array.isArray(attendanceRecords)) {
        for (const r of attendanceRecords.slice(0, 400)) {
          batch.set(doc(db, 'attendance_records', r.id), sanitizeForFirestore(r));
        }
      }

      await batch.commit();

      // 3. Broadcast sync
      this.broadcastSync('BACKUP_RESTORED');

      return {
        success: true,
        message: `Database berhasil dipulihkan! (${students.length} Siswa, ${(teachers || []).length} Guru, ${classes.length} Kelas, ${(attendanceRecords || []).length} Riwayat Presensi)`,
        counts: {
          students: students.length,
          teachers: (teachers || []).length,
          classes: classes.length,
          attendance: (attendanceRecords || []).length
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
    const todayStr = new Date().toISOString().split('T')[0];

    // Filter student records only
    const todayRecords = records.filter(r => r.dateFormatted === todayStr && (r.userType === 'STUDENT' || (!r.userType && !r.teacherId)));

    const checkIns = todayRecords.filter(r => r.type === 'MASUK');
    const checkOuts = todayRecords.filter(r => r.type === 'PULANG');

    const totalOnTime = checkIns.filter(r => r.status === 'TEPAT_WAKTU').length;
    const totalLate = checkIns.filter(r => r.status === 'TERLAMBAT').length;
    const totalPresentToday = checkIns.length;

    const frontGateCount = todayRecords.filter(r => r.gateLocation === 'pintu_depan').length;
    const backGateCount = todayRecords.filter(r => r.gateLocation === 'pintu_belakang').length;

    const totalStudents = students.length;
    const totalAlpha = Math.max(0, totalStudents - totalPresentToday);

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
    const todayStr = new Date().toISOString().split('T')[0];

    // Filter teacher records only
    const todayRecords = records.filter(r => r.dateFormatted === todayStr && (r.userType === 'TEACHER' || !!r.teacherId));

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
    const todayStr = new Date().toISOString().split('T')[0];
    
    let todayCheckIns = records.filter(r => r.dateFormatted === todayStr && r.type === 'MASUK');
    if (filterType === 'STUDENT') {
      todayCheckIns = todayCheckIns.filter(r => r.userType === 'STUDENT' || (!r.userType && !r.teacherId));
    } else if (filterType === 'TEACHER') {
      todayCheckIns = todayCheckIns.filter(r => r.userType === 'TEACHER' || !!r.teacherId);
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
}
