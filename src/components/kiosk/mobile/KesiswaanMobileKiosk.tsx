import React, { useState } from 'react';
import {
  AttendanceRecord,
  EarlyCheckoutTicket,
  Student,
  Teacher
} from '../../../types';
import { MobileKioskShell } from './MobileKioskShell';
import { StudentQuickList, useStudentQuickData } from './modules/StudentQuickMonitor';
import { Search, X } from 'lucide-react';

type KesiswaanTab = 'present' | 'absent' | 'discipline';

export interface KesiswaanMobileKioskProps {
  timeStr: string;
  isLocked: boolean;
  isCheckoutSession: boolean;
  isOnline: boolean;
  sessionTheme?: { sessionBadgeText?: string };
  allTodayLogs: AttendanceRecord[];
  allStudents: Student[];
  /** Hanya dipakai internal oleh isTeacherAttendance() untuk memfilter agar log guru tidak bocor ke daftar siswa */
  allTeachers: Teacher[];
  todayTickets: EarlyCheckoutTicket[];
  onBackToDashboard: () => void;
  onPreviewLog?: (log: AttendanceRecord) => void;
  roleBadgeLabel?: string;
  roleBadgeClass?: string;
  isAdminPreview?: boolean;
}

/**
 * Mobile Kiosk untuk Role Kesiswaan (Pemantauan Siswa Only, Read-Only).
 * Tidak merender daftar Guru Hadir maupun Guru Belum Masuk.
 */
export const KesiswaanMobileKiosk: React.FC<KesiswaanMobileKioskProps> = ({
  timeStr,
  isLocked,
  isCheckoutSession,
  isOnline,
  sessionTheme,
  allTodayLogs,
  allStudents,
  allTeachers,
  todayTickets,
  onBackToDashboard,
  onPreviewLog,
  roleBadgeLabel = 'KESISWAAN • SISWA',
  roleBadgeClass = 'bg-violet-50 text-violet-700 border-violet-200',
  isAdminPreview = false
}) => {
  const [activeTab, setActiveTab] = useState<KesiswaanTab>('present');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [classFilter, setClassFilter] = useState<string>('ALL');

  const studentData = useStudentQuickData(allTodayLogs, allStudents, allTeachers, todayTickets);

  const subHeader = (
    <div className="shrink-0 bg-[#F8FAFC] border-b border-slate-200/80">
      {/* Search & Class Filter Bar */}
      <div className="bg-white px-3.5 py-2.5 flex items-center gap-2 border-b border-slate-100">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama / NISN / kelas siswa..."
            className="w-full h-9 pl-8 pr-7 rounded-xl border border-slate-300 bg-slate-50 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 focus:bg-white transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              aria-label="Hapus pencarian"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          aria-label="Filter Kelas"
          className="h-9 px-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700 max-w-[120px] truncate focus:outline-none focus:border-violet-500"
        >
          <option value="ALL">Semua Kelas</option>
          {studentData.classes.map((cls) => (
            <option key={cls} value={cls}>
              {cls}
            </option>
          ))}
        </select>
      </div>

      {/* 3 KPI Cards (Siswa Only — Zero Teacher Data) */}
      <div className="px-3.5 py-2.5 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('present')}
          className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
            activeTab === 'present'
              ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
              : 'bg-white text-slate-800 border-slate-200 hover:border-emerald-300'
          }`}
        >
          <div className="text-sm font-mono font-black tabular-nums">
            {studentData.presentStudents.length}
          </div>
          <div className="text-[10px] font-semibold mt-0.5">Riwayat Masuk</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('absent')}
          className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
            activeTab === 'absent'
              ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
              : 'bg-white text-slate-800 border-slate-200 hover:border-rose-300'
          }`}
        >
          <div className="text-sm font-mono font-black tabular-nums">
            {studentData.absentStudents.length}
          </div>
          <div className="text-[10px] font-semibold mt-0.5">Belum Masuk</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('discipline')}
          className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
            activeTab === 'discipline'
              ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
              : 'bg-white text-slate-800 border-slate-200 hover:border-amber-300'
          }`}
        >
          <div className="text-sm font-mono font-black tabular-nums">
            {studentData.disciplineItems.length}
          </div>
          <div className="text-[10px] font-semibold mt-0.5">Telat &amp; Izin</div>
        </button>
      </div>
    </div>
  );

  return (
    <MobileKioskShell
      roleBadgeLabel={roleBadgeLabel}
      roleBadgeClass={roleBadgeClass}
      timeStr={timeStr}
      isLocked={isLocked}
      isCheckoutSession={isCheckoutSession}
      isOnline={isOnline}
      sessionTheme={sessionTheme}
      onBackToDashboard={onBackToDashboard}
      subHeader={subHeader}
    >
      <div className={`px-3.5 py-3 max-w-md mx-auto w-full ${isAdminPreview ? 'pb-20' : 'pb-6'}`}>
        <StudentQuickList
          mode={activeTab}
          data={studentData}
          searchQuery={searchQuery}
          classFilter={classFilter}
          onPreviewLog={activeTab !== 'absent' ? onPreviewLog : undefined}
        />
      </div>
    </MobileKioskShell>
  );
};
