import { describe, it, expect, vi, beforeEach } from 'vitest';

const {
  mockUpdatePassword,
  mockReauthenticateWithCredential,
  mockCredential,
  mockSignInWithEmailAndPassword,
  mockSignOut,
  mockCreateUserWithEmailAndPassword,
  mockSetDoc,
  mockUpdateDoc,
  mockDeleteDoc,
  mockGetDoc,
  mockGetDocFromServer,
  mockAuth
} = vi.hoisted(() => ({
  mockUpdatePassword: vi.fn(),
  mockReauthenticateWithCredential: vi.fn(),
  mockCredential: vi.fn((email: string, pass: string) => ({ email, pass })),
  mockSignInWithEmailAndPassword: vi.fn(),
  mockSignOut: vi.fn((..._args: unknown[]) => Promise.resolve()),
  mockCreateUserWithEmailAndPassword: vi.fn(),
  mockSetDoc: vi.fn((..._args: unknown[]) => Promise.resolve()),
  mockUpdateDoc: vi.fn((..._args: unknown[]) => Promise.resolve()),
  mockDeleteDoc: vi.fn((..._args: unknown[]) => Promise.resolve()),
  mockGetDoc: vi.fn(),
  mockGetDocFromServer: vi.fn(),
  mockAuth: {
    currentUser: {
      uid: 'uid-admin-1',
      email: 'admin@presensi.ekonomika.local'
    } as { uid: string; email: string } | null
  }
}));

vi.mock('firebase/auth', () => ({
  signInWithEmailAndPassword: (...args: unknown[]) => mockSignInWithEmailAndPassword(...args),
  signOut: (...args: unknown[]) => mockSignOut(...args),
  createUserWithEmailAndPassword: (...args: unknown[]) => mockCreateUserWithEmailAndPassword(...args),
  updatePassword: (...args: unknown[]) => mockUpdatePassword(...args),
  reauthenticateWithCredential: (...args: unknown[]) => mockReauthenticateWithCredential(...args),
  EmailAuthProvider: {
    credential: (email: string, pass: string) => mockCredential(email, pass)
  }
}));

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  doc: vi.fn((_db: unknown, col: string, id: string) => ({ col, id })),
  setDoc: (...args: unknown[]) => mockSetDoc(...args),
  updateDoc: (...args: unknown[]) => mockUpdateDoc(...args),
  deleteField: vi.fn(() => '__DELETE_FIELD__'),
  getDoc: (...args: unknown[]) => mockGetDoc(...args),
  getDocs: vi.fn(),
  getDocFromServer: (...args: unknown[]) => mockGetDocFromServer(...args),
  getDocsFromServer: vi.fn(),
  deleteDoc: (...args: unknown[]) => mockDeleteDoc(...args),
  onSnapshot: vi.fn(),
  writeBatch: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  limit: vi.fn()
}));

vi.mock('./firebase', () => ({
  db: {},
  auth: mockAuth,
  getSecondaryAuth: vi.fn(() => ({})),
  usernameToAuthEmail: (username: string) => `${username.trim().toLowerCase()}@presensi.ekonomika.local`,
  handleFirestoreError: vi.fn(),
  OperationType: {
    CREATE: 'create',
    UPDATE: 'update',
    DELETE: 'delete',
    LIST: 'list',
    GET: 'get',
    WRITE: 'write'
  },
  sanitizeForFirestore: (input: unknown) => input,
  isFirebaseConfigured: true
}));

import { AttendanceStorage } from './storage';
import { SystemUser } from '../types';

