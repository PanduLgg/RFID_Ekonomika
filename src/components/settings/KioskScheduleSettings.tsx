import React, { useState, useEffect } from 'react';
import { SchoolSchedule } from '../../types';
import { AttendanceStorage } from '../../lib/storage';
import { BaseModal } from '../ui/BaseModal';
import {
  Clock,
  Save,
  Lock,
  KeyRound,
  Database,
  RotateCcw,
  AlertTriangle,
  RotateCw,
  Radio,
  ShieldCheck,
  CheckCircle2
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { evaluateOperationalState, parseTimeToMinutes } from '../../services/scheduleService';

export interface KioskScheduleSettingsProps {
  schedule: SchoolSchedule;
  onScheduleUpdated: (updated: SchoolSchedule) => void;
  showToast?: (msg: string) => void;
  onResetTodayAttendance: () => void;
  onManualArchiveToday: () => void;
}

export const KioskScheduleSettings: React.FC<KioskScheduleSettingsProps> = ({
  schedule,
  onScheduleUpdated,
  showToast,
  onResetTodayAttendance,
  onManualArchiveToday
}) => {
  const { toast } = useToast();
  const [scheduleForm, setScheduleForm] = useState<SchoolSchedule>(schedule);
  const [kioskPinInput, setKioskPinInput] = useState<string>(() => AttendanceStorage.getKioskPin());
  const [isResetTodayModalOpen, setIsResetTodayModalOpen] = useState<boolean>(false);

  useEffect(() => {
    setScheduleForm(schedule);
  }, [schedule]);

  const currentOpState = evaluateOperationalState(scheduleForm);

  const handleToggleManualScannerLock = () => {
    const newStatus = !scheduleForm.manualScannerLock;
    const effectiveCooldown = Number(scheduleForm.cooldownSeconds ?? scheduleForm.antiSpamCooldownSeconds ?? 60);
    const activeUser = AttendanceStorage.getActiveAuthUser();
    const activeUserName = activeUser?.name || activeUser?.username || 'Super Admin';
    const nowIso = new Date().toISOString();

    const updatedSchedule: SchoolSchedule = {
      ...scheduleForm,
      cooldownSeconds: effectiveCooldown,
      antiSpamCooldownSeconds: effectiveCooldown,
      manualScannerLock: newStatus,
      manualGateOverride: newStatus ? false : scheduleForm.manualGateOverride,
      kioskRemoteUpdatedAt: nowIso,
      kioskRemoteUpdatedBy: activeUserName
    };
    AttendanceStorage.saveSchedule(updatedSchedule);
    setScheduleForm(updatedSchedule);
    onScheduleUpdated(updatedSchedule);

    if (newStatus) {
      toast.warning('Kiosk Ditutup Manual', 'Pemindaian kartu RFID dinonaktifkan dan layar Kiosk menampilkan mode terkunci.');
      showToast?.('Kiosk Ditutup Manual: Pemindaian kartu RFID dinonaktifkan.');
    } else {
      toast.info('Kiosk Dibuka Normal', 'Kiosk kembali mengikuti jadwal operasional otomatis.');
      showToast?.('Kiosk Dibuka Normal: Kiosk kembali mengikuti jadwal otomatis.');
    }
  };

  const handleToggleManualGateOverride = () => {
    const newStatus = !scheduleForm.manualGateOverride;
    const effectiveCooldown = Number(scheduleForm.cooldownSeconds ?? scheduleForm.antiSpamCooldownSeconds ?? 60);
    const activeUser = AttendanceStorage.getActiveAuthUser();
    const activeUserName = activeUser?.name || activeUser?.username || 'Super Admin';
    const nowIso = new Date().toISOString();

    const updatedSchedule: SchoolSchedule = {
      ...scheduleForm,
      cooldownSeconds: effectiveCooldown,
      antiSpamCooldownSeconds: effectiveCooldown,
      manualGateOverride: newStatus,
      manualScannerLock: newStatus ? false : scheduleForm.manualScannerLock,
      kioskRemoteUpdatedAt: nowIso,
      kioskRemoteUpdatedBy: activeUserName
    };
    AttendanceStorage.saveSchedule(updatedSchedule);
    setScheduleForm(updatedSchedule);
    onScheduleUpdated(updatedSchedule);

    if (newStatus) {
      toast.warning('Mode Buka Gerbang Manual Aktif', 'Kiosk dapat menerima tap kartu di luar jam operasional untuk testing.');
      showToast?.('Mode Buka Gerbang Manual AKTIF: Kiosk dapat menerima tap kartu di luar jam operasional untuk testing & cek bug.');
    } else {
      toast.info('Mode Gerbang Normal', 'Gerbang kembali mengikuti jadwal operasional otomatis.');
      showToast?.('Mode Buka Gerbang Manual NONAKTIF: Gerbang kembali mengikuti jadwal normal.');
    }
  };

  const handleSaveSchedule = (e: React.FormEvent) => {
    e.preventDefault();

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
    const updatedSchedule: SchoolSchedule = {
      ...scheduleForm,
      lateToleranceMinutes: 0,
      entryEndTime: scheduleForm.entryEndTime || '08:30',
      cooldownSeconds: effectiveCooldown,
      antiSpamCooldownSeconds: effectiveCooldown
    };
    AttendanceStorage.saveSchedule(updatedSchedule);
    setScheduleForm(updatedSchedule);
    onScheduleUpdated(updatedSchedule);
    toast.success('Pengaturan Disimpan', 'Aturan jam operasional berhasil diperbarui secara waktu nyata.');
    showToast?.('Pengaturan Waktu & Aturan Jam Operasional Berhasil Disimpan & Diperbarui Secara Waktu Nyata!');
  };

  const handleUpdateKioskPin = () => {
    if (!kioskPinInput || kioskPinInput.length < 4) {
      toast.error('PIN Tidak Valid', 'PIN Keamanan Kiosk minimal harus 4 digit angka.');
      return;
    }
    AttendanceStorage.setKioskPin(kioskPinInput);
    toast.success('PIN Kiosk Diperbarui', `PIN Kiosk Lock Screen berhasil diperbarui menjadi "${kioskPinInput}".`);
    showToast?.(`PIN Kiosk Lock Screen berhasil diperbarui menjadi "${kioskPinInput}"!`);
  };

  const handleResetKioskPinDefault = () => {
    AttendanceStorage.setKioskPin('1234');
    setKioskPinInput('1234');
    toast.info('PIN Kiosk Direset', 'PIN Kiosk dikembalikan ke default: 1234.');
    showToast?.('PIN Kiosk dikembalikan ke default: 1234');
  };

  return (
    <div className="space-y-5 w-full">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200/60 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Jadwal & Kunci Kiosk
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Ubah jam masuk, batas waktu keterlambatan, jam pulang, kunci anti-spam malam, dan PIN Kiosk sekolah.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 px-3 py-1.5 rounded-lg text-emerald-700 dark:text-emerald-400 text-xs font-semibold">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>Sinkron Waktu Nyata ke Kiosk</span>
        </div>
      </div>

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

      {/* DUAL CONTROL BOX: KUNCI SCANNER MANUAL & BUKA GERBANG MANUAL */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full">
        {/* 1. Kunci Scanner Manual */}
        <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-3 shadow-sm dark:shadow-none">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold uppercase tracking-wider border ${
                scheduleForm.manualScannerLock
                  ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/30'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
              }`}>
                {scheduleForm.manualScannerLock ? 'SCANNER TERKUNCI' : 'SCANNER BUKA'}
              </span>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                Kunci Operasional Scanner
              </h4>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Tutup scanner dan aktifkan layar kunci malam Kiosk seketika untuk Siswa & Guru.
            </p>
          </div>
          <button
            type="button"
            onClick={handleToggleManualScannerLock}
            className={`h-9 px-3.5 rounded-lg font-medium text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer w-fit shadow-sm ${
              scheduleForm.manualScannerLock
                ? 'bg-rose-600 hover:bg-rose-700 text-white'
                : 'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/60'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>{scheduleForm.manualScannerLock ? 'Buka Kunci Scanner' : 'Kunci Scanner Sekarang'}</span>
          </button>
        </div>

        {/* 2. Buka Gerbang Manual (Override) */}
        <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-3 shadow-sm dark:shadow-none">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold uppercase tracking-wider border ${
                scheduleForm.manualGateOverride
                  ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
              }`}>
                {scheduleForm.manualGateOverride ? 'OVERRIDE MANUAL' : 'SESUAI JADWAL'}
              </span>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                Buka Gerbang Manual (Override)
              </h4>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Buka gerbang untuk testing RFID, audio TTS sambutan, dan cek bug di luar jam sekolah.
            </p>
          </div>
          <button
            type="button"
            onClick={handleToggleManualGateOverride}
            className={`h-9 px-3.5 rounded-lg font-medium text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer w-fit shadow-sm ${
              scheduleForm.manualGateOverride
                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                : 'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/60'
            }`}
          >
            <span>{scheduleForm.manualGateOverride ? 'Matikan Override' : 'Buka Gerbang Manual'}</span>
          </button>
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
            <div className="px-2.5 py-1 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 text-xs font-semibold rounded-md border border-amber-200 dark:border-amber-500/30 font-mono tabular-nums self-start sm:self-auto">
              PIN AKTIF: {AttendanceStorage.getKioskPin()}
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
              className="h-10 px-4 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Update PIN Kiosk</span>
            </button>

            <button
              type="button"
              onClick={handleResetKioskPinDefault}
              className="h-10 px-3.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/60 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium transition-colors cursor-pointer shadow-sm"
            >
              Reset Default (1234)
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4">
          <button
            type="submit"
            className="h-10 px-5 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm rounded-lg shadow-sm transition-colors cursor-pointer flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            <span>Simpan Aturan Jam Operasional</span>
          </button>
        </div>
      </form>

      {/* DANGER ZONE: RESET ABSENSI HARI INI & SNAPSHOT */}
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
            onClick={onManualArchiveToday}
            className="h-10 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs rounded-lg transition-colors cursor-pointer flex items-center gap-2 shrink-0 shadow-sm"
          >
            <Database className="w-4 h-4" />
            <span>Simpan Snapshot Hari Ini</span>
          </button>
        </div>

        {/* Reset Today Action Box */}
        <div className="ui-card bg-white dark:bg-[#151F32] border border-rose-200/80 dark:border-rose-500/20 p-5 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4 w-full shadow-sm dark:shadow-none">
          <div>
            <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-semibold text-sm">
              <AlertTriangle className="w-4 h-4 text-rose-500" />
              <span>Zona Reset: Bersihkan Data Presensi Hari Ini</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xl">
              Gunakan tombol ini jika terdapat kesalahan penginputan kartu atau ingin mengulang pencatatan absensi hari ini ({new Date().toISOString().split('T')[0]}) dari awal. Data snapshot sebelum reset akan otomatis diarsipkan.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsResetTodayModalOpen(true)}
            className="h-10 px-4 bg-rose-600 hover:bg-rose-700 text-white font-medium text-xs rounded-lg transition-colors cursor-pointer shrink-0 shadow-sm flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Absensi Hari Ini</span>
          </button>
        </div>
      </div>

      {/* MODAL KONFIRMASI RESET ABSENSI HARI INI */}
      <BaseModal
        isOpen={isResetTodayModalOpen}
        onClose={() => setIsResetTodayModalOpen(false)}
        title="Reset Absensi Hari Ini"
        subtitle="Konfirmasi Pembersihan Log Hari Ini"
        icon={<RotateCcw className="w-5 h-5 text-rose-600 dark:text-rose-400" />}
        size="md"
        footer={
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setIsResetTodayModalOpen(false)}
              className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer transition-colors"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => {
                setIsResetTodayModalOpen(false);
                onResetTodayAttendance();
              }}
              className="h-10 px-5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-medium shadow-sm transition-colors cursor-pointer flex items-center gap-2"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Ya, Reset Absensi Hari Ini</span>
            </button>
          </div>
        }
      >
        <div className="p-4 bg-rose-50 dark:bg-rose-500/10 rounded-xl border border-rose-200 dark:border-rose-500/20 text-xs text-slate-700 dark:text-slate-300 space-y-2">
          <p className="font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            Tindakan ini akan menghapus seluruh rekaman tap masuk & pulang tanggal:
          </p>
          <div className="p-2.5 bg-white dark:bg-[#0B1120] rounded-lg text-center font-mono font-bold text-slate-900 dark:text-slate-100 text-sm border border-slate-200 dark:border-slate-700">
            {new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </div>
          <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
            <li>Cocok digunakan jika ada pengujian atau kesalahan pembacaan kartu RFID.</li>
            <li>
              <strong className="text-emerald-600 dark:text-emerald-400">Aman:</strong> Data master siswa, kelas, nomor RFID, dan riwayat hari sebelumnya <strong>TIDAK</strong> akan terhapus.
            </li>
          </ul>
        </div>
      </BaseModal>
    </div>
  );
};
