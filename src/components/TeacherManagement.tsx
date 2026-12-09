import React, { useState, useMemo, useEffect } from 'react';
import { Teacher, Student, AuthUser } from '../types';
import { AttendanceStorage } from '../lib/storage';
import { hasPermission } from '../lib/permissions';
import { checkTeacherDuplicate, normalizeCode, normalizeName, DuplicateValidationResult } from '../lib/duplicateValidator';
import { TeacherBulkImportModal } from './TeacherBulkImportModal';
import { MifareScannerModal } from './MifareScannerModal';
import { 
  downloadTeacherCsvTemplate, 
  downloadTeacherExcelTemplate, 
  exportTeachersToExcel, 
  exportTeachersToCSV 
} from '../lib/exportUtils';
import { processAndCompressImage } from '../lib/imageUtils';
import { TablePagination } from './TablePagination';
import { UserAvatar } from './UserAvatar';
import {
  UserCheck,
  Search,
  Filter,
  Plus,
  Trash2,
  Edit3,
  CreditCard,
  Download,
  Upload,
  UploadCloud,
  ArrowUpDown,
  CheckSquare,
  Square,
  RefreshCw,
  Camera,
  X,
  Phone,
  Briefcase,
  Layers,
  Users,
  GraduationCap,
  Scan,
  ChevronDown,
  FileSpreadsheet,
  AlertCircle,
  AlertTriangle
} from 'lucide-react';

interface TeacherManagementProps {
  onOpenCardPairing?: (teacher: Teacher) => void;
  showToast: (msg: string) => void;
  onNavigateTab: (tab: 'students' | 'classes' | 'teachers') => void;
  currentUser?: AuthUser | null;
}

