import React, { useState } from 'react';
import {
  AttendanceRecord,
  EarlyCheckoutTicket,
  Student,
  Teacher
} from '../../../types';
import { MobileKioskShell } from './MobileKioskShell';
import { StudentQuickList, useStudentQuickData } from './modules/StudentQuickMonitor';
import { TeacherQuickList, useTeacherQuickData } from './modules/TeacherQuickMonitor';
import { Search, X } from 'lucide-react';

type PiketTab = 's_present' | 's_absent' | 't_present' | 't_absent';

export interface PiketMobileKioskProps {
  timeStr: string;
  isLocked: boolean;
  isCheckoutSession: boolean;
  isOnline: boolean;
  sessionTheme?: { sessionBadgeText?: string };
  allTodayLogs: AttendanceRecord[];
  allStudents: Student[];
  allTeachers: Teacher[];
  todayTickets: EarlyCheckoutTicket[];
  onBackToDashboard: () => void;
  onPreviewLog?: (log: AttendanceRecord) => void;
  roleBadgeLabel?: string;
  roleBadgeClass?: string;
  isAdminPreview?: boolean;
}

/**
 * Mobile Kiosk untuk Role Guru Piket (Pemantauan KBM: Siswa + Guru, Read-Only).
 */
export const PiketMobileKiosk: React.FC<PiketMobileKioskProps> = ({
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
  roleBadgeLabel = 'GURU PIKET • KBM',
  roleBadgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200',
  isAdminPreview = false
}) => {
  const [activeTab, setActiveTab] = useState<PiketTab>('s_present');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [classFilter, setClassFilter] = useState<string>('ALL');

  const studentData = useStudentQuickData(allTodayLogs, allStudents, allTeachers, todayTickets);
  const teacherData = useTeacherQuickData(allTodayLogs, allTeachers);

  const isStudentTab = activeTab === 's_present' || activeTab === 's_absent';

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
            placeholder={isStudentTab ? 'Cari nama / NISN / kelas...' : 'Cari nama / mapel guru...'}
            className="w-full h-9 pl-8 pr-7 rounded-xl border border-slate-300 bg-slate-50 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:bg-white transition-all"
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

        {isStudentTab && (
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            aria-label="Filter Kelas"
            className="h-9 px-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700 max-w-[120px] truncate focus:outline-none focus:border-emerald-500"
          >
            <option value="ALL">Semua Kelas</option>
            {studentData.classes.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* 4 KPI Cards (Clickable Tab Switchers) */}
      <div className="px-3.5 py-2.5 grid grid-cols-4 gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('s_present')}
          className={`p-2 rounded-xl border text-center transition-all cursor-pointer ${
            activeTab === 's_present'
              ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
              : 'bg-white text-slate-800 border-slate-200 hover:border-emerald-300'
          }`}
        >
          <div className="text-sm font-mono font-black tabular-nums">
            {studentData.presentStudents.length}
          </div>
          <div className="text-[10px] font-semibold leading-tight mt-0.5">Siswa Masuk</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('s_absent')}
          className={`p-2 rounded-xl border text-center transition-all cursor-pointer ${
            activeTab === 's_absent'
              ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
              : 'bg-white text-slate-800 border-slate-200 hover:border-rose-300'
          }`}
        >
          <div className="text-sm font-mono font-black tabular-nums">
            {studentData.absentStudents.length}
          </div>
          <div className="text-[10px] font-semibold leading-tight mt-0.5">Siswa Absen</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('t_present')}
          className={`p-2 rounded-xl border text-center transition-all cursor-pointer ${
            activeTab === 't_present'
              ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
              : 'bg-white text-slate-800 border-slate-200 hover:border-blue-300'
          }`}
        >
          <div className="text-sm font-mono font-black tabular-nums">
            {teacherData.presentTeachers.length}
          </div>
          <div className="text-[10px] font-semibold leading-tight mt-0.5">Guru Hadir</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('t_absent')}
          className={`p-2 rounded-xl border text-center transition-all cursor-pointer ${
            activeTab === 't_absent'
              ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
              : 'bg-white text-slate-800 border-slate-200 hover:border-amber-300'
          }`}
        >
          <div className="text-sm font-mono font-black tabular-nums">
            {teacherData.absentTeachers.length}
          </div>
          <div className="text-[10px] font-semibold leading-tight mt-0.5">Guru Absen</div>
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
        {activeTab === 's_present' && (
          <StudentQuickList
            mode="present"
            data={studentData}
            searchQuery={searchQuery}
            classFilter={classFilter}
            onPreviewLog={onPreviewLog}
          />
        )}
        {activeTab === 's_absent' && (
          <StudentQuickList
            mode="absent"
            data={studentData}
            searchQuery={searchQuery}
            classFilter={classFilter}
          />
        )}
        {activeTab === 't_present' && (
          <TeacherQuickList
            mode="present"
            data={teacherData}
            searchQuery={searchQuery}
            onPreviewLog={onPreviewLog}
          />
        )}
        {activeTab === 't_absent' && (
          <TeacherQuickList
            mode="absent"
            data={teacherData}
            searchQuery={searchQuery}
          />
        )}
      </div>
    </MobileKioskShell>
  );
};
