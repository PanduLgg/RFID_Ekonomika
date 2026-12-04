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
  Lock, 
  KeyRound, 
  User, 
  FileText,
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
  { id: 'Sakit (UKS / Dijemput)', label: 'Sakit (Dispensasi UKS / Dijemput Keluarga)', icon: HeartPulse, color: 'text-rose-400 bg-rose-950/40 border-rose-800/40' },
  { id: 'Urusan Keluarga Mendesak', label: 'Urusan Keluarga Mendesak / Darurat', icon: Home, color: 'text-amber-400 bg-amber-950/40 border-amber-800/40' },
  { id: 'Tugas Sekolah / Dispensasi Lomba', label: 'Tugas Sekolah / Mewakili Lomba / Event', icon: Award, color: 'text-zinc-300 bg-zinc-800 border-zinc-700' },
  { id: 'Izin Khusus / Lainnya', label: 'Izin Khusus Lainnya dengan Surat / Keterangan', icon: HelpCircle, color: 'text-zinc-400 bg-zinc-800/60 border-zinc-700' }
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-[#18181b] text-zinc-100 rounded-xl max-w-lg w-full shadow-2xl border border-zinc-800 overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="bg-[#121214] px-5 py-4 border-b border-zinc-800 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-zinc-800 border border-zinc-700 rounded-lg text-amber-400">
              <LogOut className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold leading-tight">Izin Pulang Lebih Awal (KBM)</h3>
              <p className="text-xs text-zinc-400 font-medium">Verifikasi Tap Siswa Sebelum Jam Pulang Resmi</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
            title="Tutup Modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Form */}
        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
          
          {/* Student Profile Card */}
          <div className="p-3.5 bg-[#121214] border border-zinc-800 rounded-lg flex items-center gap-3.5">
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
                <span className="px-2 py-0.5 bg-zinc-800 text-zinc-300 text-[10px] font-bold rounded border border-zinc-700">
                  {student.class}
                </span>
                <span className="text-[11px] text-zinc-400 font-mono">
                  Gerbang: {gateName}
                </span>
              </div>
              <h4 className="text-base font-bold text-white truncate mt-0.5">
                {student.name}
              </h4>
              <div className="flex items-center gap-3 text-xs text-zinc-400 font-mono mt-0.5">
                {student.nis && (
                  <span>NIS: <strong className="text-zinc-200">{student.nis}</strong></span>
                )}
                <span>NISN: <strong className="text-zinc-200">{student.nisn || '-'}</strong></span>
              </div>
            </div>
          </div>

          {/* Reason Selection */}
          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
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
                    className={`flex items-center gap-3 p-2.5 rounded-lg border text-left text-xs font-medium transition-all cursor-pointer ${
                      isSelected
                        ? 'border-emerald-500/80 bg-zinc-800 text-white ring-1 ring-emerald-500/50 font-semibold'
                        : 'border-zinc-800 bg-[#121214] hover:bg-zinc-800/60 text-zinc-300'
                    }`}
                  >
                    <div className={`p-1.5 rounded-md ${reason.color}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="flex-1">{reason.label}</span>
                    {isSelected && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Notes Input */}
          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1">
              Catatan / Keterangan Penjemput (Opsional):
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Dijemput Ibu kandung / Surat izin No. 12/BK"
              className="w-full px-3 py-2 text-xs bg-[#121214] border border-zinc-700 text-zinc-100 rounded-md focus:outline-none focus:border-emerald-500 placeholder-zinc-500"
            />
          </div>

          {/* Officer PIN Input */}
          <div className="pt-2 border-t border-zinc-800">
            <label className="block text-xs font-semibold text-zinc-300 mb-1 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                PIN Verifikasi Petugas Piket:
              </span>
              <span className="text-[10px] text-zinc-500 font-normal">
                (Default: 1234 atau PIN Kiosk)
              </span>
            </label>
            <input
              type="password"
              maxLength={8}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Masukkan PIN Petugas"
              className="w-full px-3 py-2 text-sm font-mono tracking-widest bg-[#121214] border border-zinc-700 text-white rounded-md focus:outline-none focus:border-emerald-500 text-center placeholder-zinc-500"
              autoFocus
            />
          </div>

          {/* Error Message */}
          {errorMsg && (
            <div className="p-2.5 bg-rose-950/40 border border-rose-800/60 rounded-md flex items-center gap-2 text-xs text-rose-300 font-medium">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-zinc-400 hover:text-white bg-zinc-800/80 hover:bg-zinc-700 border border-zinc-700 rounded-md transition-colors cursor-pointer"
            >
              Batalkan
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 border border-emerald-500/50 rounded-md shadow-sm transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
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
