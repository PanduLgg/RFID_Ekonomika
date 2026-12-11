import React from 'react';
import { 
  CalendarCheck2, 
  Database, 
  Clock, 
  CheckCircle2, 
  ArrowRight, 
  FileText, 
  X, 
  ShieldCheck,
  GraduationCap,
  Briefcase
} from 'lucide-react';
import { DailyAttendanceRecap } from '../types';
import { formatToDDMMYYYY } from '../lib/dateUtils';

interface DayRolloverModalProps {
  isOpen: boolean;
  onClose: () => void;
  previousDate: string;
  newDate: string;
  recap?: DailyAttendanceRecap | null;
  onViewReports?: () => void;
}

export const DayRolloverModal: React.FC<DayRolloverModalProps> = ({
  isOpen,
  onClose,
  previousDate,
  newDate,
  recap,
  onViewReports
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-view-fade">
      <div className="bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 rounded-2xl max-w-2xl w-full flex flex-col max-h-[90vh] overflow-hidden shadow-2xl relative text-slate-900 dark:text-slate-100">
        
        {/* Top Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/40 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <CalendarCheck2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40 font-mono">
                  Pergantian Hari Otomatis
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 flex items-center gap-1 font-mono">
                  <Database className="w-3 h-3" /> Auto-Saved
                </span>
              </div>
              <h2 className="text-base font-bold mt-1">
                Sesi Absensi Baru Telah Dimulai
              </h2>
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

        {/* Modal Body */}
        <div className="px-6 py-5 overflow-y-auto space-y-4 text-xs">
          
          {/* Status Message Box */}
          <div className="p-4 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 rounded-xl space-y-2">
            <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold text-xs">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>Data Absensi Kemarin Tersimpan Aman & Tampilan Hari Ini Direset ke 0</span>
            </div>
            <p className="text-emerald-900/80 dark:text-emerald-200/90 text-xs leading-relaxed">
              Sistem telah mendeteksi pergantian tanggal. Data presensi tanggal <strong className="font-semibold text-slate-900 dark:text-white">{formatToDDMMYYYY(previousDate)}</strong> telah otomatis diarsipkan ke basis data untuk pembuatan laporan berkala, dan catatan presensi hari ini <strong className="font-semibold text-emerald-700 dark:text-emerald-300">({formatToDDMMYYYY(newDate)})</strong> telah dimulai dari awal secara bersih.
            </p>
          </div>

          {/* Date Transition Card */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-4 bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col justify-between">
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1.5 mb-1">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                Hari Sebelumnya (Tersimpan / Diarsipkan)
              </div>
              <div className="text-base font-bold font-mono text-slate-900 dark:text-white tracking-wide">
                {formatToDDMMYYYY(previousDate)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1">
                <Database className="w-3 h-3 text-emerald-500" />
                Tersimpan di Cloud Database
              </div>
            </div>

            <div className="p-4 bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800/40 rounded-xl flex flex-col justify-between">
              <div className="text-[11px] text-blue-700 dark:text-blue-300 font-medium flex items-center gap-1.5 mb-1">
                <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                Hari Ini (Aktif & Sesi Baru)
              </div>
              <div className="text-base font-bold font-mono text-blue-700 dark:text-blue-300 tracking-wide">
                {formatToDDMMYYYY(newDate)}
              </div>
              <div className="text-[11px] text-blue-600/80 dark:text-blue-400/80 mt-1 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-blue-500" />
                Siap Melayani Sesi Masuk & Pulang
              </div>
            </div>
          </div>

          {/* Recap Summary Stats (If available) */}
          {recap && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <span>Ringkasan Arsip Tanggal {formatToDDMMYYYY(previousDate)}</span>
                <span className="text-blue-600 dark:text-blue-400 font-mono tabular-nums">Total {recap.totalRecordsCount} Log Tap</span>
              </div>

              {/* Student Recap Mini Grid */}
              <div className="p-4 bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  <GraduationCap className="w-4 h-4 text-blue-500" />
                  <span>Statistik Kehadiran Siswa</span>
                </div>
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div className="p-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">Total Hadir</div>
                    <div className="text-sm font-bold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">{recap.studentStats.totalPresentToday}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">Tepat Waktu</div>
                    <div className="text-sm font-bold font-mono text-slate-800 dark:text-slate-200 tabular-nums">{recap.studentStats.totalOnTime}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">Terlambat</div>
                    <div className="text-sm font-bold font-mono text-amber-600 dark:text-amber-400 tabular-nums">{recap.studentStats.totalLate}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">Alpa / Belum Hadir</div>
                    <div className="text-sm font-bold font-mono text-rose-600 dark:text-rose-400 tabular-nums">{recap.studentStats.totalAlpha}</div>
                  </div>
                </div>
              </div>

              {/* Teacher Recap Mini Grid */}
              <div className="p-4 bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  <Briefcase className="w-4 h-4 text-indigo-500" />
                  <span>Statistik Kehadiran Guru & Tenaga Kependidikan</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">Total Guru Hadir</div>
                    <div className="text-sm font-bold font-mono text-slate-900 dark:text-white tabular-nums">{recap.teacherStats.totalPresentToday}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">Tepat Waktu</div>
                    <div className="text-sm font-bold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">{recap.teacherStats.totalOnTime}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">Terlambat</div>
                    <div className="text-sm font-bold font-mono text-amber-600 dark:text-amber-400 tabular-nums">{recap.teacherStats.totalLate}</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Guarantee Highlights */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 space-y-1">
            <div className="font-semibold flex items-center gap-1.5 text-slate-900 dark:text-slate-200">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              Jaminan Keamanan Data Absensi:
            </div>
            <ul className="list-disc list-inside space-y-0.5 ml-1">
              <li>Data kemarin tetap tersimpan utuh dan dapat dilihat pada menu Laporan Rekapitulasi & Kedisiplinan.</li>
              <li>Layar Kiosk dan Dashboard Piket bersih dari sisa data kemarin dan siap mencatat kehadiran hari ini.</li>
            </ul>
          </div>

        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex items-center justify-between gap-3">
          {onViewReports ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onViewReports();
              }}
              className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-slate-500" />
              <span>Buka Laporan Rekap</span>
            </button>
          ) : <div />}

          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-lg text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 shadow-sm transition-colors flex items-center gap-2 cursor-pointer"
          >
            <span>Mengerti & Lanjutkan</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

      </div>
    </div>
  );
};
