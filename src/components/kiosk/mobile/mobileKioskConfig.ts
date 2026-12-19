import { AuthUser, SystemUser } from '../../../types';
import { hasPermission } from '../../../lib/permissions';

export type MobileKioskMode =
  | 'parent'
  | 'admin_remote'
  | 'piket_kbm'
  | 'kesiswaan_student';

export type AdminPreviewMode = 'parent' | 'piket_kbm' | 'kesiswaan_student';

export interface MobileKioskCapabilities {
  mode: MobileKioskMode;
  roleBadgeLabel: string;
  roleBadgeClass: string;
  canMonitorRemotePc: boolean;
  canControlRemoteGate: boolean;
  canViewStudents: boolean;
  canViewTeachers: boolean;
  canPreviewOtherModes: boolean;
}

export interface CompactSessionBadge {
  label: string;
  pillCls: string;
  dotCls: string;
}

export function getCompactSessionBadge(
  isLocked: boolean,
  isCheckoutSession: boolean,
  sessionTheme?: { sessionBadgeText?: string }
): CompactSessionBadge {
  if (isLocked) {
    return {
      label: 'Gerbang Tutup',
      pillCls: 'bg-rose-50 border-rose-200 text-rose-700',
      dotCls: 'bg-rose-500'
    };
  }
  if (isCheckoutSession) {
    return {
      label: 'Sesi Pulang',
      pillCls: 'bg-blue-50 border-blue-200 text-blue-700',
      dotCls: 'bg-blue-500'
    };
  }
  const rawText = String(sessionTheme?.sessionBadgeText || '').toUpperCase();
  if (rawText.includes('LEWAT') || rawText.includes('TERLAMBAT')) {
    return {
      label: 'Lewat Batas',
      pillCls: 'bg-amber-50 border-amber-200 text-amber-800',
      dotCls: 'bg-amber-500'
    };
  }
  if (rawText.includes('PRA-MASUK') || rawText.includes('STANDBY')) {
    return {
      label: 'Pra-Masuk',
      pillCls: 'bg-slate-100 border-slate-200 text-slate-700',
      dotCls: 'bg-slate-400'
    };
  }
  return {
    label: 'Sesi Masuk',
    pillCls: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    dotCls: 'bg-emerald-500'
  };
}

/**
 * Single source of truth untuk memetakan user & role ke mode Mobile Kiosk.
 * - Tidak login / role 'kiosk' -> Portal Orang Tua (zero staff capability)
 * - 'admin' -> Remote PC Kiosk Monitor + Preview Switcher
 * - 'guru_piket' -> Pemantauan KBM (Siswa + Guru, read-only)
 * - 'kesiswaan' -> Pemantauan Siswa Only (tanpa data guru, read-only)
 * - Role kustom masa depan -> evaluasi dinamis berbasis permission
 */
export function resolveMobileKioskCapabilities(
  user: AuthUser | SystemUser | null | undefined
): MobileKioskCapabilities {
  if (!user || !user.role || user.role === 'kiosk') {
    return {
      mode: 'parent',
      roleBadgeLabel: 'PORTAL ORANG TUA',
      roleBadgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      canMonitorRemotePc: false,
      canControlRemoteGate: false,
      canViewStudents: false,
      canViewTeachers: false,
      canPreviewOtherModes: false
    };
  }

  const normalizedRole = String(user.role).toLowerCase();

  if (normalizedRole === 'admin' || normalizedRole === 'super_admin') {
    return {
      mode: 'admin_remote',
      roleBadgeLabel: 'ADMIN • REMOTE',
      roleBadgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
      canMonitorRemotePc: true,
      canControlRemoteGate: true,
      canViewStudents: true,
      canViewTeachers: true,
      canPreviewOtherModes: true
    };
  }

  // Non-admin staff must hold access_kiosk permission; otherwise safely fall back to public parent view
  if (!hasPermission(user, 'access_kiosk')) {
    return {
      mode: 'parent',
      roleBadgeLabel: 'PORTAL ORANG TUA',
      roleBadgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      canMonitorRemotePc: false,
      canControlRemoteGate: false,
      canViewStudents: false,
      canViewTeachers: false,
      canPreviewOtherModes: false
    };
  }

  if (normalizedRole === 'guru_piket') {
    return {
      mode: 'piket_kbm',
      roleBadgeLabel: 'GURU PIKET • KBM',
      roleBadgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      canMonitorRemotePc: false,
      canControlRemoteGate: false,
      canViewStudents: true,
      canViewTeachers: true,
      canPreviewOtherModes: false
    };
  }

  if (normalizedRole === 'kesiswaan') {
    return {
      mode: 'kesiswaan_student',
      roleBadgeLabel: 'KESISWAAN • SISWA',
      roleBadgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
      canMonitorRemotePc: false,
      canControlRemoteGate: false,
      canViewStudents: true,
      canViewTeachers: false,
      canPreviewOtherModes: false
    };
  }

  // Fallback extensible untuk role staf kustom di masa depan
  const canSeeTeachers =
    hasPermission(user, 'view_teacher_reports') ||
    hasPermission(user, 'view_teacher_leaderboard');

  if (canSeeTeachers) {
    return {
      mode: 'piket_kbm',
      roleBadgeLabel: 'STAF • KBM',
      roleBadgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      canMonitorRemotePc: false,
      canControlRemoteGate: false,
      canViewStudents: true,
      canViewTeachers: true,
      canPreviewOtherModes: false
    };
  }

  return {
    mode: 'kesiswaan_student',
    roleBadgeLabel: 'STAF • SISWA',
    roleBadgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
    canMonitorRemotePc: false,
    canControlRemoteGate: false,
    canViewStudents: true,
    canViewTeachers: false,
    canPreviewOtherModes: false
  };
}
