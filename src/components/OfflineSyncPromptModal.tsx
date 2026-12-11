import React, { useState, useEffect } from 'react';
import { AttendanceStorage } from '../lib/storage';
import { Wifi, RefreshCw, X, CheckCircle2, HardDrive } from 'lucide-react';

interface OfflineSyncPromptModalProps {
  onSyncCompleted?: () => void;
}

export const OfflineSyncPromptModal: React.FC<OfflineSyncPromptModalProps> = ({ onSyncCompleted }) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncResult, setSyncResult] = useState<string | null>(null);

  useEffect(() => {
    const checkQueueAndPrompt = () => {
      const isOnline = AttendanceStorage.isNetworkOnline();
      const count = AttendanceStorage.getPendingSyncQueue().length;
      if (isOnline && count > 0) {
        setPendingCount(count);
        setIsOpen(true);
      }
    };

    const handlePromptEvent = (event: Event) => {
      const customEvent = event as CustomEvent<{ count: number }>;
      const count = customEvent.detail?.count ?? AttendanceStorage.getPendingSyncQueue().length;
      if (count > 0 && AttendanceStorage.isNetworkOnline()) {
        setPendingCount(count);
        setIsOpen(true);
      }
    };

    window.addEventListener('OFFLINE_SYNC_CONFIRM_PROMPT', handlePromptEvent);
    window.addEventListener('online', checkQueueAndPrompt);

    const timer = setTimeout(() => {
      checkQueueAndPrompt();
    }, 1500);

    return () => {
      window.removeEventListener('OFFLINE_SYNC_CONFIRM_PROMPT', handlePromptEvent);
      window.removeEventListener('online', checkQueueAndPrompt);
      clearTimeout(timer);
    };
  }, []);

  if (!isOpen) return null;

  const handleConfirmSync = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    setSyncResult(null);

    try {
      const result = await AttendanceStorage.processOfflineSyncQueue();
      if (result.success || result.syncedCount > 0) {
        setSyncResult(`Berhasil mengirim ${result.syncedCount} perubahan ke database online.`);
        if (onSyncCompleted) {
          onSyncCompleted();
        }
        setTimeout(() => {
          setIsOpen(false);
          setSyncResult(null);
        }, 1800);
      } else {
        setSyncResult(result.message || 'Gagal mengirim antrean. Periksa koneksi jaringan.');
      }
    } catch {
      setSyncResult('Terjadi kendala saat menghubungkan ke database online.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDismiss = () => {
    if (isSyncing) return;
    setIsOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-view-fade">
      <div className="bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100 w-full max-w-md flex flex-col">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800/40 flex items-center justify-center">
              <Wifi className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold">Koneksi Internet Pulih</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Sinkronisasi Basis Data</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            disabled={isSyncing}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
            aria-label="Tutup dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="px-6 py-5 space-y-3.5">
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Terdeteksi koneksi internet telah aktif kembali. Terdapat{' '}
            <strong className="text-slate-900 dark:text-white font-mono tabular-nums">{pendingCount} perubahan data</strong>{' '}
            yang dicatat saat luring (offline) dan belum tersimpan di basis data online Firestore.
          </p>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] p-3.5 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
            <HardDrive className="w-4 h-4 text-slate-400 shrink-0" />
            <span>Data tersimpan aman di memori lokal dan siap diunggah ke server cloud.</span>
          </div>

          {syncResult && (
            <div className="rounded-xl border border-blue-200 dark:border-blue-800/60 bg-blue-50 dark:bg-blue-950/40 p-3 text-xs text-blue-800 dark:text-blue-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>{syncResult}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={handleDismiss}
            disabled={isSyncing}
            className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium transition-colors disabled:opacity-50 cursor-pointer"
          >
            Tunda (Nanti)
          </button>
          <button
            type="button"
            onClick={handleConfirmSync}
            disabled={isSyncing}
            className="h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium shadow-sm transition-colors flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {isSyncing ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Mengirim...</span>
              </>
            ) : (
              <span>Kirim ke Database</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
