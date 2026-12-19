import * as XLSX from 'xlsx';
export { 
  downloadStudentExcelTemplate, 
  downloadStudentCsvTemplate, 
  downloadTeacherExcelTemplate, 
  downloadTeacherCsvTemplate 
} from './exportUtils';

/**
 * Parses raw ArrayBuffer of an Excel file (.xlsx, .xls) into a 2D matrix of values.
 */
export const parseExcelBuffer = (buffer: ArrayBuffer): (string | number)[][] => {
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[firstSheetName];
  return XLSX.utils.sheet_to_json<(string | number)[]>(worksheet, { header: 1 });
};

/**
 * Parses raw text content (supporting tab \t, semicolon ;, or comma ,) into a 2D matrix.
 */
export const parseDelimitedText = (text: string): string[][] => {
  if (!text.trim()) return [];
  const lines = text.trim().split(/\r?\n/);
  const matrix: string[][] = [];

  lines.forEach(line => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;

    let cols: string[] = [];
    if (trimmed.includes('\t')) {
      cols = trimmed.split('\t').map(c => c.trim().replace(/^"|"$/g, ''));
    } else if (trimmed.includes(';')) {
      cols = trimmed.split(';').map(c => c.trim().replace(/^"|"$/g, ''));
    } else {
      cols = trimmed.split(',').map(c => c.trim().replace(/^"|"$/g, ''));
    }

    matrix.push(cols);
  });

  return matrix;
};

/**
 * Detects whether the first row of a matrix represents table column headers.
 */
export const isHeaderRow = (row: (string | number)[], keywords: string[]): boolean => {
  if (!row || row.length === 0) return false;
  return row.some(cell => {
    const lower = (cell ?? '').toString().toLowerCase();
    return keywords.some(kw => lower.includes(kw));
  });
};

export interface StudentColumnMapping {
  no: number;
  name: number;
  nis: number;
  nisn: number;
  birthDate: number;
  class: number;
  rfid: number;
  gender: number;
  phone: number;
}

/**
 * Maps header columns to student properties based on common header names and aliases.
 */
export const detectStudentColumnMapping = (headerRow: (string | number)[]): StudentColumnMapping => {
  const mapping: StudentColumnMapping = {
    no: -1,
    name: -1,
    nis: -1,
    nisn: -1,
    birthDate: -1,
    class: -1,
    rfid: -1,
    gender: -1,
    phone: -1
  };

  headerRow.forEach((col, idx) => {
    const c = (col ?? '').toString().toLowerCase().trim().replace(/[^a-z0-9]/g, '');
    if (c === 'no' || c === 'nomor' || c === 'num') {
      mapping.no = idx;
    } else if (c.includes('nama') || c.includes('siswa') || c.includes('student') || c === 'name') {
      mapping.name = idx;
    } else if (c.includes('nisn')) {
      mapping.nisn = idx;
    } else if (c === 'nis' || c.includes('induk')) {
      mapping.nis = idx;
    } else if (c.includes('lahir') || c.includes('birthdate') || c === 'dob' || c === 'ttl' || c.includes('tgllahir')) {
      mapping.birthDate = idx;
    } else if (c.includes('kelas') || c.includes('rombel') || c.includes('class') || c.includes('tingkat')) {
      mapping.class = idx;
    } else if (c.includes('rfid') || c.includes('uid') || c.includes('kartu') || c.includes('mifare') || c.includes('card')) {
      mapping.rfid = idx;
    } else if (c.includes('kelamin') || c.includes('gender') || c === 'jk' || c === 'lp' || c === 'sex') {
      mapping.gender = idx;
    } else if (c.includes('hp') || c.includes('telepon') || c.includes('phone') || c.includes('wa') || c.includes('whatsapp') || c.includes('kontak')) {
      mapping.phone = idx;
    }
  });

  return mapping;
};

export interface TeacherColumnMapping {
  no: number;
  name: number;
  nip: number;
  position: number;
  rfid: number;
  gender: number;
  phone: number;
}

/**
 * Maps header columns to teacher properties based on common header names and aliases.
 */
export const detectTeacherColumnMapping = (headerRow: (string | number)[]): TeacherColumnMapping => {
  const mapping: TeacherColumnMapping = {
    no: -1,
    name: -1,
    nip: -1,
    position: -1,
    rfid: -1,
    gender: -1,
    phone: -1
  };

  headerRow.forEach((col, idx) => {
    const c = (col ?? '').toString().toLowerCase().trim().replace(/[^a-z0-9]/g, '');
    if (c === 'no' || c === 'nomor' || c === 'num') {
      mapping.no = idx;
    } else if (c.includes('nama') || c.includes('guru') || c.includes('ptk') || c === 'name') {
      mapping.name = idx;
    } else if (c.includes('nip') || c.includes('nuptk') || c.includes('nik')) {
      mapping.nip = idx;
    } else if (c.includes('jabatan') || c.includes('mapel') || c.includes('posisi') || c.includes('position')) {
      mapping.position = idx;
    } else if (c.includes('rfid') || c.includes('uid') || c.includes('kartu') || c.includes('mifare')) {
      mapping.rfid = idx;
    } else if (c.includes('kelamin') || c.includes('gender') || c === 'jk' || c === 'lp' || c === 'sex') {
      mapping.gender = idx;
    } else if (c.includes('hp') || c.includes('telepon') || c.includes('phone') || c.includes('wa') || c.includes('whatsapp')) {
      mapping.phone = idx;
    }
  });

  return mapping;
};

/**
 * Normalizes Indonesian gender inputs (L/P, Laki-Laki/Perempuan, Pria/Wanita) to 'L' | 'P'.
 */
export const normalizeGender = (genderStr?: string | null): 'L' | 'P' => {
  const g = (genderStr || '').trim().toUpperCase();
  if (g.startsWith('P') || g.includes('PEREMPUAN') || g.includes('WANITA')) {
    return 'P';
  }
  return 'L';
};

/**
 * Sanitizes Indonesian phone numbers by retaining only digits and leading plus.
 */
export const cleanPhoneNumber = (phoneStr?: string | null): string => {
  return phoneStr ? phoneStr.replace(/[^0-9+]/g, '') : '';
};

/**
 * Generates a valid fallback random 10-digit NISN format.
 */
export const generateRandomNisn = (): string => {
  return `00${Math.floor(10000000 + Math.random() * 90000000)}`;
};

/**
 * Generates a valid fallback random 18-digit NIP format.
 */
export const generateRandomNip = (): string => {
  return `19${Math.floor(1000000000000000 + Math.random() * 9000000000000000)}`;
};

/**
 * Generates a valid fallback random 10-digit RFID UID format.
 */
export const generateRandomRfid = (): string => {
  return `000${Math.floor(10000000 + Math.random() * 90000000)}`;
};

/**
 * Normalizes class names against available master classes with case-insensitive matching.
 */
export const normalizeClassName = (
  rawClass: string,
  availableClasses: string[]
): { name: string; isMatched: boolean } => {
  const clean = (rawClass || '').trim().replace(/\s+/g, ' ');
  if (!clean) {
    return {
      name: availableClasses.length > 0 ? availableClasses[0] : 'Kelas Umum',
      isMatched: availableClasses.length > 0
    };
  }

  const matched = availableClasses.find(
    c => c.trim().toLowerCase() === clean.toLowerCase()
  );

  if (matched) {
    return { name: matched, isMatched: true };
  }

  return { name: clean, isMatched: false };
};
