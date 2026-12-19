import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { 
  Users, 
  Plus, 
  Trash2, 
  Filter, 
  Search, 
  RotateCcw, 
  CreditCard, 
  Edit3, 
  Download, 
  FileSpreadsheet, 
  Scan, 
  HelpCircle, 
  ChevronDown, 
  MoreVertical, 
  Database,
  ShieldCheck
} from 'lucide-react';
import { SortableTh, toggleSortState } from '../ui/SortableTh';
import { Student, Teacher, SchoolSchedule, Role } from '../../types';
import { AttendanceStorage } from '../../lib/storage';
import { rebuildAllParentStatusIndex } from '../../services/parentStatusService';
import { 
  downloadStudentExcelTemplate, 
  downloadStudentCsvTemplate, 
  exportStudentsToExcel, 
  exportStudentsToCSV 
} from '../../lib/exportUtils';
import { hasPermission } from '../../lib/permissions';
import { TablePagination } from '../TablePagination';
import { UserAvatar } from '../UserAvatar';
import { StatusBadge } from '../ui/StatusBadge';
import { StudentFormModal } from './StudentFormModal';
import { BulkImportModal } from '../modals/BulkImportModal';
import { MifareScannerModal } from '../modals/MifareScannerModal';
import { CardPairingModal } from '../CardPairingModal';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';

export interface StudentManagementProps {
  currentUser?: { username: string; role: Role; name: string; permissions?: string[]; allowedFeatures?: string[] } | null;
  schedule?: SchoolSchedule;
  onOpenCardPairing?: (student: Student) => void;
  onRequestAddClass?: () => void;
  showToast?: (message: string) => void;
}

