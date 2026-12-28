import { PermissionKey, Role, FeaturePermission } from '../types';

export type { PermissionKey, FeaturePermission };

export interface PermissionDefinition {
  id: PermissionKey;
  label: string;
  description: string;
  category: 'Dashboard & Operasional' | 'Data Master' | 'Laporan & Rekap' | 'Pengaturan & Keamanan';
}

export const ALL_PERMISSIONS: PermissionDefinition[] = [
  // 1. Dashboard & Operasional
  {
    id: 'view_overview',
    label: 'Ringkasan Dashboard',
    description: 'Melihat statistik kehadiran hari ini, grafik tren mingguan, dan live status gerbang.',
    category: 'Dashboard & Operasional'
  },
  {
    id: 'view_leaderboard',
    label: 'Urutan & Peringkat Siswa',
    description: 'Melihat ranking kedatangan siswa terpagi dan rekap siswa sering terlambat.',
    category: 'Dashboard & Operasional'
  },
  {
    id: 'view_teacher_leaderboard',
    label: 'Peringkat & Jam Kerja Guru',
    description: 'Melihat akumulasi durasi jam kerja dan urutan kedatangan guru / PTK.',
    category: 'Dashboard & Operasional'
  },
  {
    id: 'manual_checkin',
    label: 'Input Absensi Manual',
    description: 'Memasukkan status absensi manual (Sakit, Izin, Dispensasi) bagi siswa tanpa kartu.',
    category: 'Dashboard & Operasional'
  },
  {
    id: 'followup_actions',
    label: 'Tindak Lanjut Kesiswaan & BK',
    description: 'Mencatat pembinaan siswa terlambat, surat panggilan ortu, dan catatan konseling.',
    category: 'Dashboard & Operasional'
  },
  {
    id: 'access_kiosk',
    label: 'Akses Layar Kiosk Scanner',
    description: 'Membuka layar kiosk utama untuk menerima tap kartu RFID siswa di gerbang.',
    category: 'Dashboard & Operasional'
  },
  {
    id: 'manage_early_checkout',
    label: 'Izin Pulang Lebih Awal',
    description: 'Menerbitkan tiket pre-approval pulang awal, memantau log izin, dan otorisasi kepulangan.',
    category: 'Dashboard & Operasional'
  },

  // 2. Data Master
  {
    id: 'manage_school_profile',
    label: 'Profil & Pangkalan Data Sekolah',
    description: 'Mengelola identitas sekolah, yayasan, NPSN, logo, pejabat penandatangan, TTD, stempel, dan kop surat.',
    category: 'Data Master'
  },
  {
    id: 'manage_students',
    label: 'Kelola Master Data Siswa',
    description: 'Menambah, mengedit biodata, menghapus siswa, serta pairing kartu RFID siswa.',
    category: 'Data Master'
  },
  {
    id: 'manage_teachers',
    label: 'Kelola Data Guru & PTK',
    description: 'Menambah, mengedit data guru, dan memprogram nomor kartu RFID guru.',
    category: 'Data Master'
  },
  {
    id: 'manage_classes',
    label: 'Kelola Data Kelas & Rombel',
    description: 'Mengatur daftar kelas, tingkatan rombongan belajar, dan jurusan sekolah.',
    category: 'Data Master'
  },
  {
    id: 'manage_alumni',
    label: 'Arsip & Kenaikan Kelas Baru',
    description: 'Mengeksekusi kenaikan kelas tahun ajaran baru dan mengarsipkan data alumni siswa lulus.',
    category: 'Data Master'
  },

  // 3. Laporan & Rekap
  {
    id: 'view_reports',
    label: 'Rekap Absensi Siswa (Excel/PDF)',
    description: 'Melihat log rekap harian/periode siswa dan mengunduh laporan ke Excel & PDF.',
    category: 'Laporan & Rekap'
  },
  {
    id: 'view_monthly_matrix',
    label: 'Matriks Bulanan Per Kelas (1-31)',
    description: 'Melihat matriks tabel absensi siswa tanggal 1 sampai 31 untuk buku induk dan rapor.',
    category: 'Laporan & Rekap'
  },
  {
    id: 'view_late_reports',
    label: 'Laporan Keterlambatan Siswa',
    description: 'Melihat analisis grafik dan rekapitulasi menit keterlambatan siswa per rentang waktu.',
    category: 'Laporan & Rekap'
  },
  {
    id: 'view_teacher_reports',
    label: 'Laporan Presensi Guru & Jam Kerja',
    description: 'Melihat rekap kehadiran dan total akumulasi jam kerja guru & tenaga kependidikan.',
    category: 'Laporan & Rekap'
  },
  {
    id: 'view_teacher_monthly_matrix',
    label: 'Matriks Bulanan Guru (1-31)',
    description: 'Melihat matriks tabel absensi guru dan tenaga kependidikan tanggal 1 sampai 31.',
    category: 'Laporan & Rekap'
  },

  // 4. Pengaturan & Keamanan
  {
    id: 'manage_schedule',
    label: 'Jam Operasional & Toleransi Tap',
    description: 'Mengatur jadwal buka gerbang, batas toleransi terlambat, jam pulang, dan PIN otorisasi.',
    category: 'Pengaturan & Keamanan'
  },
  {
    id: 'manage_announcements',
    label: 'Kustomisasi Tampilan Kiosk & Running Text',
    description: 'Mengatur teks berjalan pengumuman gerbang, tema warna monitor, dan banner hari libur.',
    category: 'Pengaturan & Keamanan'
  },
  {
    id: 'test_simulator',
    label: 'Simulator & Debugging RFID',
    description: 'Menguji coba simulasi tap kartu, buka paksa gerbang manual, dan diagnostik sensor.',
    category: 'Pengaturan & Keamanan'
  },
  {
    id: 'manage_backup',
    label: 'Cadangkan & Pulihkan Database Cloud',
    description: 'Mengunduh cadangan database JSON dan memulihkan data sistem ke cloud Firestore.',
    category: 'Pengaturan & Keamanan'
  },
  {
    id: 'manage_users',
    label: 'Kelola Pengguna & Hak Akses (RBAC)',
    description: 'Membuat akun staf, mengatur password login, dan menentukan izin hak akses fitur.',
    category: 'Pengaturan & Keamanan'
  }
];

