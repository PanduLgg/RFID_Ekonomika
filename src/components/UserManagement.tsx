import React, { useState, useMemo, useEffect } from 'react';
import { SystemUser, Role } from '../types';
import { AttendanceStorage } from '../lib/storage';
import { useActionLock, useKeyedActionLock } from '../hooks/useActionLock';
import { 
  ALL_FEATURE_PERMISSIONS, 
  DEFAULT_ROLE_PERMISSIONS, 
  FeaturePermission, 
  getDefaultPermissionsForRole 
} from '../lib/permissions';
import {
  ShieldCheck,
  UserCheck,
  Search,
  Plus,
  Trash2,
  Edit3,
  KeyRound,
  Eye,
  EyeOff,
  X,
  Phone,
  Mail,
  User,
  Shield,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Lock,
  Info,
  Layers,
  CheckSquare,
  Square,
  GraduationCap,
  Smartphone,
  Laptop,
  Monitor,
  Tablet,
  Radio,
  PowerOff,
  Clock,
  Activity
} from 'lucide-react';
import { auth, db, isFirebaseConfigured } from '../lib/firebase';
import { collection, onSnapshot } from 'firebase/firestore';
import { TablePagination } from './TablePagination';
import { SortableTh, toggleSortState } from './ui/SortableTh';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';

interface UserManagementProps {
  showToast?: (msg: string) => void;
  currentUsername?: string;
  currentUserRole?: string;
}

