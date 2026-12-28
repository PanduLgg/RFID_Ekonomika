import { Student, Teacher } from '../types';

export interface ClassStatRow {
  className: string;
  grade: string;
  major: string;
  total: number;
  male: number;
  female: number;
  rfid: number;
}

export interface GradeStatItem {
  grade: string;
  label: string;
  total: number;
  male: number;
  female: number;
  rfid: number;
  rombel: number;
}

export interface MajorStatItem {
  major: string;
  total: number;
  male: number;
  female: number;
  rfid: number;
  rombel: number;
  percentage: number;
}

export interface TeacherCategoryStat {
  key: string;
  label: string;
  count: number;
  percentage: number;
  description: string;
}

export interface TeacherAnalytics {
  total: number;
  male: number;
  female: number;
  rfid: number;
  rfidPercentage: number;
  studentToTeacherRatio: number;
  categories: TeacherCategoryStat[];
}

export interface SchoolProfileAnalytics {
  allClassNames: string[];
  gradeLevels: string[];
  majors: string[];
  classesInFilter: string[];
  totalStudents: number;
  maleStudents: number;
  femaleStudents: number;
  rfidStudents: number;
  rfidStudentPercentage: number;
  activeClassCount: number;
  byGrade: GradeStatItem[];
  byMajor: MajorStatItem[];
  perClass: ClassStatRow[];
  teachers: TeacherAnalytics;
}

const GRADE_ORDER = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

/**
 * Ekstrak tingkat kelas (X, XI, XII, VII, VIII, IX, dll.) dari nama rombel.
 */
export function extractGradeLevel(className: string): string {
  const trimmed = (className || '').trim().toUpperCase();
  const match = trimmed.match(/^(XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I|\d+)\b/);
  return match ? match[1] : 'LAINNYA';
}

/**
 * Ekstrak nama jurusan dari nama rombel.
 * Contoh:
 * - "XII MPLB 2" -> "MPLB"
 * - "X TJKT 1" -> "TJKT"
 * - "XII DKV & AKL 1" -> "DKV & AKL"
 * - "X MIPA 1" -> "MIPA"
 * - "VII A" / "IX-1" -> "UMUM"
 */
export function extractMajor(className: string): string {
  const trimmed = (className || '').trim().toUpperCase();
  if (!trimmed) return 'UMUM';

  // Hapus prefix tingkat (X, XI, XII, angka, dll.) beserta pemisah opsional (-, /, spasi)
  let rest = trimmed.replace(/^(XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I|\d+)[\s\-/]*/, '').trim();
  if (!rest) return 'UMUM';

  // Hapus nomor rombel di belakang (mis. " 1", " 2", "-3", " A", " B" jika didahului jurusan multi-huruf)
  rest = rest.replace(/[\s\-/]+\d+[A-Z]?$/, '').trim();
  rest = rest.replace(/\s+[A-Z]$/, (m) => (rest.length > 3 ? '' : m)).trim();

  // Jika hanya tersisa 1 huruf (mis. "A", "B") atau angka saja -> kelas reguler / umum
  if (!rest || /^[A-Z]$/.test(rest) || /^\d+$/.test(rest)) {
    return 'UMUM';
  }

  return rest;
}

/**
 * Kategorisasi jabatan/peran Guru & PTK berdasarkan field `position`.
 */
