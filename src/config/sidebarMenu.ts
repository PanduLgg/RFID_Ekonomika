import { LucideIcon } from 'lucide-react';
import { 
  Building2, 
  Users, 
  UserCheck, 
  GraduationCap, 
  Archive, 
  FileSpreadsheet, 
  Calendar, 
  CalendarDays,
  Clock, 
  Database, 
  Trophy, 
  Award, 
  KeyRound, 
  Megaphone, 
  Radio,
  LogOut
} from 'lucide-react';
import { PermissionKey, Role, AuthUser } from '../types';
import { hasPermission } from '../lib/permissions';

export type SidebarSectionName = 
  | 'Utama' 
  | 'Data Master' 
  | 'Laporan & Rekapitulasi' 
  | 'Aktivitas & Log' 
  | 'Pengaturan';

export interface SidebarMenuItem {
  id: string;
  label: string;
  subtitle?: string;
  path: string;
  icon: LucideIcon;
  section: SidebarSectionName;
  badge?: string;
  requiredPermission?: PermissionKey;
  allowedRoles?: Role[];
}

export interface SidebarCategory {
  name: SidebarSectionName;
  items: SidebarMenuItem[];
}

export const SIDEBAR_MENU_ITEMS: SidebarMenuItem[] = [
  // 1. Utama
  {
    id: 'overview',
    label: 'Ringkasan',
    subtitle: 'Statistik & Ringkasan Umum',
    path: '/dashboard',
    icon: Building2,
    section: 'Utama',
    requiredPermission: 'view_overview',
    allowedRoles: ['admin', 'guru_piket', 'kesiswaan']
  },

  // 2. Data Master
  {
    id: 'students',
    label: 'Data Siswa',
    subtitle: 'Kelola Siswa & NISN',
    path: '/siswa',
    icon: Users,
    section: 'Data Master',
    requiredPermission: 'manage_students',
    allowedRoles: ['admin', 'kesiswaan']
  },
  {
    id: 'teachers',
    label: 'Data Guru',
    subtitle: 'Kelola Guru & PTK',
    path: '/guru',
    icon: UserCheck,
    section: 'Data Master',
    requiredPermission: 'manage_teachers',
    allowedRoles: ['admin']
  },
  {
    id: 'classes',
    label: 'Data Kelas',
    subtitle: 'Kelola Rombel & Tingkat',
    path: '/kelas',
    icon: GraduationCap,
    section: 'Data Master',
    requiredPermission: 'manage_classes',
    allowedRoles: ['admin']
  },
  {
    id: 'alumni_archive',
    label: 'Arsip & Alumni',
    subtitle: 'Siswa Lulus & Rekap TA',
    path: '/alumni',
    icon: Archive,
    section: 'Data Master',
    requiredPermission: 'manage_alumni',
    allowedRoles: ['admin']
  },

  // 3. Laporan & Rekapitulasi
  {
    id: 'reports',
    label: 'Rekap Siswa',
    subtitle: 'Laporan Absensi Siswa',
    path: '/laporan',
    icon: FileSpreadsheet,
    section: 'Laporan & Rekapitulasi',
    badge: 'Excel',
    requiredPermission: 'view_reports',
    allowedRoles: ['admin', 'guru_piket', 'kesiswaan']
  },
  {
    id: 'monthly_matrix',
    label: 'Matriks Bulanan Siswa',
    subtitle: 'Matriks Tanggal 1-31 Per Kelas',
    path: '/matriks-bulanan',
    icon: Calendar,
    section: 'Laporan & Rekapitulasi',
    badge: 'Baru',
    requiredPermission: 'view_monthly_matrix',
    allowedRoles: ['admin', 'guru_piket', 'kesiswaan']
  },
  {
    id: 'late_reports',
    label: 'Rekap Keterlambatan',
    subtitle: 'Laporan Siswa Terlambat & Disiplin',
    path: '/laporan/keterlambatan',
    icon: Clock,
    section: 'Laporan & Rekapitulasi',
    badge: 'Disiplin',
    requiredPermission: 'view_late_reports',
    allowedRoles: ['admin', 'guru_piket', 'kesiswaan']
  },
  {
    id: 'early_checkout',
    label: 'Izin Pulang Awal',
    subtitle: 'Form, Tiket & Akumulasi Pulang Cepat',
    path: '/izin-pulang-awal',
    icon: LogOut,
    section: 'Laporan & Rekapitulasi',
    requiredPermission: 'manage_early_checkout',
    allowedRoles: ['admin', 'guru_piket', 'kesiswaan']
  },
  {
    id: 'teacher_reports',
    label: 'Rekap Guru',
    subtitle: 'Laporan Absensi Guru & PTK',
    path: '/laporan/guru',
    icon: UserCheck,
    section: 'Laporan & Rekapitulasi',
    badge: 'Excel',
    requiredPermission: 'view_teacher_reports',
    allowedRoles: ['admin', 'guru_piket']
  },
  {
    id: 'teacher_monthly_matrix',
    label: 'Matriks Bulanan Guru',
    subtitle: 'Matriks Tanggal 1-31 Guru & PTK',
    path: '/matriks-guru',
    icon: CalendarDays,
    section: 'Laporan & Rekapitulasi',
    badge: 'PTK',
    requiredPermission: 'view_teacher_monthly_matrix',
    allowedRoles: ['admin', 'guru_piket', 'kesiswaan']
  },
  {
    id: 'backup',
    label: 'Cloud Backup',
    subtitle: 'Database & Restore Cloud',
    path: '/backup',
    icon: Database,
    section: 'Laporan & Rekapitulasi',
    badge: 'Cloud',
    requiredPermission: 'manage_backup',
    allowedRoles: ['admin']
  },

  // 4. Aktivitas & Log
  {
    id: 'leaderboard',
    label: 'Urutan & Peringkat Siswa',
    subtitle: 'Top Terpagi & Sering Terlambat',
    path: '/peringkat-siswa',
    icon: Trophy,
    section: 'Aktivitas & Log',
    badge: 'Top',
    requiredPermission: 'view_leaderboard',
    allowedRoles: ['admin', 'guru_piket', 'kesiswaan']
  },
  {
    id: 'teacher_leaderboard',
    label: 'Kehadiran & Jam Kerja Guru',
    subtitle: 'Riwayat Hadir & Akumulasi Jam PTK',
    path: '/riwayat-guru',
    icon: Award,
    section: 'Aktivitas & Log',
    badge: 'Guru',
    requiredPermission: 'view_teacher_leaderboard',
    allowedRoles: ['admin', 'guru_piket']
  },
  {
    id: 'users',
    label: 'Kelola Akun',
    subtitle: 'Akun Login & Hak Akses',
    path: '/pengguna',
    icon: KeyRound,
    section: 'Aktivitas & Log',
    requiredPermission: 'manage_users',
    allowedRoles: ['admin']
  },

  // 5. Pengaturan
  {
    id: 'schedule',
    label: 'Jadwal & Kunci Kiosk',
    subtitle: 'Jam Masuk, Pulang, Toleransi & PIN',
    path: '/pengaturan',
    icon: Clock,
    section: 'Pengaturan',
    requiredPermission: 'manage_schedule',
    allowedRoles: ['admin']
  },
  {
    id: 'announcements',
    label: 'Tampilan Kiosk',
    subtitle: 'Running Text & Pengumuman Kiosk',
    path: '/pengumuman',
    icon: Megaphone,
    section: 'Pengaturan',
    requiredPermission: 'manage_announcements',
    allowedRoles: ['admin']
  },
  {
    id: 'rfid_simulator',
    label: 'Simulator RFID',
    subtitle: 'Buka Kunci Gerbang & Uji Coba Tap',
    path: '/simulator',
    icon: Radio,
    section: 'Pengaturan',
    requiredPermission: 'test_simulator',
    allowedRoles: ['admin']
  }
];