export const UserManagement: React.FC<UserManagementProps> = ({
  showToast,
  currentUsername,
  currentUserRole
}) => {
  const isCurrentUserAdmin = currentUserRole === 'admin';
  const isOwnAccount = (user: SystemUser | null | undefined): boolean => {
    if (!user) return false;
    if (auth.currentUser && auth.currentUser.uid === user.id) return true;
    if (currentUsername && user.username.toLowerCase() === currentUsername.toLowerCase()) return true;
    return false;
  };
  const { toast } = useToast();
  const { confirm } = useConfirm();
  const notify = (msg: string) => {
    if (showToast) {
      showToast(msg);
    } else {
      toast.info(msg);
    }
  };
  const [users, setUsers] = useState<SystemUser[]>(() => AttendanceStorage.getSystemUsers());
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'admin' | 'guru_piket' | 'kesiswaan'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  // Modal States
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [editingUser, setEditingUser] = useState<SystemUser | null>(null);
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<SystemUser | null>(null);
  const [selectedUserForSessions, setSelectedUserForSessions] = useState<SystemUser | null>(null);

  // Reset Password Modal States
  const [resetModalUser, setResetModalUser] = useState<SystemUser | null>(null);
  const [adminVerifyPassword, setAdminVerifyPassword] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmNewPassword, setConfirmNewPassword] = useState<string>('');
  const [showAdminPassword, setShowAdminPassword] = useState<boolean>(false);
  const [showNewPassword, setShowNewPassword] = useState<boolean>(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState<boolean>(false);
  const [resetError, setResetError] = useState<string>('');
  const { isLocked: isSubmittingReset, runLocked: runResetLocked } = useActionLock();
  const { isLocked: isSavingForm, runLocked: runSaveFormLocked } = useActionLock();
  const { isLocked: isDeletingUser, runLocked: runDeleteUserLocked } = useActionLock(400);
  const { isKeyLocked: isSessionRevoking, runKeyLocked: runRevokeSessionLocked } = useKeyedActionLock(400);
  const { isKeyLocked: isStatusToggling, runKeyLocked: runToggleStatusLocked } = useKeyedActionLock(400);

  // Form States
  const [formName, setFormName] = useState<string>('');
  const [formUsername, setFormUsername] = useState<string>('');
  const [formPassword, setFormPassword] = useState<string>('');
  const [formRole, setFormRole] = useState<'admin' | 'guru_piket' | 'kesiswaan'>('guru_piket');
  const [formAllowedFeatures, setFormAllowedFeatures] = useState<string[]>([]);
  const [formPhone, setFormPhone] = useState<string>('');
  const [formEmail, setFormEmail] = useState<string>('');
  const [formIsActive, setFormIsActive] = useState<boolean>(true);
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [formError, setFormError] = useState<string>('');

  // Reload data
  const reloadData = () => {
    const updatedUsers = AttendanceStorage.getSystemUsers();
    setUsers(updatedUsers);
    if (selectedUserForSessions) {
      const refreshed = updatedUsers.find(u => u.id === selectedUserForSessions.id);
      setSelectedUserForSessions(refreshed || null);
    }
  };

  const handleRevokeSession = async (userId: string, sessionId: string, deviceName?: string) => {
    const confirmed = await confirm({
      title: 'Putus Sesi Perangkat',
      message: `Putus sesi dan keluarkan perangkat "${deviceName || 'Perangkat ini'}"?`,
      description: 'Perangkat tersebut akan langsung dikeluarkan dan harus login kembali untuk mengakses dashboard.',
      confirmLabel: 'Ya, Putus Sesi',
      variant: 'warning'
    });
    if (!confirmed) return;

    void runRevokeSessionLocked(sessionId, () => {
      const res = AttendanceStorage.revokeUserSession(userId, sessionId);
      if (res.success) {
        notify(`Sesi perangkat ${deviceName || ''} berhasil diputus.`);
        reloadData();
      } else {
        notify(res.message);
      }
    });
  };

  const getDeviceIcon = (deviceType?: string) => {
    switch (deviceType) {
      case 'mobile':
        return <Smartphone className="w-4 h-4 text-emerald-400" />;
      case 'tablet':
        return <Tablet className="w-4 h-4 text-cyan-400" />;
      case 'desktop':
      default:
        return <Laptop className="w-4 h-4 text-indigo-400" />;
    }
  };

  const calculateRemainingMinutes = (loginAt: string) => {
    const ONE_HOUR_MS = 60 * 60 * 1000;
    const loginTime = new Date(loginAt).getTime();
    const elapsed = Date.now() - loginTime;
    const remaining = Math.max(0, Math.floor((ONE_HOUR_MS - elapsed) / 60000));
    return remaining;
  };

  useEffect(() => {
    reloadData();

    let unsubFirestore: (() => void) | undefined;
    if (isFirebaseConfigured) {
      try {
        unsubFirestore = onSnapshot(collection(db, 'system_users'), (snapshot) => {
          if (!snapshot.empty) {
            const list: SystemUser[] = [];
            snapshot.forEach(docSnap => {
              const u = docSnap.data() as SystemUser;
              list.push({ ...u, id: docSnap.id });
            });
            setUsers(list.filter(u => !u.deletedAt));
            localStorage.setItem('rfid_app_system_users_v1', JSON.stringify(list));
          }
        }, (err) => {
          console.warn('UserManagement onSnapshot note:', err);
        });
      } catch (e) {
        console.warn('UserManagement Firestore subscription note:', e);
      }
    }

    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === 'rfid_app_system_users_v1') {
        reloadData();
      }
    };
    window.addEventListener('storage', handleStorageSync);

    const unsubBroadcast = AttendanceStorage.onSyncEvent((event) => {
      if (event === 'USERS_UPDATED') {
        reloadData();
      }
    });

    return () => {
      if (unsubFirestore) unsubFirestore();
      window.removeEventListener('storage', handleStorageSync);
      if (unsubBroadcast) unsubBroadcast();
    };
  }, []);

  const openResetPasswordModal = (user: SystemUser) => {
    if (!isCurrentUserAdmin && user.role === 'admin') {
      notify('Hanya Administrator yang berhak mereset kata sandi akun Admin.');
      return;
    }
    setResetModalUser(user);
    setAdminVerifyPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    setResetError('');
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    if (!resetModalUser) return;

    if (!isCurrentUserAdmin && resetModalUser.role === 'admin') {
      setResetError('Hanya Administrator yang berhak mereset kata sandi akun Admin.');
      return;
    }

    if (!adminVerifyPassword.trim()) {
      setResetError('Kata sandi Administrator Anda wajib diisi untuk verifikasi!');
      return;
    }
    if (!newPassword.trim() || newPassword.trim().length < 6) {
      setResetError('Kata sandi baru minimal 6 karakter (syarat autentikasi Firebase)!');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setResetError('Konfirmasi kata sandi baru tidak cocok!');
      return;
    }

    await runResetLocked(async () => {
      try {
        const adminUser = currentUsername || 'admin';
        const res = await AttendanceStorage.resetUserPasswordWithAdminCheck({
          targetUserId: resetModalUser.id,
          adminUsername: adminUser,
          adminPasswordPlain: adminVerifyPassword.trim(),
          newPasswordPlain: newPassword.trim()
        });

        if (res.success) {
          notify(res.message);
          setResetModalUser(null);
          reloadData();
        } else {
          setResetError(res.message);
        }
      } catch (err) {
        console.error('Reset password error:', err);
        setResetError('Terjadi kendala saat memperbarui kata sandi.');
      }
    });
  };

  // Table Sort State
  type UserSortKey = 'name' | 'role' | 'sessions' | 'status' | 'lastLogin';
  const [sortConfig, setSortConfig] = useState<{ key: UserSortKey; dir: 'asc' | 'desc' }>({ key: 'name', dir: 'asc' });

  const handleSort = (key: string) => {
    setSortConfig(prev => toggleSortState(prev.key, prev.dir, key as UserSortKey, ['lastLogin', 'sessions']));
    setCurrentPage(1);
  };

  // Filtered users
  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = users.filter(u => {
      const matchSearch =
        !q ||
        (u.name && u.name.toLowerCase().includes(q)) ||
        (u.username && u.username.toLowerCase().includes(q)) ||
        (u.phone && u.phone.toLowerCase().includes(q)) ||
        (u.email && u.email.toLowerCase().includes(q));

      const matchRole = roleFilter === 'ALL' || u.role === roleFilter;
      const matchStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'ACTIVE' && u.isActive) ||
        (statusFilter === 'INACTIVE' && !u.isActive);

      return matchSearch && matchRole && matchStatus;
    });

    return list.sort((a, b) => {
      let comparison = 0;
      switch (sortConfig.key) {
        case 'name':
          comparison = (a.name || '').localeCompare(b.name || '', 'id');
          break;
        case 'role':
          comparison = (a.role || '').localeCompare(b.role || '');
          break;
        case 'sessions': {
          const countA = a.activeSessions?.length || 0;
          const countB = b.activeSessions?.length || 0;
          comparison = countA - countB;
          break;
        }
        case 'status': {
          const statusA = a.isActive ? 1 : 0;
          const statusB = b.isActive ? 1 : 0;
          comparison = statusA - statusB;
          break;
        }
        case 'lastLogin': {
          if (!a.lastLogin && !b.lastLogin) comparison = 0;
          else if (!a.lastLogin) comparison = -1;
          else if (!b.lastLogin) comparison = 1;
          else comparison = a.lastLogin.localeCompare(b.lastLogin);
          break;
        }
        default:
          comparison = 0;
      }
      return sortConfig.dir === 'desc' ? -comparison : comparison;
    });
  }, [users, searchQuery, roleFilter, statusFilter, sortConfig]);

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, roleFilter, statusFilter, sortConfig]);

  const paginatedUsers = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredUsers.slice(start, start + pageSize);
  }, [filteredUsers, currentPage, pageSize]);

  // Statistics
  const totalUsers = users.length;
  const totalAdmins = users.filter(u => u.role === 'admin' && u.isActive).length;
  const totalPikets = users.filter(u => u.role === 'guru_piket' && u.isActive).length;
  const totalKesiswaan = users.filter(u => u.role === 'kesiswaan' && u.isActive).length;
  const totalInactive = users.filter(u => !u.isActive).length;

  // Open Add Modal
  const openAddModal = () => {
    setEditingUser(null);
    setFormName('');
    setFormUsername('');
    setFormPassword('');
    setFormRole('guru_piket');
    setFormAllowedFeatures(DEFAULT_ROLE_PERMISSIONS.guru_piket);
    setFormPhone('');
    setFormEmail('');
    setFormIsActive(true);
    setShowPassword(false);
    setFormError('');
    setIsAddModalOpen(true);
  };

  // Open Edit Modal
  const openEditModal = (user: SystemUser) => {
    if (!isCurrentUserAdmin && user.role === 'admin') {
      notify('Hanya Administrator yang berhak mengedit akun Admin.');
      return;
    }
    setEditingUser(user);
    setFormName(user.name);
    setFormUsername(user.username);
    setFormPassword(''); // blank to keep current password unless changed
    setFormRole(user.role as 'admin' | 'guru_piket' | 'kesiswaan');
    const existingFeatures = Array.isArray(user.permissions) && user.permissions.length > 0
      ? user.permissions
      : (Array.isArray(user.allowedFeatures) && user.allowedFeatures.length > 0
          ? user.allowedFeatures
          : getDefaultPermissionsForRole(user.role as 'admin' | 'guru_piket' | 'kesiswaan'));
    setFormAllowedFeatures(existingFeatures);
    setFormPhone(user.phone || '');
    setFormEmail(user.email || '');
    setFormIsActive(user.isActive);
    setShowPassword(false);
    setFormError('');
    setIsAddModalOpen(true);
  };

  // Handle Role Change in Form
  const handleRoleChange = (newRole: 'admin' | 'guru_piket' | 'kesiswaan') => {
    setFormRole(newRole);
    // Apply default role permissions preset when changing role
    setFormAllowedFeatures(getDefaultPermissionsForRole(newRole));
  };

  // Toggle single permission
  const handleTogglePermission = (permissionKey: FeaturePermission) => {
    setFormAllowedFeatures(prev => {
      if (prev.includes(permissionKey)) {
        return prev.filter(k => k !== permissionKey);
      } else {
        return [...prev, permissionKey];
      }
    });
  };

  // Preset permissions handlers
  const applyAllPermissions = () => {
    setFormAllowedFeatures(ALL_FEATURE_PERMISSIONS.map(p => p.id));
  };

  const applyPiketPermissions = () => {
    setFormAllowedFeatures(DEFAULT_ROLE_PERMISSIONS.guru_piket);
  };

  const applyKesiswaanPermissions = () => {
    setFormAllowedFeatures(DEFAULT_ROLE_PERMISSIONS.kesiswaan);
  };

  const clearAllPermissions = () => {
    setFormAllowedFeatures([]);
  };

  // Handle Save Form
  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!isCurrentUserAdmin && formRole === 'admin') {
      setFormError('Hanya Administrator yang berhak memberikan hak akses Super Admin.');
      return;
    }

    if (!isCurrentUserAdmin && editingUser?.role === 'admin') {
      setFormError('Hanya Administrator yang berhak mengubah data akun Admin.');
      return;
    }

    const cleanUsername = formUsername.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
    if (!cleanUsername) {
      setFormError('Nama pengguna tidak valid! Gunakan kombinasi huruf kecil, angka, titik, atau garis bawah.');
      return;
    }

    if (!formName.trim()) {
      setFormError('Nama lengkap pengguna wajib diisi!');
      return;
    }

    // Role admin must always have permissions
    const finalAllowedFeatures = formRole === 'admin' 
      ? ALL_FEATURE_PERMISSIONS.map(p => p.id)
      : (formAllowedFeatures.length > 0 ? formAllowedFeatures : getDefaultPermissionsForRole(formRole));

    if (!editingUser && (!formPassword || formPassword.trim().length < 6)) {
      setFormError('Kata sandi minimal harus terdiri dari 6 karakter (syarat autentikasi Firebase).');
      return;
    }

    await runSaveFormLocked(async () => {
      try {
        if (!editingUser) {
          // Create new user
          const res = await AttendanceStorage.addSystemUser({
            username: cleanUsername,
            plainPassword: formPassword.trim(),
            name: formName.trim(),
            role: formRole,
            permissions: finalAllowedFeatures,
            allowedFeatures: finalAllowedFeatures,
            phone: formPhone.trim() || undefined,
            email: formEmail.trim() || undefined,
            isActive: formIsActive
          });

          if (!res.success) {
            setFormError(res.message);
            return;
          }

          notify(`${res.message}`);
          setIsAddModalOpen(false);
          reloadData();
        } else {
          // Update existing user (preserves document ID, hashes password if provided, removes plaintext password via deleteField)
          const res = await AttendanceStorage.updateSystemUser({
            ...editingUser,
            username: cleanUsername,
            name: formName.trim(),
            role: formRole,
            permissions: finalAllowedFeatures,
            allowedFeatures: finalAllowedFeatures,
            phone: formPhone.trim() || undefined,
            email: formEmail.trim() || undefined,
            isActive: formIsActive
          }, formPassword.trim() || undefined);

          if (!res.success) {
            setFormError(res.message);
            return;
          }

          notify(`${res.message}`);
          setIsAddModalOpen(false);
          reloadData();
        }
      } catch (err) {
        console.error('Save user error:', err);
        setFormError('Terjadi kendala saat menyimpan akun pengguna.');
      }
    });
  };

  // Handle Toggle Active Status
  const handleToggleStatus = (user: SystemUser) => {
    void runToggleStatusLocked(user.id, () => {
      if (!isCurrentUserAdmin && user.role === 'admin') {
        notify('Hanya Administrator yang berhak mengubah status akun Admin.');
        return;
      }
      const res = AttendanceStorage.toggleUserStatus(user.id, currentUsername);
      if (!res.success) {
        notify(`${res.message}`);
      } else {
        notify(`${res.message}`);
        reloadData();
      }
    });
  };

  // Handle Confirm Delete User
  const handleConfirmDelete = () => {
    void runDeleteUserLocked(() => {
      if (!deleteConfirmUser) return;
      if (!isCurrentUserAdmin && deleteConfirmUser.role === 'admin') {
        notify('Hanya Administrator yang berhak menghapus akun Admin.');
        setDeleteConfirmUser(null);
        return;
      }
      const res = AttendanceStorage.deleteSystemUser(deleteConfirmUser.id, currentUsername);
      if (!res.success) {
        notify(`${res.message}`);
      } else {
        notify(`${res.message}`);
        reloadData();
      }
      setDeleteConfirmUser(null);
    });
  };

  // Format date helper
  const formatDateTime = (isoString?: string) => {
    if (!isoString) return '-';
    try {
      const date = new Date(isoString);
      return date.toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return isoString;
    }
  };

  return (
    <div className="space-y-5 animate-view-fade text-left">
      
      {/* Page Header (Unboxed directly on canvas) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Manajemen Akun & Kontrol Hak Akses Fitur
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Admin dapat mengontrol dan mengaktifkan/menonaktifkan fitur apa saja yang dapat diakses oleh setiap akun pengguna (Guru Piket, Kesiswaan & BK).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={reloadData}
            className="p-2.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg border border-slate-300 dark:border-slate-700 transition-colors cursor-pointer shadow-xs"
            title="Refresh Data Akun"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <button
            onClick={openAddModal}
            className="h-10 px-4 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm rounded-lg shadow-sm transition-all cursor-pointer flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Akun Baru</span>
          </button>
        </div>
      </div>

      {/* 5 Overview Metric Cards (Separated into independent responsive grid) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        <div className="ui-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Total Akun</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <User className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-1">
            <p className="text-2xl sm:text-3xl font-mono tabular-nums font-bold text-slate-900 dark:text-white">{totalUsers}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Tersimpan Permanen</p>
          </div>
        </div>

        <div className="ui-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Super Admin</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-1">
            <p className="text-2xl sm:text-3xl font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">{totalAdmins}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Akses Penuh Fitur</p>
          </div>
        </div>

        <div className="ui-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Guru Piket</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-1">
            <p className="text-2xl sm:text-3xl font-mono tabular-nums font-bold text-slate-900 dark:text-white">{totalPikets}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Monitoring & Absensi</p>
          </div>
        </div>

        <div className="ui-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Kesiswaan & BK</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <GraduationCap className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-1">
            <p className="text-2xl sm:text-3xl font-mono tabular-nums font-bold text-slate-900 dark:text-white">{totalKesiswaan}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Tindak Lanjut & Rekap</p>
          </div>
        </div>

        <div className="ui-card p-5 flex flex-col justify-between col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Nonaktif</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Lock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-1">
            <p className="text-2xl sm:text-3xl font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400">{totalInactive}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Login Ditangguhkan</p>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="ui-card p-4 flex flex-col md:flex-row items-center justify-between gap-3">
        {/* Search Input with proper pl-10 to never overlap icon */}
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Cari nama, nama pengguna, kontak..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="ui-input w-full pl-10 pr-9 text-xs"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white text-xs cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Role & Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          {/* Role Filter */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 px-2 uppercase">Peran:</span>
            <button
              onClick={() => setRoleFilter('ALL')}
              className={`px-2.5 py-1 rounded-md font-semibold text-xs transition-colors cursor-pointer ${
                roleFilter === 'ALL' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Semua
            </button>
            <button
              onClick={() => setRoleFilter('admin')}
              className={`px-2.5 py-1 rounded-md font-semibold text-xs transition-colors cursor-pointer ${
                roleFilter === 'admin' ? 'bg-blue-600 text-white shadow-xs font-bold' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Admin
            </button>
            <button
              onClick={() => setRoleFilter('guru_piket')}
              className={`px-2.5 py-1 rounded-md font-semibold text-xs transition-colors cursor-pointer ${
                roleFilter === 'guru_piket' ? 'bg-blue-600 text-white shadow-xs font-bold' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Guru Piket
            </button>
            <button
              onClick={() => setRoleFilter('kesiswaan')}
              className={`px-2.5 py-1 rounded-md font-semibold text-xs transition-colors cursor-pointer ${
                roleFilter === 'kesiswaan' ? 'bg-blue-600 text-white shadow-xs font-bold' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Kesiswaan
            </button>
          </div>

          {/* Status Filter */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 px-2 uppercase">Status:</span>
            <button
              onClick={() => setStatusFilter('ALL')}
              className={`px-2 py-1 rounded-md font-semibold text-xs transition-colors cursor-pointer ${
                statusFilter === 'ALL' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Semua
            </button>
            <button
              onClick={() => setStatusFilter('ACTIVE')}
              className={`px-2 py-1 rounded-md font-semibold text-xs transition-colors cursor-pointer ${
                statusFilter === 'ACTIVE' ? 'bg-emerald-600 text-white shadow-xs font-bold' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Aktif
            </button>
            <button
              onClick={() => setStatusFilter('INACTIVE')}
              className={`px-2 py-1 rounded-md font-semibold text-xs transition-colors cursor-pointer ${
                statusFilter === 'INACTIVE' ? 'bg-rose-600 text-white shadow-xs font-bold' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Nonaktif
            </button>
          </div>
        </div>
      </div>

      {/* Users Table */}
      <div className="ui-card overflow-hidden">
        <div className="w-full overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[720px] text-left text-xs text-slate-700 dark:text-slate-200">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-[11px] uppercase tracking-wider text-slate-600 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-700/80">
              <tr>
                <SortableTh sortKey="name" currentSortKey={sortConfig.key} currentSortDir={sortConfig.dir} onSort={handleSort}>Pengguna & Akun</SortableTh>
                <SortableTh sortKey="role" currentSortKey={sortConfig.key} currentSortDir={sortConfig.dir} onSort={handleSort}>Peran (Role)</SortableTh>
                <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Hak Akses Fitur</th>
                <SortableTh sortKey="sessions" currentSortKey={sortConfig.key} currentSortDir={sortConfig.dir} onSort={handleSort}>Perangkat Aktif (Maks 2)</SortableTh>
                <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Kontak</th>
                <SortableTh sortKey="status" currentSortKey={sortConfig.key} currentSortDir={sortConfig.dir} onSort={handleSort}>Status Akun</SortableTh>
                <SortableTh sortKey="lastLogin" currentSortKey={sortConfig.key} currentSortDir={sortConfig.dir} onSort={handleSort}>Terakhir Login</SortableTh>
                <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700/60 font-medium">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400 dark:text-slate-500">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <User className="w-8 h-8 text-slate-300 dark:text-slate-600" />
                      <p className="font-bold text-slate-700 dark:text-slate-300">Tidak ada akun pengguna yang cocok</p>
                      <p className="text-xs text-slate-500">Coba ubah kata kunci pencarian atau filter status.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedUsers.map((user) => {
                  const isCurrent = currentUsername && user.username.toLowerCase() === currentUsername.toLowerCase();
                  const isAdmin = user.role === 'admin';
                  const isKesiswaan = user.role === 'kesiswaan';
                  const isTargetAdmin = user.role === 'admin';
                  const canManageTarget = isCurrentUserAdmin || !isTargetAdmin;
                  
                  const activePermissions = Array.isArray(user.allowedFeatures) && user.allowedFeatures.length > 0
                    ? user.allowedFeatures
                    : getDefaultPermissionsForRole(user.role as 'admin' | 'guru_piket' | 'kesiswaan');

                  const validActiveSessions = (user.activeSessions || []).filter(s => {
                    const loginTime = new Date(s.loginAt).getTime();
                    return (Date.now() - loginTime) < (60 * 60 * 1000);
                  });

                  return (
                    <tr key={user.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      {/* Name & Username */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
                        <div className="flex items-center gap-3">
                          <div className={`w-9 h-9 rounded-lg flex items-center justify-center font-bold text-sm shrink-0 border ${
                            isAdmin 
                              ? 'bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-500/20' 
                              : isKesiswaan
                              ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-500/20'
                              : 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20'
                          }`}>
                            {user.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900 dark:text-white text-xs">{user.name}</span>
                              {isCurrent && (
                                <span className="inline-flex items-center whitespace-nowrap shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/50">
                                  Akun Anda
                                </span>
                              )}
                            </div>
                            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">@{user.username}</span>
                          </div>
                        </div>
                      </td>

                      {/* Role Badge */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap">
                        {isAdmin ? (
                          <span className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Administrator</span>
                          </span>
                        ) : isKesiswaan ? (
                          <span className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/50">
                            <GraduationCap className="w-3.5 h-3.5" />
                            <span>Kesiswaan & BK</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/50">
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Guru Piket</span>
                          </span>
                        )}
                      </td>

                      {/* Allowed Features - Standardized 1-2 pill neat layout */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap">
                        {isAdmin ? (
                          <span className="inline-flex items-center whitespace-nowrap shrink-0 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            Semua Fitur Diizinkan
                          </span>
                        ) : (
                          <span className="inline-flex items-center whitespace-nowrap shrink-0 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/50 font-mono">
                            {activePermissions.length} Fitur Diizinkan
                          </span>
                        )}
                      </td>

                      {/* Active Devices & Sessions */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
                        <button
                          onClick={() => setSelectedUserForSessions(user)}
                          className="flex flex-col gap-1 text-left p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors cursor-pointer border border-transparent hover:border-slate-200 dark:hover:border-slate-700 group"
                          title="Klik untuk melihat detail & putus sesi perangkat"
                        >
                          <div className="flex items-center gap-1.5">
                            <Radio className={`w-3.5 h-3.5 ${
                              validActiveSessions.length > 0 ? 'text-emerald-500 animate-pulse' : 'text-slate-400'
                            }`} />
                            <span className={`text-xs font-bold font-mono inline-flex items-center whitespace-nowrap shrink-0 ${
                              validActiveSessions.length >= 2 
                                ? 'text-amber-600 dark:text-amber-400' 
                                : validActiveSessions.length === 1 
                                ? 'text-emerald-600 dark:text-emerald-400' 
                                : 'text-slate-500'
                            }`}>
                              {validActiveSessions.length} / 2 Sesi Aktif
                            </span>
                          </div>
                          {validActiveSessions.length > 0 ? (
                            <div className="flex flex-wrap items-center gap-1">
                              {validActiveSessions.map((s, idx) => (
                                <span key={s.sessionId || idx} className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-[10px] text-slate-700 dark:text-slate-300">
                                  {getDeviceIcon(s.deviceType)}
                                  <span className="truncate max-w-[100px]">{s.browser || 'Browser'} ({s.os || 'OS'})</span>
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">Tidak ada perangkat aktif</span>
                          )}
                        </button>
                      </td>

                      {/* Phone & Email */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
                        <div className="space-y-0.5">
                          {user.phone ? (
                            <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium text-xs font-mono">
                              <Phone className="w-3 h-3 text-slate-400" />
                              <span>{user.phone}</span>
                            </div>
                          ) : null}
                          {user.email ? (
                            <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 text-xs">
                              <Mail className="w-3 h-3 text-slate-400" />
                              <span className="truncate max-w-[130px]">{user.email}</span>
                            </div>
                          ) : null}
                          {!user.phone && !user.email && (
                            <span className="text-slate-400 text-xs">-</span>
                          )}
                        </div>
                      </td>

                      {/* Status Toggle */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            if (!canManageTarget) {
                              notify('Hanya Administrator yang berhak mengubah status akun Admin.');
                              return;
                            }
                            handleToggleStatus(user);
                          }}
                          disabled={Boolean(isCurrent) || !canManageTarget || isStatusToggling(user.id)}
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 px-2.5 py-1 rounded-full text-xs font-bold border transition-all ${
                            !canManageTarget
                              ? 'opacity-40 cursor-not-allowed bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700'
                              : isCurrent
                              ? 'opacity-60 cursor-not-allowed bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700'
                              : user.isActive
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 cursor-pointer'
                              : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/30 hover:bg-rose-100 cursor-pointer'
                          }`}
                          title={
                            !canManageTarget
                              ? 'Hanya Administrator yang dapat mengubah status akun Admin'
                              : isCurrent
                              ? 'Tidak dapat mengubah status akun sendiri'
                              : 'Klik untuk Ubah Status'
                          }
                        >
                          {user.isActive ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              <span>Aktif</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                              <span>Nonaktif</span>
                            </>
                          )}
                        </button>
                      </td>

                      {/* Last Login */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-slate-500 dark:text-slate-400 text-xs font-mono whitespace-nowrap">
                        {formatDateTime(user.lastLogin)}
                      </td>

                      {/* Actions: Edit, Reset Password (Amber Key), Delete (Device Sessions accessible via Column 4 badge) */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (!canManageTarget) {
                                notify('Hanya Administrator yang berhak mengedit akun Admin.');
                                return;
                              }
                              openEditModal(user);
                            }}
                            disabled={!canManageTarget}
                            className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-colors ${
                              !canManageTarget
                                ? 'opacity-40 cursor-not-allowed bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-800'
                                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer'
                            }`}
                            title={!canManageTarget ? 'Hanya Admin yang dapat mengedit akun Admin' : 'Edit Data & Hak Akses Fitur'}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => {
                              if (!canManageTarget) {
                                notify('Hanya Administrator yang berhak mereset kata sandi akun Admin.');
                                return;
                              }
                              openResetPasswordModal(user);
                            }}
                            disabled={!canManageTarget}
                            className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-colors ${
                              !canManageTarget
                                ? 'opacity-40 cursor-not-allowed bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-800'
                                : 'bg-amber-50 dark:bg-amber-500/10 hover:bg-amber-100 dark:hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-500/30 cursor-pointer'
                            }`}
                            title={!canManageTarget ? 'Hanya Admin yang dapat mereset kata sandi akun Admin' : 'Reset Kata Sandi'}
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => {
                              if (!canManageTarget) {
                                notify('Hanya Administrator yang berhak menghapus akun Admin.');
                                return;
                              }
                              setDeleteConfirmUser(user);
                            }}
                            disabled={Boolean(isCurrent) || !canManageTarget}
                            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                              isCurrent || !canManageTarget
                                ? 'bg-slate-100 dark:bg-slate-800/40 text-slate-400 border border-slate-200 dark:border-slate-800 cursor-not-allowed opacity-40'
                                : 'bg-white dark:bg-slate-800 hover:bg-rose-600 text-rose-600 dark:text-rose-400 hover:text-white border border-slate-200 dark:border-slate-700 cursor-pointer'
                            }`}
                            title={
                              !canManageTarget
                                ? 'Hanya Admin yang dapat menghapus akun Admin'
                                : isCurrent
                                ? 'Tidak dapat menghapus akun Anda sendiri'
                                : 'Hapus Akun'
                            }
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          currentPage={currentPage}
          totalItems={filteredUsers.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          itemName="pengguna"
        />
      </div>

      {/* ADD / EDIT USER MODAL WITH FEATURE PERMISSIONS */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-view-fade overflow-y-auto">
          <div className="bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-slate-100 max-w-2xl w-full rounded-2xl shadow-2xl relative my-8 max-h-[90vh] flex flex-col overflow-hidden text-left">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                  {editingUser ? <Edit3 className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                    {editingUser ? 'Edit Akun & Kontrol Hak Akses Fitur' : 'Tambah Akun Pengguna Baru'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {editingUser
                      ? 'Perbarui profil, kata sandi, dan atur izin fitur yang boleh diakses akun ini'
                      : 'Daftarkan akun login baru dan konfigurasikan hak akses fiturnya'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mx-6 mt-4 p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-500/30 rounded-lg text-rose-700 dark:text-rose-300 text-xs font-semibold leading-relaxed flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveForm} className="flex flex-col flex-1 overflow-hidden">
              <div className="px-6 py-5 space-y-4 overflow-y-auto">
                {/* Full Name */}
                <div>
                  <label className="ui-label block mb-1.5">
                    Nama Lengkap & Gelar <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      placeholder="Contoh: Ahmad Fauzi, S.Kom. atau Petugas Piket 1"
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      className="ui-input w-full pl-10 pr-3 text-xs"
                    />
                  </div>
                </div>

                {/* Username & Role Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="ui-label block mb-1.5">
                      Nama Pengguna <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <span className="text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-xs">@</span>
                      <input
                        type="text"
                        required
                        disabled={Boolean(editingUser && isFirebaseConfigured)}
                        placeholder="nama_pengguna"
                        value={formUsername}
                        onChange={(e) => setFormUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                        className="ui-input w-full pl-8 pr-3 text-xs font-mono disabled:opacity-60 disabled:cursor-not-allowed"
                      />
                    </div>
                    {editingUser && isFirebaseConfigured && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        Username terkunci di mode Firebase Auth agar tetap sinkron dengan akun login.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="ui-label block mb-1.5">
                      Peran (Role) Utama <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={formRole}
                      onChange={(e) => handleRoleChange(e.target.value as 'admin' | 'guru_piket' | 'kesiswaan')}
                      className="ui-input w-full text-xs font-semibold cursor-pointer"
                    >
                      <option value="guru_piket">Guru Piket (Monitoring & Absen)</option>
                      <option value="kesiswaan">Kesiswaan & BK (Tindak Lanjut & Rekap)</option>
                      {isCurrentUserAdmin && (
                        <option value="admin">Super Administrator (Akses Penuh)</option>
                      )}
                    </select>
                  </div>
                </div>

                {/* Password */}
                {(!editingUser || !isFirebaseConfigured) ? (
                  <div>
                    <label className="ui-label block mb-1.5">
                      Kata Sandi {editingUser ? <span className="text-slate-400 font-normal">(Kosongkan jika tidak ingin mengubah)</span> : <span className="text-rose-500">*</span>}
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        placeholder={editingUser ? 'Ketik kata sandi baru (min. 6 karakter)...' : 'Masukkan kata sandi minimal 6 karakter'}
                        value={formPassword}
                        onChange={(e) => setFormPassword(e.target.value)}
                        required={!editingUser}
                        minLength={editingUser ? undefined : 6}
                        className="ui-input w-full pl-10 pr-10 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/80 rounded-md text-xs text-slate-600 dark:text-slate-400">
                    {isOwnAccount(editingUser)
                      ? 'Untuk mengganti kata sandi akun Anda sendiri, gunakan tombol "Ubah Kata Sandi" (ikon kunci) pada tabel pengguna agar terverifikasi ke Firebase Auth.'
                      : 'Kata sandi akun pengguna lain tidak dapat diubah langsung dari browser (batasan Firebase Auth Client SDK). Ubah melalui Firebase Console (Authentication -> Users).'}
                  </div>
                )}

                {/* Phone & Email Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="ui-label block mb-1.5">
                      No. WhatsApp / HP <span className="text-slate-400 font-normal">(Opsional)</span>
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        placeholder="081234567890"
                        value={formPhone}
                        onChange={(e) => setFormPhone(e.target.value)}
                        className="ui-input w-full pl-10 pr-3 text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="ui-label block mb-1.5">
                      Alamat Email <span className="text-slate-400 font-normal">(Opsional)</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="email"
                        placeholder="nama@sekolah.sch.id"
                        value={formEmail}
                        onChange={(e) => setFormEmail(e.target.value)}
                        className="ui-input w-full pl-10 pr-3 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Status Toggle */}
                <div>
                  <label className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/80 rounded-xl cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                    <input
                      type="checkbox"
                      checked={formIsActive}
                      onChange={(e) => setFormIsActive(e.target.checked)}
                      className="ui-checkbox cursor-pointer"
                    />
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">Status Akun Aktif</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Pengguna dapat login dan mengakses fitur sesuai izin yang diberikan.</p>
                    </div>
                  </label>
                </div>

                {/* FEATURE PERMISSIONS CONTROL SECTION */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Layers className="w-4 h-4 text-blue-500" />
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                        Kontrol Hak Akses Fitur ({formAllowedFeatures.length} Dipilih)
                      </h4>
                    </div>

                    {/* Preset Buttons */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={applyAllPermissions}
                        className="px-2 py-1 bg-blue-50 dark:bg-blue-500/10 hover:bg-blue-100 dark:hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 text-[10px] font-bold rounded-md border border-blue-200 dark:border-blue-500/30 transition-colors cursor-pointer"
                      >
                        Pilih Semua
                      </button>
                      <button
                        type="button"
                        onClick={applyPiketPermissions}
                        className="px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-bold rounded-md border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                      >
                        Default Piket
                      </button>
                      <button
                        type="button"
                        onClick={applyKesiswaanPermissions}
                        className="px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-bold rounded-md border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                      >
                        Default Kesiswaan
                      </button>
                      <button
                        type="button"
                        onClick={clearAllPermissions}
                        className="px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 text-[10px] font-bold rounded-md border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                      >
                        Kosongkan
                      </button>
                    </div>
                  </div>

                  {formRole === 'admin' ? (
                    <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/30 rounded-xl text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2.5">
                      <ShieldCheck className="w-5 h-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>Akun Administrator otomatis memiliki akses tanpa batas ke semua fitur sistem.</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto p-1">
                      {ALL_FEATURE_PERMISSIONS.map((permission) => {
                        const isChecked = formAllowedFeatures.includes(permission.id);
                        return (
                          <div
                            key={permission.id}
                            onClick={() => handleTogglePermission(permission.id)}
                            className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-start gap-2.5 ${
                              isChecked
                                ? 'bg-blue-50/60 dark:bg-blue-950/30 border-blue-300 dark:border-blue-500/50 text-slate-900 dark:text-white'
                                : 'bg-slate-50/50 dark:bg-slate-800/30 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                          >
                            <div className="mt-0.5 shrink-0">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {}}
                                className="ui-checkbox cursor-pointer"
                              />
                            </div>
                            <div className="min-w-0">
                              <p className={`text-xs font-bold truncate ${isChecked ? 'text-blue-700 dark:text-blue-300' : 'text-slate-800 dark:text-slate-200'}`}>
                                {permission.label}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                                {permission.description}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  disabled={isSavingForm}
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingForm}
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-sm transition-colors cursor-pointer"
                >
                  {isSavingForm ? 'Menyimpan...' : editingUser ? 'Simpan Perubahan' : 'Simpan Akun Baru'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteConfirmUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-view-fade">
          <div className="bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 max-w-sm w-full p-6 space-y-4 rounded-2xl shadow-2xl text-center text-slate-900 dark:text-slate-100">
            <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">Hapus Akun Pengguna?</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                Apakah Anda yakin ingin menghapus akun <span className="font-bold text-slate-900 dark:text-white">"{deleteConfirmUser.name}"</span> (@{deleteConfirmUser.username})?
              </p>
              {isFirebaseConfigured && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/30 rounded-md p-2.5 mt-3 text-left leading-relaxed">
                  Akun akan langsung dihapus dari daftar aktif dan seluruh sesi loginnya diputus. Untuk membebaskan username secara permanen agar bisa didaftarkan ulang, hapus juga akun ini di Firebase Console (Authentication).
                </p>
              )}
            </div>
            <div className="flex items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmUser(null)}
                disabled={isDeletingUser}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeletingUser}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg shadow-sm transition-colors cursor-pointer"
              >
                {isDeletingUser ? 'Menghapus...' : 'Ya, Hapus Akun'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE SESSIONS & DEVICE DETECTION MODAL */}
      {selectedUserForSessions && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-view-fade">
          <div className="bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 max-w-lg w-full rounded-2xl shadow-2xl text-slate-900 dark:text-slate-100 overflow-hidden flex flex-col max-h-[90vh] text-left">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400">
                  <Monitor className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">Deteksi Perangkat & Sesi Login</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Akun: <span className="font-bold text-slate-900 dark:text-white">{selectedUserForSessions.name}</span> (@{selectedUserForSessions.username})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedUserForSessions(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-4 overflow-y-auto">
              {/* Rule Policy Banner */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/80 flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold text-slate-900 dark:text-white">Kebijakan Multi-Device & Sesi 1 Jam:</p>
                  <p className="text-slate-600 dark:text-slate-400 text-xs leading-relaxed">
                    Setiap akun dibatasi maksimal <span className="text-emerald-600 dark:text-emerald-400 font-bold">2 perangkat aktif</span> bersamaan dengan durasi sesi <span className="text-emerald-600 dark:text-emerald-400 font-bold">maksimal 1 jam</span>. Jika pengguna login dari perangkat ke-3, perangkat dengan sesi terlama akan otomatis ditutup (FIFO).
                  </p>
                </div>
              </div>

              {/* Device List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">Daftar Perangkat Terdeteksi:</span>
                  <span className="px-2 py-0.5 rounded-md text-xs font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 border border-slate-200 dark:border-slate-700">
                    {((selectedUserForSessions.activeSessions || []).filter(s => {
                      const t = new Date(s.loginAt).getTime();
                      return (Date.now() - t) < (60 * 60 * 1000);
                    })).length} / 2 Perangkat Aktif
                  </span>
                </div>

                {(() => {
                  const validSessions = (selectedUserForSessions.activeSessions || []).filter(s => {
                    const t = new Date(s.loginAt).getTime();
                    return (Date.now() - t) < (60 * 60 * 1000);
                  });

                  if (validSessions.length === 0) {
                    return (
                      <div className="p-8 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 text-center space-y-2">
                        <Radio className="w-8 h-8 text-slate-400 mx-auto" />
                        <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Tidak Ada Perangkat Aktif</p>
                        <p className="text-xs text-slate-500">Pengguna belum login atau semua sesi sebelumnya telah habis.</p>
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                      {validSessions.map((session, idx) => {
                        const remainingMins = calculateRemainingMinutes(session.loginAt);

                        return (
                          <div
                            key={session.sessionId || idx}
                            className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 hover:border-slate-300 dark:hover:border-slate-600 transition-all"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 text-slate-600 dark:text-slate-300">
                                {getDeviceIcon(session.deviceType)}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                    {session.deviceName || `${session.browser || 'Browser'} di ${session.os || 'Perangkat'}`}
                                  </p>
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50 font-mono">
                                    Online
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                                  <span>OS: <b className="text-slate-700 dark:text-slate-300 font-sans">{session.os || 'Unknown'}</b></span>
                                  <span>Browser: <b className="text-slate-700 dark:text-slate-300 font-sans">{session.browser || 'Unknown'}</b></span>
                                  <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                                    <Clock className="w-3 h-3" />
                                    Sisa Sesi: {remainingMins} mnt
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
                                  Login: {new Date(session.loginAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB · {new Date(session.loginAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}
                                </p>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleRevokeSession(selectedUserForSessions.id, session.sessionId, session.deviceName)}
                              disabled={isSessionRevoking(session.sessionId)}
                              className="px-3 py-1.5 bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 disabled:opacity-50 disabled:cursor-not-allowed text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 text-xs font-semibold rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
                              title="Putus sesi dan keluarkan perangkat ini"
                            >
                              <PowerOff className="w-3.5 h-3.5" />
                              <span>{isSessionRevoking(session.sessionId) ? 'Memutus...' : 'Kick Sesi'}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex items-center justify-between">
              <button
                onClick={reloadData}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh Sesi</span>
              </button>
              <button
                onClick={() => setSelectedUserForSessions(null)}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Ubah / Reset Password dengan Verifikasi Admin */}
      {resetModalUser && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 animate-view-fade">
          <div className="bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden flex flex-col text-left">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Ubah / Reset Kata Sandi</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Akun: <span className="text-slate-900 dark:text-white font-semibold">{resetModalUser.name}</span> (@{resetModalUser.username})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResetModalUser(null)}
                disabled={isSubmittingReset}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleResetPasswordSubmit} className="flex flex-col flex-1">
              <div className="px-6 py-5 space-y-4">
                {resetError && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-500/30 rounded-lg text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                    <span>{resetError}</span>
                  </div>
                )}

                {isFirebaseConfigured && !isOwnAccount(resetModalUser) ? (
                  <div className="p-3.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/40 rounded-md text-xs text-amber-800 dark:text-amber-200 space-y-2">
                    <div className="flex items-center gap-2 font-bold">
                      <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                      <span>Reset Sandi Akun Lain Memerlukan Firebase Console</span>
                    </div>
                    <p className="text-[11px] leading-relaxed">
                      Karena batasan keamanan Firebase Auth Client SDK, browser hanya dapat mengubah kata sandi akun yang sedang login. Untuk mereset sandi <strong>@{resetModalUser.username}</strong>, silakan buka <strong>Firebase Console -&gt; Authentication -&gt; Users</strong> atau nonaktifkan akun ini dan buat akun baru.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Verifikasi Kata Sandi Saat Ini / Admin */}
                    <div>
                      <label className="ui-label block mb-1.5">
                        {isFirebaseConfigured ? 'Kata Sandi Anda Saat Ini' : 'Kata Sandi Administrator Aktif'} <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <ShieldCheck className="w-4 h-4 text-blue-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type={showAdminPassword ? 'text' : 'password'}
                          placeholder="Ketik kata sandi Anda saat ini..."
                          value={adminVerifyPassword}
                          onChange={(e) => setAdminVerifyPassword(e.target.value)}
                          required
                          className="ui-input w-full pl-10 pr-10 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setShowAdminPassword(!showAdminPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                        >
                          {showAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        Verifikasi kata sandi saat ini diperlukan untuk memperbarui kredensial secara aman.
                      </p>
                    </div>

                    {/* Kata Sandi Baru */}
                    <div>
                      <label className="ui-label block mb-1.5">
                        Kata Sandi Baru <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type={showNewPassword ? 'text' : 'password'}
                          placeholder="Masukkan kata sandi baru (minimal 6 karakter)..."
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          required
                          minLength={6}
                          className="ui-input w-full pl-10 pr-10 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword(!showNewPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                        >
                          {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Konfirmasi Kata Sandi Baru */}
                    <div>
                      <label className="ui-label block mb-1.5">
                        Ulangi Kata Sandi Baru <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          placeholder="Ulangi kata sandi baru..."
                          value={confirmNewPassword}
                          onChange={(e) => setConfirmNewPassword(e.target.value)}
                          required
                          minLength={6}
                          className="ui-input w-full pl-10 pr-10 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                        >
                          {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="p-3 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/80 rounded-md text-xs text-slate-600 dark:text-slate-400 space-y-1">
                      <div className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400 font-semibold">
                        <ShieldCheck className="w-4 h-4" />
                        <span>{isFirebaseConfigured ? 'Sinkronisasi Langsung ke Firebase Auth' : 'Enkripsi Hash SHA-256 Lokal'}</span>
                      </div>
                      <p className="text-[11px] leading-relaxed">
                        {isFirebaseConfigured
                          ? 'Kata sandi baru diperbarui langsung di Firebase Authentication setelah verifikasi ulang kredensial Anda.'
                          : 'Kata sandi baru di-hash dengan SHA-256 pada penyimpanan lokal.'}
                      </p>
                    </div>
                  </>
                )}
              </div>

              <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setResetModalUser(null)}
                  disabled={isSubmittingReset}
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                {(!isFirebaseConfigured || isOwnAccount(resetModalUser)) && (
                  <button
                    type="submit"
                    disabled={isSubmittingReset}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium flex items-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isSubmittingReset ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Menyimpan...</span>
                      </>
                    ) : (
                      <>
                        <KeyRound className="w-4 h-4" />
                        <span>Simpan Kata Sandi</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