export function categorizeTeacherPosition(position?: string): {
  key: string;
  label: string;
  description: string;
} {
  const raw = (position || '').toLowerCase();

  if (/(kepala sekolah|kepsek|waka|wakil kepala|manajemen)/.test(raw)) {
    return {
      key: 'leadership',
      label: 'Pimpinan & Waka',
      description: 'Kepala Sekolah & Wakil Kepala Sekolah'
    };
  }
  if (/(kaprog|kepala program|ketua jurusan|kajur|kepala lab|wali lab)/.test(raw)) {
    return {
      key: 'kaprog',
      label: 'Kaprog & Wali Lab',
      description: 'Kepala Program Keahlian & Laboratorium'
    };
  }
  if (/(produktif|kejuruan|rpl|tkj|tjkt|dkv|mplb|akl|otkp|akuntansi|komputer|jaringan|multimedia|bisnis|perkantoran)/.test(raw)) {
    return {
      key: 'productive',
      label: 'Guru Produktif',
      description: 'Pengajar mata pelajaran kejuruan & praktik'
    };
  }
  if (/(bk|konseling|tata usaha|\btu\b|staf|staff|operator|pustaka|perpustakaan|admin)/.test(raw)) {
    return {
      key: 'staff',
      label: 'BK & Staf PTK',
      description: 'Bimbingan Konseling & Tenaga Kependidikan'
    };
  }
  return {
    key: 'general',
    label: 'Guru Mapel Umum',
    description: 'Pengajar mata pelajaran normatif & adaptif'
  };
}

export function sortGradeLevels(grades: string[]): string[] {
  return [...grades].sort((a, b) => {
    const ia = GRADE_ORDER.indexOf(a);
    const ib = GRADE_ORDER.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b, 'id');
  });
}

export interface AnalyticsFilterInput {
  gradeFilter: string;
  majorFilter: string;
  classFilter: string;
}

/**
 * Menghitung seluruh statistik visualisasi Profil Sekolah secara murni & deterministik.
 */
