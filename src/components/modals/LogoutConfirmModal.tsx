import React, { useEffect, useId } from 'react';
import { LogOut, AlertTriangle, Loader2, User, X } from 'lucide-react';
import { pushOverlay, popOverlay, isTopOverlay } from '../../lib/overlayStack';
import { useActionLock } from '../../hooks/useActionLock';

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
  const overlayId = `logout-modal-${useId()}`;
  const { isLocked: isSubmitting, runLocked: runConfirmLocked } = useActionLock();

  useEffect(() => {
    if (!isOpen) return;
    pushOverlay(overlayId);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting && isTopOverlay(overlayId)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      popOverlay(overlayId);
    };
  }, [isOpen, isSubmitting, onClose, overlayId]);

  if (!isOpen) return null;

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
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="logout-modal-title"
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-view-fade"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#151F32] text-slate-900 dark:text-slate-100 p-6 flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Header with Icon and Close Button */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/40 flex items-center justify-center shrink-0">
              <LogOut className="w-5 h-5" />
            </div>
            <div>
              <h3 id="logout-modal-title" className="text-base sm:text-lg font-bold tracking-tight leading-tight">
                Konfirmasi Keluar Sesi
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Verifikasi penghentian sesi akun aktif
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            title="Batal dan tutup dialog"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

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

        {/* Tombol Aksi (Batal & Ya, Keluar) */}
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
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
        </div>
      </div>
    </div>
  );
};