const seedUsers = (): SystemUser[] => [
  {
    id: 'uid-admin-1',
    username: 'admin',
    name: 'Super Admin',
    role: 'admin',
    permissions: ['view_overview', 'manage_users'],
    allowedFeatures: ['view_overview', 'manage_users'],
    isActive: true,
    activeSessions: [
      {
        sessionId: 'sess-admin-1',
        deviceId: 'dev-1',
        deviceName: 'Chrome Desktop',
        deviceType: 'desktop',
        browser: 'Chrome',
        os: 'Windows',
        loginAt: new Date().toISOString(),
        lastSeenAt: new Date().toISOString()
      }
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 'uid-piket-1',
    username: 'gurupiket',
    name: 'Petugas Piket',
    role: 'guru_piket',
    permissions: ['view_overview'],
    allowedFeatures: ['view_overview'],
    isActive: true,
    activeSessions: [
      {
        sessionId: 'sess-piket-1',
        deviceId: 'dev-2',
        deviceName: 'Edge Laptop',
        deviceType: 'desktop',
        browser: 'Edge',
        os: 'Windows',
        loginAt: new Date().toISOString(),
        lastSeenAt: new Date().toISOString()
      }
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  }
];

describe('AttendanceStorage critical user auth & lifecycle fixes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    localStorage.setItem('rfid_app_system_users_v1', JSON.stringify(seedUsers()));
    mockAuth.currentUser = {
      uid: 'uid-admin-1',
      email: 'admin@presensi.ekonomika.local'
    };
  });

  it('updates Firebase Auth password via reauthenticateWithCredential + updatePassword for own account', async () => {
    mockReauthenticateWithCredential.mockResolvedValueOnce(undefined);
    mockUpdatePassword.mockResolvedValueOnce(undefined);

    const res = await AttendanceStorage.resetUserPasswordWithAdminCheck({
      targetUserId: 'uid-admin-1',
      adminUsername: 'admin',
      adminPasswordPlain: 'oldpass123',
      newPasswordPlain: 'newpass123'
    });

    expect(res.success).toBe(true);
    expect(mockCredential).toHaveBeenCalledWith('admin@presensi.ekonomika.local', 'oldpass123');
    expect(mockReauthenticateWithCredential).toHaveBeenCalledTimes(1);
    expect(mockUpdatePassword).toHaveBeenCalledWith(mockAuth.currentUser, 'newpass123');
    expect(mockUpdateDoc).toHaveBeenCalledTimes(1);
  });

  it('rejects resetting another user password from client SDK instead of falsely succeeding', async () => {
    const res = await AttendanceStorage.resetUserPasswordWithAdminCheck({
      targetUserId: 'uid-piket-1',
      adminUsername: 'admin',
      adminPasswordPlain: 'oldpass123',
      newPasswordPlain: 'newpass123'
    });

    expect(res.success).toBe(false);
    expect(res.message).toContain('Firebase Auth Client SDK');
    expect(mockUpdatePassword).not.toHaveBeenCalled();
    expect(mockUpdateDoc).not.toHaveBeenCalled();
  });

  it('blocks username change and other-user password change in updateSystemUser under Firebase mode', async () => {
    const piket = AttendanceStorage.getSystemUsers().find(u => u.id === 'uid-piket-1')!;

    const renameRes = await AttendanceStorage.updateSystemUser({
      ...piket,
      username: 'gurupiket_baru'
    });
    expect(renameRes.success).toBe(false);
    expect(renameRes.message).toContain('Username tidak dapat diubah');

    const passRes = await AttendanceStorage.updateSystemUser(piket, 'newpass123');
    expect(passRes.success).toBe(false);
    expect(passRes.message).toContain('batasan Firebase Auth Client SDK');
    expect(mockUpdatePassword).not.toHaveBeenCalled();
  });

  it('soft-deletes user in Firebase mode, revokes active sessions immediately, and warns on username reuse', async () => {
    const delRes = AttendanceStorage.deleteSystemUser('uid-piket-1', 'admin');
    expect(delRes.success).toBe(true);

    // Hidden from active list
    expect(AttendanceStorage.getSystemUsers().some(u => u.id === 'uid-piket-1')).toBe(false);

    // Retained as archived record with isActive: false & activeSessions: []
    const archived = AttendanceStorage.getSystemUsers({ includeDeleted: true }).find(u => u.id === 'uid-piket-1');
    expect(archived).toBeDefined();
    expect(archived?.isActive).toBe(false);
    expect(archived?.deletedAt).toBeTruthy();
    expect(archived?.activeSessions).toEqual([]);

    // Active session immediately invalidated
    const sessionCheck = AttendanceStorage.validateActiveSession('uid-piket-1', 'sess-piket-1');
    expect(sessionCheck.isValid).toBe(false);

    // Firestore updated via setDoc (not hard-deleted)
    expect(mockSetDoc).toHaveBeenCalledTimes(1);
    expect(mockDeleteDoc).not.toHaveBeenCalled();

    // Attempting to re-add same username produces clear Firebase Auth warning
    const reAddRes = await AttendanceStorage.addSystemUser({
      username: 'gurupiket',
      plainPassword: 'password123',
      name: 'Piket Baru',
      role: 'guru_piket',
      permissions: ['view_overview'],
      isActive: true
    });
    expect(reAddRes.success).toBe(false);
    expect(reAddRes.message).toContain('Firebase Authentication');
    expect(mockCreateUserWithEmailAndPassword).not.toHaveBeenCalled();
  });

  it('authenticates when Firebase Auth UID matches system_users/{uid} and persists updated session to Firestore', async () => {
    const adminProfile = seedUsers()[0];
    mockSignInWithEmailAndPassword.mockResolvedValueOnce({
      user: { uid: 'uid-admin-1', email: 'admin@presensi.ekonomika.local' }
    });
    mockGetDocFromServer.mockResolvedValueOnce({
      exists: () => true,
      id: 'uid-admin-1',
      data: () => ({ ...adminProfile })
    });
    mockUpdateDoc.mockResolvedValueOnce(undefined);

    const res = await AttendanceStorage.authenticateUser('admin', 'admin123');

    expect(res.success).toBe(true);
    expect(res.user?.id).toBe('uid-admin-1');
    expect(res.session?.sessionId).toBeTruthy();
    expect(mockUpdateDoc).toHaveBeenCalledTimes(1);
    expect(mockUpdateDoc.mock.calls[0][0]).toEqual({ col: 'system_users', id: 'uid-admin-1' });
    expect(AttendanceStorage.getCurrentUserId()).toBe('uid-admin-1');
    expect(AttendanceStorage.getCurrentSessionId()).toBe(res.session?.sessionId);
  });

  it('rejects login and signs out when Firebase Auth UID has no matching system_users/{uid} doc even if username exists locally', async () => {
    mockSignInWithEmailAndPassword.mockResolvedValueOnce({
      user: { uid: 'uid-mismatched-999', email: 'admin@presensi.ekonomika.local' }
    });
    mockGetDocFromServer.mockResolvedValueOnce({
      exists: () => false,
      id: 'uid-mismatched-999',
      data: () => undefined
    });

    const res = await AttendanceStorage.authenticateUser('admin', 'admin123');

    expect(res.success).toBe(false);
    expect(res.message).toContain('uid-mismatched-999');
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockUpdateDoc).not.toHaveBeenCalled();
    expect(AttendanceStorage.getCurrentUserId()).toBeNull();
    expect(AttendanceStorage.getCurrentSessionId()).toBeNull();
  });

  it('rejects login and clears session when Firestore updateDoc fails with permission-denied', async () => {
    const adminProfile = seedUsers()[0];
    mockSignInWithEmailAndPassword.mockResolvedValueOnce({
      user: { uid: 'uid-admin-1', email: 'admin@presensi.ekonomika.local' }
    });
    mockGetDocFromServer.mockResolvedValueOnce({
      exists: () => true,
      id: 'uid-admin-1',
      data: () => ({ ...adminProfile })
    });
    mockUpdateDoc.mockRejectedValueOnce({ code: 'permission-denied', message: 'Missing or insufficient permissions.' });

    const res = await AttendanceStorage.authenticateUser('admin', 'admin123');

    expect(res.success).toBe(false);
    expect(res.message).toContain('izin ditolak');
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(AttendanceStorage.getCurrentUserId()).toBeNull();
    expect(AttendanceStorage.getCurrentSessionId()).toBeNull();
  });

  it('falls back to localStorage strictly by UID (never username) when Firestore is unavailable', async () => {
    mockSignInWithEmailAndPassword.mockResolvedValueOnce({
      user: { uid: 'uid-admin-1', email: 'admin@presensi.ekonomika.local' }
    });
    mockGetDocFromServer.mockRejectedValueOnce({ code: 'unavailable', message: 'offline' });
    mockGetDoc.mockRejectedValueOnce({ code: 'unavailable', message: 'offline' });
    mockUpdateDoc.mockRejectedValueOnce({ code: 'unavailable', message: 'offline' });

    const res = await AttendanceStorage.authenticateUser('admin', 'admin123');

    expect(res.success).toBe(true);
    expect(res.user?.id).toBe('uid-admin-1');
    expect(AttendanceStorage.getCurrentUserId()).toBe('uid-admin-1');
    expect(AttendanceStorage.getCurrentSessionId()).toBe(res.session?.sessionId);
  });
});
