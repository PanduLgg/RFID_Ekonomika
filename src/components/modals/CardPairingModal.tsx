import React, { useState, useEffect, useMemo } from 'react';
import { Student } from '../../types';
import { AttendanceStorage } from '../../lib/storage';
import { normalizeCode } from '../../lib/duplicateValidator';
import { CreditCard, X, Check, Wifi, AlertCircle } from 'lucide-react';
import { UserAvatar } from '../ui/UserAvatar';
import { useToast } from '../../context/ToastContext';
import { useActionLock } from '../../hooks/useActionLock';

interface CardPairingModalProps {
  student: Student | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const CardPairingModal: React.FC<CardPairingModalProps> = ({
  student,
  onClose,
  onSuccess
}) => {
  const { toast } = useToast();
  const [rfidUid, setRfidUid] = useState<string>('');
  const { isLocked: isSaving, runLocked: runSaveLocked } = useActionLock(400);

  useEffect(() => {
    if (student) {
      setRfidUid(normalizeCode(student.rfidUid));
    }
  }, [student]);

  const cleanUid = normalizeCode(rfidUid);

  const duplicateCheck = useMemo(() => {
    if (!student || !cleanUid) return { taken: false };
    return AttendanceStorage.isRfidUidTaken(cleanUid, 'student', student.id);
  }, [student, cleanUid]);

  if (!student) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cleanUid) {
      toast.error('UID Tidak Boleh Kosong', 'Tempelkan kartu RFID ke reader atau ketik nomor UID.');
      return;
    }

    if (duplicateCheck.taken) {
      toast.error('UID Tidak Dapat Digunakan', duplicateCheck.reason || `UID Kartu [${cleanUid}] sudah terdaftar.`);
      return;
    }

    void runSaveLocked(() => {
      try {
        const updatedStudent: Student = {
          ...student,
          rfidUid: cleanUid
        };

        AttendanceStorage.updateStudent(updatedStudent);
        toast.success('Kartu RFID Terhubung', `UID kartu berhasil ditautkan ke ${student.name}.`);
        onSuccess();
        onClose();
      } catch (err: any) {
        toast.error('Gagal Menyimpan', err.message || 'Gagal menyimpan kartu RFID!');
      }
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-view-fade">
      <div className="bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100 max-w-md w-full flex flex-col">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-200 dark:border-blue-800/40">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold">Pasangkan Kartu RFID Pelajar</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Hubungkan kartu fisik MIFARE ke siswa</p>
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

        {/* Content Body */}
        <form onSubmit={handleSave} className="flex flex-col">
          <div className="px-6 py-5 space-y-4">
            {/* Student Profile Overview */}
            <div className="flex items-center gap-3.5 bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
              <UserAvatar
                name={student.name}
                avatarUrl={student.avatarUrl}
                gender={student.gender}
                role="SISWA"
                size="md"
                shape="passport"
              />
              <div className="min-w-0 flex-1">
                <p className="font-bold text-slate-900 dark:text-white text-sm truncate">{student.name}</p>
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  <span className="font-medium text-slate-700 dark:text-slate-300">{student.class}</span>
                  <span>•</span>
                  <span>NISN: {student.nisn || '-'}</span>
                </div>
              </div>
            </div>

            <div>
              <label className="ui-label">
                Kode UID Kartu RFID
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={rfidUid}
                  onChange={(e) => setRfidUid(normalizeCode(e.target.value))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === 'NumpadEnter') {
                      e.preventDefault();
                    }
                  }}
                  placeholder="Tempelkan kartu ke reader (contoh: 0008451293)"
                  className={`ui-input w-full pr-10 font-mono ${
                    duplicateCheck.taken 
                      ? 'border-rose-500 focus:border-rose-500 text-rose-600 dark:text-rose-400' 
                      : ''
                  }`}
                  autoFocus
                  required
                />
                <Wifi className="w-4 h-4 text-blue-500 absolute right-3 top-3" />
              </div>
              {duplicateCheck.taken ? (
                <p className="text-rose-600 dark:text-rose-400 text-xs font-medium mt-1.5 flex items-start gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{duplicateCheck.reason}</span>
                </p>
              ) : (
                <p className="text-xs text-slate-400 mt-1">
                  Tempelkan kartu pada alat reader USB atau ketik kode UID secara manual.
                </p>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={duplicateCheck.taken || !cleanUid || isSaving}
              className="h-10 px-4 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Check className="w-4 h-4" />
              <span>{isSaving ? 'Menyimpan...' : 'Simpan Kartu RFID'}</span>
            </button>
          </div>
        </form>

      </div>
    </div>
  );
};
