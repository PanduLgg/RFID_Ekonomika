import React, { useState, useEffect, useRef } from 'react';
import { Student } from '../../types';
import { AttendanceStorage } from '../../lib/storage';
import { checkStudentDuplicate, normalizeCode } from '../../lib/duplicateValidator';
import { normalizeBirthDate } from '../../services/parentStatusService';
import {
  parseExcelBuffer,
  parseDelimitedText,
  detectStudentColumnMapping,
  isHeaderRow,
  normalizeGender,
  cleanPhoneNumber,
  generateRandomNisn,
  generateRandomRfid,
  normalizeClassName,
  downloadStudentExcelTemplate,
  downloadStudentCsvTemplate
} from '../../lib/importParser';
import { BaseModal } from '../ui/BaseModal';
import { useActionLock } from '../../hooks/useActionLock';
import { 
  Upload, 
  Download, 
  FileSpreadsheet, 
  Check, 
  FileText, 
  GraduationCap,
  AlertCircle,
  AlertTriangle,
  Layers,
  Plus,
  Trash2,
  Table,
  CheckCircle2
} from 'lucide-react';

export interface BulkImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export interface StudentImportRow {
  id: string;
  name: string;
  nis?: string;
  nisn: string;
  birthDate?: string;
  class: string;
  rfidUid: string;
  gender: 'L' | 'P';
  phone?: string;
  isNewClass?: boolean;
}

