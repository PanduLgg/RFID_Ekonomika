import { Student, Teacher } from '../types';

/**
 * Normalisasi kode unik (NIS, NISN, NIP, RFID UID):
 * String di-trim dan diubah ke huruf kapital agar perbandingan konsisten.
 */
export const normalizeCode = (val: unknown): string => {
  return String(val ?? '').trim().toUpperCase();
};

/**
 * Normalisasi nama lengkap:
 * String di-trim, spasi ganda disatukan menjadi 1 spasi, dan diubah ke huruf kecil.
 */
export const normalizeName = (val: unknown): string => {
  return String(val ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
};

export interface DuplicateValidationResult {
  blocked: boolean;
  warning: boolean;
  fieldErrors: {
    nis?: string;
    nisn?: string;
    nip?: string;
    rfidUid?: string;
    name?: string;
  };
  blockingMessage?: string;
  warningMessage?: string;
}

export interface StudentDuplicateInput {
  id?: string;
  name?: string;
  nis?: string;
  nisn?: string;
  rfidUid?: string;
  class?: string;
}

export interface TeacherDuplicateInput {
  id?: string;
  name?: string;
  nip?: string;
  rfidUid?: string;
  position?: string;
}

/**
 * Validasi duplikasi Data Siswa secara mandiri (terpisah per-kolom).
 * - Blokir Keras (blocked: true) jika NIS, NISN, atau RFID UID bentrok.
 * - Peringatan Lunak (warning: true) jika Nama sama tetapi kode unik berbeda.
 */
export const checkStudentDuplicate = (
  input: StudentDuplicateInput,
  existingStudents: Student[] = [],
  existingTeachers: Teacher[] = [],
  excludeId?: string
): DuplicateValidationResult => {
  const result: DuplicateValidationResult = {
    blocked: false,
    warning: false,
    fieldErrors: {}
  };

  const cleanNis = normalizeCode(input.nis);
  const cleanNisn = normalizeCode(input.nisn);
  const cleanRfid = normalizeCode(input.rfidUid);
  const cleanName = normalizeName(input.name);

  const errors: string[] = [];

  // 1. Cek NIS (jika terisi)
  if (cleanNis) {
    const conflictStudent = existingStudents.find(
      s => s.id !== excludeId && normalizeCode(s.nis) === cleanNis
    );
    if (conflictStudent) {
      const msg = `NIS ${cleanNis} sudah terdaftar atas nama ${conflictStudent.name} (${conflictStudent.class})`;
      result.blocked = true;
      result.fieldErrors.nis = msg;
      errors.push(msg);
    }
  }

  // 2. Cek NISN (jika terisi)
  if (cleanNisn) {
    const conflictStudent = existingStudents.find(
      s => s.id !== excludeId && normalizeCode(s.nisn) === cleanNisn
    );
    if (conflictStudent) {
      const msg = `NISN ${cleanNisn} sudah terdaftar atas nama ${conflictStudent.name} (${conflictStudent.class})`;
      result.blocked = true;
      result.fieldErrors.nisn = msg;
      errors.push(msg);
    }
  }

  // 3. Cek UID RFID (jika terisi) - Cross Check ke Siswa dan Guru
  if (cleanRfid) {
    // a. Cek ke siswa lain
    const conflictStudent = existingStudents.find(
      s => s.id !== excludeId && normalizeCode(s.rfidUid) === cleanRfid
    );
    if (conflictStudent) {
      const msg = `UID RFID [${cleanRfid}] sudah terdaftar atas nama Siswa: ${conflictStudent.name} (${conflictStudent.class})`;
      result.blocked = true;
      result.fieldErrors.rfidUid = msg;
      errors.push(msg);
    } else {
      // b. Cek ke guru
      const conflictTeacher = existingTeachers.find(
        t => normalizeCode(t.rfidUid) === cleanRfid
      );
      if (conflictTeacher) {
        const msg = `UID RFID [${cleanRfid}] sudah terdaftar atas nama Guru/Pegawai: ${conflictTeacher.name} (${conflictTeacher.position || 'Guru'})`;
        result.blocked = true;
        result.fieldErrors.rfidUid = msg;
        errors.push(msg);
      }
    }
  }

  if (result.blocked) {
    result.blockingMessage = errors.join('; ');
  }

  // 4. Cek Nama Lengkap (Peringatan Lunak jika NIS & NISN tidak bentrok)
  if (cleanName) {
    const sameNameStudent = existingStudents.find(
      s => s.id !== excludeId && normalizeName(s.name) === cleanName
    );
    if (sameNameStudent) {
      const isDifferentNis = !cleanNis || normalizeCode(sameNameStudent.nis) !== cleanNis;
      const isDifferentNisn = !cleanNisn || normalizeCode(sameNameStudent.nisn) !== cleanNisn;
      
      if (isDifferentNis && isDifferentNisn) {
        const warnMsg = `Nama '${sameNameStudent.name}' sudah ada di kelas ${sameNameStudent.class}. Pastikan ini bukan siswa yang sama.`;
        result.warning = true;
        result.warningMessage = warnMsg;
        result.fieldErrors.name = warnMsg;
      }
    }
  }

  return result;
};

/**
 * Validasi duplikasi Data Guru secara mandiri.
 * - Blokir Keras (blocked: true) jika NIP atau RFID UID bentrok.
 * - Peringatan Lunak (warning: true) jika Nama sama tetapi NIP berbeda.
 */
export const checkTeacherDuplicate = (
  input: TeacherDuplicateInput,
  existingTeachers: Teacher[] = [],
  existingStudents: Student[] = [],
  excludeId?: string
): DuplicateValidationResult => {
  const result: DuplicateValidationResult = {
    blocked: false,
    warning: false,
    fieldErrors: {}
  };

  const cleanNip = normalizeCode(input.nip);
  const cleanRfid = normalizeCode(input.rfidUid);
  const cleanName = normalizeName(input.name);

  const errors: string[] = [];

  // 1. Cek NIP/NUPTK (jika terisi)
  if (cleanNip) {
    const conflictTeacher = existingTeachers.find(
      t => t.id !== excludeId && normalizeCode(t.nip) === cleanNip
    );
    if (conflictTeacher) {
      const msg = `NIP/NUPTK ${cleanNip} sudah terdaftar atas nama ${conflictTeacher.name} (${conflictTeacher.position || 'Guru'})`;
      result.blocked = true;
      result.fieldErrors.nip = msg;
      errors.push(msg);
    }
  }

  // 2. Cek UID RFID (jika terisi) - Cross Check ke Guru dan Siswa
  if (cleanRfid) {
    // a. Cek ke guru lain
    const conflictTeacher = existingTeachers.find(
      t => t.id !== excludeId && normalizeCode(t.rfidUid) === cleanRfid
    );
    if (conflictTeacher) {
      const msg = `UID RFID [${cleanRfid}] sudah terdaftar atas nama Guru/Pegawai: ${conflictTeacher.name} (${conflictTeacher.position || 'Guru'})`;
      result.blocked = true;
      result.fieldErrors.rfidUid = msg;
      errors.push(msg);
    } else {
      // b. Cek ke siswa
      const conflictStudent = existingStudents.find(
        s => normalizeCode(s.rfidUid) === cleanRfid
      );
      if (conflictStudent) {
        const msg = `UID RFID [${cleanRfid}] sudah terdaftar atas nama Siswa: ${conflictStudent.name} (${conflictStudent.class})`;
        result.blocked = true;
        result.fieldErrors.rfidUid = msg;
        errors.push(msg);
      }
    }
  }

  if (result.blocked) {
    result.blockingMessage = errors.join('; ');
  }

  // 3. Cek Nama Lengkap (Peringatan Lunak jika NIP tidak bentrok)
  if (cleanName) {
    const sameNameTeacher = existingTeachers.find(
      t => t.id !== excludeId && normalizeName(t.name) === cleanName
    );
    if (sameNameTeacher) {
      const isDifferentNip = !cleanNip || normalizeCode(sameNameTeacher.nip) !== cleanNip;
      if (isDifferentNip) {
        const warnMsg = `Nama Guru '${sameNameTeacher.name}' (${sameNameTeacher.position || 'Guru'}) sudah terdaftar. Pastikan ini bukan orang yang sama.`;
        result.warning = true;
        result.warningMessage = warnMsg;
        result.fieldErrors.name = warnMsg;
      }
    }
  }

  return result;
};
