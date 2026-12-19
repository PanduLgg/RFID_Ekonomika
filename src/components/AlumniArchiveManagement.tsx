import React, { useState, useMemo, useEffect } from 'react';
import { AlumniStudent, AcademicYearArchive } from '../types';
import { AttendanceStorage } from '../lib/storage';
import { exportAlumniToExcel, exportAlumniToCSV } from '../lib/exportUtils';
import { formatToDDMMYYYY } from '../lib/dateUtils';
import { TablePagination } from './TablePagination';
import { SortableTh, toggleSortState } from './ui/SortableTh';
import { useConfirm } from '../context/ConfirmContext';
import { 
  GraduationCap, 
  Archive, 
  Search, 
  Download, 
  FileSpreadsheet, 
  Trash2, 
  RefreshCw,
  Filter,
  ChevronDown
} from 'lucide-react';

interface AlumniArchiveManagementProps {
  showToast: (msg: string) => void;
  onOpenRolloverModal: () => void;
}

export const AlumniArchiveManagement: React.FC<AlumniArchiveManagementProps> = ({
  showToast,
  onOpenRolloverModal
}) => {
  const { confirm } = useConfirm();
  const [activeTab, setActiveTab] = useState<'alumni' | 'archives'>('alumni');
  const [alumniList, setAlumniList] = useState<AlumniStudent[]>(() => AttendanceStorage.getAlumniStudents());
  const [archiveList, setArchiveList] = useState<AcademicYearArchive[]>(() => AttendanceStorage.getAcademicYearArchives());
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);

  // Subscribe to updates
  useEffect(() => {
    const unsub = AttendanceStorage.subscribeToSync((evt) => {
      if (evt.type === 'ALUMNI_UPDATED' || evt.type === 'ACADEMIC_ARCHIVES_UPDATED' || evt.type === 'ACADEMIC_ROLLOVER_COMPLETED') {
        setAlumniList(AttendanceStorage.getAlumniStudents());
        setArchiveList(AttendanceStorage.getAcademicYearArchives());
      }
    });
    return () => unsub();
  }, []);

  const refreshData = () => {
    setAlumniList(AttendanceStorage.getAlumniStudents());
    setArchiveList(AttendanceStorage.getAcademicYearArchives());
    showToast('Data Alumni & Arsip berhasil dimuat ulang!');
  };

  // Alumni filtering & pagination state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedGraduationYear, setSelectedGraduationYear] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Table Sort State
  type AlumniSortKey = 'year' | 'nisn' | 'name' | 'lastClass' | 'gender' | 'graduatedAt';
  const [sortConfig, setSortConfig] = useState<{ key: AlumniSortKey; dir: 'asc' | 'desc' }>({ key: 'graduatedAt', dir: 'desc' });

  const handleSort = (key: string) => {
    setSortConfig(prev => toggleSortState(prev.key, prev.dir, key as AlumniSortKey, ['graduatedAt', 'year']));
    setCurrentPage(1);
  };

  // Available graduation years
  const availableGraduationYears = useMemo(() => {
    const years = new Set<string>();
    alumniList.forEach(a => {
      if (a.graduationYear) years.add(a.graduationYear);
    });
    return Array.from(years).sort().reverse();
  }, [alumniList]);

  // Filtered alumni
  const filteredAlumni = useMemo(() => {
    const list = alumniList.filter(a => {
      if (selectedGraduationYear !== 'ALL' && a.graduationYear !== selectedGraduationYear) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = (a.name || '').toLowerCase().includes(q);
        const matchNisn = (a.nisn || '').toLowerCase().includes(q);
        const matchClass = (a.lastClass || '').toLowerCase().includes(q);
        const matchUid = (a.rfidUid || '').toLowerCase().includes(q);
        if (!matchName && !matchNisn && !matchClass && !matchUid) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      let comparison = 0;
      switch (sortConfig.key) {
        case 'year':
          comparison = (a.graduationYear || '').localeCompare(b.graduationYear || '', undefined, { numeric: true });
          break;
        case 'nisn':
          comparison = (a.nisn || '').localeCompare(b.nisn || '', undefined, { numeric: true });
          break;
        case 'name':
          comparison = (a.name || '').localeCompare(b.name || '', 'id');
          break;
        case 'lastClass':
          comparison = (a.lastClass || '').localeCompare(b.lastClass || '', 'id', { numeric: true });
          break;
        case 'gender':
          comparison = (a.gender || '').localeCompare(b.gender || '');
          break;
        case 'graduatedAt':
          comparison = (a.graduatedAt || '').localeCompare(b.graduatedAt || '');
          break;
        default:
          comparison = 0;
      }
      return sortConfig.dir === 'desc' ? -comparison : comparison;
    });
  }, [alumniList, selectedGraduationYear, searchQuery, sortConfig]);

  const paginatedAlumni = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredAlumni.slice(start, start + pageSize);
  }, [filteredAlumni, currentPage, pageSize]);

  // Handlers
  const handleExportExcel = () => {
    if (filteredAlumni.length === 0) {
      showToast('Tidak ada data alumni untuk diekspor');
      return;
    }
    exportAlumniToExcel(filteredAlumni, `Data_Alumni_${selectedGraduationYear === 'ALL' ? 'Semua_Angkatan' : selectedGraduationYear.replace(/\//g, '-')}`);
    showToast('Data alumni berhasil diekspor ke Excel!');
  };

  const handleExportCSV = () => {
    if (filteredAlumni.length === 0) {
      showToast('Tidak ada data alumni untuk diekspor');
      return;
    }
    exportAlumniToCSV(filteredAlumni, `Data_Alumni_${selectedGraduationYear === 'ALL' ? 'Semua_Angkatan' : selectedGraduationYear.replace(/\//g, '-')}`);
    showToast('Data alumni berhasil diekspor ke CSV!');
  };

  const handleDeleteAlumni = async (id: string, name: string) => {
    const confirmed = await confirm({
      title: 'Hapus Data Alumni',
      message: `Apakah Anda yakin ingin menghapus catatan alumni "${name}" dari arsip?`,
      confirmLabel: 'Ya, Hapus',
      variant: 'danger'
    });
    if (confirmed) {
      const updated = AttendanceStorage.deleteAlumniStudent(id);
      setAlumniList(updated);
      showToast(`Data alumni ${name} berhasil dihapus.`);
    }
  };

  return (
    <div className="space-y-5 w-full max-w-full overflow-x-hidden">
      {/* Top Page Header (Unboxed on canvas) */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center justify-center shrink-0">
            <Archive className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Arsip Akademik & Siswa Alumni
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Pusat data siswa yang telah lulus sekolah dan riwayat rekapitulasi presensi tahunan yang dibekukan.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-stretch sm:self-auto shrink-0">
          <button
            type="button"
            onClick={refreshData}
            className="w-10 h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center transition-colors cursor-pointer"
            title="Muat Ulang Data"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          
          <button
            type="button"
            onClick={onOpenRolloverModal}
            className="h-10 px-4 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-2 transition-colors shadow-sm cursor-pointer"
          >
            <GraduationCap className="w-4 h-4" />
            <span>Kenaikan Kelas & TA Baru</span>
          </button>
        </div>
      </div>

      {/* Segmented Tab Switcher */}
      <div className="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('alumni')}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'alumni'
              ? 'bg-white dark:bg-[#151F32] text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <GraduationCap className="w-4 h-4" />
          <span>Data Siswa Lulus / Alumni ({alumniList.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('archives')}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'archives'
              ? 'bg-white dark:bg-[#151F32] text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Archive className="w-4 h-4" />
          <span>Riwayat Rekap Tahunan ({archiveList.length})</span>
        </button>
      </div>

      {/* TAB 1: DATA SISWA LULUS / ALUMNI */}
      {activeTab === 'alumni' && (
        <div className="space-y-4">
          {/* Controls Bar */}
          <div className="ui-card p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {/* Year Filter */}
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <Filter className="w-3.5 h-3.5 text-slate-400" />
                <span className="font-medium">Angkatan:</span>
                <select
                  value={selectedGraduationYear}
                  onChange={(e) => {
                    setSelectedGraduationYear(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="ui-input h-9 text-xs px-2.5 cursor-pointer"
                >
                  <option value="ALL">Semua Angkatan</option>
                  {availableGraduationYears.map(yr => (
                    <option key={yr} value={yr}>Lulus TA {yr}</option>
                  ))}
                </select>
              </div>

              {/* Search */}
              <div className="relative min-w-[240px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Cari nama, NISN, kelas..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="ui-input w-full pl-10 pr-3 h-9 text-xs"
                />
              </div>
            </div>

            {/* Unified Export Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsExportMenuOpen(prev => !prev)}
                className="h-9 px-3.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/60 flex items-center gap-2 transition-all cursor-pointer shadow-xs"
                title="Ekspor data siswa alumni"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Ekspor Alumni</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {isExportMenuOpen && (
                <>
                  <div 
                    className="fixed inset-0 z-20" 
                    onClick={() => setIsExportMenuOpen(false)} 
                  />
                  <div className="absolute right-0 mt-1.5 w-52 bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 rounded-xl shadow-2xl p-1.5 z-30 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsExportMenuOpen(false);
                        handleExportExcel();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">Download Excel (.xlsx)</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Daftar alumni terfilter</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsExportMenuOpen(false);
                        handleExportCSV();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">Download CSV</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Pemisah koma UTF-8</div>
                      </div>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Alumni Table */}
          <div className="ui-card overflow-hidden">
            <div className="w-full overflow-x-auto overscroll-x-contain">
              <table className="w-full min-w-[640px] text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800 text-[11px]">
                  <tr>
                    <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center w-12">No</th>
                    <SortableTh sortKey="year" currentSortKey={sortConfig.key} currentSortDir={sortConfig.dir} onSort={handleSort}>Tahun Kelulusan</SortableTh>
                    <SortableTh sortKey="nisn" currentSortKey={sortConfig.key} currentSortDir={sortConfig.dir} onSort={handleSort}>NISN</SortableTh>
                    <SortableTh sortKey="name" currentSortKey={sortConfig.key} currentSortDir={sortConfig.dir} onSort={handleSort}>Nama Lengkap</SortableTh>
                    <SortableTh sortKey="lastClass" currentSortKey={sortConfig.key} currentSortDir={sortConfig.dir} onSort={handleSort}>Kelas Terakhir</SortableTh>
                    <SortableTh sortKey="gender" currentSortKey={sortConfig.key} currentSortDir={sortConfig.dir} onSort={handleSort} align="center">L/P</SortableTh>
                    <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">RFID UID Terakhir</th>
                    <SortableTh sortKey="graduatedAt" currentSortKey={sortConfig.key} currentSortDir={sortConfig.dir} onSort={handleSort}>Tanggal Lulus</SortableTh>
                    <th className="py-2.5 px-3 sm:py-3.5 sm:px-4">Catatan</th>
                    <th className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center w-16">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-200 font-medium">
                  {filteredAlumni.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-12 text-center text-slate-400">
                        {alumniList.length === 0 ? (
                          <div className="space-y-1">
                            <p className="font-semibold text-slate-800 dark:text-white">Belum ada siswa alumni yang terarsip.</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Saat tahun ajaran berakhir, jalankan <strong>Kenaikan Kelas & TA Baru</strong> untuk meluluskan siswa kelas XII.
                            </p>
                          </div>
                        ) : (
                          'Tidak ada data alumni yang cocok dengan pencarian.'
                        )}
                      </td>
                    </tr>
                  ) : (
                    paginatedAlumni.map((alm, idx) => {
                      const absoluteIndex = (currentPage - 1) * pageSize + idx + 1;
                      return (
                        <tr key={alm.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center font-mono text-slate-400">{absoluteIndex}</td>
                          <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono font-bold text-amber-600 dark:text-amber-400">
                            <span className="inline-flex items-center whitespace-nowrap shrink-0">{alm.graduationYear}</span>
                          </td>
                          <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono text-slate-600 dark:text-slate-300">
                            <span className="inline-flex items-center whitespace-nowrap shrink-0">{alm.nisn || '-'}</span>
                          </td>
                          <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-semibold text-slate-900 dark:text-white">{alm.name}</td>
                          <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono text-slate-700 dark:text-slate-300">
                            <span className="inline-flex items-center whitespace-nowrap shrink-0 px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                              {alm.lastClass}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center">
                            <span className={`inline-flex items-center justify-center whitespace-nowrap shrink-0 px-2 py-0.5 rounded text-[10px] font-bold ${alm.gender === 'L' ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700' : 'bg-pink-500/10 text-pink-600 dark:text-pink-300 border border-pink-500/30'}`}>
                              {alm.gender || '-'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono text-slate-500 dark:text-slate-400 text-xs">
                            <span className="inline-flex items-center whitespace-nowrap shrink-0">{alm.rfidUid || '-'}</span>
                          </td>
                          <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 font-mono text-slate-600 dark:text-slate-300 text-xs">
                            <span className="inline-flex items-center whitespace-nowrap shrink-0">{formatToDDMMYYYY(alm.graduatedAt)}</span>
                          </td>
                          <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-slate-500 dark:text-slate-400 text-[11px] max-w-[200px] truncate">{alm.notes || '-'}</td>
                          <td className="py-2.5 px-3 sm:py-3.5 sm:px-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleDeleteAlumni(alm.id, alm.name)}
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-rose-500 hover:text-white hover:bg-rose-600 transition-colors cursor-pointer mx-auto"
                              title="Hapus Dari Arsip"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {filteredAlumni.length > pageSize && (
              <TablePagination
                currentPage={currentPage}
                pageSize={pageSize}
                totalItems={filteredAlumni.length}
                onPageChange={setCurrentPage}
                onPageSizeChange={setPageSize}
              />
            )}
          </div>
        </div>
      )}

      {/* TAB 2: RIWAYAT ARSIP REKAP TAHUNAN */}
      {activeTab === 'archives' && (
        <div className="space-y-4">
          {archiveList.length === 0 ? (
            <div className="p-12 text-center ui-card space-y-2">
              <Archive className="w-10 h-10 text-slate-400 mx-auto" />
              <h4 className="text-sm font-bold text-slate-800 dark:text-white">Belum Ada Arsip Rekapitulasi Tahunan</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Riwayat tahunan akan otomatis dibekukan dan dicatat di sini setiap kali Anda menjalankan proses Kenaikan Kelas & Pergantian Tahun Ajaran Baru.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {archiveList.map((arc) => (
                <div
                  key={arc.id}
                  className="ui-card p-5 hover:border-slate-300 dark:hover:border-slate-600 transition-all space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-white">Tahun Ajaran {arc.academicYear}</span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          TA Lampau
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Diarsipkan pada: {formatToDDMMYYYY(arc.archivedAt)} oleh <strong className="text-slate-700 dark:text-slate-200">{arc.archivedBy}</strong>
                      </p>
                    </div>

                    <div className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-right">
                      <div className="text-[10px] text-slate-400 uppercase font-bold">Menuju TA</div>
                      <div className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200">{arc.nextAcademicYear}</div>
                    </div>
                  </div>

                  {/* Summary Metric Grid */}
                  <div className="grid grid-cols-4 gap-2 text-center p-3 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800">
                    <div>
                      <div className="text-sm font-bold font-mono text-slate-800 dark:text-slate-200">{arc.totalPromoted}</div>
                      <div className="text-[9px] text-slate-400 uppercase font-medium mt-0.5">Naik Kelas</div>
                    </div>
                    <div>
                      <div className="text-sm font-bold font-mono text-amber-600 dark:text-amber-400">{arc.totalGraduated}</div>
                      <div className="text-[9px] text-slate-400 uppercase font-medium mt-0.5">Siswa Lulus</div>
                    </div>
                    <div>
                      <div className="text-sm font-bold font-mono text-emerald-600 dark:text-emerald-400">{arc.studentRecordsSummary?.totalPresent || 0}</div>
                      <div className="text-[9px] text-slate-400 uppercase font-medium mt-0.5">Total Hadir</div>
                    </div>
                    <div>
                      <div className="text-sm font-bold font-mono text-slate-600 dark:text-slate-300">{arc.totalArchivedRecords}</div>
                      <div className="text-[9px] text-slate-400 uppercase font-medium mt-0.5">Log Presensi</div>
                    </div>
                  </div>

                  {arc.notes && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/40 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 italic">
                      "{arc.notes}"
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
