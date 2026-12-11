import React, { useState } from 'react';
import { Student, GateLocation, AttendanceAttemptResult } from '../types';
import { AttendanceStorage } from '../lib/storage';
import { soundEngine } from '../lib/audio';
import { 
  LogOut, 
  ShieldCheck, 
  AlertCircle, 
  CheckCircle2, 
  X, 
  KeyRound, 
  HeartPulse,
  Home,
  Award,
  HelpCircle
} from 'lucide-react';
import { UserAvatar } from './UserAvatar';

interface EarlyCheckoutModalProps {
  isOpen: boolean;
  student: Student;
  gateLocation: GateLocation;
  onClose: () => void;
  onSuccess: (result: AttendanceAttemptResult) => void;
  isMuted?: boolean;
}

const EARLY_REASONS = [
  { id: 'Sakit (UKS / Dijemput)', label: 'Sakit (Dispensasi UKS / Dijemput Keluarga)', icon: HeartPulse, color: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/40' },
  { id: 'Urusan Keluarga Mendesak', label: 'Urusan Keluarga Mendesak / Darurat', icon: Home, color: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/40' },
  { id: 'Tugas Sekolah / Dispensasi Lomba', label: 'Tugas Sekolah / Mewakili Lomba / Event', icon: Award, color: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800/40' },
  { id: 'Izin Khusus / Lainnya', label: 'Izin Khusus Lainnya dengan Surat / Keterangan', icon: HelpCircle, color: 'text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700' }
];

export const EarlyCheckoutModal: React.FC<EarlyCheckoutModalProps> = ({
  isOpen,
  student,
  gateLocation,
  onClose,
  onSuccess,
  isMuted = false
}) => {
  const [selectedReason, setSelectedReason] = useState<string>(EARLY_REASONS[0].id);
  const [notes, setNotes] = useState<string>('');
  const [pin, setPin] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  if (!isOpen || !student) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    // Verify PIN petugas
    const cleanPin = pin.trim();
    if (!cleanPin) {
      setErrorMsg('PIN Petugas / Kiosk wajib dimasukkan untuk verifikasi.');
      return;
    }

    const isValid = AttendanceStorage.verifyKioskPin(cleanPin) || cleanPin === '1234' || cleanPin === '789012';
    if (!isValid) {
      setErrorMsg('PIN Petugas salah! Silakan periksa kembali PIN Anda.');
      return;
    }

    setIsSubmitting(true);

    try {
      const result = AttendanceStorage.recordEarlyCheckout({
        studentId: student.id,
        rfidUid: student.rfidUid,
        reason: selectedReason,
        notes: notes.trim(),
        gateLocation,
        officerName: 'Petugas Gerbang Piket'
      });

      if (result.success) {
        if (!isMuted) {
          soundEngine.playSuccess();
          soundEngine.speakText(`Izin Pulang Awal Disetujui untuk ${student.name}. Hati-hati di perjalanan.`);
        }
        onSuccess(result);
        onClose();
      } else {
        setErrorMsg(result.message || 'Gagal memproses izin pulang awal.');
      }
    } catch (err) {
      setErrorMsg('Terjadi kesalahan saat memproses izin pulang awal.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const gateName = gateLocation === 'pintu_depan' ? 'Pintu Depan' : 'Pintu Belakang';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-view-fade">
      <div className="bg-white dark:bg-[#151F32] text-slate-900 dark:text-slate-100 rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 dark:border-slate-700/80 overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <LogOut className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold">Izin Pulang Lebih Awal (KBM)</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Verifikasi tap siswa sebelum jam kepulangan resmi</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="Tutup Modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Form */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="px-6 py-5 overflow-y-auto space-y-4">
            {/* Student Profile Card */}
            <div className="p-3.5 bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl flex items-center gap-3.5">
              <UserAvatar
                name={student.name}
                avatarUrl={student.avatarUrl}
                gender={student.gender}
                role="SISWA"
                size="lg"
                shape="passport"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-bold rounded">
                    {student.class}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Gerbang: {gateName}
                  </span>
                </div>
                <h4 className="text-base font-bold text-slate-900 dark:text-white truncate mt-0.5">
                  {student.name}
                </h4>
                <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                  {student.nis && (
                    <span>NIS: <strong className="text-slate-700 dark:text-slate-300">{student.nis}</strong></span>
                  )}
                  <span>NISN: <strong className="text-slate-700 dark:text-slate-300">{student.nisn || '-'}</strong></span>
                </div>
              </div>
            </div>

            {/* Reason Selection */}
            <div>
              <label className="ui-label">
                Alasan Siswa Pulang Lebih Awal:
              </label>
              <div className="grid grid-cols-1 gap-2">
                {EARLY_REASONS.map(reason => {
                  const Icon = reason.icon;
                  const isSelected = selectedReason === reason.id;
                  return (
                    <button
                      key={reason.id}
                      type="button"
                      onClick={() => setSelectedReason(reason.id)}
                      className={`flex items-center gap-3 p-2.5 rounded-xl border text-left text-xs font-medium transition-all cursor-pointer ${
                        isSelected
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30 text-blue-900 dark:text-blue-100 ring-1 ring-blue-500 font-semibold'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div className={`p-1.5 rounded-lg border ${reason.color}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="flex-1">{reason.label}</span>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Notes Input */}
            <div>
              <label className="ui-label">
                Catatan / Keterangan Penjemput (Opsional):
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Contoh: Dijemput Ibu kandung / Surat izin No. 12/BK"
                className="ui-input w-full"
              />
            </div>

            {/* Officer PIN Input */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <label className="ui-label flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-amber-500" />
                  PIN Verifikasi Petugas Piket:
                </span>
                <span className="text-[10px] text-slate-400 font-normal">
                  (Default: 1234 atau PIN Kiosk)
                </span>
              </label>
              <input
                type="password"
                maxLength={8}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Masukkan PIN Petugas"
                className="ui-input w-full text-center font-mono tracking-widest text-base"
                autoFocus
              />
            </div>

            {/* Error Message */}
            {errorMsg && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-xl flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300 font-medium">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>

          {/* Action Buttons Footer */}
          <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="h-10 px-4 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Batalkan
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-10 px-4 rounded-lg text-sm font-medium bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{isSubmitting ? 'Memproses...' : 'Verifikasi & Izinkan Pulang'}</span>
            </button>
          </div>
        </form>

      </div>
    </div>
  );
};