export const StudentManagement: React.FC<StudentManagementProps> = ({
  currentUser,
  schedule: scheduleProp,
  onOpenCardPairing,
  onRequestAddClass,
  showToast
}) => {
  const { toast } = useToast();
  const { confirm } = useConfirm();
  const [schedule] = useState<SchoolSchedule>(() => scheduleProp || AttendanceStorage.getSchedule());
  const [students, setStudents] = useState<Student[]>(() => AttendanceStorage.getStudents());
  const [teachers, setTeachers] = useState<Teacher[]>(() => AttendanceStorage.getTeachers());
  const [classes, setClasses] = useState<string[]>(() => AttendanceStorage.getClasses());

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

  const refreshData = () => {
    setStudents(AttendanceStorage.getStudents());
    setTeachers(AttendanceStorage.getTeachers());
    setClasses(AttendanceStorage.getClasses());
  };

  useEffect(() => {
    const unsubscribe = AttendanceStorage.subscribeToSync((evt) => {
      if (
        evt.type === 'STUDENTS_UPDATED' || 
        evt.type === 'CLASSES_UPDATED' || 
        evt.type === 'BACKUP_RESTORED' ||
        evt.type === 'DATABASE_CLEARED'
      ) {
        refreshData();
        if (evt.type === 'STUDENTS_UPDATED' && (evt.payload as any)?.id) {
          triggerRowHighlight((evt.payload as any).id);
        }
      }
    });

    return () => {
      unsubscribe();
    };
  }, [triggerRowHighlight]);

  // Filter & Search State
  const [studentSearch, setStudentSearch] = useState<string>('');
  const [studentClassFilter, setStudentClassFilter] = useState<string>('ALL');
  const [studentGenderFilter, setStudentGenderFilter] = useState<string>('ALL');
  const [studentRfidFilter, setStudentRfidFilter] = useState<string>('ALL');
  type StudentSortKey = 'name' | 'nis' | 'nisn' | 'class' | 'rfid';
  const [sortConfig, setSortConfig] = useState<{ key: StudentSortKey; dir: 'asc' | 'desc' }>({ key: 'name', dir: 'asc' });

  const handleSort = (key: string) => {
    setSortConfig(prev => toggleSortState(prev.key, prev.dir, key as StudentSortKey));
    setStudentCurrentPage(1);
  };

  // Pagination State
  const [studentCurrentPage, setStudentCurrentPage] = useState<number>(1);
  const [studentPageSize, setStudentPageSize] = useState<number>(10);

  // Bulk Selection
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);

  // Action Dropdowns
  const [studentActionDropdown, setStudentActionDropdown] = useState<'export' | 'mifare' | 'more' | null>(null);

  // Modals
  const [isStudentModalOpen, setIsStudentModalOpen] = useState<boolean>(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [isBulkImportOpen, setIsBulkImportOpen] = useState<boolean>(false);
  const [isMifareScannerOpen, setIsMifareScannerOpen] = useState<boolean>(false);
  const [mifareModalTab, setMifareModalTab] = useState<'scanner' | 'guide'>('scanner');
  const [pairingStudent, setPairingStudent] = useState<Student | null>(null);
  const [isRebuildingParentIndex, setIsRebuildingParentIndex] = useState<boolean>(false);

  const handleRebuildParentIndex = async () => {
    if (isRebuildingParentIndex) return;
    setIsRebuildingParentIndex(true);
    try {
      const records = AttendanceStorage.getAttendanceRecords();
      const res = await rebuildAllParentStatusIndex(students, records);
      toast.success(
        'Indeks Portal Orang Tua Disinkronkan',
        `${res.indexed} siswa aktif di Portal Ortu${res.skipped > 0 ? `, ${res.skipped} dilewati (NISN atau Tanggal Lahir belum diisi)` : ''}.`
      );
    } catch (err: any) {
      toast.error('Gagal Sinkronisasi Indeks', err?.message || 'Periksa koneksi internet Anda lalu coba lagi.');
    } finally {
      setIsRebuildingParentIndex(false);
    }
  };

  // Close dropdown on click outside
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.student-toolbar-dropdown')) {
        setStudentActionDropdown(null);
      }
    };
    document.addEventListener('click', handleOutsideClick);
    return () => document.removeEventListener('click', handleOutsideClick);
  }, []);

  // Auto-reset page when filter changes
  useEffect(() => {
    setStudentCurrentPage(1);
  }, [studentSearch, studentClassFilter, studentGenderFilter, studentRfidFilter, sortConfig]);

  // Unique sorted classes for dropdown filter
  const uniqueClasses = useMemo(() => {
    const studentClasses = students.map(s => s.class).filter(Boolean);
    const combined = Array.from(new Set([...classes, ...studentClasses]));
    return combined.sort((a, b) => a.localeCompare(b));
  }, [classes, students]);

  // Filter & Sort Logic
  const filteredAndSortedStudents = useMemo(() => {
    const query = studentSearch.trim().toLowerCase();

    const filtered = students.filter(s => {
      const matchesSearch = 
        !query ||
        s.name.toLowerCase().includes(query) ||
        (s.nisn && s.nisn.toLowerCase().includes(query)) ||
        (s.nis && s.nis.toLowerCase().includes(query)) ||
        s.class.toLowerCase().includes(query) ||
        s.rfidUid.toLowerCase().includes(query);

      const matchesClass = studentClassFilter === 'ALL' || s.class === studentClassFilter;
      const matchesGender = studentGenderFilter === 'ALL' || s.gender === studentGenderFilter;
      
      const hasCard = Boolean(s.rfidUid && s.rfidUid.trim() !== '');
      const matchesRfid = 
        studentRfidFilter === 'ALL' ||
        (studentRfidFilter === 'HAS_CARD' && hasCard) ||
        (studentRfidFilter === 'NO_CARD' && !hasCard);

      return matchesSearch && matchesClass && matchesGender && matchesRfid;
    });

    return filtered.sort((a, b) => {
      let comparison = 0;
      switch (sortConfig.key) {
        case 'name':
          comparison = a.name.localeCompare(b.name, 'id');
          break;
        case 'nis':
          comparison = (a.nis || '').localeCompare(b.nis || '', undefined, { numeric: true });
          break;
        case 'nisn':
          comparison = (a.nisn || '').localeCompare(b.nisn || '', undefined, { numeric: true });
          break;
        case 'class':
          comparison = a.class.localeCompare(b.class, undefined, { numeric: true });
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
        default:
          comparison = 0;
      }
      return sortConfig.dir === 'asc' ? comparison : -comparison;
    });
  }, [students, studentSearch, studentClassFilter, studentGenderFilter, studentRfidFilter, sortConfig]);

  const paginatedStudents = useMemo(() => {
    const start = (studentCurrentPage - 1) * studentPageSize;
    return filteredAndSortedStudents.slice(start, start + studentPageSize);
  }, [filteredAndSortedStudents, studentCurrentPage, studentPageSize]);

  // Bulk Selection Helpers
  const handleToggleSelectStudent = (id: string) => {
    setSelectedStudentIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAllStudents = () => {
    if (selectedStudentIds.length === filteredAndSortedStudents.length && filteredAndSortedStudents.length > 0) {
      setSelectedStudentIds([]);
    } else {
      setSelectedStudentIds(filteredAndSortedStudents.map(s => s.id));
    }
  };

  const handleBulkDeleteSelected = async () => {
    if (selectedStudentIds.length === 0) return;
    const confirmed = await confirm({
      title: 'Hapus Massal Data Siswa',
      message: `Apakah Anda yakin ingin menghapus ${selectedStudentIds.length} data siswa terpilih?`,
      description: 'Data yang dihapus akan hilang dari daftar siswa aktif.',
      confirmLabel: `Hapus ${selectedStudentIds.length} Siswa`,
      variant: 'danger'
    });
    if (confirmed) {
      const count = selectedStudentIds.length;
      const updated = AttendanceStorage.bulkDeleteStudents(selectedStudentIds);
      setStudents(updated);
      setSelectedStudentIds([]);
      showToast?.(`${count} Data siswa berhasil dihapus!`);
    }
  };

  const handleDeleteStudent = async (id: string, name: string) => {
    const confirmed = await confirm({
      title: 'Hapus Data Siswa',
      message: `Apakah Anda yakin ingin menghapus data siswa "${name}"?`,
      confirmLabel: 'Ya, Hapus',
      variant: 'danger'
    });
    if (confirmed) {
      AttendanceStorage.deleteStudent(id);
      refreshData();
      showToast?.(`Data siswa "${name}" berhasil dihapus dari database!`);
    }
  };

  const handleClearAllStudents = async () => {
    if (students.length === 0) return;
    const confirmed = await confirm({
      title: 'Hapus Seluruh Data Siswa',
      message: `Anda akan menghapus SEMUA (${students.length}) data siswa dari database.`,
      description: 'Tindakan ini bersifat permanen dan cocok hanya jika terjadi kesalahan impor massal.',
      confirmLabel: 'Hapus Semua Data',
      variant: 'danger',
      requireTypedText: 'KONFIRMASI'
    });
    if (confirmed) {
      AttendanceStorage.clearAllStudents();
      setStudents([]);
      setSelectedStudentIds([]);
      showToast?.('Seluruh data siswa telah berhasil dikosongkan!');
    }
  };

  const handleResetStudentFilters = () => {
    setStudentSearch('');
    setStudentClassFilter('ALL');
    setStudentGenderFilter('ALL');
    setStudentRfidFilter('ALL');
    setSortConfig({ key: 'name', dir: 'asc' });
  };

  const openAddStudentModal = () => {
    setEditingStudent(null);
    setIsStudentModalOpen(true);
  };

  const openEditStudentModal = (student: Student) => {
    setEditingStudent(student);
    setIsStudentModalOpen(true);
  };

  const handlePairCard = (student: Student) => {
    if (onOpenCardPairing) {
      onOpenCardPairing(student);
    } else {
      setPairingStudent(student);
    }
  };

  return (
    <div className="space-y-5 animate-view-fade w-full max-w-full min-w-0">
      {/* Page Header & Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 w-full max-w-full min-w-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200/60 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white truncate">
              Kelola Data Siswa & RFID
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5 truncate sm:whitespace-normal">
              Total <strong className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">{students.length}</strong> siswa terdaftar. Menampilkan <strong className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">{filteredAndSortedStudents.length}</strong> siswa sesuai filter.
            </p>
          </div>
        </div>

        {/* Action Buttons Toolbar */}
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2 w-full lg:w-auto">
          {selectedStudentIds.length > 0 && hasPermission(currentUser, 'manage_students') && (
            <button
              type="button"
              onClick={handleBulkDeleteSelected}
              className="col-span-2 sm:col-span-1 w-full sm:w-auto h-10 px-3.5 bg-rose-600 hover:bg-rose-700 text-white font-medium text-sm rounded-lg shadow-sm transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
              title="Hapus massal siswa yang dicentang"
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>Hapus ({selectedStudentIds.length})</span>
            </button>
          )}

          {/* 1. Siswa Baru */}
          <button
            type="button"
            onClick={openAddStudentModal}
            className="w-full sm:w-auto h-10 px-4 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm rounded-lg shadow-sm transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Siswa Baru</span>
          </button>

          {/* 2. Impor Massal */}
          <button
            type="button"
            onClick={() => setIsBulkImportOpen(true)}
            className="w-full sm:w-auto h-10 px-3.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/60 font-medium text-sm rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-sm whitespace-nowrap"
            title="Impor Massal Data Siswa & Kartu RFID dari CSV/Excel"
          >
            <Database className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>Impor Massal</span>
          </button>

          {/* 3. Berkas & Ekspor Dropdown */}
          <div className="relative student-toolbar-dropdown w-full sm:w-auto min-w-0">
            <button
              type="button"
              onClick={() => setStudentActionDropdown(prev => prev === 'export' ? null : 'export')}
              className={`w-full sm:w-auto h-10 px-3.5 rounded-lg text-sm font-medium border transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                studentActionDropdown === 'export'
                  ? 'bg-slate-100 dark:bg-slate-700 text-slate-900 dark:text-white border-slate-400 dark:border-slate-500'
                  : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/60 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 shadow-sm'
              }`}
              title="Unduh template import atau ekspor data siswa"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Berkas & Ekspor</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>

            {studentActionDropdown === 'export' && (
              <div className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-56 max-w-[calc(100vw-2rem)] ui-card bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-1.5 z-30 space-y-1 animate-in fade-in-50 zoom-in-95">
                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Unduh Template Impor
                </div>
                <button
                  type="button"
                  onClick={() => {
                    downloadStudentExcelTemplate();
                    showToast?.('Template Excel (.xlsx) berhasil diunduh.');
                    setStudentActionDropdown(null);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Template Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadStudentCsvTemplate();
                    showToast?.('Template CSV Data Siswa berhasil diunduh.');
                    setStudentActionDropdown(null);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>Template CSV</span>
                </button>

                <div className="border-t border-slate-100 dark:border-slate-800 my-1" />

                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Ekspor Data Siswa
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (students.length === 0) {
                      showToast?.('Belum ada data siswa untuk diekspor');
                      return;
                    }
                    exportStudentsToExcel(students, schedule.schoolName || 'Sistem Presensi Sekolah');
                    showToast?.(`Berhasil mengekspor ${students.length} data siswa ke Excel.`);
                    setStudentActionDropdown(null);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Ekspor ke Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (students.length === 0) {
                      showToast?.('Belum ada data siswa untuk diekspor');
                      return;
                    }
                    exportStudentsToCSV(students);
                    showToast?.(`Berhasil mengekspor ${students.length} data siswa ke CSV.`);
                    setStudentActionDropdown(null);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Ekspor ke CSV</span>
                </button>
              </div>
            )}
          </div>

          {/* 4. Alat MIFARE Dropdown */}
          <div className="relative student-toolbar-dropdown w-full sm:w-auto min-w-0">
            <button
              type="button"
              onClick={() => setStudentActionDropdown(prev => prev === 'mifare' ? null : 'mifare')}
              className={`w-full sm:w-auto h-10 px-3.5 rounded-lg text-sm font-medium border transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                studentActionDropdown === 'mifare'
                  ? 'bg-slate-100 dark:bg-slate-700 text-slate-900 dark:text-white border-slate-400 dark:border-slate-500'
                  : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/60 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 shadow-sm'
              }`}
              title="Alat scan kartu dan panduan MIFARE"
            >
              <Scan className="w-4 h-4 text-amber-500 shrink-0" />
              <span>Alat MIFARE</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>

            {studentActionDropdown === 'mifare' && (
              <div className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-60 max-w-[calc(100vw-2rem)] ui-card bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-1.5 z-30 space-y-1 animate-in fade-in-50 zoom-in-95">
                <button
                  type="button"
                  onClick={() => {
                    setMifareModalTab('scanner');
                    setIsMifareScannerOpen(true);
                    setStudentActionDropdown(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  <Scan className="w-4 h-4 text-amber-500 shrink-0" />
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">Mode Pengenalan MIFARE</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">Live scanner kartu fisik 13.56 MHz</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMifareModalTab('guide');
                    setIsMifareScannerOpen(true);
                    setStudentActionDropdown(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  <HelpCircle className="w-4 h-4 text-slate-400 shrink-0" />
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">Panduan Kartu MIFARE</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">Petunjuk linking kartu ke data siswa</div>
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* 5. More Actions (•••) */}
          <div className="relative student-toolbar-dropdown col-span-2 sm:col-span-1 w-full sm:w-auto min-w-0">
            <button
              type="button"
              onClick={() => setStudentActionDropdown(prev => prev === 'more' ? null : 'more')}
              className={`w-full sm:w-10 h-10 rounded-lg border transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                studentActionDropdown === 'more'
                  ? 'bg-slate-100 dark:bg-slate-700 text-slate-900 dark:text-white border-slate-400 dark:border-slate-500'
                  : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/60 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 shadow-sm'
              }`}
              title="Opsi data tambahan"
            >
              <MoreVertical className="w-4 h-4 shrink-0" />
              <span className="sm:hidden text-xs font-medium">Opsi Lainnya</span>
            </button>

            {studentActionDropdown === 'more' && (
              <div className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-full sm:w-64 ui-card bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-1.5 z-30 space-y-1 animate-in fade-in-50 zoom-in-95">
                <button
                  type="button"
                  disabled={isRebuildingParentIndex}
                  onClick={() => {
                    setStudentActionDropdown(null);
                    void handleRebuildParentIndex();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-left text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  title="Bangun ulang indeks terenkripsi Portal Orang Tua untuk seluruh siswa"
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                  <div>
                    <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                      {isRebuildingParentIndex ? 'Menyinkronkan...' : 'Sinkronkan Indeks Portal Ortu'}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      Aktifkan cek NISN + Tanggal Lahir
                    </div>
                  </div>
                </button>
                <div className="border-t border-slate-200 dark:border-slate-700/70 my-1" />
                <button
                  type="button"
                  onClick={() => {
                    setStudentActionDropdown(null);
                    handleClearAllStudents();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-left text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                  title="Reset seluruh data siswa"
                >
                  <Trash2 className="w-4 h-4 text-rose-500 shrink-0" />
                  <div>
                    <div className="font-semibold text-rose-600 dark:text-rose-400">Reset Total Siswa</div>
                    <div className="text-[10px] text-rose-500/80">Hapus seluruh data siswa terdaftar</div>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Filter & Sort Bar */}
      <div className="ui-card overflow-hidden bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-4 sm:p-5 space-y-4 shadow-sm dark:shadow-none w-full max-w-full min-w-0">
        <div className="flex items-center justify-between min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 min-w-0">
            <Filter className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="truncate">Filter Data Siswa</span>
          </div>

          {(studentSearch || studentClassFilter !== 'ALL' || studentGenderFilter !== 'ALL' || studentRfidFilter !== 'ALL' || sortConfig.key !== 'name' || sortConfig.dir !== 'asc') && (
            <button
              onClick={handleResetStudentFilters}
              className="flex items-center gap-1 text-[11px] text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 font-semibold transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filter</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 w-full min-w-0">
          {/* Search */}
          <div className="md:col-span-2 relative min-w-0 w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
            <input
              type="text"
              placeholder="Cari nama, NISN, NIS, kelas, atau RFID UID..."
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              className="ui-input w-full min-w-0 max-w-full pl-10 pr-4 text-xs font-medium"
            />
          </div>

          {/* Filter Kelas */}
          <div className="min-w-0 w-full">
            <select
              value={studentClassFilter}
              onChange={(e) => setStudentClassFilter(e.target.value)}
              className="ui-input w-full min-w-0 max-w-full px-3 text-xs font-medium cursor-pointer"
            >
              <option value="ALL">Semua Kelas</option>
              {uniqueClasses.map(cls => (
                <option key={cls} value={cls}>{cls}</option>
              ))}
            </select>
          </div>

          {/* Filter Gender */}
          <div className="min-w-0 w-full">
            <select
              value={studentGenderFilter}
              onChange={(e) => setStudentGenderFilter(e.target.value)}
              className="ui-input w-full min-w-0 max-w-full px-3 text-xs font-medium cursor-pointer"
            >
              <option value="ALL">Semua Gender</option>
              <option value="L">Laki-Laki (L)</option>
              <option value="P">Perempuan (P)</option>
            </select>
          </div>

          {/* Filter Status RFID */}
          <div className="min-w-0 w-full">
            <select
              value={studentRfidFilter}
              onChange={(e) => setStudentRfidFilter(e.target.value)}
              className="ui-input w-full min-w-0 max-w-full px-3 text-xs font-medium cursor-pointer"
            >
              <option value="ALL">Semua Status RFID</option>
              <option value="HAS_CARD">Sudah Ada Kartu RFID</option>
              <option value="NO_CARD">Belum Ada Kartu RFID</option>
            </select>
          </div>
        </div>

        {/* Indikator Data Ditemukan */}
        <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 w-full min-w-0 text-xs text-slate-500 dark:text-slate-400">
          <span className="truncate">
            Ditemukan <strong className="text-slate-800 dark:text-slate-200 font-mono tabular-nums">{filteredAndSortedStudents.length}</strong> dari total <span className="font-mono tabular-nums">{students.length}</span> siswa
          </span>
          <span className="text-[11px] text-slate-400 dark:text-slate-500 hidden sm:inline">
            Klik judul kolom di tabel untuk mengurutkan data
          </span>
        </div>
      </div>

      {/* Students Table */}
      <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl overflow-hidden shadow-sm dark:shadow-none w-full max-w-full min-w-0">
        <div className="w-full overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[720px] text-left text-xs text-slate-600 dark:text-slate-300">
            <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={filteredAndSortedStudents.length > 0 && selectedStudentIds.length === filteredAndSortedStudents.length}
                    onChange={handleToggleSelectAllStudents}
                    className="ui-checkbox cursor-pointer"
                    title="Pilih semua siswa di tabel"
                  />
                </th>
                <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center text-[11px] font-semibold uppercase tracking-wider w-12">
                  No
                </th>
                <SortableTh
                  label="Nama Siswa"
                  sortKey="name"
                  activeKey={sortConfig.key}
                  direction={sortConfig.dir}
                  onSort={handleSort}
                />
                <SortableTh
                  label="NIS"
                  sortKey="nis"
                  activeKey={sortConfig.key}
                  direction={sortConfig.dir}
                  onSort={handleSort}
                />
                <SortableTh
                  label="NISN"
                  sortKey="nisn"
                  activeKey={sortConfig.key}
                  direction={sortConfig.dir}
                  onSort={handleSort}
                />
                <SortableTh
                  label="Kelas"
                  sortKey="class"
                  activeKey={sortConfig.key}
                  direction={sortConfig.dir}
                  onSort={handleSort}
                />
                <SortableTh
                  label="UID Kartu RFID"
                  sortKey="rfid"
                  activeKey={sortConfig.key}
                  direction={sortConfig.dir}
                  onSort={handleSort}
                />
                <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center text-[11px] font-semibold uppercase tracking-wider w-40">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {filteredAndSortedStudents.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400 dark:text-slate-500 text-sm">
                    Tidak ada data siswa yang cocok dengan filter atau pencarian Anda.
                  </td>
                </tr>
              ) : (
                paginatedStudents.map((std, idx) => {
                  const rowIdx = (studentCurrentPage - 1) * studentPageSize + idx + 1;
                  const isSelected = selectedStudentIds.includes(std.id);
                  const hasRfid = Boolean(std.rfidUid && std.rfidUid.trim() !== '');
                  const isHighlighted = highlightedId === std.id;

                  return (
                    <tr 
                      key={std.id} 
                      className={`transition-colors duration-700 ${
                        isSelected 
                          ? 'bg-rose-50/60 dark:bg-rose-950/20 border-l-2 border-rose-500' 
                          : isHighlighted
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 ring-1 ring-inset ring-emerald-400/50 dark:ring-emerald-500/40'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelectStudent(std.id)}
                          className="ui-checkbox cursor-pointer"
                        />
                      </td>

                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center font-mono text-slate-400 text-xs tabular-nums">
                        {rowIdx}
                      </td>
                      
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
                        <div className="flex items-center gap-3">
                          <UserAvatar
                            name={std.name}
                            avatarUrl={std.avatarUrl}
                            gender={std.gender}
                            role="SISWA"
                            size="sm"
                            shape="passport"
                          />
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-white text-sm">{std.name}</p>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              {std.gender === 'P' ? 'Perempuan (P)' : 'Laki-laki (L)'}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
                        <StatusBadge variant="mono" label={std.nis || '-'} size="sm" />
                      </td>

                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
                        <StatusBadge variant="mono" label={std.nisn || '-'} size="sm" />
                      </td>

                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
                        <StatusBadge variant="kelas" label={std.class} size="sm" />
                      </td>

                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
                        {hasRfid ? (
                          <div className="inline-flex items-center gap-1.5">
                            <CreditCard className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                            <StatusBadge variant="mono" label={std.rfidUid} size="sm" />
                          </div>
                        ) : (
                          <StatusBadge variant="terlambat" label="Belum Terpasang" size="sm" />
                        )}
                      </td>

                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handlePairCard(std)}
                            className="h-8 px-2.5 rounded-lg text-xs font-medium bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 hover:bg-blue-100 dark:hover:bg-blue-500/25 transition-colors cursor-pointer whitespace-nowrap"
                            title="Hubungkan Kartu RFID Baru untuk Siswa Ini"
                          >
                            Hubungkan Kartu
                          </button>
                          
                          <button
                            type="button"
                            onClick={() => openEditStudentModal(std)}
                            className="w-8 h-8 rounded-lg inline-flex items-center justify-center bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer shadow-xs"
                            title="Edit Data Siswa & NISN"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                          </button>

                          {hasPermission(currentUser, 'manage_students') && (
                            <button
                              type="button"
                              onClick={() => handleDeleteStudent(std.id, std.name)}
                              className="w-8 h-8 rounded-lg inline-flex items-center justify-center bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 transition-colors cursor-pointer"
                              title="Hapus Siswa"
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

        {/* Pagination */}
        <TablePagination
          currentPage={studentCurrentPage}
          totalItems={filteredAndSortedStudents.length}
          pageSize={studentPageSize}
          onPageChange={setStudentCurrentPage}
          onPageSizeChange={setStudentPageSize}
          itemName="siswa"
        />
      </div>

      {/* Student Form Modal (Tambah / Edit Siswa) */}
      <StudentFormModal
        isOpen={isStudentModalOpen}
        onClose={() => setIsStudentModalOpen(false)}
        editingStudent={editingStudent}
        students={students}
        teachers={teachers}
        classes={uniqueClasses}
        onSaveSuccess={(savedStudent) => {
          refreshData();
          if (savedStudent?.id) {
            triggerRowHighlight(savedStudent.id);
          }
        }}
        onRequestAddClass={onRequestAddClass}
        showToast={showToast}
      />

      {/* Bulk Import Modal */}
      <BulkImportModal
        isOpen={isBulkImportOpen}
        onClose={() => setIsBulkImportOpen(false)}
        onSuccess={refreshData}
      />

      {/* MIFARE Scanner & Registration Guide Modal */}
      <MifareScannerModal
        isOpen={isMifareScannerOpen}
        onClose={() => setIsMifareScannerOpen(false)}
        onStudentUpdated={refreshData}
        initialTab={mifareModalTab}
        onOpenBulkImport={() => setIsBulkImportOpen(true)}
      />

      {/* Fallback internal CardPairingModal if no onOpenCardPairing is provided */}
      {!onOpenCardPairing && pairingStudent && (
        <CardPairingModal
          student={pairingStudent}
          onClose={() => setPairingStudent(null)}
          onSuccess={() => {
            const pairedId = pairingStudent.id;
            refreshData();
            if (pairedId) {
              triggerRowHighlight(pairedId);
            }
          }}
        />
      )}
    </div>
  );
};