// Mapping alias for legacy code
export const ALL_FEATURE_PERMISSIONS = ALL_PERMISSIONS;

export const DEFAULT_ROLE_PERMISSIONS: Record<'admin' | 'guru_piket' | 'kesiswaan', PermissionKey[]> = {
  admin: [
    'view_overview',
    'view_leaderboard',
    'view_teacher_leaderboard',
    'manual_checkin',
    'followup_actions',
    'access_kiosk',
    'manage_early_checkout',
    'manage_school_profile',
    'manage_students',
    'manage_teachers',
    'manage_classes',
    'manage_alumni',
    'view_reports',
    'view_monthly_matrix',
    'view_teacher_monthly_matrix',
    'view_late_reports',
    'view_teacher_reports',
    'manage_schedule',
    'manage_announcements',
    'test_simulator',
    'manage_backup',
    'manage_users'
  ],
  guru_piket: [
    'view_overview',
    'view_leaderboard',
    'view_teacher_leaderboard',
    'manual_checkin',
    'access_kiosk',
    'manage_early_checkout',
    'view_reports',
    'view_monthly_matrix',
    'view_teacher_monthly_matrix',
    'view_late_reports',
    'view_teacher_reports'
  ],
  kesiswaan: [
    'view_overview',
    'view_leaderboard',
    'manual_checkin',
    'followup_actions',
    'access_kiosk',
    'manage_early_checkout',
    'manage_school_profile',
    'manage_students',
    'view_reports',
    'view_monthly_matrix',
    'view_teacher_monthly_matrix',
    'view_late_reports'
  ]
};

/**
 * Mapping legacy permission codes to modern PermissionKey
 */
const LEGACY_PERMISSION_MAP: Record<string, PermissionKey[]> = {
  monitoring: ['view_overview', 'view_reports'],
  export_recap: ['view_reports'],
  student_ranks: ['view_leaderboard'],
  backup_database: ['manage_backup'],
  manage_students: ['manage_students'],
  manage_teachers: ['manage_teachers'],
  manage_classes: ['manage_classes'],
  manage_schedule: ['manage_schedule'],
  manage_users: ['manage_users'],
  manual_checkin: ['manual_checkin', 'manage_early_checkout'],
  followup_actions: ['followup_actions']
};

