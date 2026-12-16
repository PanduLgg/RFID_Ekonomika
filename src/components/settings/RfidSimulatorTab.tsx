import React, { useState } from 'react';
import { Student, Teacher, SchoolSchedule, GateLocation } from '../../types';
import { AttendanceStorage } from '../../lib/storage';
import { BaseModal } from '../ui/BaseModal';
import {
  Radio,
  Lock,
  Unlock,
  CreditCard,
  Activity,
  X,
  CheckCircle2,
  AlertTriangle,
  UserCheck
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { evaluateOperationalState } from '../../services/scheduleService';

export interface RfidSimulatorTabProps {
  students: Student[];
  teachers?: Teacher[];
  schedule: SchoolSchedule;
  onScheduleUpdated: (updated: SchoolSchedule) => void;
  showToast?: (msg: string) => void;
  onRefreshData: () => void;
}

interface SimulatorLogItem {
  id: string;
  timestamp: string;
  uid: string;
  name: string;
  role: string;
  gate: string;
  status: string;
  success: boolean;
  reason?: string;
}

export const RfidSimulatorTab: React.FC<RfidSimulatorTabProps> = ({
  students,
  teachers = [],
  schedule,
  onScheduleUpdated,
  showToast,
  onRefreshData
}) => {
  const { toast } = useToast();
  const [simulatorSelectedStudentId, setSimulatorSelectedStudentId] = useState<string>('');
  const [simulatorManualUid, setSimulatorManualUid] = useState<string>('');
  const [simulatorGate, setSimulatorGate] = useState<GateLocation>('pintu_depan');
  const [simulatorLogs, setSimulatorLogs] = useState<SimulatorLogItem[]>([]);
  const [simulatedResultModal, setSimulatedResultModal] = useState<any | null>(null);

  const opState = evaluateOperationalState(schedule);

  const handleToggleManualGateOverride = () => {
    const newStatus = !schedule.manualGateOverride;
    const effectiveCooldown = Number(schedule.cooldownSeconds ?? schedule.antiSpamCooldownSeconds ?? 60);
    const updatedSchedule: SchoolSchedule = {
      ...schedule,
      cooldownSeconds: effectiveCooldown,
      antiSpamCooldownSeconds: effectiveCooldown,
      manualGateOverride: newStatus
    };
    AttendanceStorage.saveSchedule(updatedSchedule);
    onScheduleUpdated(updatedSchedule);

    if (newStatus) {
      toast.warning('Mode Buka Gerbang Manual Aktif', 'Kiosk dapat menerima tap kartu di luar jam operasional untuk testing.');
      showToast?.('Mode Buka Gerbang Manual AKTIF: Kiosk dapat menerima tap kartu di luar jam operasional untuk testing & cek bug.');
    } else {
      toast.info('Mode Gerbang Normal', 'Gerbang kembali mengikuti jadwal operasional otomatis.');
      showToast?.('Mode Buka Gerbang Manual NONAKTIF: Gerbang kembali mengikuti jadwal normal.');
    }
  };

  const handleExecuteSimulatedTap = () => {
    let targetUid = simulatorManualUid.trim().toUpperCase();
    if (simulatorSelectedStudentId) {
      const std = students.find((s) => s.id === simulatorSelectedStudentId);
      if (std && std.rfidUid) {
        targetUid = std.rfidUid.trim().toUpperCase();
      }
    }

    if (!targetUid) {
      toast.error('UID Belum Dipilih', 'Pilih siswa atau masukkan nomor UID kartu RFID terlebih dahulu!');
      showToast?.('Pilih siswa atau masukkan nomor UID kartu RFID terlebih dahulu!');
      return;
    }

    // Process real RFID tap logic through storage engine
    const result = AttendanceStorage.processRfidTap(targetUid, simulatorGate);

    // Set for visual modal presentation
    setSimulatedResultModal({
      ...result,
      scanTime: `${new Date().toLocaleTimeString('id-ID')} WIB`,
      gateName: simulatorGate === 'pintu_depan' ? 'Pintu Depan' : 'Pintu Belakang'
    });

    // Add to debugging log list
    setSimulatorLogs((prev) => [
      {
        id: `sim-log-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString('id-ID'),
        uid: targetUid,
        name: result.student?.name || result.teacher?.name || 'UID Kartu Belum Terdaftar',
        role: result.userType === 'TEACHER' ? 'Guru' : result.student ? 'Siswa' : 'Anonim',
        gate: simulatorGate === 'pintu_depan' ? 'Pintu Depan' : 'Pintu Belakang',
        status: result.status || (result.success ? 'BERHASIL' : 'DITOLAK'),
        success: result.success,
        reason: result.reason || result.message
      },
      ...prev.slice(0, 14)
    ]);

    // Refresh live records & stats
    onRefreshData();
  };

  return (
    <div className="space-y-5 w-full">
      {/* Header directly on canvas */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200/60 dark:border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Radio className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Simulator & Debugging RFID Kiosk
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Uji coba virtual tap kartu RFID, evaluasi respon modal, dan pengujian gerbang
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className={`flex items-center gap-2 border px-3 py-1.5 rounded-lg text-xs font-bold font-mono ${
            opState.phase === 'locked'
              ? 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-400'
              : opState.phase === 'pre_entry'
              ? 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              : opState.phase === 'terlambat'
              ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-400'
              : opState.phase === 'pulang'
              ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-200 dark:border-blue-500/30 text-blue-700 dark:text-blue-400'
              : 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${opState.isKioskClosed ? 'bg-rose-500' : 'bg-emerald-500 animate-pulse'}`} />
            <span>{opState.statusTitle}</span>
          </div>

          {schedule.manualGateOverride ? (
            <div className="flex items-center gap-2 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/40 px-3 py-1.5 rounded-lg text-amber-800 dark:text-amber-300 text-xs font-bold font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              <span>OVERRIDE AKTIF</span>
            </div>
          ) : null}
        </div>
      </div>

      {/* 1. KONTROL MANUAL OVERRIDE GERBANG */}
      <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-5 space-y-4 shadow-sm dark:shadow-none">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Unlock className="w-4 h-4 text-amber-500 dark:text-amber-400" />
              <span>Buka Kunci Sesi Gerbang (Manual Override Uji Coba)</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
              Di luar jam operasional (lewat batas jam tap pulang), monitor Kiosk beralih ke layar Standby jam digital & pengumuman sekolah tanpa tombol tap kartu. Aktifkan opsi ini untuk mengabaikan batasan jam agar kartu RFID fisik atau simulator dapat diuji coba kapan saja.
            </p>
          </div>
          <button
            type="button"
            onClick={handleToggleManualGateOverride}
            className={`h-10 px-4 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center gap-2 shrink-0 shadow-sm ${
              schedule.manualGateOverride
                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700'
            }`}
          >
            {schedule.manualGateOverride ? (
              <>
                <Lock className="w-4 h-4 text-white" />
                <span>Kunci Kembali (Ikuti Jadwal Normal)</span>
              </>
            ) : (
              <>
                <Unlock className="w-4 h-4 text-amber-500" />
                <span>Buka Kunci Sesi Gerbang Sekarang</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 2. FORM SIMULATOR TAP KARTU */}
      <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-5 space-y-5 shadow-sm dark:shadow-none">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Panel Eksekusi Uji Coba Tap Kartu</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Pilih siswa dari database atau masukkan nomor UID kartu untuk menguji validasi kehadiran, perhitungan keterlambatan, dan melihat pop-up hasil yang muncul di Kiosk.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Target Siswa */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Pilih Siswa Terdaftar:
            </label>
            <select
              value={simulatorSelectedStudentId}
              onChange={(e) => {
                setSimulatorSelectedStudentId(e.target.value);
                if (e.target.value) {
                  const std = students.find((s) => s.id === e.target.value);
                  if (std?.rfidUid) setSimulatorManualUid(std.rfidUid);
                }
              }}
              className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 text-xs text-slate-900 dark:text-slate-100 outline-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 cursor-pointer"
            >
              <option value="">-- Atau Input Manual UID Di Bawah --</option>
              {students.map((std) => (
                <option key={std.id} value={std.id}>
                  {std.name} ({std.class}) - UID: {std.rfidUid || 'Belum Terdaftar'}
                </option>
              ))}
            </select>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
              Memilih siswa akan otomatis menyalin nomor UID RFID miliknya.
            </span>
          </div>

          {/* Manual UID Input */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Nomor UID Kartu RFID (Hex / Dec):
            </label>
            <div className="relative">
              <input
                type="text"
                value={simulatorManualUid}
                onChange={(e) => {
                  setSimulatorManualUid(e.target.value);
                  setSimulatorSelectedStudentId('');
                }}
                placeholder="Contoh: 0014283941 atau A1B2C3D4"
                className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 font-mono text-xs text-slate-900 dark:text-slate-100 outline-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
              />
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  const registered = students.find((s) => s.rfidUid);
                  if (registered) {
                    setSimulatorSelectedStudentId(registered.id);
                    setSimulatorManualUid(registered.rfidUid);
                  } else {
                    setSimulatorManualUid('0014283941');
                  }
                }}
                className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded text-[10px] font-medium cursor-pointer"
              >
                Sampel Siswa Terdaftar
              </button>
              <button
                type="button"
                onClick={() => {
                  setSimulatorSelectedStudentId('');
                  setSimulatorManualUid('9999999999');
                }}
                className="px-2 py-0.5 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 rounded text-[10px] font-medium cursor-pointer"
              >
                Sampel Kartu Baru (Non-Reg)
              </button>
            </div>
          </div>

          {/* Lokasi Gerbang */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Lokasi Gerbang Kiosk:
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSimulatorGate('pintu_depan')}
                className={`h-10 rounded-lg text-center border text-xs font-medium transition-colors cursor-pointer ${
                  simulatorGate === 'pintu_depan'
                    ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                Pintu Depan
              </button>
              <button
                type="button"
                onClick={() => setSimulatorGate('pintu_belakang')}
                className={`h-10 rounded-lg text-center border text-xs font-medium transition-colors cursor-pointer ${
                  simulatorGate === 'pintu_belakang'
                    ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                Pintu Belakang
              </button>
            </div>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
              Simulasikan perangkat scanner RFID yang menerima sinyal kartu.
            </span>
          </div>
        </div>

        <div className="pt-2 flex justify-start">
          <button
            type="button"
            onClick={handleExecuteSimulatedTap}
            className="h-10 px-5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium flex items-center gap-2 cursor-pointer shadow-sm transition-colors"
          >
            <Radio className="w-4 h-4 animate-pulse" />
            <span>Eksekusi Tap Kartu & Tinjau Modal Hasil</span>
          </button>
        </div>
      </div>

      {/* 3. LOG HASIL SIMULASI SESI INI */}
      <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-5 space-y-4 shadow-sm dark:shadow-none">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              <span>Log Riwayat Uji Coba Tap ({simulatorLogs.length} Catatan)</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Daftar eksekusi pengujian tap kartu RFID yang telah dicoba pada sesi admin saat ini.
            </p>
          </div>
          {simulatorLogs.length > 0 && (
            <button
              type="button"
              onClick={() => setSimulatorLogs([])}
              className="h-8 px-3 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium cursor-pointer transition-colors"
            >
              Bersihkan Log
            </button>
          )}
        </div>

        <div className="border border-slate-200/90 dark:border-slate-700/80 rounded-xl overflow-hidden overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700 dark:text-slate-200 min-w-max">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-slate-700/80 text-[11px]">
              <tr>
                <th className="py-2.5 px-3">Waktu</th>
                <th className="py-2.5 px-3">UID Kartu</th>
                <th className="py-2.5 px-3">Nama Target</th>
                <th className="py-2.5 px-3">Peran</th>
                <th className="py-2.5 px-3">Gerbang</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Respon Sistem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700/60 font-medium">
              {simulatorLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400 dark:text-slate-500">
                    Belum ada pengujian tap kartu. Pilih siswa atau masukkan nomor UID di atas lalu klik &ldquo;Eksekusi Tap Kartu&rdquo;.
                  </td>
                </tr>
              ) : (
                simulatorLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-3 font-mono font-bold whitespace-nowrap">{log.timestamp} WIB</td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                        {log.uid}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">{log.name}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                        {log.role}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 dark:text-slate-400">{log.gate}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold border ${
                          log.success
                            ? log.status === 'TERLAMBAT'
                              ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30'
                              : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30'
                            : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/30'
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 text-[11px] max-w-xs truncate">
                      {log.reason || '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* RFID SIMULATOR MODAL PRESENTATION USING BASEMODAL */}
      {simulatedResultModal && (
        <BaseModal
          isOpen={true}
          onClose={() => setSimulatedResultModal(null)}
          title="Hasil Pratinjau Modal Kiosk"
          subtitle="Tampilan simulasi seperti yang muncul pada monitor Kiosk gerbang"
          icon={<Radio className="w-5 h-5 text-blue-600 dark:text-blue-400" />}
          size="md"
          footer={
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSimulatedResultModal(null)}
                className="h-10 px-5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium shadow-sm transition-colors cursor-pointer"
              >
                Tutup Pratinjau
              </button>
            </div>
          }
        >
          <div
            className={`p-6 rounded-xl border text-center space-y-4 shadow-sm ${
              simulatedResultModal.success
                ? simulatedResultModal.record?.type === 'PULANG'
                  ? 'bg-blue-50/60 dark:bg-blue-950/20 border-blue-200 dark:border-blue-500/30'
                  : simulatedResultModal.status === 'TERLAMBAT'
                  ? 'bg-amber-50/60 dark:bg-amber-950/20 border-amber-200 dark:border-amber-500/30'
                  : 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-500/30'
                : 'bg-rose-50/60 dark:bg-rose-950/20 border-rose-200 dark:border-rose-500/30'
            }`}
          >
            {/* Avatar / Monogram */}
            <div className="flex justify-center">
              {simulatedResultModal.student?.avatarUrl || simulatedResultModal.teacher?.avatarUrl ? (
                <img
                  src={simulatedResultModal.student?.avatarUrl || simulatedResultModal.teacher?.avatarUrl}
                  alt={simulatedResultModal.student?.name || simulatedResultModal.teacher?.name}
                  className="w-20 h-24 rounded-lg object-cover border border-slate-300 dark:border-slate-700 shadow-sm"
                />
              ) : (
                <div className="w-20 h-24 rounded-lg flex flex-col items-center justify-center border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm">
                  <span className="text-2xl font-black text-slate-700 dark:text-slate-200 font-mono tracking-wider">
                    {(
                      simulatedResultModal.student?.name ||
                      simulatedResultModal.teacher?.name ||
                      'ID'
                    )
                      .slice(0, 2)
                      .toUpperCase()}
                  </span>
                  <span className="text-[9px] text-slate-400 mt-1 uppercase tracking-widest font-mono">
                    {simulatedResultModal.teacher ? 'GURU' : 'SISWA'}
                  </span>
                </div>
              )}
            </div>

            {/* Status Badge */}
            <div className="inline-block">
              <span
                className={`px-3 py-1 rounded-md text-xs font-bold uppercase tracking-wider ${
                  simulatedResultModal.success
                    ? simulatedResultModal.record?.type === 'PULANG'
                      ? 'bg-blue-600 text-white'
                      : simulatedResultModal.status === 'TERLAMBAT'
                      ? 'bg-amber-500 text-slate-950 font-black'
                      : 'bg-emerald-600 text-white'
                    : 'bg-rose-600 text-white'
                }`}
              >
                {simulatedResultModal.success
                  ? simulatedResultModal.record?.type === 'PULANG'
                    ? 'PRESENSI PULANG DITERIMA'
                    : simulatedResultModal.status === 'TERLAMBAT'
                    ? `TERLAMBAT (+${simulatedResultModal.lateMinutes || simulatedResultModal.record?.lateMinutes || 0}m)`
                    : 'PRESENSI TEPAT WAKTU'
                  : simulatedResultModal.reason === 'UNREGISTERED_CARD'
                  ? 'KARTU BELUM TERDAFTAR'
                  : 'PRESENSI DITOLAK'}
              </span>
            </div>

            {/* Name & Target */}
            <div>
              <h4 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                {simulatedResultModal.student?.name ||
                  simulatedResultModal.teacher?.name ||
                  (simulatedResultModal.reason === 'UNREGISTERED_CARD' ? 'Kartu RFID Anonim' : 'Presensi Tidak Sah')}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {simulatedResultModal.student ? (
                  <>
                    Kelas: <strong className="text-slate-800 dark:text-slate-200">{simulatedResultModal.student.class}</strong> &bull; NISN:{' '}
                    <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {simulatedResultModal.student.nisn}
                    </strong>
                  </>
                ) : simulatedResultModal.teacher ? (
                  <>
                    Guru / PTK: <strong className="text-slate-800 dark:text-slate-200">{simulatedResultModal.teacher.position}</strong> &bull; NIP:{' '}
                    <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {simulatedResultModal.teacher.nip}
                    </strong>
                  </>
                ) : (
                  <span>
                    UID: <strong className="font-mono text-slate-800 dark:text-slate-200">{simulatedResultModal.rfidUid || '-'}</strong>
                  </span>
                )}
              </p>
            </div>

            {/* Information Grid */}
            <div className="grid grid-cols-2 gap-2 text-left bg-white dark:bg-[#0B1120] p-3 rounded-xl border border-slate-200 dark:border-slate-700/80 text-xs">
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-semibold uppercase tracking-wider">
                  Waktu Tap Scanner
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {simulatedResultModal.scanTime || `${new Date().toLocaleTimeString('id-ID')} WIB`}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-semibold uppercase tracking-wider">
                  Lokasi Gerbang
                </span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {simulatedResultModal.gateName || 'Pintu Depan'}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-semibold uppercase tracking-wider">
                  Nomor UID Kartu
                </span>
                <span className="font-mono text-slate-800 dark:text-slate-200">
                  {simulatedResultModal.student?.rfidUid ||
                    simulatedResultModal.teacher?.rfidUid ||
                    simulatedResultModal.rfidUid ||
                    '-'}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-semibold uppercase tracking-wider">
                  Urutan Kedatangan
                </span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                  {simulatedResultModal.arrivalRankText ||
                    (simulatedResultModal.arrivalRank ? `#${simulatedResultModal.arrivalRank}` : '-')}
                </span>
              </div>
            </div>

            {/* Message / Audio Simulation Text */}
            <div className="p-2.5 rounded-xl bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700/80 text-xs text-slate-700 dark:text-slate-300 text-left">
              <span className="text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400 block">
                Pesan Suara / Respon Kiosk:
              </span>
              <p className="font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                &ldquo;{simulatedResultModal.message}&rdquo;
              </p>
            </div>
          </div>
        </BaseModal>
      )}
    </div>
  );
};
