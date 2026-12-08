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

    // Initial check on mount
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-md border border-slate-200">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-blue-50 text-blue-700">
              <Wifi className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">Koneksi Internet Pulih</h3>
              <p className="text-xs text-slate-500">Sinkronisasi Basis Data</p>
            </div>
          </div>
          <button
            onClick={handleDismiss}
            disabled={isSyncing}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
            aria-label="Tutup dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <p className="text-sm leading-relaxed text-slate-600">
            Terdeteksi koneksi internet telah aktif kembali. Terdapat{' '}
            <span className="font-semibold text-slate-900 tabular-nums">{pendingCount} perubahan data</span>{' '}
            yang dicatat saat luring (offline) dan belum tersimpan di database online Firestore.
          </p>

          <div className="rounded-md border border-slate-200 bg-slate-50 p-3 flex items-center gap-2.5 text-xs text-slate-600">
            <HardDrive className="h-4 w-4 text-slate-400 shrink-0" />
            <span>Data tersimpan aman di memori lokal dan siap diunggah ke server cloud.</span>
          </div>

          {syncResult && (
            <div className="rounded-md border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-blue-600 shrink-0" />
              <span>{syncResult}</span>
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={handleDismiss}
            disabled={isSyncing}
            className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Tunda (Nanti)
          </button>
          <button
            type="button"
            onClick={handleConfirmSync}
            disabled={isSyncing}
            className="flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50"
          >
            {isSyncing ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin" />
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
