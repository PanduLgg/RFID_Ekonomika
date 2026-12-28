import React, { useState, useEffect, useMemo, useRef } from 'react';
import { PageHeader } from '../ui/PageHeader';
import { KioskHeartbeat, KioskRemoteCommandState, SchoolSchedule } from '../../types';
import { AttendanceStorage } from '../../lib/storage';
import {
  Clock,
  Save,
  Lock,
  Unlock,
  KeyRound,
  Database,
  RotateCw,
  Radio,
  ShieldCheck,
  CheckCircle2,
  Monitor,
  Wifi,
  WifiOff,
  AlertTriangle
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { evaluateOperationalState, parseTimeToMinutes } from '../../services/scheduleService';
import { useActionLock } from '../../hooks/useActionLock';
import {
  cleanupStaleKioskHeartbeats,
  consolidateKioskHeartbeats,
  formatLastSeenRelative,
  isKioskCommandAcknowledged,
  isKioskHeartbeatOnline,
  mergeRemoteControlIntoSchedule,
  sendKioskRemoteCommand,
  subscribeKioskHeartbeats,
  subscribeKioskRemoteControl,
  updateKioskRemoteNote
} from '../../services/kioskRemoteService';

export interface KioskScheduleSettingsProps {
  schedule: SchoolSchedule;
  onScheduleUpdated: (updated: SchoolSchedule) => void;
  showToast?: (msg: string) => void;
  onManualArchiveToday: () => void;
}

export const KioskScheduleSettings: React.FC<KioskScheduleSettingsProps> = ({
  schedule,
  onScheduleUpdated,
  showToast,
  onManualArchiveToday
}) => {
  const { toast } = useToast();
  const { confirm } = useConfirm();
  const [scheduleForm, setScheduleForm] = useState<SchoolSchedule>(schedule);
  const [kioskPinInput, setKioskPinInput] = useState<string>('');
  const [remoteNote, setRemoteNote] = useState<string>(() => schedule.kioskRemoteNote || '');
  const [remoteControlState, setRemoteControlState] = useState<KioskRemoteCommandState | null>(null);
  const [kioskHeartbeats, setKioskHeartbeats] = useState<KioskHeartbeat[]>([]);
  const [heartbeatNowMs, setHeartbeatNowMs] = useState<number>(() => Date.now());
  const { isLocked: isUpdatingPin, runLocked: runPinLocked } = useActionLock();
  const { isLocked: isSavingSchedule, runLocked: runSaveScheduleLocked } = useActionLock(400);
  const { isLocked: isTogglingMode, runLocked: runToggleLocked } = useActionLock(350);
  const { isLocked: isArchiving, runLocked: runArchiveLocked } = useActionLock(600);

  useEffect(() => {
    setScheduleForm((prev) => mergeRemoteControlIntoSchedule({ ...prev, ...schedule }, remoteControlState));
    if (!remoteControlState) {
      setRemoteNote(schedule.kioskRemoteNote || '');
    }
  }, [schedule, remoteControlState]);

  useEffect(() => {
    const unsubRemote = subscribeKioskRemoteControl((remote) => {
      setRemoteControlState(remote);
      if (remote) {
        setScheduleForm((prev) => mergeRemoteControlIntoSchedule(prev, remote));
        setRemoteNote(remote.remoteNote || '');
      }
    });
    const unsubHeartbeats = subscribeKioskHeartbeats((list) => {
      setKioskHeartbeats(list);
      if (!hasCleanedStaleRef.current && list.length > 1) {
        hasCleanedStaleRef.current = true;
        void cleanupStaleKioskHeartbeats(list);
      }
    });
    const tick = setInterval(() => setHeartbeatNowMs(Date.now()), 5000);
    return () => {
      unsubRemote();
      unsubHeartbeats();
      clearInterval(tick);
    };
  }, []);

  const hasCleanedStaleRef = useRef<boolean>(false);
  const consolidatedHeartbeats = useMemo(
    () => consolidateKioskHeartbeats(kioskHeartbeats, heartbeatNowMs),
    [kioskHeartbeats, heartbeatNowMs]
  );

  const effectiveScheduleForState = mergeRemoteControlIntoSchedule(scheduleForm, remoteControlState);
  const currentOpState = evaluateOperationalState(effectiveScheduleForState);
  const isModeClose = Boolean(effectiveScheduleForState.manualScannerLock);
  const isModeOverride = Boolean(effectiveScheduleForState.manualGateOverride && !effectiveScheduleForState.manualScannerLock);
  const isModeAuto = !isModeClose && !isModeOverride;
  const onlineKioskCount = consolidatedHeartbeats.filter((hb) => isKioskHeartbeatOnline(hb, heartbeatNowMs)).length;

  const handleSetKioskGateMode = async (mode: 'close' | 'auto' | 'override', customNote?: string) => {
    const noteToSave = (customNote !== undefined ? customNote : remoteNote).trim();
    const currentNote = (scheduleForm.kioskRemoteNote || '').trim();
    const isAlreadyInMode =
      (mode === 'close' && isModeClose) ||
      (mode === 'override' && isModeOverride) ||
      (mode === 'auto' && isModeAuto);

    if (isAlreadyInMode && noteToSave === currentNote) {
      return;
    }

    // Confirmation required before switching into sensitive modes (Tutup / Buka Paksa)
    if (mode === 'close' && !isModeClose) {
      const ok = await confirm({
        title: 'Tutup Kiosk Gerbang',
        message: 'Tutup Kiosk Gerbang sekarang?',
        description: 'Pemindaian kartu RFID untuk Siswa & Guru akan langsung dinonaktifkan.',
        confirmLabel: 'Ya, Tutup Kiosk',
        variant: 'warning'
      });
      if (!ok) return;
    } else if (mode === 'override' && !isModeOverride) {
      const ok = await confirm({
        title: 'Aktifkan Mode Buka Paksa',
        message: 'Aktifkan mode Buka Paksa (Override)?',
        description: 'Gerbang Kiosk akan menerima tap kartu di luar jam operasional sekolah.',
        confirmLabel: 'Ya, Aktifkan Override',
        variant: 'warning'
      });
      if (!ok) return;
    }

    void runToggleLocked(async () => {
      const activeUser = AttendanceStorage.getActiveAuthUser();
      const activeUserName = activeUser?.name || activeUser?.username || 'Super Admin';

      try {
        const remoteResult = await sendKioskRemoteCommand({
          mode,
          remoteNote: noteToSave,
          updatedBy: activeUserName
        });

        setRemoteControlState(remoteResult);
        const updatedSchedule = mergeRemoteControlIntoSchedule(scheduleForm, remoteResult);
        setScheduleForm(updatedSchedule);
        onScheduleUpdated(updatedSchedule);

        // Sinkronisasi ringan field lock saja untuk kompatibilitas mundur
        await AttendanceStorage.updateKioskLockStatus({
          manualScannerLock: remoteResult.manualScannerLock,
          manualGateOverride: remoteResult.manualGateOverride,
          kioskRemoteUpdatedAt: remoteResult.updatedAt,
          kioskRemoteUpdatedBy: remoteResult.updatedBy
        });

        if (mode === 'close') {
          toast.warning('Kiosk Ditutup Manual', 'Perintah remote terkirim. Pemindaian kartu RFID dinonaktifkan dan menunggu ACK Kiosk.');
        } else if (mode === 'override') {
          toast.warning('Mode Buka Paksa Aktif', 'Perintah remote terkirim. Kiosk dapat menerima tap kartu di luar jam operasional.');
        } else {
          toast.info('Mode Otomatis Aktif', 'Perintah remote terkirim. Kiosk kembali mengikuti jadwal operasional otomatis.');
        }
      } catch (err) {
        console.error('Gagal mengirim perintah remote Kiosk:', err);
        toast.error('Gagal Mengirim Perintah Remote', 'Periksa koneksi internet Anda lalu coba lagi.');
      }
    });
  };

  const handleSaveRemoteNoteOnly = () => {
    void runToggleLocked(async () => {
      const noteToSave = remoteNote.trim();
      const currentNote = (effectiveScheduleForState.kioskRemoteNote || '').trim();
      if (noteToSave === currentNote) return;
      const activeUser = AttendanceStorage.getActiveAuthUser();
      const activeUserName = activeUser?.name || activeUser?.username || 'Super Admin';
      const currentMode = isModeClose ? 'close' : isModeOverride ? 'override' : 'auto';

      try {
        const remoteResult = await updateKioskRemoteNote({
          remoteNote: noteToSave,
          updatedBy: activeUserName,
          currentMode
        });
        setRemoteControlState(remoteResult);
        const updatedSchedule = mergeRemoteControlIntoSchedule(scheduleForm, remoteResult);
        setScheduleForm(updatedSchedule);
        onScheduleUpdated(updatedSchedule);
        toast.success('Pesan Disimpan', 'Pesan pengumuman layar tutup Kiosk berhasil disiarkan.');
      } catch (err) {
        console.error('Gagal menyimpan pesan remote:', err);
        toast.error('Gagal Menyimpan Pesan', 'Periksa koneksi internet Anda lalu coba lagi.');
      }
    });
  };

  const handleSaveSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    void runSaveScheduleLocked(() => {
      // Validasi urutan waktu operasional
      const startMins = parseTimeToMinutes(scheduleForm.entryStartTime || '06:00');
      const deadlineMins = parseTimeToMinutes(scheduleForm.entryDeadlineTime || '07:15');
      const exitMins = parseTimeToMinutes(scheduleForm.exitStartTime || '14:00');

      if (startMins >= deadlineMins) {
        toast.error('Urutan Jam Tidak Valid', 'Jam Buka Masuk harus lebih awal dari Batas Tepat Waktu (Terlambat).');
        return;
      }
      if (deadlineMins >= exitMins) {
        toast.error('Urutan Jam Tidak Valid', 'Batas Tepat Waktu harus lebih awal dari Mulai Sesi Pulang.');
        return;
      }

      const effectiveCooldown = Number(scheduleForm.cooldownSeconds ?? scheduleForm.antiSpamCooldownSeconds ?? 60);
      // Pertahankan status kunci remote terbaru agar simpan jadwal tidak menimpa kontrol remote
      const updatedSchedule: SchoolSchedule = mergeRemoteControlIntoSchedule(
        {
          ...scheduleForm,
          lateToleranceMinutes: 0,
          entryEndTime: scheduleForm.entryEndTime || '08:30',
          cooldownSeconds: effectiveCooldown,
          antiSpamCooldownSeconds: effectiveCooldown
        },
        remoteControlState
      );
      AttendanceStorage.saveSchedule(updatedSchedule);
      setScheduleForm(updatedSchedule);
      onScheduleUpdated(updatedSchedule);
      toast.success('Pengaturan Disimpan', 'Aturan jam operasional berhasil diperbarui secara waktu nyata.');
    });
  };

  const handleUpdateKioskPin = async () => {
    if (!kioskPinInput || kioskPinInput.length < 4) {
      toast.error('PIN Tidak Valid', 'PIN Keamanan Kiosk minimal harus 4 digit angka.');
      return;
    }
    await runPinLocked(async () => {
      const res = await AttendanceStorage.setKioskPin(kioskPinInput);
      if (res.success) {
        setKioskPinInput('');
        toast.success('PIN Kiosk Diperbarui', 'PIN Kiosk Lock Screen berhasil diperbarui dan dienkripsi.');
      } else {
        toast.error('Gagal Memperbarui PIN', res.message);
      }
    });
  };

  const handleResetKioskPinDefault = async () => {
    const ok = await confirm({
      title: 'Reset PIN Keamanan Kiosk',
      message: 'Reset PIN Keamanan Kiosk ke default (1234)?',
      description: 'Pastikan Anda segera menggantinya kembali demi keamanan layar Kiosk.',
      confirmLabel: 'Ya, Reset PIN',
      variant: 'danger'
    });
    if (!ok) return;

    await runPinLocked(async () => {
      const res = await AttendanceStorage.setKioskPin('1234');
      if (res.success) {
        setKioskPinInput('');
        toast.info('PIN Kiosk Direset', 'PIN Kiosk dikembalikan ke default: 1234 (Terenkripsi).');
      } else {
        toast.error('Gagal Reset PIN', res.message);
      }
    });
  };

  return (
    <div className="space-y-5 w-full">
      {/* Page Header */}
      {/* Standardized Page Header */}
      <PageHeader
        icon={<Clock />}
        accent="blue"
        title="Jadwal & Kunci Kiosk"
        description="Atur jam masuk, batas keterlambatan, jam pulang, kunci anti-spam malam, dan PIN Kiosk."
        actions={
          <div className="w-full sm:w-auto flex items-center justify-center gap-2 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 h-9 px-3 rounded-lg text-emerald-700 dark:text-emerald-400 text-xs font-semibold whitespace-nowrap">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <span>Sinkron Real-time ke Kiosk</span>
          </div>
        }
      />

      {/* LIVE OPERATIONAL STATUS BANNER */}
      <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 w-full shadow-sm dark:shadow-none">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className={`px-2.5 py-0.5 rounded-md font-mono text-[11px] font-bold uppercase tracking-wider border ${
              currentOpState.phase === 'locked'
                ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/30'
                : currentOpState.phase === 'pre_entry'
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                : currentOpState.phase === 'terlambat'
                ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30'
                : currentOpState.phase === 'pulang'
                ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-500/30'
                : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30'
            }`}>
              {currentOpState.statusTitle}
            </span>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              Waktu Sistem: {currentOpState.currentTimeStr} WIB
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {currentOpState.statusSubtitle} • Status Scanner:{' '}
            <strong className={currentOpState.isKioskClosed ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-emerald-600 dark:text-emerald-400 font-bold'}>
              {currentOpState.isKioskClosed ? 'TUTUP / TERKUNCI' : 'AKTIF / SIAP TAP'}
            </strong>
          </p>
        </div>
      </div>

      {/* UNIFIED SINGLE-SOURCE-OF-TRUTH KIOSK GATE CONTROL */}
      <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 border-l-4 border-l-blue-600 dark:border-l-blue-500 rounded-xl p-4 sm:p-5 space-y-3.5 shadow-sm dark:shadow-none">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Radio className="w-4 h-4 text-blue-600 dark:text-blue-400 animate-pulse shrink-0" />
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Kontrol Remote Kiosk Gerbang
              </h4>
              {isModeClose ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30">
                  <Lock className="w-3 h-3" /> Ditutup Remote
                </span>
              ) : isModeOverride ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30">
                  <Unlock className="w-3 h-3" /> Buka Paksa
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30">
                  Otomatis Sesuai Jadwal
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Pusat kendali tunggal untuk menutup scanner seketika, mengembalikan ke jadwal otomatis, atau membuka paksa gerbang untuk uji coba di luar jam sekolah.
            </p>
          </div>

          <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800/80 p-1 rounded-lg border border-slate-200 dark:border-slate-700 gap-1 shrink-0 self-start md:self-center">
            <button
              type="button"
              disabled={isTogglingMode || isModeClose}
              onClick={() => handleSetKioskGateMode('close')}
              className={`h-8 px-3 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                isModeClose
                  ? 'bg-rose-600 text-white shadow-xs cursor-default'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Tutup</span>
            </button>
            <button
              type="button"
              disabled={isTogglingMode || isModeAuto}
              onClick={() => handleSetKioskGateMode('auto')}
              className={`h-8 px-3 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                isModeAuto
                  ? 'bg-emerald-600 text-white shadow-xs cursor-default'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Otomatis</span>
            </button>
            <button
              type="button"
              disabled={isTogglingMode || isModeOverride}
              onClick={() => handleSetKioskGateMode('override')}
              className={`h-8 px-3 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                isModeOverride
                  ? 'bg-amber-600 text-white shadow-xs cursor-default'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50'
              }`}
            >
              <Unlock className="w-3.5 h-3.5" />
              <span>Buka Paksa</span>
            </button>
          </div>
        </div>

        {/* Expandable Close Message Input (Only when Closed Remotely) */}
        {isModeClose && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="flex items-center gap-1.5 flex-wrap shrink-0">
              {['Hari Libur', 'Pemeliharaan', 'Acara Sekolah'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={isTogglingMode}
                  onClick={() => {
                    setRemoteNote(preset);
                    handleSetKioskGateMode('close', preset);
                  }}
                  className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 cursor-pointer transition-colors disabled:opacity-50"
                >
                  {preset}
                </button>
              ))}
            </div>
            <div className="flex gap-2 flex-1">
              <input
                type="text"
                value={remoteNote}
                onChange={(e) => setRemoteNote(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSaveRemoteNoteOnly();
                  }
                }}
                placeholder="Pesan layar tutup (opsional)..."
                className="flex-1 h-8 px-3 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                disabled={isTogglingMode}
                onClick={handleSaveRemoteNoteOnly}
                className="h-8 px-3 bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shrink-0 cursor-pointer"
              >
                Simpan
              </button>
            </div>
          </div>
        )}

        {/* LIVE KIOSK HEARTBEAT & ACK STATUS */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Monitor className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Status Terminal Kiosk (Heartbeat &amp; ACK)
              </span>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                onlineKioskCount > 0
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${onlineKioskCount > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
              {onlineKioskCount > 0 ? `${onlineKioskCount} Terminal Online` : 'Belum Ada Kiosk Online'}
            </span>
          </div>

          {consolidatedHeartbeats.length === 0 ? (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-800 rounded-lg px-3 py-2">
              Belum ada sinyal heartbeat dari PC Kiosk. Pastikan layar <code className="font-mono">/kiosk</code> sedang terbuka dan terhubung internet.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {consolidatedHeartbeats.map((hb) => {
                const online = isKioskHeartbeatOnline(hb, heartbeatNowMs);
                const acked = isKioskCommandAcknowledged(hb, remoteControlState);
                return (
                  <div
                    key={hb.deviceId}
                    className="flex flex-col gap-1.5 p-2.5 rounded-lg border border-slate-200/80 dark:border-slate-700/70 bg-slate-50/70 dark:bg-slate-900/50 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {hb.deviceLabel}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                          online
                            ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {online ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                        {online ? 'Online' : 'Offline'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap">
                      <span>Terakhir aktif: {formatLastSeenRelative(hb.lastSeenAt, heartbeatNowMs)}</span>
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          acked
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {acked ? 'Tersinkron (ACK)' : 'Menunggu ACK...'}
                      </span>
                    </div>
                    {hb.localUnlockOverride && (
                      <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded px-2 py-0.5 w-fit">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>Dibuka lokal via PIN di PC Kiosk</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* PANDUAN ATURAN BISNIS: GURU VS SISWA */}
      <div className="p-4 rounded-xl border border-blue-200/80 dark:border-blue-500/20 bg-blue-50/40 dark:bg-blue-950/20 space-y-2.5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <h4 className="text-xs font-bold text-blue-900 dark:text-blue-300 uppercase tracking-wider">
            Panduan Aturan Operasional: Guru vs Siswa
          </h4>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          <div className="bg-white/80 dark:bg-slate-900/60 p-3 rounded-lg border border-blue-100 dark:border-slate-800">
            <strong className="text-blue-700 dark:text-blue-400 block mb-1">Presensi Guru (Fleksibel):</strong>
            Guru dapat presensi kapan saja sepanjang Kiosk aktif. Tap ke-1 = Masuk Hadir (tanpa status terlambat). Tap ke-2 = Pulang Hadir (+ hitung durasi kerja). Tap ke-3 = Ditolak karena absensi hari ini sudah lengkap.
          </div>
          <div className="bg-white/80 dark:bg-slate-900/60 p-3 rounded-lg border border-blue-100 dark:border-slate-800">
            <strong className="text-emerald-700 dark:text-emerald-400 block mb-1">Presensi Siswa (Terjadwal):</strong>
            Siswa terikat aturan: Pra-Masuk ditolak, Masuk Tepat Waktu vs Terlambat, dan Jam Pulang. Sebelum jam pulang, siswa hanya bisa pulang via Izin Pulang Cepat (Tiket Pre-Approval atau Dual-Tap Guru Piket).
          </div>
        </div>
      </div>

      <form onSubmit={handleSaveSchedule} className="space-y-5 w-full">
        <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-5 sm:p-6 space-y-5 shadow-sm dark:shadow-none">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Nama Instansi / Sekolah
              </label>
              <input
                type="text"
                value={scheduleForm.schoolName}
                onChange={(e) => setScheduleForm({ ...scheduleForm, schoolName: e.target.value })}
                className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Tahun Ajaran Aktif
              </label>
              <input
                type="text"
                value={scheduleForm.academicYear || '2026/2027'}
                onChange={(e) => setScheduleForm({ ...scheduleForm, academicYear: e.target.value })}
                placeholder="2026/2027"
                className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 text-xs font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 outline-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                required
              />
              <span className="text-[10px] text-slate-400 mt-1 block">Format: YYYY/YYYY (misal: 2026/2027)</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Alamat Sekolah
              </label>
              <input
                type="text"
                value={scheduleForm.schoolAddress}
                onChange={(e) => setScheduleForm({ ...scheduleForm, schoolAddress: e.target.value })}
                className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 text-xs font-medium text-slate-900 dark:text-slate-100 outline-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
              />
            </div>
          </div>

          {/* JAM OPERASIONAL LENGKAP DENGAN PENJELASAN */}
          <div className="space-y-3 w-full pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider block">
                Konfigurasi Jam Sesi & Toleransi Keterlambatan
              </span>
              <span className="text-xs text-blue-600 dark:text-blue-400 font-semibold font-mono">
                Format 24 Jam (WIB)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full items-stretch">
              {/* 1. BUKA MASUK */}
              <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-500/20 bg-emerald-50/20 dark:bg-emerald-950/10 flex flex-col justify-between h-full">
                <div>
                  <div className="flex items-center justify-between gap-1 mb-2">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      SESI 01
                    </span>
                    <span className="text-[10px] bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 rounded font-mono font-semibold">
                      START
                    </span>
                  </div>
                  <label className="text-xs font-bold text-emerald-800 dark:text-emerald-400 block mb-2 leading-tight">
                    Buka Masuk
                  </label>
                  <input
                    type="time"
                    value={scheduleForm.entryStartTime}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, entryStartTime: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 text-xs font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 outline-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                    required
                  />
                </div>
                <div className="mt-3 pt-2.5 border-t border-emerald-200/60 dark:border-emerald-500/20 min-h-[38px] flex items-center">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    Kiosk mulai membaca kartu kedatangan siswa.
                  </span>
                </div>
              </div>

              {/* 2. TERLAMBAT */}
              <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-500/20 bg-amber-50/20 dark:bg-amber-950/10 flex flex-col justify-between h-full">
                <div>
                  <div className="flex items-center justify-between gap-1 mb-2">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      SESI 02
                    </span>
                    <span className="text-[10px] bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded font-mono font-semibold">
                      DEADLINE
                    </span>
                  </div>
                  <label className="text-xs font-bold text-amber-800 dark:text-amber-400 block mb-2 leading-tight">
                    Batas Tepat Waktu (Terlambat)
                  </label>
                  <input
                    type="time"
                    value={scheduleForm.entryDeadlineTime}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, entryDeadlineTime: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 text-xs font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 outline-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                    required
                  />
                </div>
                <div className="mt-3 pt-2.5 border-t border-amber-200/60 dark:border-amber-500/20 min-h-[38px] flex items-center">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    Lewat jam ini otomatis dicatat <strong className="text-amber-600 dark:text-amber-400 font-semibold">TERLAMBAT</strong>.
                  </span>
                </div>
              </div>

              {/* 3. BUKA PULANG */}
              <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-500/20 bg-blue-50/20 dark:bg-blue-950/10 flex flex-col justify-between h-full">
                <div>
                  <div className="flex items-center justify-between gap-1 mb-2">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      SESI 03
                    </span>
                    <span className="text-[10px] bg-blue-100 dark:bg-blue-500/20 text-blue-800 dark:text-blue-300 px-2 py-0.5 rounded font-mono font-semibold">
                      PULANG
                    </span>
                  </div>
                  <label className="text-xs font-bold text-blue-800 dark:text-blue-400 block mb-2 leading-tight">
                    Mulai Sesi Pulang
                  </label>
                  <input
                    type="time"
                    value={scheduleForm.exitStartTime}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, exitStartTime: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 text-xs font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 outline-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                    required
                  />
                </div>
                <div className="mt-3 pt-2.5 border-t border-blue-200/60 dark:border-blue-500/20 min-h-[38px] flex items-center">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    Beralih otomatis ke sesi <strong className="text-blue-600 dark:text-blue-400 font-semibold">PULANG</strong>.
                  </span>
                </div>
              </div>

              {/* 4. KUNCI KEAMANAN MALAM (ANTI-SPAM RFID) */}
              <div className="p-4 rounded-xl border border-purple-200 dark:border-purple-500/20 bg-purple-50/20 dark:bg-purple-950/10 flex flex-col justify-between h-full">
                <div>
                  <div className="flex items-center justify-between gap-1 mb-2">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      MALAM
                    </span>
                    <span className="text-[10px] bg-purple-100 dark:bg-purple-500/20 text-purple-800 dark:text-purple-300 px-2 py-0.5 rounded font-mono font-semibold">
                      ANTI-SPAM
                    </span>
                  </div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-bold text-purple-800 dark:text-purple-400 leading-tight">
                      Kunci Malam
                    </label>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={scheduleForm.nightLockEnabled !== false}
                        onChange={(e) => setScheduleForm({ ...scheduleForm, nightLockEnabled: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-8 h-4 bg-slate-300 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[1px] after:left-[1px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-purple-600"></div>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold block uppercase mb-1">Mulai Kunci</span>
                      <input
                        type="time"
                        value={scheduleForm.nightLockStart || '20:00'}
                        onChange={(e) => setScheduleForm({ ...scheduleForm, nightLockStart: e.target.value })}
                        disabled={scheduleForm.nightLockEnabled === false}
                        className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 h-10 text-xs font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 outline-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold block uppercase mb-1">Buka Pagi</span>
                      <input
                        type="time"
                        value={scheduleForm.nightLockEnd || '05:00'}
                        onChange={(e) => setScheduleForm({ ...scheduleForm, nightLockEnd: e.target.value })}
                        disabled={scheduleForm.nightLockEnabled === false}
                        className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 h-10 text-xs font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 outline-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 disabled:opacity-50"
                      />
                    </div>
                  </div>
                </div>
                <div className="mt-3 pt-2.5 border-t border-purple-200/60 dark:border-purple-500/20 min-h-[38px] flex items-center">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    Kunci anti-spam malam ({scheduleForm.nightLockStart || '20:00'} - {scheduleForm.nightLockEnd || '05:00'}).
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Batas Cooldown Anti Double-Tap (Detik)
            </label>
            <input
              type="number"
              min={5}
              max={300}
              value={scheduleForm.cooldownSeconds ?? scheduleForm.antiSpamCooldownSeconds ?? 60}
              onChange={(e) => {
                const val = Number(e.target.value);
                setScheduleForm({
                  ...scheduleForm,
                  cooldownSeconds: val,
                  antiSpamCooldownSeconds: val
                });
              }}
              className="bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 w-full sm:w-64 text-xs font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 outline-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
              required
            />
            <span className="text-[11px] text-slate-400 block mt-1">
              Mencegah tap kartu ganda oleh orang yang sama dalam rentang waktu ({scheduleForm.cooldownSeconds ?? 60} detik).
            </span>
          </div>
        </div>

        {/* KIOSK LOCK SCREEN & SECURITY PIN CONFIGURATION */}
        <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-5 space-y-3.5 shadow-sm dark:shadow-none">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Pengaturan Kiosk Lock Screen & PIN</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">Proteksi layar Kiosk dari interaksi murid tanpa pengawasan</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 text-xs font-semibold rounded-md border border-amber-200 dark:border-amber-500/30 font-mono self-start sm:self-auto">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>PIN AKTIF (TERENKRIPSI)</span>
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Saat mode Kiosk terkunci, tombol sensitif (ganti gerbang, buka dashboard, login admin, dan status database) akan terlindungi dan mewajibkan petugas memasukkan PIN terlebih dahulu.
          </p>

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2.5 pt-1">
            <div className="relative flex items-center w-full sm:w-60">
              <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              <input
                type="password"
                maxLength={8}
                value={kioskPinInput}
                onChange={(e) => setKioskPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder="PIN 4-6 Angka"
                className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg pl-10 pr-3.5 h-10 text-xs font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 outline-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
              />
            </div>

            <button
              type="button"
              onClick={handleUpdateKioskPin}
              disabled={isUpdatingPin}
              className="h-10 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium text-xs rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isUpdatingPin ? 'Menyimpan...' : 'Update PIN Kiosk'}</span>
            </button>

            <button
              type="button"
              onClick={handleResetKioskPinDefault}
              disabled={isUpdatingPin}
              className="h-10 px-3.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/60 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium transition-colors cursor-pointer shadow-sm"
            >
              Reset Default (1234)
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4">
          <button
            type="submit"
            disabled={isSavingSchedule}
            className="h-10 px-5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium text-sm rounded-lg shadow-sm transition-colors cursor-pointer flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            <span>{isSavingSchedule ? 'Menyimpan...' : 'Simpan Aturan Jam Operasional'}</span>
          </button>
        </div>
      </form>

      {/* ARSIP & SNAPSHOT OTOMATIS PRESENSI */}
      <div className="pt-2 w-full space-y-4">
        {/* Snapshot Archive Action Box */}
        <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 p-5 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4 w-full shadow-sm dark:shadow-none">
          <div>
            <div className="flex items-center gap-2 text-slate-900 dark:text-white font-semibold text-sm">
              <Database className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Arsip & Snapshot Otomatis Presensi</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xl">
              Sistem secara otomatis mengarsipkan data kemarin ke database saat pergantian hari (00:00 WIB). Anda juga dapat menyimpan snapshot rekap kehadiran hari ini secara manual kapan saja.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void runArchiveLocked(onManualArchiveToday)}
            disabled={isArchiving}
            className="h-10 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium text-xs rounded-lg transition-colors cursor-pointer flex items-center gap-2 shrink-0 shadow-sm"
          >
            <Database className="w-4 h-4" />
            <span>{isArchiving ? 'Mengarsipkan...' : 'Simpan Snapshot Hari Ini'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
