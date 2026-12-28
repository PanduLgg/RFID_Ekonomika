import React from 'react';
import { LogOut, AlertTriangle, Loader2, User } from 'lucide-react';
import { useActionLock } from '../../hooks/useActionLock';
import { BaseModal } from '../ui/BaseModal';

export interface LogoutConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  userName?: string;
  userRole?: string;
  pendingOfflineCount?: number;
}

export const LogoutConfirmModal: React.FC<LogoutConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  userName,
  userRole,
  pendingOfflineCount = 0
}) => {
  const { isLocked: isSubmitting, runLocked: runConfirmLocked } = useActionLock();

  const handleConfirm = async () => {
    await runConfirmLocked(async () => {
      try {
        await onConfirm();
      } catch (err) {
        console.error('Gagal mengakhiri sesi:', err);
      }
    });
  };

  const formatRoleName = (role?: string) => {
    if (!role) return 'PENGGUNA';
    if (role === 'admin') return 'Super Admin';
    if (role === 'guru_piket') return 'Guru Piket';
    if (role === 'kesiswaan') return 'Kesiswaan';
    if (role === 'kepala_sekolah') return 'Kepala Sekolah';
    if (role === 'wali_kelas') return 'Wali Kelas';
    return role.replace(/_/g, ' ').toUpperCase();
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      title="Konfirmasi Keluar Sesi"
      subtitle="Verifikasi penghentian sesi akun aktif"
      icon={<LogOut className="w-5 h-5 text-rose-600 dark:text-rose-400" />}
      size="md"
      closeOnBackdrop={!isSubmitting}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isSubmitting}
            className="h-10 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium shadow-sm transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-75 disabled:cursor-wait"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>Mengakhiri sesi...</span>
              </>
            ) : (
              <>
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Ya, Keluar</span>
              </>
            )}
          </button>
        </>
      }
    >
      {/* Informasi Akun Sesi Aktif */}
      {(userName || userRole) && (
        <div className="bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 font-bold text-sm">
            <User className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
              {userName || 'Pengguna Terautentikasi'}
            </p>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                {formatRoleName(userRole)}
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">Sesi Sedang Aktif</span>
            </div>
          </div>
        </div>
      )}

      {/* Pesan Utama */}
      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
        Apakah Anda yakin ingin mengakhiri sesi saat ini dan keluar dari aplikasi? Anda perlu login kembali untuk mengakses dashboard.
      </p>

      {/* Peringatan Tambahan jika masih ada antrean offline */}
      {pendingOfflineCount > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 rounded-xl p-3 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <strong className="font-bold block">
              Perhatian: {pendingOfflineCount} Data Presensi Offline Belum Terunggah
            </strong>
            <span className="text-[11px] text-amber-700/90 dark:text-amber-300/80 leading-relaxed block mt-0.5">
              Antrean presensi tetap tersimpan aman di penyimpanan lokal perangkat ini dan akan otomatis disinkronkan saat terhubung kembali ke jaringan.
            </span>
          </div>
        </div>
      )}
    </BaseModal>
  );
};