export const TeacherManagement: React.FC<TeacherManagementProps> = ({
  onOpenCardPairing,
  showToast,
  onNavigateTab,
  currentUser
}) => {
  const activeUser = currentUser || AttendanceStorage.getActiveAuthUser();
  const [teachers, setTeachers] = useState<Teacher[]>(() => AttendanceStorage.getTeachers());
  const [teacherSearch, setTeacherSearch] = useState<string>('');
  const [teacherGenderFilter, setTeacherGenderFilter] = useState<string>('ALL');
  const [teacherRfidFilter, setTeacherRfidFilter] = useState<string>('ALL');
  const [teacherSortBy, setTeacherSortBy] = useState<string>('name_asc');
  const [selectedTeacherIds, setSelectedTeacherIds] = useState<string[]>([]);

  // Pagination State
  const [teacherCurrentPage, setTeacherCurrentPage] = useState<number>(1);
  const [teacherPageSize, setTeacherPageSize] = useState<number>(10);

  useEffect(() => {
    setTeacherCurrentPage(1);
  }, [teacherSearch, teacherGenderFilter, teacherRfidFilter, teacherSortBy]);

  // Modals
  const [isTeacherModalOpen, setIsTeacherModalOpen] = useState<boolean>(false);
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);
  const [isBulkImportOpen, setIsBulkImportOpen] = useState<boolean>(false);
  const [isMifareScannerOpen, setIsMifareScannerOpen] = useState<boolean>(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState<boolean>(false);

  // Form State
  const [teacherForm, setTeacherForm] = useState<{
    name: string;
    nip: string;
    position: string;
    rfidUid: string;
    gender: 'L' | 'P';
    phone: string;
    avatarUrl: string;
  }>({
    name: '',
    nip: '',
    position: 'Guru Mata Pelajaran',
    rfidUid: '',
    gender: 'L',
    phone: '',
    avatarUrl: ''
  });

  const [students, setStudents] = useState<Student[]>(() => AttendanceStorage.getStudents());

  const reloadData = () => {
    setTeachers(AttendanceStorage.getTeachers());
    setStudents(AttendanceStorage.getStudents());
  };

  // Soft warning confirmation modal state for duplicate teacher name
  const [teacherNameWarningConfirm, setTeacherNameWarningConfirm] = useState<{
    isOpen: boolean;
    message: string;
    action: () => void;
  } | null>(null);

  // Real-time teacher duplicate validation
  const teacherValidation: DuplicateValidationResult = useMemo(() => {
    if (!isTeacherModalOpen) return { blocked: false, warning: false, fieldErrors: {} };
    return checkTeacherDuplicate(
      teacherForm,
      teachers,
      students,
      editingTeacher?.id
    );
  }, [isTeacherModalOpen, teacherForm, teachers, students, editingTeacher]);

  useEffect(() => {
    reloadData();
    const unsub = AttendanceStorage.subscribeToSync((evt) => {
      if (evt.type === 'TEACHERS_UPDATED' || evt.type === 'BACKUP_RESTORED' || evt.type === 'STUDENTS_UPDATED') {
        reloadData();
      }
    });
    return () => unsub();
  }, []);

  // Filter and sort teachers
  const filteredAndSortedTeachers = useMemo(() => {
    const query = teacherSearch.trim().toLowerCase();

    const filtered = teachers.filter(t => {
      const matchesSearch =
        !query ||
        (t.name && t.name.toLowerCase().includes(query)) ||
        (t.nip && t.nip.toLowerCase().includes(query)) ||
        (t.position && t.position.toLowerCase().includes(query)) ||
        (t.rfidUid && t.rfidUid.toLowerCase().includes(query));

      const matchesGender = teacherGenderFilter === 'ALL' || t.gender === teacherGenderFilter;
      const hasCard = Boolean(t.rfidUid && t.rfidUid.trim() !== '');
      const matchesRfid =
        teacherRfidFilter === 'ALL' ||
        (teacherRfidFilter === 'HAS_CARD' && hasCard) ||
        (teacherRfidFilter === 'NO_CARD' && !hasCard);

      return matchesSearch && matchesGender && matchesRfid;
    });

    return filtered.sort((a, b) => {
      switch (teacherSortBy) {
        case 'name_asc':
          return a.name.localeCompare(b.name, 'id');
        case 'name_desc':
          return b.name.localeCompare(a.name, 'id');
        case 'nip_asc':
          return (a.nip || '').localeCompare(b.nip || '', undefined, { numeric: true });
        case 'position_asc':
          return (a.position || '').localeCompare(b.position || '');
        case 'rfid_assigned_first':
          return (b.rfidUid ? 1 : 0) - (a.rfidUid ? 1 : 0);
        case 'rfid_unassigned_first':
          return (a.rfidUid ? 1 : 0) - (b.rfidUid ? 1 : 0);
        default:
          return 0;
      }
    });
  }, [teachers, teacherSearch, teacherGenderFilter, teacherRfidFilter, teacherSortBy]);

  const paginatedTeachers = useMemo(() => {
    const start = (teacherCurrentPage - 1) * teacherPageSize;
    return filteredAndSortedTeachers.slice(start, start + teacherPageSize);
  }, [filteredAndSortedTeachers, teacherCurrentPage, teacherPageSize]);

  // Bulk selection
  const handleToggleSelect = (id: string) => {
    setSelectedTeacherIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAll = () => {
    if (selectedTeacherIds.length === filteredAndSortedTeachers.length && filteredAndSortedTeachers.length > 0) {
      setSelectedTeacherIds([]);
    } else {
      setSelectedTeacherIds(filteredAndSortedTeachers.map(t => t.id));
    }
  };

  const handleBulkDelete = () => {
    if (selectedTeacherIds.length === 0) return;
    if (window.confirm(`Hapus massal ${selectedTeacherIds.length} data guru yang dipilih?`)) {
      const updated = AttendanceStorage.bulkDeleteTeachers(selectedTeacherIds);
      setTeachers(updated);
      setSelectedTeacherIds([]);
      showToast(`${selectedTeacherIds.length} data guru berhasil dihapus`);
    }
  };

  // Add / Edit Modal handlers
  const openAddTeacherModal = () => {
    setEditingTeacher(null);
    setTeacherForm({
      name: '',
      nip: `19${Math.floor(70000000 + Math.random() * 20000000)}`,
      position: 'Guru Mata Pelajaran',
      rfidUid: `000${Math.floor(10000000 + Math.random() * 90000000)}`,
      gender: 'L',
      phone: '',
      avatarUrl: ''
    });
    setIsTeacherModalOpen(true);
  };

  const openEditTeacherModal = (teacher: Teacher) => {
    setEditingTeacher(teacher);
    setTeacherForm({
      name: teacher.name,
      nip: teacher.nip || '',
      position: teacher.position || 'Guru Mata Pelajaran',
      rfidUid: teacher.rfidUid || '',
      gender: teacher.gender || 'L',
      phone: teacher.phone || '',
      avatarUrl: teacher.avatarUrl || ''
    });
    setIsTeacherModalOpen(true);
  };

  const executeSaveTeacher = (cleanName: string, cleanNip: string, cleanPosition: string, cleanRfid: string) => {
    try {
      if (editingTeacher) {
        const updated: Teacher = {
          ...editingTeacher,
          ...teacherForm,
          name: cleanName,
          nip: cleanNip,
          position: cleanPosition,
          rfidUid: cleanRfid
        };
        AttendanceStorage.updateTeacher(updated);
        setTeachers(prev => prev.map(t => t.id === updated.id ? updated : t));
        showToast(`Data guru "${updated.name}" berhasil diperbarui`);
      } else {
        const newTeacher: Teacher = {
          id: `tch-${Date.now()}`,
          ...teacherForm,
          name: cleanName,
          nip: cleanNip,
          position: cleanPosition,
          rfidUid: cleanRfid
        };
        AttendanceStorage.addTeacher(newTeacher);
        setTeachers(prev => [newTeacher, ...prev]);
        showToast(`Guru baru "${newTeacher.name}" berhasil ditambahkan`);
      }

      setIsTeacherModalOpen(false);
      setTeacherNameWarningConfirm(null);
      reloadData();
    } catch (err: any) {
      alert(err.message || 'Gagal menyimpan data guru!');
    }
  };

  const handleSaveTeacher = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = (teacherForm.name || '').trim();
    const cleanNip = normalizeCode(teacherForm.nip);
    const cleanPosition = (teacherForm.position || '').trim();
    const cleanRfid = normalizeCode(teacherForm.rfidUid);

    if (!cleanName || !cleanRfid) {
      alert('Nama Guru dan Nomor RFID UID wajib diisi!');
      return;
    }

    if (teacherValidation.blocked) {
      alert(teacherValidation.blockingMessage || 'Data guru memiliki kode unik duplikat!');
      return;
    }

    // Soft warning: jika nama terdeteksi sama dengan guru lain tetapi NIP berbeda
    if (teacherValidation.warning) {
      setTeacherNameWarningConfirm({
        isOpen: true,
        message: teacherValidation.warningMessage || `Nama guru "${cleanName}" sudah terdaftar di database. Pastikan ini bukan orang yang sama.`,
        action: () => executeSaveTeacher(cleanName, cleanNip, cleanPosition, cleanRfid)
      });
      return;
    }

    executeSaveTeacher(cleanName, cleanNip, cleanPosition, cleanRfid);
  };

  const handleDeleteTeacher = (id: string, name: string) => {
    if (confirm(`Apakah Anda yakin ingin menghapus data guru "${name}"?`)) {
      AttendanceStorage.deleteTeacher(id);
      reloadData();
      showToast(`Data guru "${name}" berhasil dihapus dari database`);
    }
  };

  // Export Teacher List to Excel
  const handleExportTeacherList = () => {
    if (teachers.length === 0) {
      showToast('Belum ada data guru untuk diekspor');
      return;
    }
    exportTeachersToExcel(teachers, AttendanceStorage.getSchedule().schoolName || 'Sistem Presensi Sekolah');
    showToast('File Excel master data guru berhasil diunduh');
  };

  // Export Teacher List to CSV
  const handleExportTeacherCsv = () => {
    if (teachers.length === 0) {
      showToast('Belum ada data guru untuk diekspor');
      return;
    }
    exportTeachersToCSV(teachers);
    showToast('File CSV master data guru berhasil diunduh');
  };

  return (
    <div className="bg-[#18181b] border border-zinc-800/80 rounded-xl p-5 space-y-6 text-left shadow-lg">

      {/* Top Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2 tracking-tight">
            <UserCheck className="w-5 h-5 text-emerald-400" />
            <span>Master Data Guru & Tenaga Kependidikan</span>
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Total <strong className="text-emerald-400 font-mono tabular-nums">{teachers.length}</strong> guru terdaftar. Menampilkan <strong className="text-white font-mono tabular-nums">{filteredAndSortedTeachers.length}</strong> guru sesuai filter.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedTeacherIds.length > 0 && hasPermission(activeUser, 'manage_teachers') && (
            <button
              onClick={handleBulkDelete}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs rounded shadow transition-all cursor-pointer border border-rose-500/30"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus ({selectedTeacherIds.length}) Terpilih</span>
            </button>
          )}

          <button
            onClick={openAddTeacherModal}
            className="btn-primary-sharp flex items-center gap-1.5 text-xs py-1.5 px-3 rounded-lg"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Guru</span>
          </button>

          {/* Dropdown Menu: Berkas & Ekspor */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsExportMenuOpen(prev => !prev)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                isExportMenuOpen
                  ? 'bg-zinc-800 text-white border-zinc-500 shadow-sm'
                  : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border-zinc-700/80'
              }`}
              title="Unduh template import atau ekspor data guru"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              <span>Berkas & Ekspor</span>
              <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
            </button>

            {isExportMenuOpen && (
              <>
                <div 
                  className="fixed inset-0 z-20" 
                  onClick={() => setIsExportMenuOpen(false)} 
                />
                <div className="absolute right-0 mt-1.5 w-56 bg-zinc-900 border border-zinc-700/80 rounded-xl shadow-2xl p-1.5 z-30 space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      downloadTeacherExcelTemplate();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-zinc-200 hover:bg-zinc-800 hover:text-white transition-colors text-left cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-400" />
                    <div>
                      <div className="font-semibold">Template Excel (.xlsx)</div>
                      <div className="text-[10px] text-zinc-400">Kolom terpisah untuk input massal</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      downloadTeacherCsvTemplate();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-zinc-200 hover:bg-zinc-800 hover:text-white transition-colors text-left cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-amber-400" />
                    <div>
                      <div className="font-semibold">Template CSV</div>
                      <div className="text-[10px] text-zinc-400">Format CSV UTF-8</div>
                    </div>
                  </button>

                  <div className="h-px bg-zinc-800 my-1" />

                  <button
                    type="button"
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      handleExportTeacherList();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-zinc-200 hover:bg-zinc-800 hover:text-white transition-colors text-left cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                    <div>
                      <div className="font-semibold">Ekspor Excel (.xlsx)</div>
                      <div className="text-[10px] text-zinc-400">Seluruh {teachers.length} guru terdaftar</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      handleExportTeacherCsv();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-zinc-200 hover:bg-zinc-800 hover:text-white transition-colors text-left cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-blue-400" />
                    <div>
                      <div className="font-semibold">Ekspor CSV</div>
                      <div className="text-[10px] text-zinc-400">Pemisah Semicolon (;)</div>
                    </div>
                  </button>
                </div>
              </>
            )}
          </div>

          <button
            onClick={() => setIsBulkImportOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold text-xs rounded-lg border border-zinc-700/80 transition-all cursor-pointer"
            title="Import Massal Guru dari Excel (.xlsx) atau CSV"
          >
            <Upload className="w-3.5 h-3.5 text-emerald-400" />
            <span>Import Excel / CSV</span>
          </button>

          <button
            onClick={() => setIsMifareScannerOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-amber-300 font-semibold text-xs rounded-lg border border-zinc-700/80 transition-all cursor-pointer"
            title="Scan & Deteksi Kartu MIFARE Guru / Siswa"
          >
            <Scan className="w-3.5 h-3.5 text-amber-400" />
            <span>Mode MIFARE</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="card-container-compact space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
            <Filter className="w-4 h-4 text-emerald-400" />
            <span>Filter & Pencarian Data Guru</span>
          </div>

          {(teacherSearch || teacherGenderFilter !== 'ALL' || teacherRfidFilter !== 'ALL' || teacherSortBy !== 'name_asc') && (
            <button
              onClick={() => {
                setTeacherSearch('');
                setTeacherGenderFilter('ALL');
                setTeacherRfidFilter('ALL');
                setTeacherSortBy('name_asc');
              }}
              className="text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
            >
              Reset Filter
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Search Box */}
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={teacherSearch}
              onChange={(e) => setTeacherSearch(e.target.value)}
              placeholder="Cari Nama, NIP, Jabatan, RFID..."
              className="input-control-sharp pl-9"
            />
          </div>

          {/* Gender Filter */}
          <div>
            <select
              value={teacherGenderFilter}
              onChange={(e) => setTeacherGenderFilter(e.target.value)}
              className="input-control-sharp"
            >
              <option value="ALL">Semua Jenis Kelamin (L / P)</option>
              <option value="L">Laki-laki (L)</option>
              <option value="P">Perempuan (P)</option>
            </select>
          </div>

          {/* RFID Status Filter */}
          <div>
            <select
              value={teacherRfidFilter}
              onChange={(e) => setTeacherRfidFilter(e.target.value)}
              className="input-control-sharp"
            >
              <option value="ALL">Status Kartu: Semua</option>
              <option value="HAS_CARD">Sudah Punya Kartu RFID</option>
              <option value="NO_CARD">Belum Terpasang RFID</option>
            </select>
          </div>

          {/* Sort By */}
          <div>
            <select
              value={teacherSortBy}
              onChange={(e) => setTeacherSortBy(e.target.value)}
              className="input-control-sharp"
            >
              <option value="name_asc">Urutkan: Nama A - Z</option>
              <option value="name_desc">Urutkan: Nama Z - A</option>
              <option value="nip_asc">Urutkan: NIP Terkecil</option>
              <option value="position_asc">Urutkan: Jabatan / Mapel</option>
              <option value="rfid_assigned_first">Prioritas Kartu Terdaftar</option>
              <option value="rfid_unassigned_first">Prioritas Tanpa Kartu</option>
            </select>
          </div>
        </div>
      </div>

      {/* Teachers Table */}
      <div className="table-container-sharp overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead className="bg-zinc-900 text-zinc-400 font-semibold uppercase tracking-wider border-b border-zinc-800">
              <tr>
                <th className="p-3 w-10 text-center">
                  <button
                    type="button"
                    onClick={handleToggleSelectAll}
                    className="cursor-pointer text-zinc-400 hover:text-white"
                  >
                    {selectedTeacherIds.length > 0 && selectedTeacherIds.length === filteredAndSortedTeachers.length ? (
                      <CheckSquare className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>
                </th>
                <th className="p-3">Foto & Nama Guru / Gelar</th>
                <th className="p-3">NIP / NUPTK</th>
                <th className="p-3">Jabatan / Mapel</th>
                <th className="p-3">Nomor Kartu RFID MIFARE</th>
                <th className="p-3">L/P</th>
                <th className="p-3">Kontak / HP</th>
                <th className="p-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80 text-zinc-200">
              {filteredAndSortedTeachers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-10 text-zinc-400 font-medium">
                    Tidak ditemukan data guru yang sesuai dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                paginatedTeachers.map((teacher) => {
                  const isSelected = selectedTeacherIds.includes(teacher.id);
                  const hasRfid = Boolean(teacher.rfidUid && teacher.rfidUid.trim() !== '');

                  return (
                    <tr
                      key={teacher.id}
                      className={`hover:bg-zinc-800/50 transition-colors ${
                        isSelected ? 'bg-zinc-800/60' : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleSelect(teacher.id)}
                          className="cursor-pointer text-zinc-400 hover:text-white"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-emerald-400" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </td>

                      {/* Name & Avatar */}
                      <td className="p-3">
                        <div className="flex items-center gap-3">
                          <UserAvatar
                            name={teacher.name}
                            avatarUrl={teacher.avatarUrl}
                            gender={teacher.gender}
                            role="GURU"
                            size="sm"
                            shape="passport"
                          />
                          <div>
                            <p className="font-semibold text-white text-xs">{teacher.name}</p>
                            <span className="text-[11px] text-zinc-400 block font-normal">
                              {teacher.position || 'Tenaga Pendidik'}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* NIP */}
                      <td className="p-3">
                        <span className="font-mono tabular-nums text-zinc-300 font-medium bg-[#121214] px-2 py-0.5 rounded border border-zinc-800 text-[11px]">
                          {teacher.nip || '-'}
                        </span>
                      </td>

                      {/* Jabatan / Mapel */}
                      <td className="p-3">
                        <div className="flex flex-wrap gap-1.5 max-w-[280px]">
                          {(() => {
                            const pos = (teacher.position || 'Guru').trim();
                            const parts = pos.split(/\s*(?:&|\/|\bdan\b)\s*/i).filter(Boolean);
                            if (parts.length > 1) {
                              return parts.map((part, pIdx) => {
                                const isRole = /kepala|waka|wali|staff|tata usaha|tu|pembina|koordinator|direktur/i.test(part);
                                return (
                                  <span
                                    key={pIdx}
                                    className={`inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium border leading-tight ${
                                      isRole
                                        ? 'bg-zinc-800 text-zinc-200 border-zinc-700'
                                        : 'bg-emerald-950/40 text-emerald-300 border-emerald-800/50'
                                    }`}
                                  >
                                    {part}
                                  </span>
                                );
                              });
                            }
                            return (
                              <span className="inline-flex items-center px-2 py-0.5 bg-zinc-800 text-zinc-200 border border-zinc-700 rounded text-xs font-medium leading-normal">
                                {pos}
                              </span>
                            );
                          })()}
                        </div>
                      </td>

                      {/* RFID UID */}
                      <td className="p-3">
                        {hasRfid ? (
                           <div className="flex items-center gap-1.5">
                            <CreditCard className="w-3.5 h-3.5 text-amber-400" />
                            <span className="font-mono tabular-nums text-amber-300 font-semibold text-xs bg-amber-950/40 px-2 py-0.5 rounded border border-amber-800/40">
                              {teacher.rfidUid}
                            </span>
                          </div>
                        ) : (
                          <span className="text-zinc-500 italic text-[11px]">Belum dipasangkan</span>
                        )}
                      </td>

                      {/* Gender */}
                      <td className="p-3 font-semibold">
                        {teacher.gender === 'P' ? (
                          <span className="text-pink-400">P</span>
                        ) : (
                          <span className="text-zinc-300">L</span>
                        )}
                      </td>

                      {/* Phone */}
                      <td className="p-3 text-zinc-300 font-mono tabular-nums text-[11px]">
                        {teacher.phone || '-'}
                      </td>

                      {/* Actions */}
                      <td className="p-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openEditTeacherModal(teacher)}
                            className="p-1.5 text-zinc-400 hover:text-white bg-zinc-800 hover:bg-zinc-700 rounded transition-colors cursor-pointer border border-zinc-700"
                            title="Edit Data Guru"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {hasPermission(activeUser, 'manage_teachers') && (
                            <button
                              onClick={() => handleDeleteTeacher(teacher.id, teacher.name)}
                              className="p-1.5 text-rose-400 hover:text-white bg-zinc-800 hover:bg-rose-700 rounded transition-colors cursor-pointer border border-zinc-700"
                              title="Hapus Data Guru"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          currentPage={teacherCurrentPage}
          totalItems={filteredAndSortedTeachers.length}
          pageSize={teacherPageSize}
          onPageChange={setTeacherCurrentPage}
          onPageSizeChange={setTeacherPageSize}
          itemName="guru"
        />
      </div>

      {/* MODAL: ADD / EDIT TEACHER */}
      {isTeacherModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="modal-dialog-container bg-[#18181b] border border-zinc-800 max-w-lg w-full space-y-5 text-left text-zinc-100 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <div className="flex items-center gap-2.5">
                <UserCheck className="w-5 h-5 text-emerald-400" />
                <h3 className="text-base font-bold text-white tracking-tight">
                  {editingTeacher ? 'Edit Data Guru / Pegawai' : 'Tambah Data Guru Baru'}
                </h3>
              </div>
              <button
                onClick={() => setIsTeacherModalOpen(false)}
                className="p-1.5 text-zinc-400 hover:text-white rounded hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTeacher} className="space-y-4">
              {/* Nama Lengkap & Gelar */}
              <div>
                <label className="text-xs font-medium text-zinc-300 block mb-1">
                  Nama Lengkap beserta Gelar: <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={teacherForm.name}
                  onChange={(e) => setTeacherForm({ ...teacherForm, name: e.target.value })}
                  placeholder="Contoh: Dra. Hj. Siti Aminah, M.Pd"
                  className="input-control-sharp"
                />
                {teacherValidation.fieldErrors.name && (
                  <p className="text-amber-400 text-[11px] font-medium mt-1.5 flex items-start gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{teacherValidation.fieldErrors.name}</span>
                  </p>
                )}
              </div>

              {/* NIP & Gender */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-zinc-300 block mb-1">
                    NIP / NUPTK / NIK:
                  </label>
                  <input
                    type="text"
                    value={teacherForm.nip}
                    onChange={(e) => setTeacherForm({ ...teacherForm, nip: normalizeCode(e.target.value) })}
                    placeholder="197405121998022001"
                    className={`input-control-sharp font-mono tabular-nums ${
                      teacherValidation.fieldErrors.nip 
                        ? 'border-rose-500 text-rose-300 focus:border-rose-500' 
                        : ''
                    }`}
                  />
                  {teacherValidation.fieldErrors.nip && (
                    <p className="text-rose-400 text-[11px] font-medium mt-1 flex items-start gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{teacherValidation.fieldErrors.nip}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label className="text-xs font-medium text-zinc-300 block mb-1">
                    Jenis Kelamin:
                  </label>
                  <select
                    value={teacherForm.gender}
                    onChange={(e) => setTeacherForm({ ...teacherForm, gender: e.target.value as 'L' | 'P' })}
                    className="input-control-sharp"
                  >
                    <option value="L">Laki-laki (L)</option>
                    <option value="P">Perempuan (P)</option>
                  </select>
                </div>
              </div>

              {/* Jabatan / Mata Pelajaran */}
              <div>
                <label className="text-xs font-medium text-zinc-300 block mb-1">
                  Jabatan / Tugas / Guru Mapel:
                </label>
                <input
                  type="text"
                  value={teacherForm.position}
                  onChange={(e) => setTeacherForm({ ...teacherForm, position: e.target.value })}
                  placeholder="Contoh: Guru Matematika / Waka Kurikulum"
                  className="input-control-sharp"
                />
              </div>

              {/* Nomor Kartu RFID MIFARE */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-zinc-300">
                    Nomor Kartu RFID MIFARE UID: <span className="text-rose-400">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const randomUid = `000${Math.floor(10000000 + Math.random() * 90000000)}`;
                      setTeacherForm({ ...teacherForm, rfidUid: randomUid });
                    }}
                    className="text-[11px] text-amber-400 hover:underline flex items-center gap-1 cursor-pointer font-medium"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Acak Nomor UID</span>
                  </button>
                </div>
                <div className="relative">
                  <CreditCard className="w-4 h-4 text-amber-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={teacherForm.rfidUid}
                    onChange={(e) => setTeacherForm({ ...teacherForm, rfidUid: normalizeCode(e.target.value) })}
                    placeholder="Tempelkan kartu ke reader USB / ketik UID"
                    className={`input-control-sharp pl-9 font-mono tabular-nums font-semibold focus:border-amber-500 ${
                      teacherValidation.fieldErrors.rfidUid
                        ? 'border-rose-500 text-rose-300 focus:border-rose-500'
                        : 'text-amber-300'
                    }`}
                  />
                </div>
                {teacherValidation.fieldErrors.rfidUid && (
                  <p className="text-rose-400 text-[11px] font-medium mt-1 flex items-start gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{teacherValidation.fieldErrors.rfidUid}</span>
                  </p>
                )}
              </div>

              {/* WhatsApp / No HP */}
              <div>
                <label className="text-xs font-medium text-zinc-300 block mb-1">
                  Nomor WhatsApp / HP:
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={teacherForm.phone}
                    onChange={(e) => setTeacherForm({ ...teacherForm, phone: e.target.value })}
                    placeholder="081234567890"
                    className="input-control-sharp pl-9 font-mono tabular-nums"
                  />
                </div>
              </div>

              {/* Foto Profil Guru (Input File JPG/PNG & Base64 Database Storage) */}
              <div className="bg-[#121214] p-3 rounded-md border border-zinc-800 space-y-3">
                <label className="text-xs font-medium text-zinc-300 block">
                  Foto Profil Guru (Pasfoto 3x4):
                </label>

                <div className="flex items-center gap-4">
                  {/* Photo Preview - Pasfoto 3x4 */}
                  <div className="relative group shrink-0">
                    <UserAvatar
                      name={teacherForm.name || 'Guru'}
                      avatarUrl={teacherForm.avatarUrl}
                      gender={teacherForm.gender}
                      role="GURU"
                      size="lg"
                      shape="passport"
                    />
                    {teacherForm.avatarUrl && (
                      <button
                        type="button"
                        onClick={() => setTeacherForm({ ...teacherForm, avatarUrl: '' })}
                        className="absolute -top-1.5 -right-1.5 p-1 bg-rose-600 hover:bg-rose-500 text-white rounded shadow transition-colors cursor-pointer"
                        title="Hapus foto"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  {/* Upload Actions */}
                  <div className="flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium rounded border border-zinc-700 shadow-xs cursor-pointer transition-all">
                        <UploadCloud className="w-3.5 h-3.5 text-emerald-400" />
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
                                setTeacherForm(prev => ({ ...prev, avatarUrl: compressedBase64 }));
                                showToast('Foto guru berhasil diunggah dan siap disimpan ke database');
                              } catch (err: any) {
                                alert(err.message || 'Gagal memproses file foto');
                              }
                            }
                          }}
                        />
                      </label>
                    </div>

                    {/* URL Input */}
                    <div className="relative">
                      <input
                        type="text"
                        value={teacherForm.avatarUrl}
                        onChange={(e) => setTeacherForm({ ...teacherForm, avatarUrl: e.target.value })}
                        className="input-control-sharp text-[11px] py-1.5"
                        placeholder="Atau tempel URL foto lokal/CDN (https://...)"
                      />
                    </div>
                  </div>
                </div>

                {/* Quick Avatar Presets */}
                <div className="flex items-center gap-2 pt-1 border-t border-zinc-800 text-[11px] text-zinc-400">
                  <span>Format Pasfoto:</span>
                  <span className="font-mono text-zinc-300">Rasio 3:4 Resmi</span>
                  <span className="text-zinc-600">/</span>
                  <button
                    type="button"
                    onClick={() => setTeacherForm({ ...teacherForm, avatarUrl: '' })}
                    className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 text-[10px] cursor-pointer"
                  >
                    Gunakan Monogram Inisial
                  </button>
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsTeacherModalOpen(false)}
                  className="btn-secondary-sharp"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={teacherValidation.blocked}
                  className={`btn-primary-sharp ${
                    teacherValidation.blocked
                      ? 'opacity-50 cursor-not-allowed bg-zinc-800 text-zinc-500 border border-zinc-700 hover:bg-zinc-800'
                      : ''
                  }`}
                >
                  {editingTeacher ? 'Simpan Perubahan' : 'Tambah Guru'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL KONFIRMASI NAMA GURU DUPLIKAT (SOFT WARNING) */}
      {/* ========================================================================= */}
      {teacherNameWarningConfirm && teacherNameWarningConfirm.isOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="modal-dialog-container max-w-md w-full p-6 space-y-4 bg-[#18181b] border border-amber-500/40 rounded-lg shadow-2xl text-left">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center shrink-0 text-amber-400">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-white">Konfirmasi Duplikasi Nama Guru</h3>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  {teacherNameWarningConfirm.message}
                </p>
              </div>
            </div>

            <div className="p-3 bg-amber-500/5 border border-amber-500/20 rounded-md text-[11px] text-amber-300/90 leading-normal">
              Sistem mendeteksi guru lain memiliki nama yang sama dengan NIP/NUPTK yang berbeda. Apakah Anda yakin ingin tetap menyimpan guru ini?
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTeacherNameWarningConfirm(null)}
                className="px-3.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 rounded text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  teacherNameWarningConfirm.action();
                }}
                className="px-4 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded text-xs font-bold shadow-xs cursor-pointer"
              >
                Tetap Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BULK IMPORT MODAL */}
      <TeacherBulkImportModal
        isOpen={isBulkImportOpen}
        onClose={() => setIsBulkImportOpen(false)}
        onSuccess={() => {
          reloadData();
          showToast('Berhasil mengimpor data guru');
        }}
      />

      {/* MIFARE SCANNER RECOGNITION MODAL */}
      <MifareScannerModal
        isOpen={isMifareScannerOpen}
        onClose={() => setIsMifareScannerOpen(false)}
        onStudentUpdated={() => {
          reloadData();
          showToast('Sinkronisasi kartu RFID MIFARE berhasil');
        }}
      />

    </div>
  );
};
