import React, { useState, useEffect, useMemo } from 'react';
import { 
  UserPlus, 
  Edit3, 
  AlertTriangle, 
  AlertCircle, 
  UploadCloud, 
  X, 
  Check 
} from 'lucide-react';
import { Student, Teacher } from '../../types';
import { AttendanceStorage } from '../../lib/storage';
import { checkStudentDuplicate, DuplicateValidationResult, normalizeCode } from '../../lib/duplicateValidator';
import { normalizeBirthDate } from '../../services/parentStatusService';
import { processAndCompressImage } from '../../lib/imageUtils';
import { UserAvatar } from '../ui/UserAvatar';
import { BaseModal } from '../ui/BaseModal';
import { useToast } from '../../context/ToastContext';
import { useActionLock } from '../../hooks/useActionLock';

export interface StudentFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingStudent?: Student | null;
  students: Student[];
  teachers: Teacher[];
  classes: string[];
  onSaveSuccess?: (student: Student, isEdit: boolean) => void;
  onRequestAddClass?: () => void;
  showToast?: (message: string) => void;
}

export const StudentFormModal: React.FC<StudentFormModalProps> = ({
  isOpen,
  onClose,
  editingStudent,
  students,
  teachers,
  classes,
  onSaveSuccess,
  onRequestAddClass,
  showToast
}) => {
  const { toast } = useToast();
  const defaultClass = classes.length > 0 ? classes[0] : 'X MIPA 1';

  const [studentForm, setStudentForm] = useState<{
    name: string;
    nisn: string;
    nis: string;
    birthDate: string;
    class: string;
    rfidUid: string;
    gender: 'L' | 'P';
    avatarUrl: string;
  }>({
    name: '',
    nisn: '',
    nis: '',
    birthDate: '',
    class: defaultClass,
    rfidUid: '',
    gender: 'L',
    avatarUrl: ''
  });

  // Reset or populate form when modal opens or editingStudent changes
  useEffect(() => {
    if (!isOpen) return;

    if (editingStudent) {
      setStudentForm({
        name: editingStudent.name || '',
        nisn: editingStudent.nisn || '',
        nis: editingStudent.nis || '',
        birthDate: normalizeBirthDate(editingStudent.birthDate),
        class: editingStudent.class || defaultClass,
        rfidUid: editingStudent.rfidUid || '',
        gender: editingStudent.gender || 'L',
        avatarUrl: editingStudent.avatarUrl || ''
      });
    } else {
      setStudentForm({
        name: '',
        nisn: `00${Math.floor(10000000 + Math.random() * 90000000)}`,
        nis: '',
        birthDate: '',
        class: defaultClass,
        rfidUid: `000${Math.floor(10000000 + Math.random() * 90000000)}`,
        gender: 'L',
        avatarUrl: ''
      });
    }
  }, [isOpen, editingStudent, defaultClass]);

  // Soft warning modal for duplicate name
  const [softWarningModal, setSoftWarningModal] = useState<{
    isOpen: boolean;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  // Real-time validation for duplicate codes
  const studentValidation: DuplicateValidationResult = useMemo(() => {
    if (!isOpen) return { blocked: false, warning: false, fieldErrors: {} };
    return checkStudentDuplicate(
      studentForm,
      students,
      teachers,
      editingStudent?.id
    );
  }, [isOpen, studentForm, students, teachers, editingStudent]);

  const { isLocked: isSaving, runLocked: runSaveLocked } = useActionLock(400);

  const executeSave = (
    cleanName: string,
    cleanClass: string,
    cleanNisn: string,
    cleanNis: string,
    cleanRfid: string
  ) => {
    void runSaveLocked(() => {
      try {
        // Auto-register class if new (only when actually saving, not before soft-warning confirmation)
        if (cleanClass && !classes.some(c => c.trim().toLowerCase() === cleanClass.toLowerCase())) {
          AttendanceStorage.addClass(cleanClass);
        }

        const cleanBirthDate = normalizeBirthDate(studentForm.birthDate);

        if (editingStudent) {
          const updated: Student = {
            ...editingStudent,
            name: cleanName,
            class: cleanClass,
            nisn: cleanNisn,
            nis: cleanNis || undefined,
            birthDate: cleanBirthDate || undefined,
            rfidUid: cleanRfid,
            gender: studentForm.gender,
            avatarUrl: studentForm.avatarUrl || undefined,
            updatedAt: new Date().toISOString()
          };
          AttendanceStorage.updateStudent(updated);
          toast.success('Data Siswa Diperbarui', `${updated.name} berhasil disimpan ke cloud.`);
          onSaveSuccess?.(updated, true);
        } else {
          const newStudent: Student = {
            id: `std-${Date.now()}`,
            name: cleanName,
            class: cleanClass,
            nisn: cleanNisn,
            nis: cleanNis || undefined,
            birthDate: cleanBirthDate || undefined,
            rfidUid: cleanRfid,
            gender: studentForm.gender || 'L',
            avatarUrl: studentForm.avatarUrl || undefined,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          };
          AttendanceStorage.addStudent(newStudent);
          toast.success('Siswa Baru Ditambahkan', `${newStudent.name} berhasil didaftarkan.`);
          onSaveSuccess?.(newStudent, false);
        }

        setSoftWarningModal(null);
        onClose();
      } catch (err: any) {
        toast.error('Gagal Menyimpan', err.message || 'Gagal menyimpan data siswa!');
      }
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = (studentForm.name || '').trim();
    const cleanClass = (studentForm.class || '').trim();
    const cleanNisn = normalizeCode(studentForm.nisn);
    const cleanNis = normalizeCode(studentForm.nis);
    const cleanRfid = normalizeCode(studentForm.rfidUid);

    if (!cleanName || !cleanRfid) {
      toast.warning('Data Belum Lengkap', 'Nama dan RFID UID wajib diisi!');
      return;
    }

    if (studentValidation.blocked) {
      toast.error('Data Duplikat', studentValidation.blockingMessage || 'Data memiliki kode unik duplikat!');
      return;
    }

    // Soft warning if name matches another student
    if (studentValidation.warning) {
      setSoftWarningModal({
        isOpen: true,
        message: studentValidation.warningMessage || `Nama "${cleanName}" sudah terdaftar pada siswa lain di database. Pastikan ini bukan orang yang sama.`,
        onConfirm: () => executeSave(cleanName, cleanClass, cleanNisn, cleanNis, cleanRfid)
      });
      return;
    }

    executeSave(cleanName, cleanClass, cleanNisn, cleanNis, cleanRfid);
  };

  return (
    <>
      <BaseModal
        isOpen={isOpen}
        onClose={onClose}
        title={editingStudent ? 'Edit Biodata & Kartu Siswa' : 'Tambah Siswa Baru'}
        subtitle="Lengkapi identitas siswa dan nomor kartu RFID presensi resmi sekolah."
        icon={editingStudent ? <Edit3 className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Nama Lengkap */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Nama Lengkap Siswa *
            </label>
            <input
              type="text"
              value={studentForm.name}
              onChange={(e) => setStudentForm({ ...studentForm, name: e.target.value })}
              className="ui-input w-full bg-slate-50 dark:bg-[#0B1120] border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
              placeholder="e.g. Ahmad Rizky Pratama"
              required
            />
            {studentValidation.fieldErrors.name && (
              <p className="text-amber-500 text-[11px] font-medium mt-1.5 flex items-start gap-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{studentValidation.fieldErrors.name}</span>
              </p>
            )}
          </div>

          {/* NIS, NISN & Kelas */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                NIS (Nomor Induk)
              </label>
              <input
                type="text"
                value={studentForm.nis}
                onChange={(e) => setStudentForm({ ...studentForm, nis: normalizeCode(e.target.value) })}
                className={`ui-input w-full bg-slate-50 dark:bg-[#0B1120] border rounded-lg px-3.5 h-10 text-xs font-mono font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40 ${
                  studentValidation.fieldErrors.nis 
                    ? 'border-rose-500 text-rose-600 dark:text-rose-400 focus:border-rose-500' 
                    : 'border-slate-300 dark:border-slate-700 focus:border-blue-500'
                }`}
                placeholder="e.g. 26270115"
              />
              {studentValidation.fieldErrors.nis && (
                <p className="text-rose-500 text-[11px] font-medium mt-1 flex items-start gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{studentValidation.fieldErrors.nis}</span>
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                NISN (Nasional)
              </label>
              <input
                type="text"
                value={studentForm.nisn}
                onChange={(e) => setStudentForm({ ...studentForm, nisn: normalizeCode(e.target.value) })}
                className={`ui-input w-full bg-slate-50 dark:bg-[#0B1120] border rounded-lg px-3.5 h-10 text-xs font-mono font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40 ${
                  studentValidation.fieldErrors.nisn 
                    ? 'border-rose-500 text-rose-600 dark:text-rose-400 focus:border-rose-500' 
                    : 'border-slate-300 dark:border-slate-700 focus:border-blue-500'
                }`}
                placeholder="e.g. 0068492011"
              />
              {studentValidation.fieldErrors.nisn && (
                <p className="text-rose-500 text-[11px] font-medium mt-1 flex items-start gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{studentValidation.fieldErrors.nisn}</span>
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Kelas *
                </label>
                {onRequestAddClass && (
                  <button
                    type="button"
                    onClick={onRequestAddClass}
                    className="text-[11px] text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 font-semibold cursor-pointer"
                  >
                    + Tambah Kelas
                  </button>
                )}
              </div>
              <select
                value={studentForm.class}
                onChange={(e) => setStudentForm({ ...studentForm, class: e.target.value })}
                className="ui-input w-full bg-slate-50 dark:bg-[#0B1120] border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 font-medium cursor-pointer"
                required
              >
                {classes.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Gender, Tanggal Lahir & RFID Tag UID */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Jenis Kelamin
              </label>
              <select
                value={studentForm.gender}
                onChange={(e) => setStudentForm({ ...studentForm, gender: e.target.value as 'L' | 'P' })}
                className="ui-input w-full bg-slate-50 dark:bg-[#0B1120] border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 cursor-pointer"
              >
                <option value="L">Laki-laki (L)</option>
                <option value="P">Perempuan (P)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Tanggal Lahir <span className="text-[10px] font-normal text-slate-400">(Portal Ortu)</span>
              </label>
              <input
                type="date"
                value={studentForm.birthDate}
                onChange={(e) => setStudentForm({ ...studentForm, birthDate: e.target.value })}
                className="ui-input w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3 h-10 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                RFID Tag UID *
              </label>
              <input
                type="text"
                value={studentForm.rfidUid}
                onChange={(e) => setStudentForm({ ...studentForm, rfidUid: normalizeCode(e.target.value) })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === 'NumpadEnter') {
                    e.preventDefault();
                  }
                }}
                className={`ui-input w-full bg-slate-50 dark:bg-[#0B1120] border rounded-lg px-3.5 h-10 text-xs font-mono font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40 ${
                  studentValidation.fieldErrors.rfidUid 
                    ? 'border-rose-500 text-rose-600 dark:text-rose-400 focus:border-rose-500' 
                    : 'border-slate-300 dark:border-slate-700 focus:border-blue-500'
                }`}
                placeholder="e.g. 0008451293 atau A34F221C"
                required
              />
              {studentValidation.fieldErrors.rfidUid && (
                <p className="text-rose-500 text-[11px] font-medium mt-1 flex items-start gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{studentValidation.fieldErrors.rfidUid}</span>
                </p>
              )}
            </div>
          </div>

          {/* Foto Profil Section (Pasfoto 3x4) */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-3">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Foto Profil Siswa (Pasfoto 3x4)
            </label>
            
            <div className="flex items-center gap-4">
              {/* Photo Preview - Pasfoto 3x4 Ratio */}
              <div className="relative group shrink-0">
                <UserAvatar
                  name={studentForm.name || 'Siswa'}
                  avatarUrl={studentForm.avatarUrl}
                  gender={studentForm.gender}
                  role="SISWA"
                  size="lg"
                  shape="passport"
                />
                {studentForm.avatarUrl && (
                  <button
                    type="button"
                    onClick={() => setStudentForm({ ...studentForm, avatarUrl: '' })}
                    className="absolute -top-1.5 -right-1.5 p-1 bg-rose-600 hover:bg-rose-500 text-white rounded shadow transition-colors cursor-pointer"
                    title="Hapus foto"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Upload & URL */}
              <div className="flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-1.5 px-3.5 h-9 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer transition-colors shadow-sm">
                    <UploadCloud className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Upload File Foto (JPG/PNG)</span>
                    <input
                      type="file"
                      accept="image/png, image/jpeg, image/jpg, image/webp"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          try {
                            const compressedBase64 = await processAndCompressImage(file, 256, 256, 0.82);
                            setStudentForm(prev => ({ ...prev, avatarUrl: compressedBase64 }));
                            toast.success('Foto Siswa Diunggah', 'Foto siswa berhasil dikompresi & siap disimpan.');
                          } catch (err: any) {
                            toast.error('Gagal Memproses Foto', err.message || 'Gagal memproses file foto');
                          }
                        }
                      }}
                    />
                  </label>
                </div>

                <div className="relative">
                  <input
                    type="text"
                    value={studentForm.avatarUrl}
                    onChange={(e) => setStudentForm({ ...studentForm, avatarUrl: e.target.value })}
                    className="ui-input w-full bg-slate-50 dark:bg-[#0B1120] border-slate-300 dark:border-slate-700 rounded-lg px-3 h-9 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    placeholder="Atau tempel URL foto lokal/CDN (https://...)"
                  />
                </div>
              </div>
            </div>

            {/* Quick Avatar Presets */}
            <div className="flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-700/80 text-[11px] text-slate-500 dark:text-slate-400">
              <span>Format Pasfoto:</span>
              <span className="font-mono text-slate-700 dark:text-slate-300 font-medium">Rasio 3:4 Resmi</span>
              <span className="text-slate-300 dark:text-slate-600">/</span>
              <button
                type="button"
                onClick={() => setStudentForm({ ...studentForm, avatarUrl: '' })}
                className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700 text-[10px] cursor-pointer transition-colors"
              >
                Gunakan Monogram Inisial
              </button>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer transition-colors"
            >
              Batal
            </button>
            
            <button
              type="submit"
              disabled={studentValidation.blocked || isSaving}
              className={`h-10 px-5 rounded-lg text-xs font-medium transition-colors shadow-sm cursor-pointer ${
                studentValidation.blocked || isSaving
                  ? 'opacity-50 cursor-not-allowed bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-600 border border-slate-300 dark:border-slate-700' 
                  : 'bg-blue-600 hover:bg-blue-700 text-white'
              }`}
            >
              {isSaving ? 'Menyimpan...' : 'Simpan Siswa'}
            </button>
          </div>
        </form>
      </BaseModal>

      {/* Modal Konfirmasi Nama Duplikat (Soft Warning) */}
      {softWarningModal && softWarningModal.isOpen && (
        <BaseModal
          isOpen={softWarningModal.isOpen}
          onClose={() => setSoftWarningModal(null)}
          title="Konfirmasi Duplikasi Nama Siswa"
          subtitle="Sistem mendeteksi adanya kemiripan nama dengan siswa lain di database."
          icon={<AlertTriangle className="w-5 h-5 text-amber-500" />}
          size="md"
          footer={
            <div className="flex items-center justify-end gap-2.5 w-full">
              <button
                type="button"
                onClick={() => setSoftWarningModal(null)}
                className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={softWarningModal.onConfirm}
                disabled={isSaving}
                className="h-10 px-5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-xs font-medium shadow-sm cursor-pointer transition-colors"
              >
                {isSaving ? 'Menyimpan...' : 'Tetap Simpan'}
              </button>
            </div>
          }
        >
          <div className="space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            <p>{softWarningModal.message}</p>
            <div className="p-3 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 rounded-xl text-amber-800 dark:text-amber-300">
              Pastikan ini bukan siswa yang sama yang terdaftar ganda. Tekan <strong>Tetap Simpan</strong> jika kedua siswa memang memiliki nama yang sama dengan nomor NIS/NISN berbeda.
            </div>
          </div>
        </BaseModal>
      )}
    </>
  );
};
