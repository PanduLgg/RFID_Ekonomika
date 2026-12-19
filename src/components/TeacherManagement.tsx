import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { Teacher, Student, AuthUser } from '../types';
import { AttendanceStorage } from '../lib/storage';
import { hasPermission } from '../lib/permissions';
import { checkTeacherDuplicate, normalizeCode, normalizeName, DuplicateValidationResult } from '../lib/duplicateValidator';
import { TeacherBulkImportModal } from './modals/TeacherBulkImportModal';
import { MifareScannerModal } from './modals/MifareScannerModal';
import { 
  downloadTeacherCsvTemplate, 
  downloadTeacherExcelTemplate, 
  exportTeachersToExcel, 
  exportTeachersToCSV 
} from '../lib/exportUtils';
import { processAndCompressImage } from '../lib/imageUtils';
import { TablePagination } from './TablePagination';
import { UserAvatar } from './UserAvatar';
import { SortableTh, toggleSortState } from './ui/SortableTh';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { useActionLock } from '../hooks/useActionLock';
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
  const { toast } = useToast();
  const { confirm } = useConfirm();
  const activeUser = currentUser || AttendanceStorage.getActiveAuthUser();
  const [teachers, setTeachers] = useState<Teacher[]>(() => AttendanceStorage.getTeachers());

  // Row highlight state with auto-reset timer (2000 ms)
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const highlightTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const triggerRowHighlight = useCallback((id: string) => {
    if (highlightTimeoutRef.current) {
      clearTimeout(highlightTimeoutRef.current);
    }
    setHighlightedId(id);
    highlightTimeoutRef.current = setTimeout(() => {
      setHighlightedId(null);
    }, 2000);
  }, []);

  useEffect(() => {
    return () => {
      if (highlightTimeoutRef.current) {
        clearTimeout(highlightTimeoutRef.current);
      }
    };
  }, []);

  const [teacherSearch, setTeacherSearch] = useState<string>('');
  const [teacherGenderFilter, setTeacherGenderFilter] = useState<string>('ALL');
  const [teacherRfidFilter, setTeacherRfidFilter] = useState<string>('ALL');
  type TeacherSortKey = 'name' | 'nip' | 'position' | 'rfid' | 'gender';
  const [sortConfig, setSortConfig] = useState<{ key: TeacherSortKey; dir: 'asc' | 'desc' }>({ key: 'name', dir: 'asc' });

  const handleSort = (key: string) => {
    setSortConfig(prev => toggleSortState(prev.key, prev.dir, key as TeacherSortKey));
    setTeacherCurrentPage(1);
  };

  const [selectedTeacherIds, setSelectedTeacherIds] = useState<string[]>([]);

  // Pagination State
  const [teacherCurrentPage, setTeacherCurrentPage] = useState<number>(1);
  const [teacherPageSize, setTeacherPageSize] = useState<number>(10);

  useEffect(() => {
    setTeacherCurrentPage(1);
  }, [teacherSearch, teacherGenderFilter, teacherRfidFilter, sortConfig]);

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
      let comparison = 0;
      switch (sortConfig.key) {
        case 'name':
          comparison = a.name.localeCompare(b.name, 'id');
          break;
        case 'nip':
          comparison = (a.nip || '').localeCompare(b.nip || '', undefined, { numeric: true });
          break;
        case 'position':
          comparison = (a.position || '').localeCompare(b.position || '', 'id');
          break;
        case 'rfid': {
          const aHas = Boolean(a.rfidUid && a.rfidUid.trim() !== '');
          const bHas = Boolean(b.rfidUid && b.rfidUid.trim() !== '');
          if (aHas !== bHas) {
            comparison = aHas ? -1 : 1;
          } else {
            comparison = (a.rfidUid || '').localeCompare(b.rfidUid || '', undefined, { numeric: true });
          }
          break;
        }
        case 'gender':
          comparison = (a.gender || '').localeCompare(b.gender || '');
          break;
        default:
          comparison = 0;
      }
      return sortConfig.dir === 'asc' ? comparison : -comparison;
    });
  }, [teachers, teacherSearch, teacherGenderFilter, teacherRfidFilter, sortConfig]);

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

  const handleBulkDelete = async () => {
    if (selectedTeacherIds.length === 0) return;
    const confirmed = await confirm({
      title: 'Hapus Massal Data Guru',
      message: `Apakah Anda yakin ingin menghapus ${selectedTeacherIds.length} data guru yang dipilih?`,
      confirmLabel: `Hapus ${selectedTeacherIds.length} Guru`,
      variant: 'danger'
    });
    if (confirmed) {
      const count = selectedTeacherIds.length;
      const updated = AttendanceStorage.bulkDeleteTeachers(selectedTeacherIds);
      setTeachers(updated);
      setSelectedTeacherIds([]);
      showToast(`${count} data guru berhasil dihapus`);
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

  const { isLocked: isSavingTeacher, runLocked: runSaveTeacherLocked } = useActionLock(400);

  const executeSaveTeacher = (cleanName: string, cleanNip: string, cleanPosition: string, cleanRfid: string) => {
    void runSaveTeacherLocked(() => {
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
          triggerRowHighlight(updated.id);
          toast.success('Data Guru Diperbarui', `${updated.name} berhasil disimpan ke cloud.`);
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
          triggerRowHighlight(newTeacher.id);
          toast.success('Guru Baru Ditambahkan', `${newTeacher.name} berhasil didaftarkan.`);
        }

        setIsTeacherModalOpen(false);
        setTeacherNameWarningConfirm(null);
        reloadData();
      } catch (err: any) {
        toast.error('Gagal Menyimpan', err.message || 'Gagal menyimpan data guru!');
      }
    });
  };

  const handleSaveTeacher = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = (teacherForm.name || '').trim();
    const cleanNip = normalizeCode(teacherForm.nip);
    const cleanPosition = (teacherForm.position || '').trim();
    const cleanRfid = normalizeCode(teacherForm.rfidUid);

    if (!cleanName || !cleanRfid) {
      toast.error('Data Belum Lengkap', 'Nama Guru dan Nomor RFID UID wajib diisi.');
      return;
    }

    if (teacherValidation.blocked) {
      toast.error('Data Duplikat', teacherValidation.blockingMessage || 'Data guru memiliki kode unik duplikat!');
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

  const handleDeleteTeacher = async (id: string, name: string) => {
    const confirmed = await confirm({
      title: 'Hapus Data Guru',
      message: `Apakah Anda yakin ingin menghapus data guru "${name}"?`,
      confirmLabel: 'Ya, Hapus',
      variant: 'danger'
    });
    if (confirmed) {
      AttendanceStorage.deleteTeacher(id);
      reloadData();
      toast.success('Data Guru Dihapus', `Data guru "${name}" berhasil dihapus dari database.`);
    }
  };

  // Export Teacher List to Excel
  const handleExportTeacherList = () => {
    if (teachers.length === 0) {
      toast.warning('Data Kosong', 'Belum ada data guru untuk diekspor.');
      return;
    }
    exportTeachersToExcel(teachers, AttendanceStorage.getSchedule().schoolName || 'Sistem Presensi Sekolah');
    toast.success('Ekspor Berhasil', 'File Excel master data guru berhasil diunduh.');
  };

  // Export Teacher List to CSV
  const handleExportTeacherCsv = () => {
    if (teachers.length === 0) {
      toast.warning('Data Kosong', 'Belum ada data guru untuk diekspor.');
      return;
    }
    exportTeachersToCSV(teachers);
    toast.success('Ekspor Berhasil', 'File CSV master data guru berhasil diunduh.');
  };

  return (
    <div className="space-y-5 animate-view-fade text-left">

      {/* Page Header (Unboxed directly on canvas) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Data Guru & Tenaga Kependidikan
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Total <strong className="text-slate-900 dark:text-white font-mono tabular-nums">{teachers.length}</strong> guru terdaftar · <strong className="text-slate-900 dark:text-white font-mono tabular-nums">{filteredAndSortedTeachers.length}</strong> guru ditampilkan sesuai filter
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {selectedTeacherIds.length > 0 && hasPermission(activeUser, 'manage_teachers') && (
            <button
              onClick={handleBulkDelete}
              className="h-10 px-4 bg-rose-600 hover:bg-rose-700 text-white font-medium text-sm rounded-lg shadow-sm transition-all cursor-pointer flex items-center gap-2"
            >
              <Trash2 className="w-4 h-4" />
              <span>Hapus ({selectedTeacherIds.length}) Terpilih</span>
            </button>
          )}

          <button
            onClick={openAddTeacherModal}
            className="h-10 px-4 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm rounded-lg shadow-sm transition-all cursor-pointer flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Guru</span>
          </button>

          {/* Dropdown Menu: Berkas & Ekspor */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsExportMenuOpen(prev => !prev)}
              className="h-10 px-4 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg text-sm font-medium transition-colors shadow-sm cursor-pointer flex items-center gap-2"
              title="Unduh template import atau ekspor data guru"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Berkas & Ekspor</span>
              <ChevronDown className="w-4 h-4 text-slate-400" />
            </button>

            {isExportMenuOpen && (
              <>
                <div 
                  className="fixed inset-0 z-20" 
                  onClick={() => setIsExportMenuOpen(false)} 
                />
                <div className="absolute right-0 mt-1.5 w-60 bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 rounded-xl shadow-xl p-1.5 z-30 space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      downloadTeacherExcelTemplate();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">Template Excel (.xlsx)</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">Kolom terpisah untuk input massal</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      downloadTeacherCsvTemplate();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-amber-500" />
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">Template CSV</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">Format CSV UTF-8</div>
                    </div>
                  </button>

                  <div className="h-px bg-slate-200 dark:bg-slate-700/80 my-1" />

                  <button
                    type="button"
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      handleExportTeacherList();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">Ekspor Excel (.xlsx)</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">Seluruh {teachers.length} guru terdaftar</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      handleExportTeacherCsv();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">Ekspor CSV</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">Pemisah Semicolon (;)</div>
                    </div>
                  </button>
                </div>
              </>
            )}
          </div>

          <button
            onClick={() => setIsBulkImportOpen(true)}
            className="h-10 px-4 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg text-sm font-medium transition-colors shadow-sm cursor-pointer flex items-center gap-2"
            title="Import Massal Guru dari Excel (.xlsx) atau CSV"
          >
            <Upload className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Import Excel/CSV</span>
          </button>

          <button
            onClick={() => setIsMifareScannerOpen(true)}
            className="h-10 px-4 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg text-sm font-medium transition-colors shadow-sm cursor-pointer flex items-center gap-2"
            title="Scan & Deteksi Kartu MIFARE Guru / Siswa"
          >
            <Scan className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Mode MIFARE</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="ui-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <Filter className="w-4 h-4 text-blue-500" />
            <span>Filter & Pencarian Data Guru</span>
          </div>

          {(teacherSearch || teacherGenderFilter !== 'ALL' || teacherRfidFilter !== 'ALL' || sortConfig.key !== 'name' || sortConfig.dir !== 'asc') && (
            <button
              onClick={() => {
                setTeacherSearch('');
                setTeacherGenderFilter('ALL');
                setTeacherRfidFilter('ALL');
                setSortConfig({ key: 'name', dir: 'asc' });
              }}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Reset Filter
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Search Box with proper pl-10 to never overlap placeholder */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={teacherSearch}
              onChange={(e) => setTeacherSearch(e.target.value)}
              placeholder="Cari Nama, NIP, Jabatan, RFID..."
              className="ui-input w-full pl-10 pr-4 text-xs"
            />
          </div>

          {/* Gender Filter */}
          <div>
            <select
              value={teacherGenderFilter}
              onChange={(e) => setTeacherGenderFilter(e.target.value)}
              className="ui-input w-full text-xs cursor-pointer"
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
              className="ui-input w-full text-xs cursor-pointer"
            >
              <option value="ALL">Status Kartu: Semua</option>
              <option value="HAS_CARD">Sudah Punya Kartu RFID</option>
              <option value="NO_CARD">Belum Terpasang RFID</option>
            </select>
          </div>
        </div>

        {/* Indikator Data Ditemukan */}
        <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Ditemukan <strong className="text-slate-800 dark:text-slate-200 font-mono tabular-nums">{filteredAndSortedTeachers.length}</strong> dari total <span className="font-mono tabular-nums">{teachers.length}</span> guru
          </span>
          <span className="text-[11px] text-slate-400 dark:text-slate-500 hidden sm:inline">
            Klik judul kolom di tabel untuk mengurutkan data
          </span>
        </div>
      </div>

      {/* Teachers Table */}
      <div className="ui-card overflow-hidden">
        <div className="w-full overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[640px] text-left text-xs text-slate-700 dark:text-slate-200">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-slate-700/80 text-[11px]">
              <tr>
                <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={selectedTeacherIds.length > 0 && selectedTeacherIds.length === filteredAndSortedTeachers.length}
                    onChange={handleToggleSelectAll}
                    className="ui-checkbox cursor-pointer"
                    aria-label="Pilih semua guru"
                  />
                </th>
                <SortableTh
                  label="Foto & Nama Guru / Gelar"
                  sortKey="name"
                  activeKey={sortConfig.key}
                  direction={sortConfig.dir}
                  onSort={handleSort}
                />
                <SortableTh
                  label="NIP / NUPTK"
                  sortKey="nip"
                  activeKey={sortConfig.key}
                  direction={sortConfig.dir}
                  onSort={handleSort}
                />
                <SortableTh
                  label="Jabatan / Mapel"
                  sortKey="position"
                  activeKey={sortConfig.key}
                  direction={sortConfig.dir}
                  onSort={handleSort}
                />
                <SortableTh
                  label="Nomor Kartu RFID MIFARE"
                  sortKey="rfid"
                  activeKey={sortConfig.key}
                  direction={sortConfig.dir}
                  onSort={handleSort}
                />
                <SortableTh
                  label="L/P"
                  sortKey="gender"
                  activeKey={sortConfig.key}
                  direction={sortConfig.dir}
                  onSort={handleSort}
                  align="center"
                />
                <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Kontak / HP</th>
                <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700/60 font-medium">
              {filteredAndSortedTeachers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-12 text-slate-400 dark:text-slate-500 font-medium">
                    Tidak ditemukan data guru yang sesuai dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                paginatedTeachers.map((teacher) => {
                  const isSelected = selectedTeacherIds.includes(teacher.id);
                  const hasRfid = Boolean(teacher.rfidUid && teacher.rfidUid.trim() !== '');
                  const isHighlighted = highlightedId === teacher.id;

                  return (
                    <tr
                      key={teacher.id}
                      className={`transition-colors duration-700 ${
                        isSelected 
                          ? 'bg-blue-50/50 dark:bg-blue-950/20' 
                          : isHighlighted
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 ring-1 ring-inset ring-emerald-400/50 dark:ring-emerald-500/40'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelect(teacher.id)}
                          className="ui-checkbox cursor-pointer"
                          aria-label={`Pilih guru ${teacher.name}`}
                        />
                      </td>

                      {/* Name & Avatar */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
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
                            <p className="font-bold text-slate-900 dark:text-white text-xs">{teacher.name}</p>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 block font-normal">
                              {teacher.position || 'Tenaga Pendidik'}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* NIP */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
                        <span className="inline-flex items-center whitespace-nowrap shrink-0 px-2 py-0.5 rounded-md font-mono text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-medium">
                          {teacher.nip || '-'}
                        </span>
                      </td>

                      {/* Jabatan / Mapel */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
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
                                    className={`inline-flex items-center whitespace-nowrap shrink-0 px-2 py-0.5 rounded-md text-[11px] font-semibold border leading-tight ${
                                      isRole
                                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                        : 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/50'
                                    }`}
                                  >
                                    {part}
                                  </span>
                                );
                              });
                            }
                            return (
                              <span className="inline-flex items-center whitespace-nowrap shrink-0 px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-md text-xs font-semibold leading-normal">
                                {pos}
                              </span>
                            );
                          })()}
                        </div>
                      </td>

                      {/* RFID UID - Clean Slate Monospace (matches student table, never yellow) */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
                        {hasRfid ? (
                          <div className="inline-flex items-center whitespace-nowrap shrink-0 gap-1.5 px-2 py-0.5 rounded-md font-mono text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-medium">
                            <CreditCard className="w-3.5 h-3.5 text-slate-400" />
                            <span>{teacher.rfidUid}</span>
                          </div>
                        ) : onOpenCardPairing ? (
                          <button
                            type="button"
                            onClick={() => onOpenCardPairing(teacher)}
                            className="h-8 px-2.5 bg-blue-50 dark:bg-blue-500/10 hover:bg-blue-100 dark:hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 rounded-lg text-xs font-medium inline-flex items-center whitespace-nowrap shrink-0 gap-1.5 transition-colors cursor-pointer"
                            title="Hubungkan Kartu RFID"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            <span>Hubungkan Kartu</span>
                          </button>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500 italic text-xs inline-flex items-center whitespace-nowrap shrink-0">Belum dipasangkan</span>
                        )}
                      </td>

                      {/* Gender */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-semibold">
                        {teacher.gender === 'P' ? (
                          <span className="text-pink-600 dark:text-pink-400 inline-flex items-center whitespace-nowrap shrink-0">P</span>
                        ) : (
                          <span className="text-slate-600 dark:text-slate-400 inline-flex items-center whitespace-nowrap shrink-0">L</span>
                        )}
                      </td>

                      {/* Phone */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-slate-600 dark:text-slate-300 font-mono tabular-nums text-xs whitespace-nowrap">
                        {teacher.phone || '-'}
                      </td>

                      {/* Actions */}
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openEditTeacherModal(teacher)}
                            className="w-8 h-8 rounded-lg flex items-center justify-center bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                            title="Edit Data Guru"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {hasPermission(activeUser, 'manage_teachers') && (
                            <button
                              onClick={() => handleDeleteTeacher(teacher.id, teacher.name)}
                              className="w-8 h-8 rounded-lg flex items-center justify-center bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:text-white hover:bg-rose-600 transition-colors cursor-pointer"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-view-fade">
          <div className="bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl max-w-lg w-full text-left overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400">
                  <UserCheck className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                  {editingTeacher ? 'Edit Data Guru & Pegawai' : 'Tambah Data Guru Baru'}
                </h3>
              </div>
              <button
                onClick={() => setIsTeacherModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTeacher} className="flex flex-col flex-1 overflow-hidden">
              <div className="px-6 py-5 space-y-4 overflow-y-auto">
                {/* Nama Lengkap & Gelar */}
                <div>
                  <label className="ui-label block mb-1.5">
                    Nama Lengkap beserta Gelar: <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={teacherForm.name}
                    onChange={(e) => setTeacherForm({ ...teacherForm, name: e.target.value })}
                    placeholder="Contoh: Dra. Hj. Siti Aminah, M.Pd"
                    className="ui-input w-full text-xs"
                  />
                  {teacherValidation.fieldErrors.name && (
                    <p className="text-amber-600 dark:text-amber-400 text-[11px] font-medium mt-1.5 flex items-start gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{teacherValidation.fieldErrors.name}</span>
                    </p>
                  )}
                </div>

                {/* NIP & Gender */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="ui-label block mb-1.5">
                      NIP / NUPTK / NIK:
                    </label>
                    <input
                      type="text"
                      value={teacherForm.nip}
                      onChange={(e) => setTeacherForm({ ...teacherForm, nip: normalizeCode(e.target.value) })}
                      placeholder="197405121998022001"
                      className={`ui-input w-full font-mono tabular-nums text-xs ${
                        teacherValidation.fieldErrors.nip 
                          ? 'border-rose-500 text-rose-600 dark:text-rose-300' 
                          : ''
                      }`}
                    />
                    {teacherValidation.fieldErrors.nip && (
                      <p className="text-rose-600 dark:text-rose-400 text-[11px] font-medium mt-1 flex items-start gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{teacherValidation.fieldErrors.nip}</span>
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="ui-label block mb-1.5">
                      Jenis Kelamin:
                    </label>
                    <select
                      value={teacherForm.gender}
                      onChange={(e) => setTeacherForm({ ...teacherForm, gender: e.target.value as 'L' | 'P' })}
                      className="ui-input w-full text-xs cursor-pointer"
                    >
                      <option value="L">Laki-laki (L)</option>
                      <option value="P">Perempuan (P)</option>
                    </select>
                  </div>
                </div>

                {/* Jabatan / Mata Pelajaran */}
                <div>
                  <label className="ui-label block mb-1.5">
                    Jabatan / Tugas / Guru Mapel:
                  </label>
                  <input
                    type="text"
                    value={teacherForm.position}
                    onChange={(e) => setTeacherForm({ ...teacherForm, position: e.target.value })}
                    placeholder="Contoh: Guru Matematika / Waka Kurikulum"
                    className="ui-input w-full text-xs"
                  />
                </div>

                {/* Nomor Kartu RFID MIFARE */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="ui-label">
                      Nomor Kartu RFID MIFARE UID: <span className="text-rose-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const randomUid = `000${Math.floor(10000000 + Math.random() * 90000000)}`;
                        setTeacherForm({ ...teacherForm, rfidUid: randomUid });
                      }}
                      className="text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer font-medium"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Acak Nomor UID</span>
                    </button>
                  </div>
                  <div className="relative">
                    <CreditCard className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      value={teacherForm.rfidUid}
                      onChange={(e) => setTeacherForm({ ...teacherForm, rfidUid: normalizeCode(e.target.value) })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === 'NumpadEnter') {
                          e.preventDefault();
                        }
                      }}
                      placeholder="Tempelkan kartu ke reader USB / ketik UID"
                      className={`ui-input w-full pl-9 font-mono tabular-nums font-semibold text-xs ${
                        teacherValidation.fieldErrors.rfidUid
                          ? 'border-rose-500 text-rose-600 dark:text-rose-300'
                          : ''
                      }`}
                    />
                  </div>
                  {teacherValidation.fieldErrors.rfidUid && (
                    <p className="text-rose-600 dark:text-rose-400 text-[11px] font-medium mt-1 flex items-start gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{teacherValidation.fieldErrors.rfidUid}</span>
                    </p>
                  )}
                </div>

                {/* WhatsApp / No HP */}
                <div>
                  <label className="ui-label block mb-1.5">
                    Nomor WhatsApp / HP:
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={teacherForm.phone}
                      onChange={(e) => setTeacherForm({ ...teacherForm, phone: e.target.value })}
                      placeholder="081234567890"
                      className="ui-input w-full pl-9 font-mono tabular-nums text-xs"
                    />
                  </div>
                </div>

                {/* Foto Profil Guru (Input File JPG/PNG & Base64 Database Storage) */}
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/30 space-y-3">
                  <label className="ui-label block">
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
                          className="absolute -top-1.5 -right-1.5 p-1 bg-rose-600 hover:bg-rose-500 text-white rounded-full shadow transition-colors cursor-pointer"
                          title="Hapus foto"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>

                    {/* Upload Actions */}
                    <div className="flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 shadow-xs cursor-pointer transition-all">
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
                                  setTeacherForm(prev => ({ ...prev, avatarUrl: compressedBase64 }));
                                  showToast('Foto guru berhasil diunggah');
                                } catch (err: any) {
                                  toast.error('Gagal Memproses Foto', err.message || 'Gagal memproses file foto');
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
                          className="ui-input w-full text-[11px] h-8"
                          placeholder="Atau tempel URL foto (https://...)"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Format Pasfoto Note */}
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-700/80 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Format Pasfoto:</span>
                    <span className="font-medium text-slate-700 dark:text-slate-300">Rasio 3:4 Resmi</span>
                    <span>·</span>
                    <button
                      type="button"
                      onClick={() => setTeacherForm({ ...teacherForm, avatarUrl: '' })}
                      className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[10px] cursor-pointer"
                    >
                      Gunakan Monogram Inisial
                    </button>
                  </div>
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsTeacherModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={teacherValidation.blocked || isSavingTeacher}
                  className={`px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-colors cursor-pointer ${
                    teacherValidation.blocked || isSavingTeacher
                      ? 'opacity-50 cursor-not-allowed'
                      : ''
                  }`}
                >
                  {isSavingTeacher ? 'Menyimpan...' : editingTeacher ? 'Simpan Perubahan' : 'Tambah Guru'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI NAMA GURU DUPLIKAT (SOFT WARNING) */}
      {teacherNameWarningConfirm && teacherNameWarningConfirm.isOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-view-fade">
          <div className="bg-white dark:bg-[#151F32] border border-amber-300 dark:border-amber-500/40 max-w-md w-full p-6 space-y-4 rounded-2xl shadow-2xl text-left">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center shrink-0 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Konfirmasi Duplikasi Nama Guru</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {teacherNameWarningConfirm.message}
                </p>
              </div>
            </div>

            <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/30 rounded-lg text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
              Sistem mendeteksi guru lain memiliki nama yang sama dengan NIP/NUPTK yang berbeda. Apakah Anda yakin ingin tetap menyimpan guru ini?
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setTeacherNameWarningConfirm(null)}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSavingTeacher}
                onClick={() => {
                  teacherNameWarningConfirm.action();
                }}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-amber-600 hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-sm transition-colors cursor-pointer"
              >
                {isSavingTeacher ? 'Menyimpan...' : 'Tetap Simpan'}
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
