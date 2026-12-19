import React, { useState } from 'react';
import { Student, Teacher, AttendanceRecord } from '../../types';
import { AttendanceStorage } from '../../lib/storage';
import {
  Database,
  WifiOff,
  RefreshCw,
  Download,
  UploadCloud,
  Upload
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useActionLock } from '../../hooks/useActionLock';

export interface CloudBackupTabProps {
  students: Student[];
  teachers?: Teacher[];
  classes: string[];
  attendanceRecords: AttendanceRecord[];
  onRefreshData: () => void;
  onOpenOfflineModal?: () => void;
  offlinePendingCount?: number;
  showToast?: (msg: string) => void;
}

export const CloudBackupTab: React.FC<CloudBackupTabProps> = ({
  students,
  teachers = [],
  classes,
  attendanceRecords,
  onRefreshData,
  onOpenOfflineModal,
  offlinePendingCount = 0,
  showToast
}) => {
  const { toast } = useToast();
  const { confirm } = useConfirm();
  const { isLocked: isRestoring, runLocked: runRestoreLocked } = useActionLock();
  const { isLocked: isDownloading, runLocked: runDownloadLocked } = useActionLock(600);
  const { isLocked: isRefreshing, runLocked: runRefreshLocked } = useActionLock(500);
  const [restorePreview, setRestorePreview] = useState<any | null>(null);

  const handleDownloadBackup = () => {
    void runDownloadLocked(() => {
      AttendanceStorage.downloadBackupFile();
      toast.success('Cadangan Diunduh', 'Berkas cadangan database berhasil diunduh.');
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (loadEvt) => {
      try {
        const parsed = JSON.parse(loadEvt.target?.result as string);
        if (!parsed || !parsed.data || !Array.isArray(parsed.data.students)) {
          toast.error('File Tidak Valid', 'Format file cadangan tidak valid!');
          return;
        }
        setRestorePreview(parsed);
      } catch (err) {
        toast.error('File JSON Rusak', 'Gagal membaca file JSON: Format rusak!');
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmRestore = async () => {
    if (!restorePreview) return;
    const studentCount = restorePreview.data?.students?.length || 0;
    const ok = await confirm({
      title: 'Pulihkan Database Cadangan',
      message: `Pulihkan database sekarang? Seluruh data (${studentCount} siswa) akan dimuat ke Cloud Firestore.`,
      description: 'Data yang ada saat ini akan ditimpa dengan isi berkas cadangan yang dipilih.',
      confirmLabel: 'Ya, Pulihkan Database',
      variant: 'warning'
    });
    if (!ok) return;

    await runRestoreLocked(async () => {
      try {
        const res = await AttendanceStorage.restoreBackupData(restorePreview);
        if (res.success) {
          setRestorePreview(null);
          onRefreshData();
          toast.success('Pemulihan Berhasil', res.message);
        } else {
          toast.error('Gagal Memulihkan Cadangan', res.message);
        }
      } catch (err) {
        console.error('Restore backup error:', err);
        toast.error('Gagal Memulihkan Cadangan', 'Terjadi kesalahan saat memulihkan data.');
      }
    });
  };

  return (
    <div className="space-y-5 w-full">
      {/* Page Header directly on canvas */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200/60 dark:border-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Database Cloud & Cadangan
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Multi-device Google Cloud Firestore persistence dan manajemen backup data
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenOfflineModal && (
            <button
              type="button"
              onClick={onOpenOfflineModal}
              className={`h-10 px-3.5 rounded-lg text-xs font-medium border flex items-center gap-2 cursor-pointer transition-colors shadow-sm ${
                offlinePendingCount > 0
                  ? 'bg-amber-50 dark:bg-amber-500/20 hover:bg-amber-100 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-500/40 ring-1 ring-amber-400/50'
                  : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
              }`}
            >
              <WifiOff className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              <span>Auto-Save Offline</span>
              {offlinePendingCount > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-black font-mono tabular-nums">
                  {offlinePendingCount}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => void runRefreshLocked(onRefreshData)}
            disabled={isRefreshing || isRestoring}
            className="h-10 px-3.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/60 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700 dark:text-slate-200 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 flex items-center gap-2 cursor-pointer transition-colors shadow-sm"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-slate-600 dark:text-slate-300 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Sinkronisasi Ulang</span>
          </button>
        </div>
      </div>

      {/* Cloud Database Status Card */}
      <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-5 space-y-4 shadow-sm dark:shadow-none">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Database Cloud Real-Time (Firestore)</h3>
                <span className="px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/40 text-[10px] font-mono font-bold rounded-md flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  AKTIF & TERHUBUNG
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Data tidak lagi hanya tersimpan di browser lokal. Seluruh perangkat dapat membaca dan menulis data secara bersamaan.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-[#0B1120]">
            <span className="text-slate-500 dark:text-slate-400 block text-[10px] uppercase font-semibold">
              Akses Multi-Perangkat
            </span>
            <strong className="text-slate-900 dark:text-white font-bold block mt-0.5">Laptop, Tablet, HP & Kiosk</strong>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Data sinkron waktu nyata saat kartu dipindai</p>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-[#0B1120]">
            <span className="text-slate-500 dark:text-slate-400 block text-[10px] uppercase font-semibold">
              Penyimpanan Terpusat
            </span>
            <strong className="text-blue-600 dark:text-blue-400 font-bold block mt-0.5 font-mono tabular-nums">
              {students.length} Siswa • {teachers.length} Guru • {classes.length} Kelas
            </strong>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Tersimpan aman di Google Cloud Firestore</p>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-[#0B1120]">
            <span className="text-slate-500 dark:text-slate-400 block text-[10px] uppercase font-semibold">
              Offline Resilience
            </span>
            <strong className="text-slate-900 dark:text-white font-bold block mt-0.5">Cache Lokal Otomatis</strong>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Kiosk tetap bisa tap jika koneksi internet terputus</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Download Backup Section */}
        <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-5 space-y-4 flex flex-col justify-between shadow-sm dark:shadow-none">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Download className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">Cadangkan Database (Backup JSON)</h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Unduh seluruh snapshot database ke komputer/laptop</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Fitur ini akan menghasilkan berkas cadangan terenkripsi berformat{' '}
              <code className="text-emerald-600 dark:text-emerald-400 font-mono">.json</code> yang berisi seluruh data siswa,
              NISN, UID kartu RFID, daftar kelas, jadwal sekolah, dan seluruh riwayat absensi.
            </p>

            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-[#0B1120] space-y-1.5 text-xs">
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                Ringkasan Data yang Akan Dicadangkan:
              </span>
              <div className="grid grid-cols-3 gap-2 font-mono pt-1">
                <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Siswa</span>
                  <strong className="text-sm text-blue-600 dark:text-blue-400 font-mono tabular-nums">
                    {students.length}
                  </strong>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Kelas</span>
                  <strong className="text-sm text-blue-600 dark:text-blue-400 font-mono tabular-nums">
                    {classes.length}
                  </strong>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Log Absen</span>
                  <strong className="text-sm text-amber-600 dark:text-amber-400 font-mono tabular-nums">
                    {attendanceRecords.length}
                  </strong>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadBackup}
            disabled={isDownloading || isRestoring}
            className="h-10 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-xs font-medium flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer w-full"
          >
            <Download className="w-4 h-4" />
            <span>{isDownloading ? 'Menyiapkan File...' : 'Unduh File Cadangan Database (.JSON)'}</span>
          </button>
        </div>

        {/* Restore Database Section */}
        <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-5 space-y-4 flex flex-col justify-between shadow-sm dark:shadow-none">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <UploadCloud className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">Pulihkan Database (Restore JSON)</h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Unggah berkas cadangan untuk memulihkan seluruh data</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Pilih file cadangan <code className="text-amber-600 dark:text-amber-400 font-mono">.json</code> yang sebelumnya pernah Anda unduh. Sistem akan memvalidasi struktur data dan memperbarui database Cloud serta perangkat lokal.
            </p>

            {/* Upload File Input */}
            <div className={`p-4 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500/60 text-center space-y-2 transition-colors ${isRestoring ? 'opacity-50 pointer-events-none' : ''}`}>
              <input
                type="file"
                id="restore-file-input"
                accept=".json,application/json"
                className="hidden"
                disabled={isRestoring}
                onChange={handleFileChange}
              />
              <label htmlFor="restore-file-input" className="flex flex-col items-center justify-center cursor-pointer py-1">
                <Upload className="w-7 h-7 text-slate-400 mb-1.5" />
                <span className="text-xs font-bold text-slate-800 dark:text-white">Pilih File Cadangan (.JSON)</span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">atau seret file ke area ini</span>
              </label>
            </div>

            {/* Preview Box if file selected */}
            {restorePreview && (
              <div className="border border-emerald-500/40 bg-emerald-50/20 dark:bg-emerald-950/20 rounded-xl p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-300">
                  <span className="font-bold uppercase text-[10px]">Ringkasan File Cadangan:</span>
                  <button
                    type="button"
                    disabled={isRestoring}
                    onClick={() => setRestorePreview(null)}
                    className="text-[10px] text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
                <div className="text-[11px] text-slate-700 dark:text-slate-300 space-y-1">
                  <p>
                    <strong>Sekolah:</strong> {restorePreview.schoolName || restorePreview.data?.schedule?.schoolName || '-'}
                  </p>
                  <p>
                    <strong>Waktu Ekspor:</strong> {new Date(restorePreview.exportDate).toLocaleString('id-ID')}
                  </p>
                  <p>
                    <strong>Isi Data:</strong>{' '}
                    <span className="font-mono tabular-nums">{restorePreview.data?.students?.length || 0}</span> Siswa,{' '}
                    <span className="font-mono tabular-nums">{restorePreview.data?.classes?.length || 0}</span> Kelas,{' '}
                    <span className="font-mono tabular-nums">{restorePreview.data?.attendanceRecords?.length || 0}</span> Log Absensi
                  </p>
                </div>
              </div>
            )}
          </div>

          {restorePreview ? (
            <button
              type="button"
              disabled={isRestoring}
              onClick={handleConfirmRestore}
              className="h-10 w-full bg-amber-600 hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium text-xs rounded-lg shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isRestoring ? 'animate-spin' : ''}`} />
              <span>{isRestoring ? 'Memulihkan Data ke Cloud...' : 'Konfirmasi & Pulihkan Database'}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled
              className="h-10 w-full bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 font-medium text-xs rounded-lg flex items-center justify-center gap-2 cursor-not-allowed"
            >
              <UploadCloud className="w-4 h-4" />
              <span>Pilih File Terlebih Dahulu</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