/**
 * Helper to resolve active tab from browser URL path
 */
export function getTabFromPath(pathname: string, defaultTab: string = 'overview'): string {
  if (!pathname) return defaultTab;
  const clean = pathname.toLowerCase().replace(/\/+$/, '');

  // Specific path / alias routing
  if (clean === '/siswa') return 'students';
  if (clean === '/guru') return 'teachers';
  if (clean === '/kelas') return 'classes';
  if (clean === '/alumni') return 'alumni_archive';
  if (clean === '/laporan') return 'reports';
  if (clean === '/matriks-bulanan') return 'monthly_matrix';
  if (clean === '/laporan/keterlambatan' || clean === '/peringkat-siswa/terlambat') return 'late_reports';
  if (clean === '/laporan/guru') return 'teacher_reports';
  if (clean === '/matriks-guru') return 'teacher_monthly_matrix';
  if (clean === '/izin-pulang-awal') return 'early_checkout';
  if (clean === '/backup') return 'backup';
  if (clean === '/peringkat-siswa' || clean === '/peringkat-siswa/terpagi') return 'leaderboard';
  if (clean === '/riwayat-guru') return 'teacher_leaderboard';
  if (clean === '/pengguna') return 'users';
  if (clean === '/pengaturan') return 'schedule';
  if (clean === '/pengumuman') return 'announcements';
  if (clean === '/simulator') return 'rfid_simulator';
  if (clean === '/dashboard' || clean === '') return defaultTab;

  const match = SIDEBAR_MENU_ITEMS.find(item => item.path.toLowerCase() === clean);
  if (match) return match.id;

  return defaultTab;
}

/**
 * Helper to resolve URL path from tab ID
 */
export function getPathFromTab(tabId: string): string {
  const match = SIDEBAR_MENU_ITEMS.find(item => item.id === tabId);
  if (match) return match.path;

  // Handle aliases for Guru Piket legacy tab names
  if (tabId === 'monitoring') return '/dashboard';
  if (tabId === 'leaderboard_early') return '/peringkat-siswa';
  if (tabId === 'leaderboard_late') return '/laporan/keterlambatan';
  if (tabId === 'riwayat_guru') return '/riwayat-guru';
  if (tabId === 'early_checkout') return '/izin-pulang-awal';

  return '/dashboard';
}

/**
 * Helper to get grouped menu categories filtered by user role and permissions
 */
export function getFilteredMenuCategories(
  currentUser: AuthUser | { role?: string; permissions?: string[]; allowedFeatures?: string[] } | null | undefined
): SidebarCategory[] {
  const sections: SidebarSectionName[] = [
    'Utama',
    'Data Master',
    'Laporan & Rekapitulasi',
    'Aktivitas & Log',
    'Pengaturan'
  ];

  return sections
    .map(section => {
      const items = SIDEBAR_MENU_ITEMS.filter(item => {
        if (item.section !== section) return false;

        // Super admin / admin has access to all configured items
        if (currentUser?.role === 'admin' || currentUser?.role === 'super_admin') {
          return true;
        }

        // Check required permission
        if (item.requiredPermission) {
          if (!hasPermission(currentUser, item.requiredPermission)) return false;
        }

        // Check allowed roles if defined
        if (item.allowedRoles && currentUser?.role) {
          if (!item.allowedRoles.includes(currentUser.role as Role)) return false;
        }

        return true;
      });

      return { name: section, items };
    })
    .filter(cat => cat.items.length > 0);
}
