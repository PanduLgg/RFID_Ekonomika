import { describe, expect, it } from 'vitest';
import { resolveMobileKioskCapabilities } from './mobileKioskConfig';
import { AuthUser } from '../../../types';

describe('resolveMobileKioskCapabilities', () => {
  it('routes unauthenticated users to parent portal with zero staff capabilities', () => {
    const cap = resolveMobileKioskCapabilities(null);
    expect(cap.mode).toBe('parent');
    expect(cap.canMonitorRemotePc).toBe(false);
    expect(cap.canControlRemoteGate).toBe(false);
    expect(cap.canViewStudents).toBe(false);
    expect(cap.canViewTeachers).toBe(false);
    expect(cap.canPreviewOtherModes).toBe(false);
  });

  it('routes kiosk role to parent portal with zero staff capabilities', () => {
    const kioskUser: AuthUser = {
      id: 'u_kiosk',
      username: 'kiosk_depan',
      role: 'kiosk',
      name: 'Kiosk Gerbang'
    };
    const cap = resolveMobileKioskCapabilities(kioskUser);
    expect(cap.mode).toBe('parent');
    expect(cap.canViewStudents).toBe(false);
    expect(cap.canViewTeachers).toBe(false);
    expect(cap.canControlRemoteGate).toBe(false);
  });

  it('routes admin to admin_remote with full monitor, control, and preview capabilities', () => {
    const adminUser: AuthUser = {
      id: 'u_admin',
      username: 'admin',
      role: 'admin',
      name: 'Administrator'
    };
    const cap = resolveMobileKioskCapabilities(adminUser);
    expect(cap.mode).toBe('admin_remote');
    expect(cap.canMonitorRemotePc).toBe(true);
    expect(cap.canControlRemoteGate).toBe(true);
    expect(cap.canViewStudents).toBe(true);
    expect(cap.canViewTeachers).toBe(true);
    expect(cap.canPreviewOtherModes).toBe(true);
  });

  it('routes guru_piket to piket_kbm with both student and teacher views, no remote control or preview', () => {
    const piketUser: AuthUser = {
      id: 'u_piket',
      username: 'piket1',
      role: 'guru_piket',
      name: 'Guru Piket'
    };
    const cap = resolveMobileKioskCapabilities(piketUser);
    expect(cap.mode).toBe('piket_kbm');
    expect(cap.canViewStudents).toBe(true);
    expect(cap.canViewTeachers).toBe(true);
    expect(cap.canMonitorRemotePc).toBe(false);
    expect(cap.canControlRemoteGate).toBe(false);
    expect(cap.canPreviewOtherModes).toBe(false);
  });

  it('routes kesiswaan to kesiswaan_student and NEVER grants teacher view', () => {
    const kesiswaanUser: AuthUser = {
      id: 'u_kesiswaan',
      username: 'kesiswaan1',
      role: 'kesiswaan',
      name: 'Staf Kesiswaan',
      permissions: ['access_kiosk', 'view_overview', 'view_teacher_monthly_matrix']
    };
    const cap = resolveMobileKioskCapabilities(kesiswaanUser);
    expect(cap.mode).toBe('kesiswaan_student');
    expect(cap.canViewStudents).toBe(true);
    expect(cap.canViewTeachers).toBe(false);
    expect(cap.canMonitorRemotePc).toBe(false);
    expect(cap.canControlRemoteGate).toBe(false);
    expect(cap.canPreviewOtherModes).toBe(false);
  });

  it('falls back to parent when non-admin staff has access_kiosk explicitly revoked', () => {
    const restrictedPiket: AuthUser = {
      id: 'u_piket_no_kiosk',
      username: 'piket2',
      role: 'guru_piket',
      name: 'Piket Terbatas',
      permissions: ['view_overview', 'view_reports']
    };
    const cap = resolveMobileKioskCapabilities(restrictedPiket);
    expect(cap.mode).toBe('parent');
    expect(cap.canViewStudents).toBe(false);
    expect(cap.canViewTeachers).toBe(false);
  });
});