export const BulkImportModal: React.FC<BulkImportModalProps> = ({
  isOpen,
  onClose,
  onSuccess
}) => {
  const [activeTab, setActiveTab] = useState<'file' | 'paste' | 'table'>('file');

  const [rows, setRows] = useState<StudentImportRow[]>([]);
  const [pastedText, setPastedText] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [autoGenerateRfid, setAutoGenerateRfid] = useState<boolean>(true);
  const [autoGenerateNisn, setAutoGenerateNisn] = useState<boolean>(true);
  const [masterClasses, setMasterClasses] = useState<string[]>([]);
  const [selectedBatchClass, setSelectedBatchClass] = useState<string>('');
  const [existingStudents, setExistingStudents] = useState<Student[]>([]);
  const [filterClass, setFilterClass] = useState<string>('ALL');
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [importSummary, setImportSummary] = useState<{
    totalRows: number;
    successCount: number;
    skippedRows: { rowNumber: number; name: string; reason: string }[];
  } | null>(null);
  const { isLocked: isImporting, runLocked: runImportLocked } = useActionLock();

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      const cls = AttendanceStorage.getClasses();
      const currentStds = AttendanceStorage.getStudents();
      setMasterClasses(cls);
      setExistingStudents(currentStds);
      if (cls.length > 0) {
        setSelectedBatchClass(cls[0]);
      }
      setImportSummary(null);
    }
  }, [isOpen]);

  const processRawMatrix = (matrix: (string | number)[][], sourceDesc = '') => {
    if (!matrix || matrix.length === 0) {
      setRows([]);
      return;
    }

    const available = masterClasses.length > 0 ? masterClasses : AttendanceStorage.getClasses();
    const fallbackClass = available[0] || 'Kelas Umum';

    const isFirstRowHeader = isHeaderRow(matrix[0], ['nama', 'kelas', 'nisn', 'nis', 'rfid', 'lahir', 'no']);

    let mapping = {
      no: -1,
      name: -1,
      nis: -1,
      nisn: -1,
      birthDate: -1,
      class: -1,
      rfid: -1,
      gender: -1,
      phone: -1
    };

    let startRowIndex = 0;

    if (isFirstRowHeader) {
      mapping = detectStudentColumnMapping(matrix[0]);
      startRowIndex = 1;
    }

    const parsed: StudentImportRow[] = [];

    for (let r = startRowIndex; r < matrix.length; r++) {
      const row = matrix[r];
      if (!row || row.length === 0) continue;

      const hasAnyValue = row.some(c => c !== undefined && c !== null && String(c).trim() !== '');
      if (!hasAnyValue) continue;

      let name = '';
      let nis = '';
      let nisn = '';
      let rawBirthDate: string | number = '';
      let rawClass = '';
      let rfidUid = '';
      let genderStr = '';
      let phone = '';

      if (isFirstRowHeader && mapping.name !== -1) {
        name = mapping.name !== -1 ? String(row[mapping.name] || '').trim() : '';
        nis = mapping.nis !== -1 ? String(row[mapping.nis] || '').trim() : '';
        nisn = mapping.nisn !== -1 ? String(row[mapping.nisn] || '').trim() : '';
        rawBirthDate = mapping.birthDate !== -1 && row[mapping.birthDate] !== undefined ? row[mapping.birthDate] : '';
        rawClass = mapping.class !== -1 ? String(row[mapping.class] || '').trim() : '';
        rfidUid = mapping.rfid !== -1 ? String(row[mapping.rfid] || '').trim() : '';
        genderStr = mapping.gender !== -1 ? String(row[mapping.gender] || '').trim() : '';
        phone = mapping.phone !== -1 ? String(row[mapping.phone] || '').trim() : '';
      } else {
        let offset = 0;
        if (/^\d{1,4}$/.test(String(row[0] || '').trim()) && row.length > 2) {
          offset = 1;
        }

        if (row.length >= offset + 8) {
          nis = String(row[offset] || '').trim();
          name = String(row[offset + 1] || '').trim();
          nisn = String(row[offset + 2] || '').trim();
          rawBirthDate = row[offset + 3] ?? '';
          rawClass = String(row[offset + 4] || '').trim();
          rfidUid = String(row[offset + 5] || '').trim();
          genderStr = String(row[offset + 6] || '').trim();
          phone = String(row[offset + 7] || '').trim();
        } else if (row.length >= offset + 7) {
          nis = String(row[offset] || '').trim();
          name = String(row[offset + 1] || '').trim();
          nisn = String(row[offset + 2] || '').trim();
          rawClass = String(row[offset + 3] || '').trim();
          rfidUid = String(row[offset + 4] || '').trim();
          genderStr = String(row[offset + 5] || '').trim();
          phone = String(row[offset + 6] || '').trim();
        } else if (row.length >= offset + 5) {
          name = String(row[offset] || '').trim();
          nisn = String(row[offset + 1] || '').trim();
          rawClass = String(row[offset + 2] || '').trim();
          rfidUid = String(row[offset + 3] || '').trim();
          genderStr = String(row[offset + 4] || '').trim();
          phone = String(row[offset + 5] || '').trim();
        }

        if (nisn && (nisn.includes('MIPA') || nisn.includes('IPS') || nisn.includes('X') || nisn.includes('XI') || nisn.includes('XII') || nisn.includes('TKJ') || nisn.includes('RPL'))) {
          rawClass = nisn;
          nisn = '';
        }
      }

      if (!name) continue;

      const resolvedGender = normalizeGender(genderStr);
      const finalNisn = nisn || (autoGenerateNisn ? generateRandomNisn() : '');
      const finalBirthDate = normalizeBirthDate(rawBirthDate);
      const finalRfid = rfidUid || (autoGenerateRfid ? generateRandomRfid() : '');
      const { name: resolvedClass, isMatched } = normalizeClassName(rawClass || fallbackClass, available);

      parsed.push({
        id: `row-${Date.now()}-${r}-${Math.random().toString(36).substring(2, 6)}`,
        name,
        nis: nis || undefined,
        nisn: finalNisn,
        birthDate: finalBirthDate,
        class: resolvedClass,
        rfidUid: finalRfid,
        gender: resolvedGender,
        phone: cleanPhoneNumber(phone),
        isNewClass: !isMatched
      });
    }

    setRows(parsed);
    if (sourceDesc) setFileName(sourceDesc);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const name = file.name;
    const isExcel = /\.(xlsx|xls)$/i.test(name);

    if (isExcel) {
      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          const buffer = evt.target?.result as ArrayBuffer;
          const matrix = parseExcelBuffer(buffer);
          processRawMatrix(matrix, `${file.name} (${matrix.length} baris)`);
        } catch (err) {
          console.error('Error parsing Excel file:', err);
          setStatusMessage({
            type: 'error',
            text: 'Gagal membaca file Excel. Pastikan format file .xlsx valid atau gunakan template resmi.'
          });
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      const reader = new FileReader();
      reader.onload = (evt) => {
        const content = evt.target?.result as string;
        if (content) {
          setPastedText(content);
          const matrix = parseDelimitedText(content);
          processRawMatrix(matrix, file.name);
        }
      };
      reader.readAsText(file, 'UTF-8');
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleAddEmptyRow = () => {
    const fallbackClass = masterClasses[0] || 'Kelas Umum';
    const newRow: StudentImportRow = {
      id: `row-manual-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: '',
      nisn: autoGenerateNisn ? generateRandomNisn() : '',
      birthDate: '',
      class: fallbackClass,
      rfidUid: autoGenerateRfid ? generateRandomRfid() : '',
      gender: 'L',
      phone: ''
    };
    setRows(prev => [...prev, newRow]);
  };

  const handleAddMultipleEmptyRows = (count: number) => {
    const fallbackClass = masterClasses[0] || 'Kelas Umum';
    const newItems: StudentImportRow[] = [];
    for (let i = 0; i < count; i++) {
      newItems.push({
        id: `row-manual-${Date.now()}-${i}-${Math.random().toString(36).substring(2, 6)}`,
        name: '',
        nisn: autoGenerateNisn ? generateRandomNisn() : '',
        birthDate: '',
        class: fallbackClass,
        rfidUid: autoGenerateRfid ? generateRandomRfid() : '',
        gender: 'L',
        phone: ''
      });
    }
    setRows(prev => [...prev, ...newItems]);
  };

  const handleUpdateRow = (id: string, field: keyof StudentImportRow, value: any) => {
    setRows(prev => prev.map(r => {
      if (r.id === id) {
        const updated = { ...r, [field]: value };
        if (field === 'class') {
          updated.isNewClass = !masterClasses.includes(value);
        }
        return updated;
      }
      return r;
    }));
  };

  const handleDeleteRow = (id: string) => {
    setRows(prev => prev.filter(r => r.id !== id));
  };

  const handleClearAllRows = () => {
    if (rows.length === 0) return;
    setRows([]);
    setPastedText('');
    setFileName('');
    setStatusMessage({ type: 'info', text: 'Semua daftar siswa di pratinjau berhasil dikosongkan.' });
  };

  const handleApplyClassToAll = (targetClass: string) => {
    if (!targetClass) return;
    const isNew = !masterClasses.includes(targetClass);
    setRows(prev => prev.map(r => ({ ...r, class: targetClass, isNewClass: isNew })));
  };

  const handleFillMissingNisn = () => {
    setRows(prev => prev.map(r => ({
      ...r,
      nisn: r.nisn.trim() ? r.nisn : generateRandomNisn()
    })));
  };

  const handleFillMissingRfid = () => {
    setRows(prev => prev.map(r => ({
      ...r,
      rfidUid: r.rfidUid.trim() ? r.rfidUid : generateRandomRfid()
    })));
  };

  const checkDuplicateNisn = (currentId: string, nisn: string): boolean => {
    if (!nisn.trim()) return false;
    const countInBatch = rows.filter(r => r.id !== currentId && r.nisn.trim() === nisn.trim()).length;
    const existsInDb = existingStudents.some(s => s.nisn.trim() === nisn.trim());
    return countInBatch > 0 || existsInDb;
  };

  const checkDuplicateRfid = (currentId: string, rfidUid: string): boolean => {
    if (!rfidUid.trim()) return false;
    const countInBatch = rows.filter(r => r.id !== currentId && r.rfidUid.trim().toUpperCase() === rfidUid.trim().toUpperCase()).length;
    const existsInDb = existingStudents.some(s => s.rfidUid.trim().toUpperCase() === rfidUid.trim().toUpperCase());
    return countInBatch > 0 || existsInDb;
  };

  const filteredRows = filterClass === 'ALL' 
    ? rows 
    : rows.filter(r => r.class === filterClass);

  const handleConfirmImport = async () => {
    await runImportLocked(async () => {
      const validRows = rows.filter(r => r.name.trim() !== '');

      if (validRows.length === 0) {
        setStatusMessage({
          type: 'error',
          text: 'Tidak ada data siswa yang memiliki nama lengkap untuk diimpor. Silakan isi minimal satu nama siswa.'
        });
        return;
      }

      const currentStudents = AttendanceStorage.getStudents();
      const currentTeachers = AttendanceStorage.getTeachers();
      const accumulatorStudents = [...currentStudents];
      const newlyAddedStudents: Student[] = [];
      const newClassesToRegister: string[] = [];
      const skippedRows: { rowNumber: number; name: string; reason: string }[] = [];
      const importedRowIds = new Set<string>();
      let successCount = 0;

      validRows.forEach((r, idx) => {
        const finalClass = r.class.trim() || masterClasses[0] || 'Kelas Umum';
        const cleanNis = r.nis?.trim() ? normalizeCode(r.nis) : undefined;
        const cleanNisn = normalizeCode(r.nisn.trim() || generateRandomNisn());
        const cleanRfid = normalizeCode(r.rfidUid.trim() || generateRandomRfid());

        const cleanBirthDate = normalizeBirthDate(r.birthDate);
        const candidateStudent: Student = {
          id: `std-bulk-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
          name: r.name.trim(),
          nis: cleanNis,
          nisn: cleanNisn,
          birthDate: cleanBirthDate || undefined,
          class: finalClass,
          rfidUid: cleanRfid,
          gender: r.gender,
          phone: r.phone ? r.phone.trim() : undefined
        };

        const dupCheck = checkStudentDuplicate(candidateStudent, accumulatorStudents, currentTeachers);
        if (dupCheck.blocked) {
          skippedRows.push({
            rowNumber: idx + 1,
            name: candidateStudent.name,
            reason: dupCheck.blockingMessage || 'Kode unik (NIS/NISN/RFID) sudah terdaftar'
          });
        } else {
          if (!masterClasses.includes(finalClass) && !newClassesToRegister.includes(finalClass)) {
            newClassesToRegister.push(finalClass);
          }
          accumulatorStudents.push(candidateStudent);
          newlyAddedStudents.push(candidateStudent);
          importedRowIds.add(r.id);
          successCount++;
        }
      });

      if (newClassesToRegister.length > 0) {
        AttendanceStorage.addClasses(newClassesToRegister);
      }

      if (successCount > 0) {
        await AttendanceStorage.upsertStudentsBatch(newlyAddedStudents);
      }

      if (skippedRows.length > 0) {
        // Hapus baris yang sudah berhasil tersimpan agar tidak ter-impor ulang jika tombol ditekan lagi
        if (importedRowIds.size > 0) {
          setRows(prev => prev.filter(r => !importedRowIds.has(r.id)));
          setExistingStudents(AttendanceStorage.getStudents());
          onSuccess();
        }
        setImportSummary({
          totalRows: validRows.length,
          successCount,
          skippedRows
        });
      } else {
        onSuccess();
        onClose();
      }
    });
  };

  const validRowsCount = rows.filter(r => r.name.trim() !== '').length;

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={() => { if (!isImporting) onClose(); }}
      size="4xl"
      title="Import Massal & Template Siswa"
      subtitle="Pilih format Excel (.xlsx) atau CSV dengan pemisahan kolom rapi untuk data nama, NISN, kelas, dan RFID."
      icon={<FileSpreadsheet className="w-5 h-5 text-blue-500" />}
      footer={
        <div className="flex items-center justify-between w-full">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {rows.length > 0 ? (
              <span>Siap memproses <strong className="text-blue-600 dark:text-blue-400 font-mono">{validRowsCount}</strong> siswa valid</span>
            ) : (
              <span>Belum ada data yang dipilih</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isImporting}
              className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 text-xs font-semibold transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirmImport}
              disabled={validRowsCount === 0 || isImporting}
              className="h-10 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer flex items-center gap-2"
            >
              {isImporting ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Mengimpor Data...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Simpan & Impor Data ({validRowsCount})</span>
                </>
              )}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* TEMPLATE DOWNLOAD BAR */}
        <div className="p-3.5 bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400">
              <Download className="w-4 h-4" />
              <span>Unduh Template Siap Pakai:</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Pilih template Excel (.xlsx) agar format kolom otomatis rapi tanpa perlu konversi teks.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadStudentExcelTemplate(masterClasses)}
              className="h-8 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Template Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={() => downloadStudentCsvTemplate(masterClasses)}
              className="h-8 px-3 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-amber-500" />
              <span>Template CSV</span>
            </button>
          </div>
        </div>

        {/* MASTER CLASSES REFERENCE */}
        <div className="p-2.5 bg-slate-50/60 dark:bg-[#0B1120]/60 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <GraduationCap className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Master Kelas ({masterClasses.length} Terdaftar):</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {masterClasses.slice(0, 6).map(c => (
              <span key={c} className="px-2 py-0.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded text-[11px] font-medium">
                {c}
              </span>
            ))}
            {masterClasses.length > 6 && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                +{masterClasses.length - 6} lainnya
              </span>
            )}
          </div>
        </div>

        {/* TABS */}
        <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('file')}
            className={`px-4 py-2 text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 border-b-2 ${
              activeTab === 'file'
                ? 'border-blue-500 text-blue-600 dark:text-blue-400 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Upload className="w-4 h-4" />
            <span>1. Upload File Excel / CSV</span>
            {fileName && <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('paste')}
            className={`px-4 py-2 text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 border-b-2 ${
              activeTab === 'paste'
                ? 'border-blue-500 text-blue-600 dark:text-blue-400 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileText className="w-4 h-4 text-amber-500" />
            <span>2. Salin & Tempel dari Spreadsheet</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('table');
              if (rows.length === 0) handleAddMultipleEmptyRows(3);
            }}
            className={`px-4 py-2 text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 border-b-2 ${
              activeTab === 'table'
                ? 'border-blue-500 text-blue-600 dark:text-blue-400 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Table className="w-4 h-4 text-emerald-500" />
            <span>3. Input Langsung di Tabel ({rows.length})</span>
          </button>
        </div>

        {statusMessage && (
          <div className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
            statusMessage.type === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
          }`}>
            {statusMessage.type === 'error' ? <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" /> : <Check className="w-4 h-4 shrink-0 text-emerald-500" />}
            <span>{statusMessage.text}</span>
          </div>
        )}

        {/* TAB 1: FILE */}
        {activeTab === 'file' && (
          <div className="space-y-4">
            <label className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 rounded-xl p-8 flex flex-col items-center justify-center gap-3 bg-slate-50 dark:bg-[#0B1120] hover:bg-slate-100 dark:hover:bg-slate-800/40 transition-all cursor-pointer group">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx, .xls, .csv, .tsv, .txt"
                onChange={handleFileUpload}
                className="hidden"
              />
              <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800/40 flex items-center justify-center group-hover:scale-105 transition-transform">
                <Upload className="w-6 h-6" />
              </div>
              <div className="text-center">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Klik untuk Memilih File atau Tarik (Drop) File ke Sini
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Mendukung format file <strong className="text-emerald-600 dark:text-emerald-400">Excel (.xlsx, .xls)</strong> dan <strong className="text-slate-700 dark:text-slate-300">CSV (.csv, .tsv, .txt)</strong>
                </p>
              </div>
            </label>

            {fileName && (
              <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-[#0B1120] border border-blue-200 dark:border-blue-800/40 rounded-xl">
                <div className="flex items-center gap-2.5">
                  <FileSpreadsheet className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                  <div>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">{fileName}</span>
                    <p className="text-[11px] text-blue-600 dark:text-blue-400 font-mono">
                      {rows.length} baris data berhasil diekstrak
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFileName('');
                    setRows([]);
                  }}
                  className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Hapus file"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: PASTE */}
        {activeTab === 'paste' && (
          <div className="space-y-3">
            <textarea
              rows={5}
              value={pastedText}
              onChange={(e) => {
                setPastedText(e.target.value);
                const matrix = parseDelimitedText(e.target.value);
                processRawMatrix(matrix, 'Data Salin & Tempel');
              }}
              placeholder={`Contoh data yang di-copy dari Excel:\nAhmad Fauzi\t0068492011\t${masterClasses[0] || 'Kelas Umum'}\t0008451293\tL\t081234567890`}
              className="w-full bg-slate-50 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 rounded-lg p-3 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 leading-relaxed placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
          </div>
        )}

        {/* TAB 3: TABLE ADD ROWS */}
        {activeTab === 'table' && (
          <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAddEmptyRow}
                className="h-8 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah 1 Baris</span>
              </button>
              <button
                type="button"
                onClick={() => handleAddMultipleEmptyRows(5)}
                className="h-8 px-3 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah 5 Baris</span>
              </button>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Isi data langsung per sel kolom
            </span>
          </div>
        )}

        {/* BULK TOOLBAR */}
        {rows.length > 0 && (
          <div className="space-y-2 bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 p-3.5 rounded-xl">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5 text-blue-500" />
                  Set Kelas Semua Siswa:
                </span>
                <select
                  value={selectedBatchClass}
                  onChange={(e) => {
                    setSelectedBatchClass(e.target.value);
                    handleApplyClassToAll(e.target.value);
                  }}
                  className="h-8 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 text-xs text-slate-900 dark:text-white font-semibold cursor-pointer"
                >
                  {masterClasses.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleFillMissingNisn}
                  className="h-8 px-2.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 transition-colors cursor-pointer"
                >
                  Isi NISN Kosong
                </button>
                <button
                  type="button"
                  onClick={handleFillMissingRfid}
                  className="h-8 px-2.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-amber-700 dark:text-amber-400 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 transition-colors cursor-pointer"
                >
                  Isi RFID Kosong
                </button>
                <button
                  type="button"
                  onClick={handleClearAllRows}
                  className="h-8 px-2.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg text-xs font-medium transition-colors cursor-pointer border border-rose-200 dark:border-rose-900/40"
                >
                  Kosongkan Tabel
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoGenerateNisn}
                  onChange={(e) => setAutoGenerateNisn(e.target.checked)}
                  className="ui-checkbox"
                />
                <span>Auto-generate NISN saat menambah baris baru</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoGenerateRfid}
                  onChange={(e) => setAutoGenerateRfid(e.target.checked)}
                  className="ui-checkbox"
                />
                <span>Auto-generate RFID saat menambah baris baru</span>
              </label>
            </div>
          </div>
        )}

        {/* SUMMARY OF SKIPPED ROWS IF ANY */}
        {importSummary && importSummary.skippedRows.length > 0 && (
          <div className="p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 rounded-xl space-y-2">
            <h5 className="text-xs font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>{importSummary.successCount} data berhasil diimpor, {importSummary.skippedRows.length} baris dilewati karena duplikat:</span>
            </h5>
            <ul className="text-xs space-y-1 max-h-32 overflow-y-auto custom-scrollbar text-amber-800 dark:text-amber-300">
              {importSummary.skippedRows.map((sr, sidx) => (
                <li key={sidx} className="flex items-center justify-between border-b border-amber-200/40 dark:border-amber-800/30 pb-1">
                  <span>Baris {sr.rowNumber}: <strong>{sr.name}</strong></span>
                  <span className="text-[11px] text-amber-600 dark:text-amber-400">{sr.reason}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* TABLE PREVIEW */}
        {rows.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span>Pratinjau Data Siswa ({rows.length} Baris Terbaca)</span>
              </h4>

              {masterClasses.length > 0 && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Filter Kelas:</span>
                  <select
                    value={filterClass}
                    onChange={(e) => setFilterClass(e.target.value)}
                    className="h-8 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="ALL">Semua Kelas ({rows.length})</option>
                    {masterClasses.map(c => (
                      <option key={c} value={c}>
                        {c} ({rows.filter(r => r.class === c).length})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="overflow-hidden border border-slate-200 dark:border-slate-800 rounded-xl">
              <div className="max-h-[340px] overflow-y-auto custom-scrollbar">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] font-bold tracking-wider sticky top-0 z-10 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-2.5 w-10 text-center">No</th>
                      <th className="p-2.5 min-w-[180px]">Nama Lengkap Siswa *</th>
                      <th className="p-2.5 min-w-[130px]">NISN</th>
                      <th className="p-2.5 min-w-[140px]">Tanggal Lahir</th>
                      <th className="p-2.5 min-w-[150px]">Kelas</th>
                      <th className="p-2.5 min-w-[130px]">RFID UID</th>
                      <th className="p-2.5 w-16 text-center">L/P</th>
                      <th className="p-2.5 min-w-[120px]">WhatsApp</th>
                      <th className="p-2.5 w-12 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-[#151F32]">
                    {filteredRows.map((row, idx) => {
                      const isDupNisn = checkDuplicateNisn(row.id, row.nisn);
                      const isDupRfid = checkDuplicateRfid(row.id, row.rfidUid);
                      const isClassRegistered = masterClasses.includes(row.class);

                      return (
                        <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="p-2 text-center text-slate-400 font-mono text-[11px]">{idx + 1}</td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={row.name}
                              onChange={(e) => handleUpdateRow(row.id, 'name', e.target.value)}
                              placeholder="Nama lengkap"
                              className="w-full bg-slate-50 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs text-slate-900 dark:text-white font-bold focus:outline-none"
                            />
                          </td>
                          <td className="p-2">
                            <div className="relative">
                              <input
                                type="text"
                                value={row.nisn}
                                onChange={(e) => handleUpdateRow(row.id, 'nisn', e.target.value)}
                                className={`w-full bg-slate-50 dark:bg-slate-800/90 border rounded-lg px-2.5 py-1 text-xs font-mono font-bold focus:outline-none ${
                                  isDupNisn 
                                    ? 'border-rose-500 text-rose-600 dark:text-rose-400' 
                                    : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                                }`}
                              />
                              {isDupNisn && (
                                <span className="absolute right-2 top-1.5 text-rose-500" title="NISN duplikat">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-2">
                            <input
                              type="date"
                              value={row.birthDate || ''}
                              onChange={(e) => handleUpdateRow(row.id, 'birthDate', e.target.value)}
                              className="w-full bg-slate-50 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none"
                            />
                          </td>
                          <td className="p-2">
                            {masterClasses.length > 0 ? (
                              <select
                                value={row.class}
                                onChange={(e) => handleUpdateRow(row.id, 'class', e.target.value)}
                                className={`w-full text-xs font-bold rounded-lg px-2.5 py-1 border transition-colors cursor-pointer ${
                                  isClassRegistered
                                    ? 'bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                                    : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700/80'
                                }`}
                              >
                                {!isClassRegistered && row.class && (
                                  <option value={row.class}>+ {row.class} (Kelas Baru)</option>
                                )}
                                {masterClasses.map((cls) => (
                                  <option key={cls} value={cls}>{cls}</option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type="text"
                                value={row.class}
                                onChange={(e) => handleUpdateRow(row.id, 'class', e.target.value)}
                                className="w-full bg-slate-50 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs"
                              />
                            )}
                          </td>
                          <td className="p-2">
                            <div className="relative">
                              <input
                                type="text"
                                value={row.rfidUid}
                                onChange={(e) => handleUpdateRow(row.id, 'rfidUid', e.target.value)}
                                className={`w-full bg-slate-50 dark:bg-slate-800/90 border rounded-lg px-2.5 py-1 text-xs font-mono font-bold focus:outline-none ${
                                  isDupRfid 
                                    ? 'border-rose-500 text-rose-600 dark:text-rose-400' 
                                    : 'border-slate-300 dark:border-slate-700 text-blue-600 dark:text-blue-400'
                                }`}
                              />
                              {isDupRfid && (
                                <span className="absolute right-2 top-1.5 text-rose-500" title="RFID UID duplikat">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleUpdateRow(row.id, 'gender', row.gender === 'L' ? 'P' : 'L')}
                              className={`w-8 h-7 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                                row.gender === 'P'
                                  ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                                  : 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                              }`}
                            >
                              {row.gender}
                            </button>
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={row.phone || ''}
                              onChange={(e) => handleUpdateRow(row.id, 'phone', e.target.value)}
                              placeholder="08..."
                              className="w-full bg-slate-50 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs font-mono"
                            />
                          </td>
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleDeleteRow(row.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              title="Hapus baris"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </BaseModal>
  );
};
