import React, { useState, useEffect, useRef } from 'react';
import { Student, Teacher } from '../../types';
import { AttendanceStorage } from '../../lib/storage';
import { soundEngine } from '../../lib/audio';
import { checkStudentDuplicate, checkTeacherDuplicate, normalizeCode } from '../../lib/duplicateValidator';
import { 
  CreditCard, 
  Wifi, 
  CheckCircle2, 
  AlertTriangle, 
  UserPlus, 
  UserCheck, 
  Search, 
  Info, 
  GraduationCap, 
  Briefcase,
  Scan,
  BookOpen,
  Lightbulb,
  FileSpreadsheet
} from 'lucide-react';
import { UserAvatar } from '../ui/UserAvatar';
import { BaseModal } from '../ui/BaseModal';
import { useActionLock } from '../../hooks/useActionLock';
import { useToast } from '../../context/ToastContext';

export interface MifareScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStudentUpdated: () => void;
  initialTab?: 'scanner' | 'guide';
  onOpenBulkImport?: () => void;
}

export const MifareScannerModal: React.FC<MifareScannerModalProps> = ({
  isOpen,
  onClose,
  onStudentUpdated,
  initialTab = 'scanner',
  onOpenBulkImport
}) => {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<'scanner' | 'guide'>('scanner');

  // Scanner state
  const [scannedUid, setScannedUid] = useState<string>('');
  const [inputBuffer, setInputBuffer] = useState<string>('');
  const [matchedStudent, setMatchedStudent] = useState<Student | null>(null);
  const [matchedTeacher, setMatchedTeacher] = useState<Teacher | null>(null);
  const [scanStatus, setScanStatus] = useState<'idle' | 'recognized' | 'unrecognized'>('idle');
  
  // Quick Assign State
  const [assignTargetType, setAssignTargetType] = useState<'student' | 'teacher' | null>(null);
  const [searchAssignTerm, setSearchAssignTerm] = useState<string>('');
  const [selectedStudentForAssign, setSelectedStudentForAssign] = useState<Student | null>(null);
  const [selectedTeacherForAssign, setSelectedTeacherForAssign] = useState<Teacher | null>(null);

  // Quick Create State
  const [createTargetType, setCreateTargetType] = useState<'student' | 'teacher' | null>(null);
  const [newStudentForm, setNewStudentForm] = useState({
    name: '',
    nisn: '',
    class: 'X MIPA 1',
    gender: 'L' as 'L' | 'P'
  });
  const [newTeacherForm, setNewTeacherForm] = useState({
    name: '',
    nip: '',
    position: 'Guru Mata Pelajaran',
    gender: 'L' as 'L' | 'P',
    phone: ''
  });

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setScannedUid('');
      setInputBuffer('');
      setMatchedStudent(null);
      setMatchedTeacher(null);
      setScanStatus('idle');
      setAssignTargetType(null);
      setCreateTargetType(null);
      setSelectedStudentForAssign(null);
      setSelectedTeacherForAssign(null);
      if (initialTab === 'scanner') {
        setTimeout(() => inputRef.current?.focus(), 150);
      }
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (activeTab === 'scanner' && isOpen) {
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [activeTab, isOpen]);

  const students = AttendanceStorage.getStudents();
  const teachers = AttendanceStorage.getTeachers();
  const availableClasses = AttendanceStorage.getClasses();

  // Process a scanned Mifare Card UID
  const handleScanCard = (uidRaw: string) => {
    const uid = uidRaw.trim().toUpperCase();
    if (!uid) return;

    setScannedUid(uid);
    setInputBuffer('');

    // 1. Search in Teachers database
    const foundTeacher = teachers.find(t => (t.rfidUid || '').trim().toUpperCase() === uid);
    if (foundTeacher) {
      setMatchedTeacher(foundTeacher);
      setMatchedStudent(null);
      setScanStatus('recognized');
      soundEngine.playSuccess();
      setAssignTargetType(null);
      setCreateTargetType(null);
      return;
    }

    // 2. Search in Students database
    const foundStudent = students.find(s => (s.rfidUid || '').trim().toUpperCase() === uid);
    if (foundStudent) {
      setMatchedStudent(foundStudent);
      setMatchedTeacher(null);
      setScanStatus('recognized');
      soundEngine.playSuccess();
      setAssignTargetType(null);
      setCreateTargetType(null);
      return;
    }

    // 3. Card not found in either
    setMatchedStudent(null);
    setMatchedTeacher(null);
    setScanStatus('unrecognized');
    soundEngine.playWarning();
    setAssignTargetType(null);
    setCreateTargetType(null);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputBuffer) {
      handleScanCard(inputBuffer);
    }
  };

  const { isLocked: isSubmittingMifare, runLocked: runMifareLocked } = useActionLock(400);

  // Pair scanned card to an existing student
  const handleAssignToExistingStudent = () => {
    if (!selectedStudentForAssign || !scannedUid) return;
    const cleanUid = normalizeCode(scannedUid);
    const takenCheck = AttendanceStorage.isRfidUidTaken(cleanUid, 'student', selectedStudentForAssign.id);
    if (takenCheck.taken) {
      toast.error('UID Kartu Sudah Terdaftar', takenCheck.reason || `UID Kartu [${cleanUid}] sudah terdaftar.`);
      return;
    }

    void runMifareLocked(() => {
      const updated: Student = {
        ...selectedStudentForAssign,
        rfidUid: cleanUid
      };

      AttendanceStorage.updateStudent(updated);
      soundEngine.playSuccess();
      
      setMatchedStudent(updated);
      setMatchedTeacher(null);
      setScanStatus('recognized');
      setAssignTargetType(null);
      onStudentUpdated();
    });
  };

  // Pair scanned card to an existing teacher
  const handleAssignToExistingTeacher = () => {
    if (!selectedTeacherForAssign || !scannedUid) return;
    const cleanUid = normalizeCode(scannedUid);
    const takenCheck = AttendanceStorage.isRfidUidTaken(cleanUid, 'teacher', selectedTeacherForAssign.id);
    if (takenCheck.taken) {
      toast.error('UID Kartu Sudah Terdaftar', takenCheck.reason || `UID Kartu [${cleanUid}] sudah terdaftar.`);
      return;
    }

    void runMifareLocked(() => {
      const updated: Teacher = {
        ...selectedTeacherForAssign,
        rfidUid: cleanUid
      };

      AttendanceStorage.updateTeacher(updated);
      soundEngine.playSuccess();

      setMatchedTeacher(updated);
      setMatchedStudent(null);
      setScanStatus('recognized');
      setAssignTargetType(null);
      onStudentUpdated();
    });
  };

  // Create new student with scanned card
  const handleCreateNewStudentWithCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStudentForm.name || !scannedUid) {
      toast.warning('Data Belum Lengkap', 'Nama siswa wajib diisi!');
      return;
    }

    void runMifareLocked(() => {
      const cleanName = (newStudentForm.name || '').trim();
      const cleanClass = (newStudentForm.class || availableClasses[0] || 'Kelas Umum').trim();
      const cleanNisn = normalizeCode(newStudentForm.nisn || `00${Math.floor(10000000 + Math.random() * 90000000)}`);
      const cleanUid = normalizeCode(scannedUid);

      const newStudent: Student = {
        id: `std-${Date.now()}`,
        name: cleanName,
        nisn: cleanNisn,
        class: cleanClass,
        rfidUid: cleanUid,
        gender: newStudentForm.gender
      };

      const dupCheck = checkStudentDuplicate(newStudent, AttendanceStorage.getStudents(), AttendanceStorage.getTeachers());
      if (dupCheck.blocked) {
        toast.error('Data Siswa Duplikat', dupCheck.blockingMessage || 'Data siswa memiliki kode unik (NISN/RFID) duplikat!');
        return;
      }

      AttendanceStorage.addStudent(newStudent);
      soundEngine.playSuccess();

      setMatchedStudent(newStudent);
      setMatchedTeacher(null);
      setScanStatus('recognized');
      setCreateTargetType(null);
      onStudentUpdated();
    });
  };

  // Create new teacher with scanned card
  const handleCreateNewTeacherWithCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeacherForm.name || !scannedUid) {
      toast.warning('Data Belum Lengkap', 'Nama guru / pegawai wajib diisi!');
      return;
    }

    void runMifareLocked(() => {
      const cleanUid = normalizeCode(scannedUid);
      const cleanNip = normalizeCode(newTeacherForm.nip || `19${Math.floor(1000000000000000 + Math.random() * 9000000000000000)}`);
      const newTeacher: Teacher = {
        id: `tch-${Date.now()}`,
        name: newTeacherForm.name.trim(),
        nip: cleanNip,
        position: (newTeacherForm.position || 'Guru Mata Pelajaran').trim(),
        rfidUid: cleanUid,
        gender: newTeacherForm.gender,
        phone: newTeacherForm.phone || ''
      };

      const dupCheck = checkTeacherDuplicate(newTeacher, AttendanceStorage.getTeachers(), AttendanceStorage.getStudents());
      if (dupCheck.blocked) {
        toast.error('Data Guru Duplikat', dupCheck.blockingMessage || 'Data guru memiliki kode unik (NIP/RFID) duplikat!');
        return;
      }

      AttendanceStorage.addTeacher(newTeacher);
      soundEngine.playSuccess();

      setMatchedTeacher(newTeacher);
      setMatchedStudent(null);
      setScanStatus('recognized');
      setCreateTargetType(null);
      onStudentUpdated();
    });
  };

  // Filter students for quick assignment dropdown
  const assignQuery = (searchAssignTerm || '').trim().toLowerCase();
  const filteredStudentsForAssign = students.filter(s => 
    !assignQuery ||
    (s.name && s.name.toLowerCase().includes(assignQuery)) ||
    (s.class && s.class.toLowerCase().includes(assignQuery)) ||
    (s.nisn && s.nisn.toLowerCase().includes(assignQuery))
  );

  // Filter teachers for quick assignment dropdown
  const filteredTeachersForAssign = teachers.filter(t => 
    !assignQuery ||
    (t.name && t.name.toLowerCase().includes(assignQuery)) ||
    (t.position && t.position.toLowerCase().includes(assignQuery)) ||
    (t.nip && t.nip.toLowerCase().includes(assignQuery))
  );

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      size="2xl"
      title="Alat Kartu RFID MIFARE"
      subtitle="Deteksi otomatis kartu MIFARE 13.56 MHz (Siswa & Guru) dan panduan teknis registrasi"
      icon={<CreditCard className="w-5 h-5 text-blue-500" />}
      footer={
        <div className="flex items-center justify-between w-full">
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            Frekuensi: 13.56 MHz ISO 14443A
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* INTERNAL TAB SWITCHER */}
        <div className="flex items-center bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200 dark:border-slate-700/80 w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('scanner')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'scanner'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Scan className="w-3.5 h-3.5 text-blue-500" />
            <span>Pemindai & Pairing Kartu</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('guide')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'guide'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 text-amber-500" />
            <span>Panduan Alat MIFARE</span>
          </button>
        </div>

        {/* TAB 1: SCANNER & PAIRING */}
        {activeTab === 'scanner' && (
          <div className="space-y-4 animate-view-fade">
            {/* Live Input Field (Auto-focused) */}
            <form onSubmit={handleFormSubmit} className="p-4 bg-slate-50 dark:bg-[#0B1120] rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="ui-label flex items-center gap-1.5 mb-0">
                  <Wifi className="w-4 h-4 text-emerald-500" />
                  <span>Status Scanner Reader USB RFID MIFARE:</span>
                </label>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40 font-mono">
                  STANDBY / READY
                </span>
              </div>

              <div className="relative">
                <input
                  ref={inputRef}
                  type="text"
                  value={inputBuffer}
                  onChange={(e) => setInputBuffer(e.target.value)}
                  placeholder="Tempelkan Kartu MIFARE Siswa/Guru ke reader / ketik UID..."
                  className="ui-input w-full pr-24 font-mono text-emerald-600 dark:text-emerald-400"
                  autoFocus
                />
                <button
                  type="submit"
                  className="absolute right-1.5 top-1.5 h-7 px-3 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-lg transition-colors cursor-pointer"
                >
                  Cek UID
                </button>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Mendukung pembacaan otomatis nomor CSN desimal & HEX ISO 14443A untuk data Siswa maupun Guru.</span>
              </p>
            </form>

            {/* SCANNER RESULT SECTION */}
            {scanStatus === 'idle' && (
              <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-8 text-center space-y-2">
                <CreditCard className="w-10 h-10 text-slate-400 mx-auto" />
                <h4 className="font-semibold text-sm text-slate-700 dark:text-slate-300">Belum Ada Kartu Ditempelkan</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  Silakan tempelkan kartu RFID MIFARE (milik Siswa atau Guru) ke perangkat USB Reader. Sistem akan secara otomatis mengenali data pemilik kartu.
                </p>
              </div>
            )}

            {/* RECOGNIZED CARD RESULT - TEACHER */}
            {scanStatus === 'recognized' && matchedTeacher && (
              <div className="p-4 bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
                  <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-semibold text-xs">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    <span>KARTU MIFARE TERDAFTAR: GURU / PTK</span>
                  </div>
                  <span className="font-mono text-xs font-semibold px-2 py-0.5 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded">
                    UID: {scannedUid}
                  </span>
                </div>

                <div className="flex items-center gap-3.5">
                  <UserAvatar
                    name={matchedTeacher.name}
                    avatarUrl={matchedTeacher.avatarUrl}
                    gender={matchedTeacher.gender}
                    role="GURU"
                    size="lg"
                    shape="passport"
                  />
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="px-1.5 py-0.5 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-semibold rounded">
                        GURU / PTK
                      </span>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">{matchedTeacher.name}</h4>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      NIP/NUPTK: <span className="font-mono font-bold text-slate-900 dark:text-white">{matchedTeacher.nip || '-'}</span> • Jabatan: <span className="text-slate-900 dark:text-white font-medium">{matchedTeacher.position || '-'}</span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Gender: <span className="text-slate-700 dark:text-slate-300">{matchedTeacher.gender === 'L' ? 'Laki-Laki' : 'Perempuan'}</span> {matchedTeacher.phone ? `• HP: ${matchedTeacher.phone}` : ''}
                    </p>
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setScanStatus('idle');
                      setScannedUid('');
                      setMatchedTeacher(null);
                      setTimeout(() => inputRef.current?.focus(), 100);
                    }}
                    className="h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors cursor-pointer"
                  >
                    Scan Kartu Lain
                  </button>
                </div>
              </div>
            )}

            {/* RECOGNIZED CARD RESULT - STUDENT */}
            {scanStatus === 'recognized' && matchedStudent && (
              <div className="p-4 bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
                  <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-semibold text-xs">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    <span>KARTU MIFARE TERDAFTAR: SISWA</span>
                  </div>
                  <span className="font-mono text-xs font-semibold px-2 py-0.5 bg-slate-200 dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 rounded">
                    UID: {scannedUid}
                  </span>
                </div>

                <div className="flex items-center gap-3.5">
                  <UserAvatar
                    name={matchedStudent.name}
                    avatarUrl={matchedStudent.avatarUrl}
                    gender={matchedStudent.gender}
                    role="SISWA"
                    size="lg"
                    shape="passport"
                  />
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="px-1.5 py-0.5 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-[10px] font-semibold rounded">
                        SISWA
                      </span>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">{matchedStudent.name}</h4>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      NISN: <span className="font-mono font-bold text-slate-900 dark:text-white">{matchedStudent.nisn || '-'}</span> • Kelas: <span className="text-slate-900 dark:text-white font-medium">{matchedStudent.class}</span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Gender: <span className="text-slate-700 dark:text-slate-300">{matchedStudent.gender === 'L' ? 'Laki-Laki' : 'Perempuan'}</span>
                    </p>
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setScanStatus('idle');
                      setScannedUid('');
                      setMatchedStudent(null);
                      setTimeout(() => inputRef.current?.focus(), 100);
                    }}
                    className="h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors cursor-pointer"
                  >
                    Scan Kartu Lain
                  </button>
                </div>
              </div>
            )}

            {/* UNRECOGNIZED CARD RESULT */}
            {scanStatus === 'unrecognized' && (
              <div className="p-4 bg-amber-50/70 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-800/60 rounded-xl space-y-3">
                <div className="flex items-center justify-between border-b border-amber-200 dark:border-amber-800/40 pb-2.5">
                  <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 font-semibold text-xs">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>KARTU MIFARE BELUM TERDAFTAR</span>
                  </div>
                  <span className="font-mono text-xs font-semibold px-2 py-0.5 bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 rounded border border-amber-300 dark:border-amber-700">
                    UID: {scannedUid}
                  </span>
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-300">
                  Kartu dengan kode UID <strong className="font-mono text-amber-700 dark:text-amber-300">{scannedUid}</strong> belum terhubung ke data Siswa maupun Guru manapun. Silakan pilih tindakan berikut:
                </p>

                {/* ACTION OPTIONS - 4 TILES */}
                {!assignTargetType && !createTargetType && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {/* 1. Assign to Student */}
                    <button
                      type="button"
                      onClick={() => {
                        setAssignTargetType('student');
                        setCreateTargetType(null);
                        setSearchAssignTerm('');
                        setSelectedStudentForAssign(null);
                      }}
                      className="p-3.5 bg-white dark:bg-[#151F32] hover:border-blue-500 border border-slate-200 dark:border-slate-700 rounded-xl text-left transition-all space-y-1 cursor-pointer shadow-sm hover:shadow"
                    >
                      <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 font-bold text-xs">
                        <UserCheck className="w-4 h-4" />
                        <span>Pasangkan ke Siswa Yang Ada</span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Hubungkan kartu ke data siswa yang sudah ada di database.
                      </p>
                    </button>

                    {/* 2. Assign to Teacher */}
                    <button
                      type="button"
                      onClick={() => {
                        setAssignTargetType('teacher');
                        setCreateTargetType(null);
                        setSearchAssignTerm('');
                        setSelectedTeacherForAssign(null);
                      }}
                      className="p-3.5 bg-white dark:bg-[#151F32] hover:border-blue-500 border border-slate-200 dark:border-slate-700 rounded-xl text-left transition-all space-y-1 cursor-pointer shadow-sm hover:shadow"
                    >
                      <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-bold text-xs">
                        <Briefcase className="w-4 h-4" />
                        <span>Pasangkan ke Guru / PTK Yang Ada</span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Hubungkan kartu ke guru atau pegawai yang sudah terdaftar.
                      </p>
                    </button>

                    {/* 3. Register New Student */}
                    <button
                      type="button"
                      onClick={() => {
                        setCreateTargetType('student');
                        setAssignTargetType(null);
                        setNewStudentForm({
                          name: '',
                          nisn: '',
                          class: availableClasses[0] || 'X MIPA 1',
                          gender: 'L'
                        });
                      }}
                      className="p-3.5 bg-white dark:bg-[#151F32] hover:border-blue-500 border border-slate-200 dark:border-slate-700 rounded-xl text-left transition-all space-y-1 cursor-pointer shadow-sm hover:shadow"
                    >
                      <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200 font-bold text-xs">
                        <UserPlus className="w-4 h-4" />
                        <span>Daftarkan Siswa Baru</span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Buat akun siswa baru langsung terhubung ke kartu MIFARE ini.
                      </p>
                    </button>

                    {/* 4. Register New Teacher */}
                    <button
                      type="button"
                      onClick={() => {
                        setCreateTargetType('teacher');
                        setAssignTargetType(null);
                        setNewTeacherForm({
                          name: '',
                          nip: '',
                          position: 'Guru Mata Pelajaran',
                          gender: 'L',
                          phone: ''
                        });
                      }}
                      className="p-3.5 bg-white dark:bg-[#151F32] hover:border-blue-500 border border-slate-200 dark:border-slate-700 rounded-xl text-left transition-all space-y-1 cursor-pointer shadow-sm hover:shadow"
                    >
                      <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200 font-bold text-xs">
                        <GraduationCap className="w-4 h-4" />
                        <span>Daftarkan Guru / PTK Baru</span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Buat data guru/pegawai baru menggunakan kode kartu MIFARE ini.
                      </p>
                    </button>
                  </div>
                )}

                {/* SUB-FORM 1: ASSIGN TO EXISTING STUDENT */}
                {assignTargetType === 'student' && (
                  <div className="bg-white dark:bg-[#151F32] p-4 rounded-xl border border-blue-200 dark:border-blue-800/40 space-y-3">
                    <div className="flex items-center justify-between">
                      <h5 className="text-xs font-bold text-blue-600 dark:text-blue-400">Pilih Siswa untuk Kartu [{scannedUid}]:</h5>
                      <button
                        type="button"
                        onClick={() => setAssignTargetType(null)}
                        className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      >
                        Kembali
                      </button>
                    </div>
                    
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                      <input
                        type="text"
                        value={searchAssignTerm}
                        onChange={(e) => setSearchAssignTerm(e.target.value)}
                        placeholder="Cari nama, kelas, atau NISN siswa..."
                        className="ui-input w-full pl-9"
                        autoFocus
                      />
                    </div>

                    <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1 custom-scrollbar">
                      {filteredStudentsForAssign.length === 0 ? (
                        <p className="text-center py-4 text-xs text-slate-500">Tidak ada siswa yang cocok.</p>
                      ) : (
                        filteredStudentsForAssign.map(std => (
                          <div
                            key={std.id}
                            onClick={() => setSelectedStudentForAssign(std)}
                            className={`p-2.5 rounded-lg border text-xs flex items-center justify-between cursor-pointer transition-colors ${
                              selectedStudentForAssign?.id === std.id
                                ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-500 text-blue-900 dark:text-blue-100 font-semibold'
                                : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/80 hover:border-slate-300 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <div>
                              <p className="font-bold text-slate-900 dark:text-white">{std.name}</p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">Kelas: {std.class} • NISN: {std.nisn || '-'}</p>
                            </div>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                              {std.rfidUid ? `UID: ${std.rfidUid}` : 'Belum Ada RFID'}
                            </span>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setAssignTargetType(null)}
                        className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={handleAssignToExistingStudent}
                        disabled={!selectedStudentForAssign}
                        className="h-9 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg disabled:opacity-50 cursor-pointer shadow-sm"
                      >
                        Pasangkan Kartu ke Siswa
                      </button>
                    </div>
                  </div>
                )}

                {/* SUB-FORM 2: ASSIGN TO EXISTING TEACHER */}
                {assignTargetType === 'teacher' && (
                  <div className="bg-white dark:bg-[#151F32] p-4 rounded-xl border border-indigo-200 dark:border-indigo-800/40 space-y-3">
                    <div className="flex items-center justify-between">
                      <h5 className="text-xs font-bold text-indigo-600 dark:text-indigo-400">Pilih Guru/PTK untuk Kartu [{scannedUid}]:</h5>
                      <button
                        type="button"
                        onClick={() => setAssignTargetType(null)}
                        className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      >
                        Kembali
                      </button>
                    </div>
                    
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                      <input
                        type="text"
                        value={searchAssignTerm}
                        onChange={(e) => setSearchAssignTerm(e.target.value)}
                        placeholder="Cari nama, NIP, atau jabatan guru..."
                        className="ui-input w-full pl-9"
                        autoFocus
                      />
                    </div>

                    <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1 custom-scrollbar">
                      {filteredTeachersForAssign.length === 0 ? (
                        <p className="text-center py-4 text-xs text-slate-500">Tidak ada guru yang cocok.</p>
                      ) : (
                        filteredTeachersForAssign.map(tch => (
                          <div
                            key={tch.id}
                            onClick={() => setSelectedTeacherForAssign(tch)}
                            className={`p-2.5 rounded-lg border text-xs flex items-center justify-between cursor-pointer transition-colors ${
                              selectedTeacherForAssign?.id === tch.id
                                ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-500 text-indigo-900 dark:text-indigo-100 font-semibold'
                                : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/80 hover:border-slate-300 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <div>
                              <p className="font-bold text-slate-900 dark:text-white">{tch.name}</p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">{tch.position} • NIP: {tch.nip || '-'}</p>
                            </div>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                              {tch.rfidUid ? `UID: ${tch.rfidUid}` : 'Belum Ada RFID'}
                            </span>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setAssignTargetType(null)}
                        className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={handleAssignToExistingTeacher}
                        disabled={!selectedTeacherForAssign}
                        className="h-9 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium rounded-lg disabled:opacity-50 cursor-pointer shadow-sm"
                      >
                        Pasangkan Kartu ke Guru
                      </button>
                    </div>
                  </div>
                )}

                {/* SUB-FORM 3: CREATE NEW STUDENT */}
                {createTargetType === 'student' && (
                  <form
                    onSubmit={handleCreateNewStudentWithCard}
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === 'NumpadEnter') && (e.target as HTMLElement)?.tagName === 'INPUT') {
                        e.preventDefault();
                      }
                    }}
                    className="bg-white dark:bg-[#151F32] p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h5 className="text-xs font-bold text-slate-900 dark:text-white">Pendaftaran Siswa Baru dengan RFID [{scannedUid}]:</h5>
                      <button
                        type="button"
                        onClick={() => setCreateTargetType(null)}
                        className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      >
                        Kembali
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="ui-label">Nama Lengkap *</label>
                        <input
                          type="text"
                          value={newStudentForm.name}
                          onChange={(e) => setNewStudentForm({ ...newStudentForm, name: e.target.value })}
                          className="ui-input w-full"
                          placeholder="Contoh: Ahmad Rizky"
                          required
                          autoFocus
                        />
                      </div>

                      <div>
                        <label className="ui-label">NISN</label>
                        <input
                          type="text"
                          value={newStudentForm.nisn}
                          onChange={(e) => setNewStudentForm({ ...newStudentForm, nisn: e.target.value })}
                          className="ui-input w-full font-mono"
                          placeholder="Contoh: 0068492011"
                        />
                      </div>

                      <div>
                        <label className="ui-label">Kelas *</label>
                        <select
                          value={newStudentForm.class}
                          onChange={(e) => setNewStudentForm({ ...newStudentForm, class: e.target.value })}
                          className="ui-input w-full"
                        >
                          {availableClasses.map(cls => (
                            <option key={cls} value={cls}>{cls}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setCreateTargetType(null)}
                        className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        className="h-9 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg shadow-sm cursor-pointer"
                      >
                        Simpan Siswa Baru
                      </button>
                    </div>
                  </form>
                )}

                {/* SUB-FORM 4: CREATE NEW TEACHER */}
                {createTargetType === 'teacher' && (
                  <form
                    onSubmit={handleCreateNewTeacherWithCard}
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === 'NumpadEnter') && (e.target as HTMLElement)?.tagName === 'INPUT') {
                        e.preventDefault();
                      }
                    }}
                    className="bg-white dark:bg-[#151F32] p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h5 className="text-xs font-bold text-slate-900 dark:text-white">Pendaftaran Guru / PTK Baru dengan RFID [{scannedUid}]:</h5>
                      <button
                        type="button"
                        onClick={() => setCreateTargetType(null)}
                        className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      >
                        Kembali
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="ui-label">Nama Lengkap & Gelar *</label>
                        <input
                          type="text"
                          value={newTeacherForm.name}
                          onChange={(e) => setNewTeacherForm({ ...newTeacherForm, name: e.target.value })}
                          className="ui-input w-full"
                          placeholder="Contoh: Dra. Hj. Siti Aminah, M.Pd"
                          required
                          autoFocus
                        />
                      </div>

                      <div>
                        <label className="ui-label">NIP / NUPTK</label>
                        <input
                          type="text"
                          value={newTeacherForm.nip}
                          onChange={(e) => setNewTeacherForm({ ...newTeacherForm, nip: e.target.value })}
                          className="ui-input w-full font-mono"
                          placeholder="Contoh: 197805122005011002"
                        />
                      </div>

                      <div>
                        <label className="ui-label">Jabatan / Mapel *</label>
                        <input
                          type="text"
                          value={newTeacherForm.position}
                          onChange={(e) => setNewTeacherForm({ ...newTeacherForm, position: e.target.value })}
                          className="ui-input w-full"
                          placeholder="Contoh: Guru Matematika"
                          required
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setCreateTargetType(null)}
                        className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        className="h-9 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg shadow-sm cursor-pointer"
                      >
                        Simpan Guru Baru
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: PANDUAN ALAT MIFARE */}
        {activeTab === 'guide' && (
          <div className="space-y-4 animate-view-fade">
            {/* Highlight Banner */}
            <div className="p-4 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 rounded-xl flex items-start gap-3">
              <Lightbulb className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <h4 className="font-bold text-amber-900 dark:text-amber-200">Bagaimana Alat Reader Membaca Kartu MIFARE?</h4>
                <p className="text-amber-800/90 dark:text-amber-300/80 leading-relaxed">
                  Reader RFID USB MIFARE (13.56 MHz) bekerja seperti keyboard (<em>Keyboard Wedge</em>). Saat kartu fisik ditap ke alat reader, reader akan mengirimkan deretan angka/huruf unik (<strong>UID / CSN</strong>) seperti <code className="font-mono font-bold">0008451293</code> atau <code className="font-mono font-bold">A34F221C</code> secara instan.
                </p>
              </div>
            </div>

            {/* 3 Registration Methods */}
            <div className="space-y-3">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                3 Cara Registrasi Kode Kartu MIFARE ke Nama Siswa atau Guru:
              </h4>

              {/* Method 1 */}
              <div className="p-4 bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <span className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs">1</span>
                    <span>METODE 1: Menggunakan Mode Pengenalan MIFARE (Paling Praktis)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('scanner')}
                    className="h-8 px-3 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Scan className="w-3.5 h-3.5" />
                    <span>Buka Pemindai</span>
                  </button>
                </div>
                <ol className="list-decimal list-inside text-xs text-slate-600 dark:text-slate-300 space-y-1.5 pl-1 leading-relaxed">
                  <li>Buka tab <strong>"Pemindai & Pairing Kartu"</strong> di bagian atas dialog ini.</li>
                  <li>Ambil kartu MIFARE fisik lalu <strong>tempelkan (tap) ke USB Card Reader</strong>.</li>
                  <li>Sistem akan mendeteksi kode UID kartu tersebut. Jika kartu belum terdaftar, klik <strong className="text-blue-600 dark:text-blue-400">"Pasangkan ke Siswa Yang Ada"</strong> atau <strong className="text-slate-900 dark:text-white">"Daftarkan Sebagai Siswa Baru"</strong>.</li>
                  <li>Kartu fisik secara otomatis langsung aktif & terikat ke profil nama tersebut!</li>
                </ol>
              </div>

              {/* Method 2 */}
              <div className="p-4 bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <span className="w-6 h-6 rounded-lg bg-slate-700 text-white flex items-center justify-center font-bold text-xs">2</span>
                    <span>METODE 2: Bulk Import dari Excel / CSV Massal</span>
                  </span>
                  {onOpenBulkImport && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenBulkImport();
                      }}
                      className="h-8 px-3 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Buka Bulk Import</span>
                    </button>
                  )}
                </div>
                <ol className="list-decimal list-inside text-xs text-slate-600 dark:text-slate-300 space-y-1.5 pl-1 leading-relaxed">
                  <li>Download template CSV melalui menu <strong>"Berkas & Ekspor"</strong>.</li>
                  <li>Isi kolom <code className="font-mono text-blue-600 dark:text-blue-400">rfid_uid_mifare</code> dengan nomor seri/UID kartu yang tercetak pada fisik kartu MIFARE atau hasil scan reader.</li>
                  <li>Upload kembali file CSV atau tempel (<em>paste</em>) data tabel Excel ke sistem. Seluruh kartu siswa langsung terdaftar massal!</li>
                </ol>
              </div>

              {/* Method 3 */}
              <div className="p-4 bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                <span className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold text-xs">3</span>
                  <span>METODE 3: Input Manual / Edit Siswa Satuan</span>
                </span>
                <ol className="list-decimal list-inside text-xs text-slate-600 dark:text-slate-300 space-y-1.5 pl-1 leading-relaxed">
                  <li>Klik tombol <strong className="text-slate-900 dark:text-white">"+ Siswa Baru"</strong> atau tombol <strong>Edit (Ikon Pensil)</strong> pada baris nama di tabel.</li>
                  <li>Arahkan kursor ke kolom input <strong>"UID RFID MIFARE"</strong>.</li>
                  <li><strong>Tap kartu MIFARE fisik Anda ke reader</strong> (nomor UID kartu akan terisi otomatis), lalu klik <strong>Simpan</strong>.</li>
                </ol>
              </div>
            </div>
          </div>
        )}
      </div>
    </BaseModal>
  );
};