export function computeSchoolProfileAnalytics(
  students: Student[],
  teachers: Teacher[],
  classes: string[],
  filters: AnalyticsFilterInput
): SchoolProfileAnalytics {
  const { gradeFilter, majorFilter, classFilter } = filters;

  const classSet = new Set<string>(classes.filter(Boolean));
  students.forEach((s) => {
    if (s.class) classSet.add(s.class);
  });
  const allClassNames = Array.from(classSet).sort((a, b) => a.localeCompare(b, 'id'));

  const gradeLevels = sortGradeLevels(
    Array.from(new Set(allClassNames.map((c) => extractGradeLevel(c))))
  );

  const majors = Array.from(new Set(allClassNames.map((c) => extractMajor(c)))).sort((a, b) =>
    a.localeCompare(b, 'id')
  );

  // Daftar kelas yang sesuai dengan filter tingkat & jurusan
  const classesInFilter = allClassNames.filter((cls) => {
    if (gradeFilter !== 'ALL' && extractGradeLevel(cls) !== gradeFilter) return false;
    if (majorFilter !== 'ALL' && extractMajor(cls) !== majorFilter) return false;
    return true;
  });

  // Siswa yang lolos seluruh filter aktif (tingkat, jurusan, kelas)
  const filteredStudents = students.filter((s) => {
    if (gradeFilter !== 'ALL' && extractGradeLevel(s.class) !== gradeFilter) return false;
    if (majorFilter !== 'ALL' && extractMajor(s.class) !== majorFilter) return false;
    if (classFilter !== 'ALL' && s.class !== classFilter) return false;
    return true;
  });

  // 1. Statistik per Tingkat (tetap menampilkan semua tingkat yang sesuai majorFilter agar bisa cross-filter)
  const byGrade: GradeStatItem[] = gradeLevels.map((g) => {
    const gradeClasses = allClassNames.filter(
      (c) => extractGradeLevel(c) === g && (majorFilter === 'ALL' || extractMajor(c) === majorFilter)
    );
    const list = students.filter(
      (s) =>
        extractGradeLevel(s.class) === g &&
        (majorFilter === 'ALL' || extractMajor(s.class) === majorFilter)
    );
    return {
      grade: g,
      label: `Tingkat ${g}`,
      total: list.length,
      male: list.filter((s) => s.gender === 'L').length,
      female: list.filter((s) => s.gender === 'P').length,
      rfid: list.filter((s) => Boolean(s.rfidUid && s.rfidUid.trim())).length,
      rombel: gradeClasses.length
    };
  });

  // 2. Statistik per Jurusan (sesuai gradeFilter agar bisa cross-filter)
  const studentsForMajor = students.filter(
    (s) => gradeFilter === 'ALL' || extractGradeLevel(s.class) === gradeFilter
  );
  const majorTotalDenominator = studentsForMajor.length || 1;
  const byMajor: MajorStatItem[] = majors
    .map((m) => {
      const majorClasses = allClassNames.filter(
        (c) => extractMajor(c) === m && (gradeFilter === 'ALL' || extractGradeLevel(c) === gradeFilter)
      );
      const list = studentsForMajor.filter((s) => extractMajor(s.class) === m);
      return {
        major: m,
        total: list.length,
        male: list.filter((s) => s.gender === 'L').length,
        female: list.filter((s) => s.gender === 'P').length,
        rfid: list.filter((s) => Boolean(s.rfidUid && s.rfidUid.trim())).length,
        rombel: majorClasses.length,
        percentage: studentsForMajor.length ? Math.round((list.length / majorTotalDenominator) * 100) : 0
      };
    })
    .filter((item) => item.total > 0 || item.rombel > 0)
    .sort((a, b) => b.total - a.total);

  // 3. Distribusi per Rombel / Kelas
  const targetClasses =
    classFilter !== 'ALL'
      ? classesInFilter.filter((c) => c === classFilter)
      : classesInFilter;

  const perClass: ClassStatRow[] = targetClasses.map((cls) => {
    const list = students.filter((s) => s.class === cls);
    return {
      className: cls,
      grade: extractGradeLevel(cls),
      major: extractMajor(cls),
      total: list.length,
      male: list.filter((s) => s.gender === 'L').length,
      female: list.filter((s) => s.gender === 'P').length,
      rfid: list.filter((s) => Boolean(s.rfidUid && s.rfidUid.trim())).length
    };
  });

  // 4. Visualisasi Guru & PTK
  const totalTeachers = teachers.length;
  const maleTeachers = teachers.filter((t) => t.gender === 'L').length;
  const femaleTeachers = teachers.filter((t) => t.gender === 'P').length;
  const rfidTeachers = teachers.filter((t) => Boolean(t.rfidUid && t.rfidUid.trim())).length;

  const catMap = new Map<string, TeacherCategoryStat>();
  teachers.forEach((t) => {
    const cat = categorizeTeacherPosition(t.position);
    const existing = catMap.get(cat.key);
    if (existing) {
      existing.count += 1;
    } else {
      catMap.set(cat.key, {
        key: cat.key,
        label: cat.label,
        count: 1,
        percentage: 0,
        description: cat.description
      });
    }
  });

  const teacherCategories = Array.from(catMap.values())
    .map((item) => ({
      ...item,
      percentage: totalTeachers ? Math.round((item.count / totalTeachers) * 100) : 0
    }))
    .sort((a, b) => b.count - a.count);

  const maleStudents = filteredStudents.filter((s) => s.gender === 'L').length;
  const femaleStudents = filteredStudents.filter((s) => s.gender === 'P').length;
  const rfidStudents = filteredStudents.filter((s) => Boolean(s.rfidUid && s.rfidUid.trim())).length;

  return {
    allClassNames,
    gradeLevels,
    majors,
    classesInFilter,
    totalStudents: filteredStudents.length,
    maleStudents,
    femaleStudents,
    rfidStudents,
    rfidStudentPercentage: filteredStudents.length
      ? Math.round((rfidStudents / filteredStudents.length) * 100)
      : 0,
    activeClassCount: targetClasses.length,
    byGrade,
    byMajor,
    perClass,
    teachers: {
      total: totalTeachers,
      male: maleTeachers,
      female: femaleTeachers,
      rfid: rfidTeachers,
      rfidPercentage: totalTeachers ? Math.round((rfidTeachers / totalTeachers) * 100) : 0,
      studentToTeacherRatio: totalTeachers ? Math.round(filteredStudents.length / totalTeachers) : 0,
      categories: teacherCategories
    }
  };
}
