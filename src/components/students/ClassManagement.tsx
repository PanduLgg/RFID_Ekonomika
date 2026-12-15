import React, { useState, useEffect, useMemo } from 'react';
import { 
  GraduationCap, 
  Plus, 
  Trash2, 
  Layers, 
  Filter, 
  Search, 
  BookOpen, 
  Users, 
  Eye, 
  Edit3, 
  AlertCircle
} from 'lucide-react';
import { Student, SchoolSchedule, Role } from '../../types';
import { AttendanceStorage } from '../../lib/storage';
import { hasPermission } from '../../lib/permissions';
import { TablePagination } from '../TablePagination';
import { BaseModal } from '../ui/BaseModal';
import { StatusBadge } from '../ui/StatusBadge';
import { SortableTh, toggleSortState } from '../ui/SortableTh';

export interface ClassManagementProps {
  currentUser?: { username: string; role: Role; name: string; permissions?: string[]; allowedFeatures?: string[] } | null;
  schedule?: SchoolSchedule;
  onNavigateToStudents?: (className: string) => void;
  onOpenAcademicRollover?: () => void;
  showToast?: (message: string) => void;
}

export const ClassManagement: React.FC<ClassManagementProps> = ({
  currentUser,
  schedule: scheduleProp,
  onNavigateToStudents,
  onOpenAcademicRollover,
  showToast
}) => {
  const [schedule] = useState<SchoolSchedule>(() => scheduleProp || AttendanceStorage.getSchedule());
  const [classes, setClasses] = useState<string[]>(() => AttendanceStorage.getClasses());
  const [students, setStudents] = useState<Student[]>(() => AttendanceStorage.getStudents());

  const refreshData = () => {
    setClasses(AttendanceStorage.getClasses());
    setStudents(AttendanceStorage.getStudents());
  };

  useEffect(() => {
    const unsubscribe = AttendanceStorage.subscribeToSync((evt) => {
      if (
        evt.type === 'CLASSES_UPDATED' || 
        evt.type === 'STUDENTS_UPDATED' || 
        evt.type === 'BACKUP_RESTORED' ||
        evt.type === 'DATABASE_CLEARED'
      ) {
        refreshData();
      }
    });

    return () => {
      unsubscribe();
    };
  }, []);

  // Filter & Search & Selection
  const [selectedClassNames, setSelectedClassNames] = useState<string[]>([]);
  const [classSearchQuery, setClassSearchQuery] = useState<string>('');
  const [classGradeFilter, setClassGradeFilter] = useState<'ALL' | 'X' | 'XI' | 'XII' | 'OTHER'>('ALL');
  type ClassSortKey = 'name' | 'grade' | 'students' | 'status';
  const [sortConfig, setSortConfig] = useState<{ key: ClassSortKey; dir: 'asc' | 'desc' }>({ key: 'name', dir: 'asc' });

  const handleSort = (key: string) => {
    setSortConfig(prev => toggleSortState(prev.key, prev.dir, key as ClassSortKey));
    setClassCurrentPage(1);
  };

  // Pagination
  const [classCurrentPage, setClassCurrentPage] = useState<number>(1);
  const [classPageSize, setClassPageSize] = useState<number>(10);

  // Modals
  const [isAddClassModalOpen, setIsAddClassModalOpen] = useState<boolean>(false);
  const [addClassMode, setAddClassMode] = useState<'single' | 'batch'>('single');
  const [singleClassName, setSingleClassName] = useState<string>('');
  const [batchClassInput, setBatchClassInput] = useState<string>('');

  const [isBulkDeleteClassModalOpen, setIsBulkDeleteClassModalOpen] = useState<boolean>(false);
  const [deleteClassWithStudents, setDeleteClassWithStudents] = useState<boolean>(false);

  const [editingClassModal, setEditingClassModal] = useState<{ oldName: string; newName: string } | null>(null);

  // Auto-reset page when filter changes
  useEffect(() => {
    setClassCurrentPage(1);
  }, [classSearchQuery, classGradeFilter, sortConfig]);

  // Student counts per class
  const classStudentCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const std of students) {
      if (!std.class) continue;
      const cleanClass = std.class.trim();
      counts[cleanClass] = (counts[cleanClass] || 0) + 1;
    }
    return counts;
  }, [students]);

  const getGradeOrder = (cls: string): number => {
    if (cls.startsWith('X ') || cls.startsWith('X-') || cls.startsWith('10')) return 10;
    if (cls.startsWith('XI ') || cls.startsWith('XI-') || cls.startsWith('11')) return 11;
    if (cls.startsWith('XII ') || cls.startsWith('XII-') || cls.startsWith('12')) return 12;
    return 99;
  };

  // Filter & Sort Logic
  const filteredAndSortedClasses = useMemo(() => {
    const query = classSearchQuery.trim().toLowerCase();

    const filtered = classes.filter(cls => {
      const matchesSearch = !query || cls.toLowerCase().includes(query);

      let matchesGrade = true;
      if (classGradeFilter === 'X') {
        matchesGrade = cls.startsWith('X ') || cls.startsWith('X-') || cls.startsWith('10 ') || cls.startsWith('10-');
      } else if (classGradeFilter === 'XI') {
        matchesGrade = cls.startsWith('XI ') || cls.startsWith('XI-') || cls.startsWith('11 ') || cls.startsWith('11-');
      } else if (classGradeFilter === 'XII') {
        matchesGrade = cls.startsWith('XII ') || cls.startsWith('XII-') || cls.startsWith('12 ') || cls.startsWith('12-');
      } else if (classGradeFilter === 'OTHER') {
        matchesGrade = !cls.startsWith('X ') && !cls.startsWith('XI ') && !cls.startsWith('XII ') && !cls.startsWith('10') && !cls.startsWith('11') && !cls.startsWith('12');
      }

      return matchesSearch && matchesGrade;
    });

    return [...filtered].sort((a, b) => {
      let comparison = 0;
      switch (sortConfig.key) {
        case 'name':
          comparison = a.localeCompare(b, undefined, { numeric: true });
          break;
        case 'grade': {
          const orderA = getGradeOrder(a);
          const orderB = getGradeOrder(b);
          if (orderA !== orderB) {
            comparison = orderA - orderB;
          } else {
            comparison = a.localeCompare(b, undefined, { numeric: true });
          }
          break;
        }
        case 'students': {
          const countA = classStudentCounts[a] || 0;
          const countB = classStudentCounts[b] || 0;
          if (countA !== countB) {
            comparison = countA - countB;
          } else {
            comparison = a.localeCompare(b, undefined, { numeric: true });
          }
          break;
        }
        case 'status': {
          const countA = (classStudentCounts[a] || 0) > 0 ? 1 : 0;
          const countB = (classStudentCounts[b] || 0) > 0 ? 1 : 0;
          if (countA !== countB) {
            comparison = countA - countB;
          } else {
            comparison = a.localeCompare(b, undefined, { numeric: true });
          }
          break;
        }
        default:
          comparison = 0;
      }
      return sortConfig.dir === 'asc' ? comparison : -comparison;
    });
  }, [classes, classSearchQuery, classGradeFilter, sortConfig, classStudentCounts]);

  const paginatedClasses = useMemo(() => {
    const start = (classCurrentPage - 1) * classPageSize;
    return filteredAndSortedClasses.slice(start, start + classPageSize);
  }, [filteredAndSortedClasses, classCurrentPage, classPageSize]);

  // Selection Handlers
  const handleSelectAllClasses = (checked: boolean) => {
    if (checked) {
      setSelectedClassNames(filteredAndSortedClasses);
    } else {
      setSelectedClassNames([]);
    }
  };

  const handleToggleSelectClass = (className: string) => {
    if (selectedClassNames.includes(className)) {
      setSelectedClassNames(selectedClassNames.filter(c => c !== className));
    } else {
      setSelectedClassNames([...selectedClassNames, className]);
    }
  };

  // Add Class Handlers
  const handleAddSingleClass = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = singleClassName.trim();
    if (!clean) {
      alert('Nama kelas tidak boleh kosong!');
      return;
    }

    const res = AttendanceStorage.addClass(clean);
    if (!res.success) {
      alert(res.message);
      return;
    }

    setSingleClassName('');
    setIsAddClassModalOpen(false);
    refreshData();
    showToast?.(res.message);
  };

  const handleAddBatchClasses = (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchClassInput.trim()) {
      alert('Masukkan setidaknya satu nama kelas!');
      return;
    }

    const names = batchClassInput
      .split(/[\n,]+/)
      .map(s => s.trim())
      .filter(Boolean);

    const res = AttendanceStorage.addClasses(names);
    if (!res.success) {
      alert(res.message);
      return;
    }

    setBatchClassInput('');
    setIsAddClassModalOpen(false);
    refreshData();
    showToast?.(res.message);
  };

  // Delete Class Handlers
  const handleSingleDeleteClass = (className: string) => {
    const clean = className.trim();
    const studentCount = classStudentCounts[clean] || 0;
    let confirmMsg = `Apakah Anda yakin ingin menghapus kelas "${clean}"?`;
    if (studentCount > 0) {
      confirmMsg += `\n\nPeringatan: Terdapat ${studentCount} siswa yang saat ini terdaftar di kelas ini.`;
    }

    if (window.confirm(confirmMsg)) {
      const res = AttendanceStorage.deleteClass(clean);
      setClasses(res.classes);
      setSelectedClassNames(prev => prev.filter(c => c.trim().toLowerCase() !== clean.toLowerCase()));
      refreshData();
      showToast?.(res.message);
    }
  };

  const handleConfirmBulkDeleteClasses = () => {
    if (selectedClassNames.length === 0) return;

    const res = AttendanceStorage.bulkDeleteClasses(selectedClassNames, {
      deleteStudents: deleteClassWithStudents
    });

    setClasses(res.classes);
    setSelectedClassNames([]);
    setIsBulkDeleteClassModalOpen(false);
    setDeleteClassWithStudents(false);
    refreshData();
    showToast?.(res.message);
  };

  // Rename Class Handler
  const handleSaveRenameClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClassModal || !editingClassModal.newName.trim()) return;

    const res = AttendanceStorage.updateClass(editingClassModal.oldName, editingClassModal.newName);
    if (!res.success) {
      alert(res.message);
      return;
    }

    setEditingClassModal(null);
    refreshData();
    showToast?.(res.message);
  };

  return (
    <div className="space-y-5 animate-view-fade">
      {/* Page Header & Quick Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200/60 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Kelola Master Data Kelas
              </h2>
              <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 text-xs font-mono font-semibold">
                {classes.length} KELAS
              </span>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Tambah kelas baru (satuan / massal), ubah nama kelas, dan kelola rombongan belajar sekolah.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedClassNames.length > 0 && (
            <button
              type="button"
              onClick={() => setIsBulkDeleteClassModalOpen(true)}
              className="h-10 px-3.5 bg-rose-600 hover:bg-rose-700 text-white font-medium text-sm rounded-lg shadow-sm transition-colors cursor-pointer flex items-center gap-2"
            >
              <Trash2 className="w-4 h-4" />
              <span>Hapus ({selectedClassNames.length}) Kelas Terpilih</span>
            </button>
          )}


          <button
            type="button"
            onClick={() => {
              setAddClassMode('batch');
              setIsAddClassModalOpen(true);
            }}
            className="h-10 px-3.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/60 font-medium text-sm rounded-lg transition-colors cursor-pointer flex items-center gap-2 shadow-sm"
            title="Tambah Banyak Kelas Sekaligus"
          >
            <Layers className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span>Tambah Massal</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setAddClassMode('single');
              setIsAddClassModalOpen(true);
            }}
            className="h-10 px-4 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm rounded-lg shadow-sm transition-colors cursor-pointer flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah 1 Kelas</span>
          </button>
        </div>
      </div>

      {/* Class Summary Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-5 shadow-sm dark:shadow-none flex items-start justify-between">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total Kelas Terdaftar</span>
            <p className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">{classes.length}</p>
            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">Aktif dalam database</span>
          </div>
          <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
        </div>

        <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-5 shadow-sm dark:shadow-none flex items-start justify-between">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Kelas Terpilih (Bulk)</span>
            <p className="text-2xl sm:text-3xl font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-1">{selectedClassNames.length}</p>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Siap untuk aksi massal</span>
          </div>
          <div className="w-9 h-9 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
        </div>

        <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-5 shadow-sm dark:shadow-none flex items-start justify-between">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total Siswa Terdaftar</span>
            <p className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">{students.length}</p>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Di seluruh kelas</span>
          </div>
          <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-5 shadow-sm dark:shadow-none flex items-start justify-between">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Rata-rata Siswa/Kelas</span>
            <p className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
              {classes.length > 0 ? (students.length / classes.length).toFixed(1) : 0}
            </p>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Siswa per rombel</span>
          </div>
          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Search & Filter & Bulk Bar */}
      <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-4 sm:p-5 space-y-3.5 shadow-sm dark:shadow-none">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <Filter className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Filter Daftar Kelas</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {/* Search */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
            <input
              type="text"
              value={classSearchQuery}
              onChange={(e) => setClassSearchQuery(e.target.value)}
              placeholder="Cari nama kelas..."
              className="ui-input w-full pl-10 pr-3 text-xs font-medium"
            />
          </div>

          {/* Filter Tingkat */}
          <div>
            <select
              value={classGradeFilter}
              onChange={(e) => setClassGradeFilter(e.target.value as any)}
              className="ui-input w-full text-xs font-medium cursor-pointer"
            >
              <option value="ALL">Semua Tingkat Kelas</option>
              <option value="X">Kelas X (Sepuluh)</option>
              <option value="XI">Kelas XI (Sebelas)</option>
              <option value="XII">Kelas XII (Dua Belas)</option>
              <option value="OTHER">Lainnya / Format Khusus</option>
            </select>
          </div>

          {/* Select All / Deselect Action */}
          <div className="flex items-center justify-between px-3.5 h-10 bg-slate-50 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 rounded-lg">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={filteredAndSortedClasses.length > 0 && selectedClassNames.length === filteredAndSortedClasses.length}
                onChange={(e) => handleSelectAllClasses(e.target.checked)}
                className="ui-checkbox cursor-pointer"
              />
              <span>Pilih Semua ({filteredAndSortedClasses.length})</span>
            </label>
            {selectedClassNames.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedClassNames([])}
                className="text-[11px] text-rose-600 dark:text-rose-400 hover:underline font-semibold cursor-pointer"
              >
                Batal ({selectedClassNames.length})
              </button>
            )}
          </div>
        </div>

        {/* Indikator Data Ditemukan */}
        <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Ditemukan <strong className="text-slate-800 dark:text-slate-200 font-mono tabular-nums">{filteredAndSortedClasses.length}</strong> dari total <span className="font-mono tabular-nums">{classes.length}</span> kelas
          </span>
          <span className="text-[11px] text-slate-400 dark:text-slate-500 hidden sm:inline">
            Klik judul kolom di tabel untuk mengurutkan data
          </span>
        </div>
      </div>

      {/* Class List Table */}
      <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl overflow-hidden shadow-sm dark:shadow-none">
        {filteredAndSortedClasses.length === 0 ? (
          <div className="p-12 text-center text-slate-400 space-y-3">
            <GraduationCap className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-sm font-semibold">Tidak ada kelas yang sesuai dengan filter pencarian.</p>
            <button
              type="button"
              onClick={() => {
                setAddClassMode('single');
                setIsAddClassModalOpen(true);
              }}
              className="h-10 px-4 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm rounded-lg shadow-sm cursor-pointer transition-colors"
            >
              + Tambah Kelas Sekarang
            </button>
          </div>
        ) : (
          <div className="w-full overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[640px] text-left text-xs text-slate-600 dark:text-slate-300">
              <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 w-12 text-center">
                    <input
                      type="checkbox"
                      checked={selectedClassNames.length === filteredAndSortedClasses.length && filteredAndSortedClasses.length > 0}
                      onChange={(e) => handleSelectAllClasses(e.target.checked)}
                      className="ui-checkbox cursor-pointer"
                    />
                  </th>
                  <SortableTh
                    label="Nama Kelas"
                    sortKey="name"
                    activeKey={sortConfig.key}
                    direction={sortConfig.dir}
                    onSort={handleSort}
                  />
                  <SortableTh
                    label="Tingkat"
                    sortKey="grade"
                    activeKey={sortConfig.key}
                    direction={sortConfig.dir}
                    onSort={handleSort}
                  />
                  <SortableTh
                    label="Jumlah Siswa Terdaftar"
                    sortKey="students"
                    activeKey={sortConfig.key}
                    direction={sortConfig.dir}
                    onSort={handleSort}
                  />
                  <SortableTh
                    label="Status Data"
                    sortKey="status"
                    activeKey={sortConfig.key}
                    direction={sortConfig.dir}
                    onSort={handleSort}
                    align="center"
                  />
                  <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-right text-[11px] font-semibold uppercase tracking-wider w-36">
                    Aksi Pengelolaan
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {paginatedClasses.map((cls) => {
                  const count = classStudentCounts[cls] || 0;
                  const isSelected = selectedClassNames.includes(cls);

                  let gradeBadge = 'UMUM';
                  if (cls.startsWith('X ') || cls.startsWith('X-') || cls.startsWith('10')) {
                    gradeBadge = 'KELAS X';
                  } else if (cls.startsWith('XI ') || cls.startsWith('XI-') || cls.startsWith('11')) {
                    gradeBadge = 'KELAS XI';
                  } else if (cls.startsWith('XII ') || cls.startsWith('XII-') || cls.startsWith('12')) {
                    gradeBadge = 'KELAS XII';
                  }

                  return (
                    <tr
                      key={cls}
                      className={`transition-colors ${isSelected ? 'bg-slate-100/70 dark:bg-slate-800/60' : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'}`}
                    >
                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelectClass(cls)}
                          className="ui-checkbox cursor-pointer"
                        />
                      </td>

                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/10 border border-blue-200/60 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                            <BookOpen className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-white text-sm">{cls}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">Rombongan Belajar</p>
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
                        <StatusBadge variant="kelas" label={gradeBadge} size="sm" />
                      </td>

                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4">
                        <span className={`font-mono font-semibold text-sm inline-flex items-center whitespace-nowrap shrink-0 tabular-nums ${count > 0 ? 'text-slate-900 dark:text-white' : 'text-slate-400'}`}>
                          {count} Siswa
                        </span>
                      </td>

                      <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center">
                        {count > 0 ? (
                          <StatusBadge variant="hadir" label={`${count} Siswa Terdaftar`} size="sm" dot />
                        ) : (
                          <StatusBadge variant="netral" label="Kelas Kosong" size="sm" />
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {onNavigateToStudents && (
                            <button
                              type="button"
                              onClick={() => onNavigateToStudents(cls)}
                              className="w-8 h-8 rounded-lg inline-flex items-center justify-center bg-blue-50 dark:bg-blue-500/10 hover:bg-blue-100 dark:hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 transition-colors cursor-pointer"
                              title={`Lihat Siswa Kelas ${cls}`}
                              aria-label={`Lihat Siswa Kelas ${cls}`}
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setEditingClassModal({ oldName: cls, newName: cls })}
                            className="w-8 h-8 rounded-lg inline-flex items-center justify-center bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer shadow-xs"
                            title="Ubah Nama Kelas"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                          </button>

                          {hasPermission(currentUser, 'manage_classes') && (
                            <button
                              type="button"
                              onClick={() => handleSingleDeleteClass(cls)}
                              className="w-8 h-8 rounded-lg inline-flex items-center justify-center bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 transition-colors cursor-pointer"
                              title="Hapus Kelas Ini"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <TablePagination
              currentPage={classCurrentPage}
              totalItems={filteredAndSortedClasses.length}
              pageSize={classPageSize}
              onPageChange={setClassCurrentPage}
              onPageSizeChange={setClassPageSize}
              itemName="kelas"
            />
          </div>
        )}
      </div>

      {/* Modal: Tambah Kelas (Satuan / Massal) */}
      <BaseModal
        isOpen={isAddClassModalOpen}
        onClose={() => setIsAddClassModalOpen(false)}
        title="Tambah Data Kelas Baru"
        subtitle="Pilih metode input satuan atau sekaligus banyak (massal)"
        icon={<GraduationCap className="w-5 h-5 text-blue-600 dark:text-blue-400" />}
        size="md"
      >
        <div className="space-y-4">
          {/* Mode Switcher */}
          <div className="grid grid-cols-2 gap-2 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setAddClassMode('single')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                addClassMode === 'single'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              + Tambah 1 Kelas
            </button>
            <button
              type="button"
              onClick={() => setAddClassMode('batch')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                addClassMode === 'batch'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              + Tambah Banyak (Massal)
            </button>
          </div>

          {addClassMode === 'single' ? (
            <form onSubmit={handleAddSingleClass} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Nama Kelas *
                </label>
                <input
                  type="text"
                  value={singleClassName}
                  onChange={(e) => setSingleClassName(e.target.value)}
                  className="ui-input w-full bg-slate-50 dark:bg-[#0B1120] border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 text-xs font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                  placeholder="Contoh: X RPL 1, XI MIPA 2, XII OTKP 3"
                  autoFocus
                  required
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Format disarankan: [Tingkat] [Jurusan] [Nomor], contoh: <span className="text-blue-600 dark:text-blue-400 font-mono font-semibold">X RPL 1</span>
                </p>
              </div>

              {/* Quick suggestions */}
              <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Contoh format cepat:</span>
                <div className="flex flex-wrap gap-1.5">
                  {['X RPL 1', 'XI TKJ 1', 'XII OTKP 1', 'X MIPA 1', 'XI IPS 2'].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setSingleClassName(chip)}
                      className="px-2.5 py-1 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-md text-[11px] font-mono cursor-pointer transition-colors"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddClassModalOpen(false)}
                  className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="h-10 px-5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium shadow-sm transition-colors cursor-pointer"
                >
                  Simpan Kelas
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleAddBatchClasses} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Daftar Nama Kelas (Pisahkan dengan Baris Baru atau Koma) *
                </label>
                <textarea
                  rows={6}
                  value={batchClassInput}
                  onChange={(e) => setBatchClassInput(e.target.value)}
                  className="ui-input w-full bg-slate-50 dark:bg-[#0B1120] border-slate-300 dark:border-slate-700 rounded-lg p-3 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 leading-relaxed"
                  placeholder={`X RPL 1\nX RPL 2\nXI TKJ 1\nXI TKJ 2\nXII AKL 1\nXII AKL 2`}
                  autoFocus
                  required
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Anda dapat menyalin daftar nama kelas langsung dari Excel, Google Sheets, atau notepad.
                </p>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddClassModalOpen(false)}
                  className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="h-10 px-5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium shadow-sm transition-colors cursor-pointer"
                >
                  Tambah Semua Kelas
                </button>
              </div>
            </form>
          )}
        </div>
      </BaseModal>

      {/* Modal: Bulk Delete Kelas */}
      <BaseModal
        isOpen={isBulkDeleteClassModalOpen}
        onClose={() => {
          setIsBulkDeleteClassModalOpen(false);
          setDeleteClassWithStudents(false);
        }}
        title="Konfirmasi Hapus Massal Kelas"
        subtitle={`Tindakan ini akan menghapus ${selectedClassNames.length} kelas terpilih`}
        icon={<Trash2 className="w-5 h-5 text-rose-600 dark:text-rose-400" />}
        size="md"
        footer={
          <div className="flex justify-end gap-2.5 w-full">
            <button
              type="button"
              onClick={() => {
                setIsBulkDeleteClassModalOpen(false);
                setDeleteClassWithStudents(false);
              }}
              className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer transition-colors"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirmBulkDeleteClasses}
              className="h-10 px-5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-medium shadow-sm transition-colors cursor-pointer"
            >
              Ya, Hapus ({selectedClassNames.length}) Kelas
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          {/* List of classes to be deleted */}
          <div className="p-3.5 bg-slate-50 dark:bg-[#0B1120] rounded-xl border border-slate-200 dark:border-slate-700/80 max-h-40 overflow-y-auto space-y-2">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
              Daftar Kelas yang akan dihapus:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {selectedClassNames.map((cls) => {
                const studentCount = classStudentCounts[cls] || 0;
                return (
                  <span
                    key={cls}
                    className="px-2.5 py-1 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-lg text-xs font-mono font-semibold flex items-center gap-1.5"
                  >
                    <span>{cls}</span>
                    {studentCount > 0 && (
                      <span className="px-1.5 py-0.5 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20 rounded text-[10px]">
                        {studentCount} siswa
                      </span>
                    )}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Student dependency warning */}
          {(() => {
            const totalAffectedStudents = selectedClassNames.reduce((acc, cls) => acc + (classStudentCounts[cls] || 0), 0);
            return (
              <div className="space-y-3">
                {totalAffectedStudents > 0 ? (
                  <div className="p-3.5 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 rounded-xl text-xs space-y-2 text-amber-800 dark:text-amber-300">
                    <p className="font-semibold flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>Terdapat total {totalAffectedStudents} siswa di dalam kelas-kelas ini!</span>
                    </p>
                    <label className="flex items-start gap-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={deleteClassWithStudents}
                        onChange={(e) => setDeleteClassWithStudents(e.target.checked)}
                        className="ui-checkbox mt-0.5"
                      />
                      <span>
                        <strong>Hapus juga seluruh data siswa</strong> di kelas tersebut dari database. (Jika tidak dicentang, data siswa tetap ada namun tanpa kelas).
                      </span>
                    </label>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Seluruh kelas yang dipilih kosong (0 siswa), aman untuk dihapus.
                  </p>
                )}
              </div>
            );
          })()}
        </div>
      </BaseModal>

      {/* Modal: Ubah / Rename Nama Kelas */}
      {editingClassModal && (
        <BaseModal
          isOpen={Boolean(editingClassModal)}
          onClose={() => setEditingClassModal(null)}
          title="Ubah Nama Kelas"
          subtitle={`Ubah nama kelas "${editingClassModal.oldName}"`}
          icon={<Edit3 className="w-5 h-5 text-blue-600 dark:text-blue-400" />}
          size="sm"
        >
          <form onSubmit={handleSaveRenameClass} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Nama Kelas Baru *
              </label>
              <input
                type="text"
                value={editingClassModal.newName}
                onChange={(e) => setEditingClassModal({ ...editingClassModal, newName: e.target.value })}
                className="ui-input w-full bg-slate-50 dark:bg-[#0B1120] border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                autoFocus
                required
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                Seluruh siswa dan data absensi yang saat ini berada di kelas <span className="text-blue-600 dark:text-blue-400 font-bold">{editingClassModal.oldName}</span> akan otomatis ter-update ke nama kelas baru ini.
              </p>
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setEditingClassModal(null)}
                className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer transition-colors"
              >
                Batal
              </button>
              <button
                type="submit"
                className="h-10 px-5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium shadow-sm transition-colors cursor-pointer"
              >
                Simpan Perubahan
              </button>
            </div>
          </form>
        </BaseModal>
      )}
    </div>
  );
};
