import React, { useState, useEffect } from 'react';
import { Student, GateLocation, AttendanceStatus } from '../../types';
import { AttendanceStorage } from '../../lib/storage';
import { hasPermission } from '../../lib/permissions';
import { useActionLock } from '../../hooks/useActionLock';
import { useToast } from '../../context/ToastContext';
import { Sliders, CheckCircle2 } from 'lucide-react';
import { BaseModal } from '../ui/BaseModal';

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
    <BaseModal
      isOpen={isOpen}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      title="Presensi Manual"
      subtitle="Pencatatan jika kartu RFID tertinggal"
      icon={<Sliders className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />}
      size="md"
      closeOnBackdrop={!isSubmitting}
      footer={
        <>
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
            form="manual-checkin-form"
            disabled={isSubmitting}
            className="h-10 px-4 rounded-lg text-sm font-medium bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{isSubmitting ? 'Menyimpan...' : 'Simpan Presensi'}</span>
          </button>
        </>
      }
    >
      <form id="manual-checkin-form" onSubmit={handleSubmit} className="space-y-4">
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
      </form>
    </BaseModal>
  );
};
