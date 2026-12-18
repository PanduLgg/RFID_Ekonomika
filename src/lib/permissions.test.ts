import { describe, expect, it } from 'vitest';
import {
  ALL_PERMISSIONS,
  DEFAULT_ROLE_PERMISSIONS,
  getDefaultPermissionsForRole,
  hasPermission,
} from './permissions';

describe('permissions (RBAC)', () => {
  it('menolak akses jika user null, undefined, atau tidak memiliki role', () => {
    expect(hasPermission(null, 'view_overview')).toBe(false);
    expect(hasPermission(undefined, 'view_overview')).toBe(false);
    expect(hasPermission({}, 'view_overview')).toBe(false);
  });

  it('role admin dan super_admin selalu memiliki seluruh izin', () => {
    const adminUser = { role: 'admin' as const, permissions: [] };
    const superAdminUser = { role: 'super_admin', permissions: [] };

    for (const perm of ALL_PERMISSIONS) {
      expect(hasPermission(adminUser, perm.id)).toBe(true);
      expect(hasPermission(superAdminUser, perm.id)).toBe(true);
    }

    expect(getDefaultPermissionsForRole('admin')).toEqual(DEFAULT_ROLE_PERMISSIONS.admin);
  });

  it('role kesiswaan menggunakan default permission pembinaan & siswa, bukan pengaturan sistem', () => {
    const kesiswaan = { role: 'kesiswaan' as const };

    expect(hasPermission(kesiswaan, 'view_overview')).toBe(true);
    expect(hasPermission(kesiswaan, 'followup_actions')).toBe(true);
    expect(hasPermission(kesiswaan, 'manage_students')).toBe(true);
    expect(hasPermission(kesiswaan, 'manage_early_checkout')).toBe(true);
    expect(hasPermission(kesiswaan, 'access_kiosk')).toBe(true);

    expect(hasPermission(kesiswaan, 'manage_users')).toBe(false);
    expect(hasPermission(kesiswaan, 'manage_backup')).toBe(false);
    expect(hasPermission(kesiswaan, 'manage_schedule')).toBe(false);
    expect(hasPermission(kesiswaan, 'manage_teachers')).toBe(false);
  });

  it('role guru_piket memiliki izin operasional harian, tanpa kelola user/siswa/tindak lanjut BK', () => {
    const guruPiket = { role: 'guru_piket' as const };

    expect(hasPermission(guruPiket, 'view_overview')).toBe(true);
    expect(hasPermission(guruPiket, 'manual_checkin')).toBe(true);
    expect(hasPermission(guruPiket, 'access_kiosk')).toBe(true);
    expect(hasPermission(guruPiket, 'manage_early_checkout')).toBe(true);
    expect(hasPermission(guruPiket, 'view_teacher_reports')).toBe(true);

    expect(hasPermission(guruPiket, 'followup_actions')).toBe(false);
    expect(hasPermission(guruPiket, 'manage_students')).toBe(false);
    expect(hasPermission(guruPiket, 'manage_users')).toBe(false);
    expect(hasPermission(guruPiket, 'manage_backup')).toBe(false);
  });

  it('role kiosk hanya mendapat izin eksplisit (mis. access_kiosk) dan ditolak untuk izin dashboard/admin', () => {
    const kioskNoExplicit = { role: 'kiosk' as const };
    expect(hasPermission(kioskNoExplicit, 'access_kiosk')).toBe(false);
    expect(hasPermission(kioskNoExplicit, 'view_overview')).toBe(false);
    expect(hasPermission(kioskNoExplicit, 'manage_users')).toBe(false);

    const kioskWithExplicit = { role: 'kiosk' as const, permissions: ['access_kiosk'] };
    expect(hasPermission(kioskWithExplicit, 'access_kiosk')).toBe(true);
    expect(hasPermission(kioskWithExplicit, 'view_overview')).toBe(false);
    expect(hasPermission(kioskWithExplicit, 'manage_students')).toBe(false);
    expect(hasPermission(kioskWithExplicit, 'manage_users')).toBe(false);
  });

  it('mendukung pemetaan legacy permission via allowedFeatures', () => {
    const legacyStaff = {
      role: 'guru_piket' as const,
      allowedFeatures: ['monitoring', 'manual_checkin'],
    };

    expect(hasPermission(legacyStaff, 'view_overview')).toBe(true);
    expect(hasPermission(legacyStaff, 'view_reports')).toBe(true);
    expect(hasPermission(legacyStaff, 'manage_early_checkout')).toBe(true);
    expect(hasPermission(legacyStaff, 'manage_backup')).toBe(false);
  });
});
