import React, { useState, useEffect } from 'react';
import { Student, GateLocation, AttendanceStatus } from '../../types';
import { AttendanceStorage } from '../../lib/storage';
import { hasPermission } from '../../lib/permissions';
import { useActionLock } from '../../hooks/useActionLock';
import { useToast } from '../../context/ToastContext';
import { Sliders, X, CheckCircle2 } from 'lucide-react';

interface ManualCheckinModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const ManualCheckinModal: React.FC<ManualCheckinModalProps> = ({
  isOpen,
  onClose,
  onSuccess
}) => {
  const { toast } = useToast();
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [type, setType] = useState<'MASUK' | 'PULANG'>('MASUK');
  const [status, setStatus] = useState<'TEPAT_WAKTU' | 'TERLAMBAT' | 'IZIN' | 'SAKIT' | 'ALPHA'>('TEPAT_WAKTU');
  const [gateLocation, setGateLocation] = useState<GateLocation>('pintu_depan');
  const [notes, setNotes] = useState<string>('Kartu Pelajar Ketinggalan di Rumah');
  const { isLocked: isSubmitting, runLocked: runSubmitLocked } = useActionLock(400);

  useEffect(() => {
    if (isOpen) {
      setSelectedStudentId('');
      setType('MASUK');
      setStatus('TEPAT_WAKTU');
      setGateLocation('pintu_depan');
      setNotes('Kartu Pelajar Ketinggalan di Rumah');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const students = AttendanceStorage.getStudents();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    await runSubmitLocked(() => {
      const activeUser = AttendanceStorage.getActiveAuthUser();
      if (!hasPermission(activeUser, 'manual_checkin')) {
        toast.error('Akses Ditolak', 'Anda tidak memiliki izin untuk melakukan pencatatan presensi manual (manual_checkin). Silakan hubungi Administrator.');
        return;
      }

      if (!selectedStudentId) {
        toast.warning('Siswa Belum Dipilih', 'Pilih siswa terlebih dahulu!');
        return;
      }

      const res = AttendanceStorage.createManualAttendance(
        selectedStudentId,
        type,
        status,
        gateLocation,
        notes
      );

      if (res.success) {
        toast.success('Presensi Manual Tercatat', res.message);
        onSuccess();
        onClose();
      } else {
        toast.error('Presensi Manual Gagal', res.message);
      }
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-view-fade">
      <div className="bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100 max-w-md w-full flex flex-col">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-200 dark:border-emerald-800/40">
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold">Presensi Manual</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Pencatatan jika kartu RFID tertinggal</p>
            </div>
          </div>
          <button 
            type="button" 
            onClick={onClose} 
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body Form */}
        <form onSubmit={handleSubmit} className="flex flex-col">
          <div className="px-6 py-5 space-y-4 overflow-y-auto">
            <div>
              <label className="ui-label">Pilih Peserta Didik</label>
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="ui-input w-full"
                required
              >
                <option value="">-- Pilih Siswa --</option>
                {students.map(std => (
                  <option key={std.id} value={std.id}>
                    {std.name} ({std.class}) - NISN: {std.nisn || '-'}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="ui-label">Jenis Presensi</label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as 'MASUK' | 'PULANG')}
                  className="ui-input w-full"
                >
                  <option value="MASUK">Presensi MASUK</option>
                  <option value="PULANG">Presensi PULANG</option>
                </select>
              </div>

              <div>
                <label className="ui-label">Status Presensi</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'TEPAT_WAKTU' | 'TERLAMBAT' | 'IZIN' | 'SAKIT' | 'ALPHA')}
                  className="ui-input w-full"
                >
                  <option value="TEPAT_WAKTU">Tepat Waktu</option>
                  <option value="TERLAMBAT">Terlambat</option>
                  <option value="IZIN">Izin</option>
                  <option value="SAKIT">Sakit</option>
                  <option value="ALPHA">Tanpa Keterangan</option>
                </select>
              </div>
            </div>

            <div>
              <label className="ui-label">Titik Gerbang Masuk/Keluar</label>
              <select
                value={gateLocation}
                onChange={(e) => setGateLocation(e.target.value as GateLocation)}
                className="ui-input w-full"
              >
                <option value="pintu_depan">Pintu Depan</option>
                <option value="pintu_belakang">Pintu Belakang</option>
              </select>
            </div>

            <div>
              <label className="ui-label">Alasan / Catatan Guru</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="ui-input w-full"
                placeholder="Contoh: Kartu Pelajar Ketinggalan di Rumah"
                required
              />
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="h-10 px-4 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-10 px-4 rounded-lg text-sm font-medium bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isSubmitting ? 'Menyimpan...' : 'Simpan Presensi'}</span>
            </button>
          </div>
        </form>

      </div>
    </div>
  );
};
