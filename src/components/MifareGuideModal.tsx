import React from 'react';
import { 
  X, 
  CreditCard, 
  Scan, 
  FileSpreadsheet, 
  Lightbulb
} from 'lucide-react';

interface MifareGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenScanner?: () => void;
  onOpenBulkImport?: () => void;
}

export const MifareGuideModal: React.FC<MifareGuideModalProps> = ({
  isOpen,
  onClose,
  onOpenScanner,
  onOpenBulkImport
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-view-fade">
      <div className="bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100 max-w-3xl w-full max-h-[92vh] flex flex-col">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800/40 flex items-center justify-center">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold flex items-center gap-2">
                <span>Panduan Registrasi Kartu MIFARE (Siswa & Guru)</span>
                <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/40 uppercase">13.56 MHz</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Langkah-langkah mendaftarkan ID kartu MIFARE agar dapat dibaca otomatis atas nama Siswa maupun Guru/PTK
              </p>
            </div>
          </div>
          <button 
            type="button"
            onClick={onClose} 
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="px-6 py-5 overflow-y-auto space-y-4">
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
              3 Cara Registrasi Kode Kartu MIFARE ke Nama Siswa:
            </h4>

            {/* Method 1 */}
            <div className="p-4 bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <span className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs">1</span>
                  <span>METODE 1: Menggunakan Mode Pengenalan MIFARE (Paling Praktis)</span>
                </span>
                {onOpenScanner && (
                  <button
                    type="button"
                    onClick={() => { onClose(); onOpenScanner(); }}
                    className="h-8 px-3 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Scan className="w-3.5 h-3.5" />
                    <span>Buka Mode Pengenalan</span>
                  </button>
                )}
              </div>
              <ol className="list-decimal list-inside text-xs text-slate-600 dark:text-slate-300 space-y-1.5 pl-1 leading-relaxed">
                <li>Klik tombol <strong className="text-slate-900 dark:text-white">"Mode Pengenalan MIFARE"</strong> di Tab Kelola Data Siswa.</li>
                <li>Ambil kartu MIFARE fisik lalu <strong>tempelkan (tap) ke USB Card Reader</strong>.</li>
                <li>Sistem akan mendeteksi kode UID kartu tersebut. Jika kartu belum terdaftar, klik <strong className="text-blue-600 dark:text-blue-400">"Pasangkan ke Siswa Yang Ada"</strong> atau <strong className="text-slate-900 dark:text-white">"Daftarkan Sebagai Siswa Baru"</strong>.</li>
                <li>Kartu fisik secara otomatis langsung aktif & terikat ke profil nama siswa tersebut!</li>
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
                    onClick={() => { onClose(); onOpenBulkImport(); }}
                    className="h-8 px-3 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Buka Bulk Import</span>
                  </button>
                )}
              </div>
              <ol className="list-decimal list-inside text-xs text-slate-600 dark:text-slate-300 space-y-1.5 pl-1 leading-relaxed">
                <li>Download template CSV melalui tombol <strong className="text-slate-900 dark:text-white">"Bulk Import & RFID"</strong>.</li>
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
                <li>Klik tombol <strong className="text-slate-900 dark:text-white">"+ Siswa Baru"</strong> atau tombol <strong>Edit (Ikon Pensil)</strong> pada baris nama siswa di tabel.</li>
                <li>Arahkan kursor ke kolom input <strong>"UID RFID MIFARE"</strong>.</li>
                <li><strong>Tap kartu MIFARE fisik Anda ke reader</strong> (nomor UID kartu akan terisi otomatis), lalu klik <strong>Simpan</strong>.</li>
              </ol>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-5 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-colors cursor-pointer"
          >
            Mengerti & Tutup
          </button>
        </div>

      </div>
    </div>
  );
};
