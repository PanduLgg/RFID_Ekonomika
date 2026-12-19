import React, { useState, useEffect, useCallback } from 'react';
import { AttendanceStorage } from '../../lib/storage';
import { OfflineSyncQueueItem, OfflineSyncSummary, AttendanceRecord } from '../../types';
import { 
  Wifi, 
  WifiOff, 
  RefreshCw, 
  Download, 
  HardDrive, 
  CheckCircle2, 
  Clock, 
  ShieldCheck, 
  FileSpreadsheet,
  Layers,
  ToggleLeft,
  ToggleRight,
  AlertCircle
} from 'lucide-react';
import { BaseModal } from '../ui/BaseModal';
import { useActionLock } from '../../hooks/useActionLock';
import { hasOpenOverlays } from '../../lib/overlayStack';

export interface OfflineSyncManagerProps {
  isOpen?: boolean;
  onClose?: () => void;
  onSyncCompleted?: () => void;
  mode?: 'manager' | 'prompt';
}

export const OfflineSyncManager: React.FC<OfflineSyncManagerProps> = ({
  isOpen: controlledIsOpen,
  onClose,
  onSyncCompleted,
  mode = 'manager'
}) => {
  // Shared sync state
  const [summary, setSummary] = useState<OfflineSyncSummary>(() => AttendanceStorage.getSyncSummary());
  const [queue, setQueue] = useState<OfflineSyncQueueItem[]>(() => AttendanceStorage.getPendingSyncQueue());
  const { isLocked: isSyncing, runLocked: runSyncLocked } = useActionLock();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Auto prompt state for 'prompt' mode
  const [promptIsOpen, setPromptIsOpen] = useState<boolean>(false);

  const refreshData = useCallback(() => {
    setSummary(AttendanceStorage.getSyncSummary());
    setQueue(AttendanceStorage.getPendingSyncQueue());
  }, []);

  // Shared network listeners
  useEffect(() => {
    const handleSyncEvent = () => {
      refreshData();
    };

    window.addEventListener('online', handleSyncEvent);
    window.addEventListener('offline', handleSyncEvent);

    return () => {
      window.removeEventListener('online', handleSyncEvent);
      window.removeEventListener('offline', handleSyncEvent);
    };
  }, [refreshData]);

  // Handle open state synchronization
  useEffect(() => {
    if (controlledIsOpen) {
      refreshData();
    }
  }, [controlledIsOpen, refreshData]);

  // Handle auto-prompt detection when mode === 'prompt'
  useEffect(() => {
    if (mode !== 'prompt') return;

    const checkQueueAndPrompt = () => {
      // Do not stack auto-prompt on top of an already-open modal (e.g. OfflineSyncModal)
      if (hasOpenOverlays()) return;
      const isOnline = AttendanceStorage.isNetworkOnline();
      const currentQueue = AttendanceStorage.getPendingSyncQueue();
      if (isOnline && currentQueue.length > 0) {
        refreshData();
        setPromptIsOpen(true);
      }
    };

    const handlePromptEvent = (event: Event) => {
      if (hasOpenOverlays()) return;
      const customEvent = event as CustomEvent<{ count: number }>;
      const count = customEvent.detail?.count ?? AttendanceStorage.getPendingSyncQueue().length;
      if (count > 0 && AttendanceStorage.isNetworkOnline()) {
        refreshData();
        setPromptIsOpen(true);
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
  }, [mode, refreshData]);

  // Shared Sync Action
  const handleForceSync = async () => {
    await runSyncLocked(async () => {
      setStatusMessage(null);

      try {
        const res = await AttendanceStorage.processOfflineSyncQueue();
        refreshData();
        setStatusMessage(res.message);
        if (onSyncCompleted && res.syncedCount > 0) {
          onSyncCompleted();
        }
        if (mode === 'prompt') {
          setTimeout(() => {
            setPromptIsOpen(false);
            setStatusMessage(null);
          }, 1800);
        }
      } catch {
        setStatusMessage('Gagal menyinkronkan data. Pastikan koneksi internet aktif.');
      } finally {
        if (mode === 'manager') {
          setTimeout(() => {
            setStatusMessage(null);
          }, 5000);
        }
      }
    });
  };

  const handleToggleSimulateOffline = () => {
    const nextVal = !summary.isSimulatedOffline;
    AttendanceStorage.setSimulateOffline(nextVal);
    refreshData();
  };

  const handleDownloadBackupJson = () => {
    AttendanceStorage.exportOfflineBackupJson();
  };

  const handleDownloadQueueCsv = () => {
    AttendanceStorage.exportOfflinePendingCsv();
  };

  // ==========================================
  // MODE: PROMPT (Notification upon reconnection)
  // ==========================================
  if (mode === 'prompt') {
    const isModalOpen = controlledIsOpen !== undefined ? controlledIsOpen : promptIsOpen;
    const handleClosePrompt = () => {
      if (isSyncing) return;
      if (onClose) onClose();
      setPromptIsOpen(false);
    };

    return (
      <BaseModal
        isOpen={isModalOpen}
        onClose={handleClosePrompt}
        size="md"
        title="Koneksi Internet Pulih"
        subtitle="Sinkronisasi Basis Data"
        icon={<Wifi className="w-5 h-5 text-blue-500" />}
        footer={
          <>
            <button
              type="button"
              onClick={handleClosePrompt}
              disabled={isSyncing}
              className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium transition-colors disabled:opacity-50 cursor-pointer"
            >
              Tunda (Nanti)
            </button>
            <button
              type="button"
              onClick={handleForceSync}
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
          </>
        }
      >
        <div className="space-y-3.5">
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Terdeteksi koneksi internet telah aktif kembali. Terdapat{' '}
            <strong className="text-slate-900 dark:text-white font-mono tabular-nums">{queue.length} perubahan data</strong>{' '}
            yang dicatat saat luring (offline) dan belum tersimpan di basis data online Firestore.
          </p>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] p-3.5 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
            <HardDrive className="w-4 h-4 text-slate-400 shrink-0" />
            <span>Data tersimpan aman di memori lokal dan siap diunggah ke server cloud.</span>
          </div>

          {statusMessage && (
            <div className="rounded-xl border border-blue-200 dark:border-blue-800/60 bg-blue-50 dark:bg-blue-950/40 p-3 text-xs text-blue-800 dark:text-blue-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}
        </div>
      </BaseModal>
    );
  }

  // ==========================================
  // MODE: MANAGER (Detailed offline queue panel)
  // ==========================================
  const isManagerOpen = Boolean(controlledIsOpen);

  return (
    <BaseModal
      isOpen={isManagerOpen}
      onClose={() => { if (!isSyncing && onClose) onClose(); }}
      size="4xl"
      title="Manajemen Auto-Save & Sinkronisasi Offline"
      subtitle="Pencatatan absensi tetap beroperasi normal tanpa internet. Data otomatis tersimpan di perangkat dan diunggah saat online."
      icon={
        summary.isOnline ? (
          <Wifi className="w-5 h-5 text-emerald-500" />
        ) : (
          <WifiOff className="w-5 h-5 text-amber-500" />
        )
      }
      footer={
        <div className="w-full flex items-center justify-between">
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${summary.isOnline ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            <span>{summary.isOnline ? 'Cloud Firestore Aktif' : 'Penyimpanan Luring Lokal Aktif'}</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSyncing}
            className="h-10 px-5 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg text-sm font-medium transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* STATUS CARDS GRID */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Card 1: Status Koneksi */}
          <div className={`p-4 rounded-xl border ${
            summary.isOnline 
              ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/40 text-emerald-800 dark:text-emerald-300' 
              : 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/40 text-amber-800 dark:text-amber-300'
          }`}>
            <div className="flex items-center justify-between text-xs font-semibold mb-1">
              <span>Status Koneksi Basis Data</span>
              {summary.isOnline ? (
                <Wifi className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              )}
            </div>
            <div className="text-base font-bold text-slate-900 dark:text-white">
              {summary.isOnline ? 'Daring (Terhubung)' : 'Mode Luring Mandiri'}
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 leading-snug">
              {summary.isOnline 
                ? 'Koneksi Firestore aktif. Catatan presensi waktu nyata multi-layar berfungsi penuh.' 
                : 'Internet terputus. Sistem penyimpanan otomatis luring mengamankan setiap pemindaian ke memori lokal.'}
            </p>
          </div>

          {/* Card 2: Antrian Data */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
              <span>Antrean Unggah Luring</span>
              <HardDrive className="w-4 h-4 text-slate-400" />
            </div>
            <div className="text-base font-bold text-slate-900 dark:text-white font-mono tabular-nums">
              {summary.pendingQueueCount} Catatan Menunggu
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
              Tersimpan aman di penyimpanan lokal browser. Tidak akan hilang jika halaman dimuat ulang.
            </p>
          </div>

          {/* Card 3: Waktu Sinkronisasi Terakhir */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
              <span>Sinkronisasi Terakhir</span>
              <Clock className="w-4 h-4 text-slate-400" />
            </div>
            <div className="text-base font-bold text-slate-900 dark:text-white font-mono tabular-nums">
              {summary.lastSyncTime || 'Belum ada'}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
              Pemeriksaan otomatis berjalan secara berkala saat koneksi internet aktif.
            </p>
          </div>
        </div>

        {/* NOTIFICATION MESSAGE */}
        {statusMessage && (
          <div className="p-3.5 bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>{statusMessage}</span>
            </div>
            <button 
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 cursor-pointer"
            >
              ×
            </button>
          </div>
        )}

        {/* SIMULATION & CONTROLS TOOLBAR */}
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleToggleSimulateOffline}
              className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              {summary.isSimulatedOffline ? (
                <ToggleRight className="w-6 h-6 text-amber-500" />
              ) : (
                <ToggleLeft className="w-6 h-6 text-slate-400" />
              )}
              <span>Simulasi Mode Offline (Uji Coba)</span>
            </button>
            {summary.isSimulatedOffline && (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/40 font-mono">
                Uji Coba Aktif
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleForceSync}
              disabled={isSyncing || summary.pendingQueueCount === 0 || !summary.isOnline}
              className="h-9 px-3.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-lg text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer shadow-sm"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadBackupJson}
              className="h-9 px-3.5 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Unduh seluruh data presensi dan antrean lokal sebagai cadangan darurat (.json)"
            >
              <Download className="w-3.5 h-3.5 text-blue-500" />
              <span>Cadangan JSON</span>
            </button>

            {summary.pendingQueueCount > 0 && (
              <button
                type="button"
                onClick={handleDownloadQueueCsv}
                className="h-9 px-3.5 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Unduh daftar catatan yang dicatat saat luring dalam format CSV"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
                <span>Ekspor CSV Antrean</span>
              </button>
            )}
          </div>
        </div>

        {/* TABLE OF PENDING OFFLINE QUEUE ITEMS */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-blue-500" />
              <span>Rincian Data yang Tercatat Offline ({queue.length})</span>
            </h4>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Otomatis diunggah saat koneksi internet sekolah pulih
            </span>
          </div>

          {queue.length > 0 ? (
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="max-h-64 overflow-y-auto custom-scrollbar">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] font-semibold tracking-wider sticky top-0 z-10 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-2.5 w-10 text-center">No</th>
                      <th className="p-2.5">Waktu Tap</th>
                      <th className="p-2.5">Kategori</th>
                      <th className="p-2.5">Nama & Identitas</th>
                      <th className="p-2.5">Kelas / Jabatan</th>
                      <th className="p-2.5">Status Absensi</th>
                      <th className="p-2.5">Pintu Gate</th>
                      <th className="p-2.5 text-center">Status Sinkron</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-[#151F32]">
                    {queue.map((item, idx) => {
                      const rec = item.payload as AttendanceRecord;
                      return (
                        <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="p-2.5 text-center text-slate-400 font-mono text-[11px] tabular-nums">{idx + 1}</td>
                          <td className="p-2.5 font-mono text-slate-700 dark:text-slate-300 text-[11px] tabular-nums">
                            {rec.timeFormatted || rec.timestamp?.split('T')[1]?.substring(0, 8) || '-'}
                          </td>
                          <td className="p-2.5">
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold font-mono bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                              {rec.userType === 'TEACHER' ? 'Guru / PTK' : 'Siswa'}
                            </span>
                          </td>
                          <td className="p-2.5 font-bold text-slate-900 dark:text-white">
                            {rec.studentName || rec.teacherName || '-'}
                            <span className="block font-mono text-[10px] text-slate-500 dark:text-slate-400 font-normal">
                              {rec.nisn || rec.nip || rec.rfidUid}
                            </span>
                          </td>
                          <td className="p-2.5 text-slate-700 dark:text-slate-300">
                            {rec.studentClass || rec.teacherPosition || '-'}
                          </td>
                          <td className="p-2.5">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold font-mono ${
                              rec.status === 'TEPAT_WAKTU'
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40'
                                : rec.status === 'TERLAMBAT'
                                  ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/40'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                            }`}>
                              {rec.status || 'HADIR'}
                            </span>
                          </td>
                          <td className="p-2.5 text-slate-500 dark:text-slate-400 text-[11px]">
                            {rec.gateName || '-'}
                          </td>
                          <td className="p-2.5 text-center">
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/40 inline-flex items-center justify-center gap-1 font-mono">
                              <Clock className="w-2.5 h-2.5" />
                              <span>Menunggu</span>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 text-center space-y-1.5">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
              <h5 className="text-xs font-bold text-slate-900 dark:text-white">Semua Data Telah Tersinkronkan</h5>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Tidak ada catatan presensi yang tertunda. Setiap pemindaian baru akan tersimpan otomatis baik saat jaringan daring maupun luring.
              </p>
            </div>
          )}
        </div>

        {/* EDUCATIONAL SECURITY FOOTNOTE */}
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 flex items-start gap-2.5 text-[11px] text-slate-500 dark:text-slate-400">
          <ShieldCheck className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
          <div>
            <strong className="text-slate-800 dark:text-slate-200 font-semibold block mb-0.5">Keamanan Data Tanpa Khawatir Jaringan Putus</strong>
            Sistem presensi SMK Ekonomika menggunakan arsitektur mandiri luring (<em>Offline-First</em>). Seluruh mesin pembaca kartu RFID tetap mencatat jam, menit, detik pemindaian kartu, serta menghitung keterlambatan secara mandiri. Saat koneksi internet kembali stabil, data akan diselaraskan ke basis data pusat tanpa risiko data tertimpa atau hilang.
          </div>
        </div>
      </div>
    </BaseModal>
  );
};

// Named exports for drop-in backward compatibility
export const OfflineSyncModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onSyncCompleted?: () => void;
}> = (props) => <OfflineSyncManager {...props} mode="manager" />;

export const OfflineSyncPromptModal: React.FC<{
  onSyncCompleted?: () => void;
}> = (props) => <OfflineSyncManager onSyncCompleted={props.onSyncCompleted} mode="prompt" />;