/**
 * Centralized RBAC Permission Evaluator:
 * 1. Role 'admin' or 'super_admin' ALWAYS has full permission (returns true).
 * 2. Checks explicit permissions array from Firestore document.
 * 3. Falls back to DEFAULT_ROLE_PERMISSIONS if permissions array is missing.
 */
export function hasPermission(
  user: { role?: string; permissions?: string[]; allowedFeatures?: string[] } | null | undefined,
  permissionKey: PermissionKey | string
): boolean {
  if (!user || !user.role) return false;

  // Super admin / admin always has unrestricted full access
  if (user.role === 'admin' || user.role === 'super_admin') {
    return true;
  }

  // Retrieve user permissions array
  const rawPerms = Array.isArray(user.permissions) && user.permissions.length > 0
    ? user.permissions
    : (Array.isArray(user.allowedFeatures) && user.allowedFeatures.length > 0 ? user.allowedFeatures : null);

  // Fallback to role defaults if user document doesn't have permissions field yet
  let effectivePerms: string[] = [];
  if (rawPerms && rawPerms.length > 0) {
    effectivePerms = rawPerms;
  } else {
    const roleKey = user.role as 'guru_piket' | 'kesiswaan';
    effectivePerms = DEFAULT_ROLE_PERMISSIONS[roleKey] || [];
  }

  // Direct match
  if (effectivePerms.includes(permissionKey)) {
    return true;
  }

  // Check legacy map matches
  for (const perm of effectivePerms) {
    const mapped = LEGACY_PERMISSION_MAP[perm];
    if (mapped && mapped.includes(permissionKey as PermissionKey)) {
      return true;
    }
  }

  return false;
}

// Backward compatibility alias for hasUserPermission
export const hasUserPermission = hasPermission;

/**
 * Get default permission list for a role
 */
export function getDefaultPermissionsForRole(role: string): PermissionKey[] {
  if (role === 'admin' || role === 'super_admin') return DEFAULT_ROLE_PERMISSIONS.admin;
  if (role === 'kesiswaan') return DEFAULT_ROLE_PERMISSIONS.kesiswaan;
  return DEFAULT_ROLE_PERMISSIONS.guru_piket;
}

/**
 * Route to required PermissionKey mapping for Route Guard
 */
export const ROUTE_PERMISSION_MAP: Record<string, PermissionKey> = {
  '/dashboard': 'view_overview',
  '/profil-sekolah': 'manage_school_profile',
  '/siswa': 'manage_students',
  '/guru': 'manage_teachers',
  '/kelas': 'manage_classes',
  '/alumni': 'manage_alumni',
  '/laporan': 'view_reports',
  '/laporan/keterlambatan': 'view_late_reports',
  '/laporan/guru': 'view_teacher_reports',
  '/matriks-bulanan': 'view_monthly_matrix',
  '/matriks-guru': 'view_teacher_monthly_matrix',
  '/peringkat-siswa': 'view_leaderboard',
  '/peringkat-siswa/terlambat': 'view_late_reports',
  '/riwayat-guru': 'view_teacher_leaderboard',
  '/backup': 'manage_backup',
  '/pengguna': 'manage_users',
  '/pengaturan': 'manage_schedule',
  '/pengumuman': 'manage_announcements',
  '/simulator': 'test_simulator',
  '/kiosk': 'access_kiosk',
  '/izin-pulang-awal': 'manage_early_checkout'
};

/**
 * Tab ID to required PermissionKey mapping for Admin Dashboard Tabs
 */
export const TAB_PERMISSION_MAP: Record<string, PermissionKey> = {
  overview: 'view_overview',
  school_profile: 'manage_school_profile',
  students: 'manage_students',
  teachers: 'manage_teachers',
  classes: 'manage_classes',
  alumni_archive: 'manage_alumni',
  reports: 'view_reports',
  monthly_matrix: 'view_monthly_matrix',
  teacher_monthly_matrix: 'view_teacher_monthly_matrix',
  late_reports: 'view_late_reports',
  teacher_reports: 'view_teacher_reports',
  early_checkout: 'manage_early_checkout',
  leaderboard: 'view_leaderboard',
  teacher_leaderboard: 'view_teacher_leaderboard',
  backup: 'manage_backup',
  users: 'manage_users',
  schedule: 'manage_schedule',
  announcements: 'manage_announcements',
  rfid_simulator: 'test_simulator'
};
