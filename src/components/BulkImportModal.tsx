import React, { useState } from 'react';
import { Student } from '../types';
import { AttendanceStorage } from '../lib/storage';
import { 
  Upload, 
  Download, 
  FileSpreadsheet, 
  Check, 
  X, 
  FileText,
  CreditCard,
  Database,
  Info
} from 'lucide-react';

interface BulkImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const BulkImportModal: React.FC<BulkImportModalProps> = ({
  isOpen,
  onClose,
  onSuccess
}) => {
  const [pastedText, setPastedText] = useState<string>('');
  const [parsedStudents, setParsedStudents] = useState<Partial<Student>[]>([]);
  const [isParsed, setIsParsed] = useState<boolean>(false);
  const [autoGenerateRfid, setAutoGenerateRfid] = useState<boolean>(true);
  const [autoGenerateNisn, setAutoGenerateNisn] = useState<boolean>(true);

  if (!isOpen) return null;

  // Template CSV Download Generator
  const downloadTemplateCsv = () => {
    const csvHeader = "nama_siswa,nisn,kelas,rfid_uid_mifare,jenis_kelamin\n";
    const sampleRows = 
      "Ahmad Fauzi,0068492011,X MIPA 1,0008451293,L\n" +
      "Siti Nurhaliza,0072849102,X MIPA 1,A34F221C,P\n" +
      "Budi Santoso,0061928475,XI IPS 1,0009988771,L\n";

    const blob = new Blob([csvHeader + sampleRows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'template_import_siswa_nisn_rfid.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Parse CSV or Tab-separated text
  const parseRawText = (rawText: string) => {
    if (!rawText.trim()) {
      setParsedStudents([]);
      setIsParsed(false);
      return;
    }

    const lines = rawText.trim().split('\n');
    const previewList: Partial<Student>[] = [];

    // Check if line 0 is a header line
    const firstLine = lines[0].toLowerCase();
    const startIndex = (firstLine.includes('nama') || firstLine.includes('kelas') || firstLine.includes('rfid') || firstLine.includes('nisn')) ? 1 : 0;

    for (let i = startIndex; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      // Handle CSV or tab-separated values
      const cols = line.includes('\t') 
        ? line.split('\t').map(c => c.trim())
        : line.split(',').map(c => c.replace(/^"|"$/g, '').trim());

      let name = '';
      let nisn = '';
      let className = '';
      let rfidUid = '';
      let gender = 'L';

      // Check column format
      if (cols.length >= 5) {
        // [nama, nisn, kelas, rfidUid, gender]
        name = cols[0];
        nisn = cols[1];
        className = cols[2];
        rfidUid = cols[3];
        gender = cols[4];
      } else if (cols.length === 4) {
        // [nama, kelas, rfidUid, gender] OR [nama, nisn, kelas, rfidUid]
        name = cols[0];
        if (/^\d{8,12}$/.test(cols[1])) {
          nisn = cols[1];
          className = cols[2];
          rfidUid = cols[3];
        } else {
          className = cols[1];
          rfidUid = cols[2];
          gender = cols[3];
        }
      } else if (cols.length >= 2) {
        name = cols[0];
        className = cols[1];
        rfidUid = cols[2] || '';
      }

      if (name) {
        const generatedNisn = nisn || (autoGenerateNisn ? `00${Math.floor(10000000 + Math.random() * 90000000)}` : '');
        const generatedUid = rfidUid || (autoGenerateRfid ? `000${Math.floor(10000000 + Math.random() * 90000000)}` : '');
        
        previewList.push({
          name,
          nisn: generatedNisn,
          class: className || 'X MIPA 1',
          rfidUid: generatedUid,
          gender: (gender?.toUpperCase() === 'P' ? 'P' : 'L')
        });
      }
    }

    setParsedStudents(previewList);
    setIsParsed(true);
  };

  // File Upload Handler
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const content = evt.target?.result as string;
      if (content) {
        setPastedText(content);
        parseRawText(content);
      }
    };
    reader.readAsText(file);
  };

  // Save imported students to database
  const handleConfirmImport = () => {
    if (parsedStudents.length === 0) {
      alert('Tidak ada data siswa yang valid untuk diimpor!');
      return;
    }

    const currentStudents = AttendanceStorage.getStudents();
    const newStudentsList = [...currentStudents];
    const importedClasses: string[] = [];

    parsedStudents.forEach((std, idx) => {
      const assignedClass = std.class || 'X MIPA 1';
      importedClasses.push(assignedClass);
      newStudentsList.push({
        id: `std-bulk-${Date.now()}-${idx}`,
        name: std.name || 'Siswa Baru',
        nisn: std.nisn || `00${Math.floor(10000000 + Math.random() * 90000000)}`,
        class: assignedClass,
        rfidUid: std.rfidUid || `000${Math.floor(10000000 + Math.random() * 90000000)}`,
        gender: std.gender || 'L'
      });
    });

    AttendanceStorage.saveStudents(newStudentsList);
    AttendanceStorage.addClasses(importedClasses);
    alert(`Berhasil mengimpor ${parsedStudents.length} data siswa dengan NISN & Kartu RFID MIFARE!`);
    onSuccess();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
      <div className="bg-slate-900 border border-slate-700 rounded-3xl p-6 max-w-3xl w-full shadow-2xl space-y-5 text-left text-slate-100 max-h-[92vh] overflow-y-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-black text-white">Bulk Import Data Siswa, NISN & RFID MIFARE</h3>
              <p className="text-xs text-slate-400">
                Impor massal dari file CSV, Excel, atau tempel teks data siswa lengkap dengan NISN dan kode kartu MIFARE
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-white rounded-full bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Download Template & Upload Action Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            onClick={downloadTemplateCsv}
            className="flex items-center justify-center gap-2 p-3 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 rounded-xl text-xs font-bold transition-all"
          >
            <Download className="w-4 h-4 text-amber-400" />
            <span>Download Template CSV Excel (Format Baru)</span>
          </button>

          <label className="flex items-center justify-center gap-2 p-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-black transition-all cursor-pointer shadow">
            <Upload className="w-4 h-4" />
            <span>Upload File CSV / TXT</span>
            <input
              type="file"
              accept=".csv, .txt, .tsv"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </div>

        {/* Textarea Paste Area */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-blue-400" />
              <span>Atau Tempel (Paste) Teks CSV / Excel Di Sini:</span>
            </label>
            <div className="flex items-center gap-3 text-[11px] text-slate-400">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoGenerateNisn}
                  onChange={(e) => setAutoGenerateNisn(e.target.checked)}
                  className="rounded border-slate-700 text-blue-600 focus:ring-0"
                />
                <span>Auto NISN jika kosong</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoGenerateRfid}
                  onChange={(e) => setAutoGenerateRfid(e.target.checked)}
                  className="rounded border-slate-700 text-blue-600 focus:ring-0"
                />
                <span>Auto RFID jika kosong</span>
              </label>
            </div>
          </div>

          <textarea
            rows={4}
            value={pastedText}
            onChange={(e) => {
              setPastedText(e.target.value);
              parseRawText(e.target.value);
            }}
            placeholder={`Format CSV:\nnama_siswa,nisn,kelas,rfid_uid_mifare,jenis_kelamin\nAhmad Fauzi,0068492011,X MIPA 1,0008451293,L\nSiti Nurhaliza,0072849102,X MIPA 1,A34F221C,P`}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs font-mono text-slate-200 focus:outline-none focus:border-blue-500"
          />
        </div>

        {/* PREVIEW TABLE */}
        {isParsed && (
          <div className="space-y-3 border-t border-slate-800 pt-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black text-emerald-400 flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-400" />
                <span>Pratinjau Data Siswa ({parsedStudents.length} Siswa Siap Diimpor)</span>
              </h4>
              <span className="text-[10px] text-slate-400 font-semibold">
                Periksa NISN dan data sebelum menekan tombol simpan
              </span>
            </div>

            <div className="max-h-52 overflow-y-auto border border-slate-800 rounded-xl bg-slate-950">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-800 text-slate-200 uppercase text-[10px] sticky top-0">
                  <tr>
                    <th className="p-2.5">No</th>
                    <th className="p-2.5">Nama Siswa</th>
                    <th className="p-2.5">NISN</th>
                    <th className="p-2.5">Kelas</th>
                    <th className="p-2.5">UID RFID MIFARE</th>
                    <th className="p-2.5">L/P</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 font-medium">
                  {parsedStudents.map((s, idx) => (
                    <tr key={idx} className="hover:bg-slate-900/50">
                      <td className="p-2.5 text-slate-500">{idx + 1}</td>
                      <td className="p-2.5 font-bold text-white">{s.name}</td>
                      <td className="p-2.5 font-mono text-slate-300 font-bold">{s.nisn}</td>
                      <td className="p-2.5">{s.class}</td>
                      <td className="p-2.5 font-mono font-bold text-amber-300">{s.rfidUid}</td>
                      <td className="p-2.5">{s.gender}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Modal Footer Actions */}
        <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 text-slate-300 hover:text-white rounded-xl text-xs font-bold"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleConfirmImport}
            disabled={parsedStudents.length === 0}
            className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black rounded-xl shadow-lg flex items-center gap-1.5"
          >
            <Database className="w-4 h-4" />
            <span>Simpan ({parsedStudents.length}) Siswa ke Database</span>
          </button>
        </div>

      </div>
    </div>
  );
};
