import React, { useState, useRef } from 'react';
import { Teacher } from '../../types';
import { AttendanceStorage } from '../../lib/storage';
import { checkTeacherDuplicate, normalizeCode } from '../../lib/duplicateValidator';
import {
  parseExcelBuffer,
  parseDelimitedText,
  detectTeacherColumnMapping,
  isHeaderRow,
  normalizeGender,
  cleanPhoneNumber,
  generateRandomNip,
  generateRandomRfid,
  downloadTeacherCsvTemplate,
  downloadTeacherExcelTemplate
} from '../../lib/importParser';
import { BaseModal } from '../ui/BaseModal';
import { useActionLock } from '../../hooks/useActionLock';
import { 
  Upload, 
  Download, 
  FileSpreadsheet, 
  Check, 
  FileText, 
  AlertCircle, 
  AlertTriangle,
  Trash2, 
  CheckCircle2,
  Briefcase
} from 'lucide-react';

export interface TeacherBulkImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const TeacherBulkImportModal: React.FC<TeacherBulkImportModalProps> = ({
  isOpen,
  onClose,
  onSuccess
}) => {
  const [activeTab, setActiveTab] = useState<'file' | 'paste'>('file');
  const [pastedText, setPastedText] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [parsedTeachers, setParsedTeachers] = useState<Partial<Teacher>[]>([]);
  const [isParsed, setIsParsed] = useState<boolean>(false);
  const [autoGenerateRfid, setAutoGenerateRfid] = useState<boolean>(true);
  const [autoGenerateNip, setAutoGenerateNip] = useState<boolean>(true);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [importSummary, setImportSummary] = useState<{
    totalRows: number;
    successCount: number;
    skippedRows: { rowNumber: number; name: string; reason: string }[];
  } | null>(null);
  const { isLocked: isImporting, runLocked: runImportLocked } = useActionLock();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const processRawMatrix = (matrix: (string | number)[][], sourceDesc = '') => {
    if (!matrix || matrix.length === 0) {
      setParsedTeachers([]);
      setIsParsed(false);
      return;
    }

    const isFirstRowHeader = isHeaderRow(matrix[0], ['nama', 'nip', 'jabatan', 'rfid', 'no', 'mapel']);

    let mapping = {
      no: -1,
      name: -1,
      nip: -1,
      position: -1,
      rfid: -1,
      gender: -1,
      phone: -1
    };

    let startRowIndex = 0;
    if (isFirstRowHeader) {
      mapping = detectTeacherColumnMapping(matrix[0]);
      startRowIndex = 1;
    }

    const previewList: Partial<Teacher>[] = [];

    for (let r = startRowIndex; r < matrix.length; r++) {
      const row = matrix[r];
      if (!row || row.length === 0) continue;

      const hasAnyValue = row.some(c => c !== undefined && c !== null && String(c).trim() !== '');
      if (!hasAnyValue) continue;

      let name = '';
      let nip = '';
      let position = '';
      let rfidUid = '';
      let genderStr = '';
      let phone = '';

      if (isFirstRowHeader && mapping.name !== -1) {
        name = mapping.name !== -1 ? String(row[mapping.name] || '').trim() : '';
        nip = mapping.nip !== -1 ? String(row[mapping.nip] || '').trim() : '';
        position = mapping.position !== -1 ? String(row[mapping.position] || '').trim() : '';
        rfidUid = mapping.rfid !== -1 ? String(row[mapping.rfid] || '').trim() : '';
        genderStr = mapping.gender !== -1 ? String(row[mapping.gender] || '').trim() : '';
        phone = mapping.phone !== -1 ? String(row[mapping.phone] || '').trim() : '';
      } else {
        let offset = 0;
        if (/^\d{1,4}$/.test(String(row[0] || '').trim()) && row.length > 2) {
          offset = 1;
        }

        name = String(row[offset] || '').trim();
        nip = String(row[offset + 1] || '').trim();
        position = String(row[offset + 2] || '').trim();
        rfidUid = String(row[offset + 3] || '').trim();
        genderStr = String(row[offset + 4] || '').trim();
        phone = String(row[offset + 5] || '').trim();
      }

      if (!name) continue;

      const resolvedGender = normalizeGender(genderStr);
      const finalNip = nip || (autoGenerateNip ? generateRandomNip() : '');
      const finalRfid = rfidUid || (autoGenerateRfid ? generateRandomRfid() : '');

      previewList.push({
        id: `tch-bulk-${Date.now()}-${r}-${Math.random().toString(36).substring(2, 6)}`,
        name,
        nip: finalNip,
        position: position || 'Guru Mata Pelajaran',
        rfidUid: finalRfid,
        gender: resolvedGender,
        phone: cleanPhoneNumber(phone)
      });
    }

    setParsedTeachers(previewList);
    setIsParsed(previewList.length > 0);
    if (sourceDesc) setFileName(sourceDesc);
    setStatusMessage(null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isExcel = /\.(xlsx|xls)$/i.test(file.name);

    if (isExcel) {
      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          const buffer = evt.target?.result as ArrayBuffer;
          const matrix = parseExcelBuffer(buffer);
          processRawMatrix(matrix, `${file.name} (${matrix.length} baris)`);
        } catch (err) {
          console.error('Error parsing Excel:', err);
          setStatusMessage({
            type: 'error',
            text: 'Gagal memproses file Excel. Pastikan file tidak rusak dan coba lagi.'
          });
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      const reader = new FileReader();
      reader.onload = (evt) => {
        const text = evt.target?.result as string;
        if (text) {
          setPastedText(text);
          const matrix = parseDelimitedText(text);
          processRawMatrix(matrix, file.name);
        }
      };
      reader.readAsText(file, 'UTF-8');
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleConfirmImport = async () => {
    await runImportLocked(async () => {
      const validTeachers = parsedTeachers.filter(t => t.name && t.name.trim() !== '');

      if (validTeachers.length === 0) {
        setStatusMessage({
          type: 'error',
          text: 'Tidak ada data guru yang valid untuk diimpor.'
        });
        return;
      }

      const currentTeachers = AttendanceStorage.getTeachers();
      const currentStudents = AttendanceStorage.getStudents();
      const accumulatorTeachers = [...currentTeachers];
      const newlyAddedTeachers: Teacher[] = [];
      const skippedRows: { rowNumber: number; name: string; reason: string }[] = [];
      const importedItems = new Set<Partial<Teacher>>();
      let successCount = 0;

      validTeachers.forEach((t, idx) => {
        const cleanNip = normalizeCode(t.nip || generateRandomNip());
        const cleanRfid = normalizeCode(t.rfidUid || generateRandomRfid());

        const candidateTeacher: Teacher = {
          id: t.id || `tch-${Date.now()}-${idx}`,
          name: t.name!.trim(),
          nip: cleanNip,
          position: t.position?.trim() || 'Guru Mata Pelajaran',
          rfidUid: cleanRfid,
          gender: t.gender || 'L',
          phone: t.phone || ''
        };

        const dupCheck = checkTeacherDuplicate(candidateTeacher, accumulatorTeachers, currentStudents);
        if (dupCheck.blocked) {
          skippedRows.push({
            rowNumber: idx + 1,
            name: candidateTeacher.name,
            reason: dupCheck.blockingMessage || 'Kode unik (NIP/RFID) sudah terdaftar'
          });
        } else {
          accumulatorTeachers.push(candidateTeacher);
          newlyAddedTeachers.push(candidateTeacher);
          importedItems.add(t);
          successCount++;
        }
      });

      if (successCount > 0) {
        await AttendanceStorage.upsertTeachersBatch(newlyAddedTeachers);
      }

      if (skippedRows.length > 0) {
        if (importedItems.size > 0) {
          setParsedTeachers(prev => prev.filter(t => !importedItems.has(t)));
          onSuccess();
        }
        setImportSummary({
          totalRows: validTeachers.length,
          successCount,
          skippedRows
        });
      } else {
        onSuccess();
        onClose();
      }
    });
  };

  const validTeachersCount = parsedTeachers.filter(t => t.name && t.name.trim() !== '').length;

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={() => { if (!isImporting) onClose(); }}
      size="4xl"
      title="Import Massal Data Guru / PTK"
      subtitle="Format file Excel (.xlsx, .xls) atau CSV (.csv) untuk data Nama, NIP, Jabatan, dan RFID."
      icon={<Briefcase className="w-5 h-5 text-indigo-500" />}
      footer={
        <div className="flex items-center justify-between w-full">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {parsedTeachers.length > 0 ? (
              <span>Siap memproses <strong className="text-indigo-600 dark:text-indigo-400 font-mono">{validTeachersCount}</strong> guru valid</span>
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
              disabled={validTeachersCount === 0 || isImporting}
              className="h-10 px-5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer flex items-center gap-2"
            >
              {isImporting ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Mengimpor Data Guru...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Simpan & Impor Data Guru ({validTeachersCount})</span>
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
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              <Download className="w-4 h-4" />
              <span>Unduh Template Data Guru / PTK:</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Gunakan template resmi untuk format Nama, NIP, Jabatan, dan nomor kartu RFID yang rapi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={downloadTeacherExcelTemplate}
              className="h-8 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Template Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={downloadTeacherCsvTemplate}
              className="h-8 px-3 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-amber-500" />
              <span>Template CSV</span>
            </button>
          </div>
        </div>

        {/* TABS */}
        <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('file')}
            className={`px-4 py-2 text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 border-b-2 ${
              activeTab === 'file'
                ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Upload className="w-4 h-4" />
            <span>1. Upload File Excel / CSV</span>
            {fileName && <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('paste')}
            className={`px-4 py-2 text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 border-b-2 ${
              activeTab === 'paste'
                ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileText className="w-4 h-4 text-amber-500" />
            <span>2. Salin & Tempel dari Spreadsheet</span>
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
            <label className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500 rounded-xl p-8 flex flex-col items-center justify-center gap-3 bg-slate-50 dark:bg-[#0B1120] hover:bg-slate-100 dark:hover:bg-slate-800/40 transition-all cursor-pointer group">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx, .xls, .csv, .tsv, .txt"
                onChange={handleFileUpload}
                className="hidden"
              />
              <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800/40 flex items-center justify-center group-hover:scale-105 transition-transform">
                <Upload className="w-6 h-6" />
              </div>
              <div className="text-center">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Pilih Berkas Excel / CSV Guru atau Tarik File ke Sini
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Mendukung format .xlsx, .xls, dan .csv
                </p>
              </div>
            </label>

            {fileName && (
              <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-[#0B1120] border border-indigo-200 dark:border-indigo-800/40 rounded-xl">
                <div className="flex items-center gap-2.5">
                  <FileSpreadsheet className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  <div>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">{fileName}</span>
                    <p className="text-[11px] text-indigo-600 dark:text-indigo-400 font-mono">
                      {parsedTeachers.length} guru berhasil diekstrak
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFileName('');
                    setParsedTeachers([]);
                    setIsParsed(false);
                  }}
                  className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg transition-colors cursor-pointer"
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
              placeholder="Contoh format:\nNama Guru\tNIP\tJabatan\tRFID UID\tL\t081234567890"
              className="w-full bg-slate-50 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 rounded-lg p-3 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 placeholder:text-slate-400"
            />
          </div>
        )}

        {/* AUTO OPTIONS */}
        {parsedTeachers.length > 0 && (
          <div className="p-3 bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoGenerateNip}
                  onChange={(e) => setAutoGenerateNip(e.target.checked)}
                  className="ui-checkbox"
                />
                <span>Auto-generate NIP jika kolom kosong</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoGenerateRfid}
                  onChange={(e) => setAutoGenerateRfid(e.target.checked)}
                  className="ui-checkbox"
                />
                <span>Auto-generate RFID jika kolom kosong</span>
              </label>
            </div>
            <button
              type="button"
              onClick={() => {
                setParsedTeachers([]);
                setIsParsed(false);
                setPastedText('');
                setFileName('');
              }}
              className="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
            >
              Kosongkan Data
            </button>
          </div>
        )}

        {/* SUMMARY OF SKIPPED ROWS */}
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
        {parsedTeachers.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              <span>Pratinjau Data Guru ({parsedTeachers.length} Baris Terbaca)</span>
            </h4>

            <div className="overflow-hidden border border-slate-200 dark:border-slate-800 rounded-xl">
              <div className="max-h-[340px] overflow-y-auto custom-scrollbar">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] font-bold tracking-wider sticky top-0 z-10 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-2.5 w-10 text-center">No</th>
                      <th className="p-2.5 min-w-[180px]">Nama Lengkap *</th>
                      <th className="p-2.5 min-w-[140px]">NIP / NUPTK</th>
                      <th className="p-2.5 min-w-[150px]">Jabatan / Mapel</th>
                      <th className="p-2.5 min-w-[130px]">RFID UID</th>
                      <th className="p-2.5 w-16 text-center">L/P</th>
                      <th className="p-2.5 min-w-[120px]">No HP / WA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-[#151F32]">
                    {parsedTeachers.map((tch, idx) => (
                      <tr key={tch.id || idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="p-2 text-center text-slate-400 font-mono text-[11px]">{idx + 1}</td>
                        <td className="p-2 font-bold text-slate-900 dark:text-white">{tch.name}</td>
                        <td className="p-2 font-mono text-slate-700 dark:text-slate-300">{tch.nip || '-'}</td>
                        <td className="p-2 text-slate-700 dark:text-slate-300">{tch.position || '-'}</td>
                        <td className="p-2 font-mono text-blue-600 dark:text-blue-400">{tch.rfidUid || '-'}</td>
                        <td className="p-2 text-center">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            tch.gender === 'P'
                              ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300'
                              : 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300'
                          }`}>
                            {tch.gender || 'L'}
                          </span>
                        </td>
                        <td className="p-2 font-mono text-slate-600 dark:text-slate-400">{tch.phone || '-'}</td>
                      </tr>
                    ))}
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
