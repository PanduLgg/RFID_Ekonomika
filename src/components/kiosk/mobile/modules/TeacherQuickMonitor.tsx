import React, { useMemo } from 'react';
import { AttendanceRecord, Teacher } from '../../../../types';
import { isTeacherAttendance } from '../../../../lib/storage';
import { MapPin, UserCheck, UserX } from 'lucide-react';

export interface TeacherAttendanceSummaryData {
  presentTeachers: {
    key: string;
    name: string;
    position: string;
    latestLog: AttendanceRecord;
  }[];
  absentTeachers: Teacher[];
}

export function useTeacherQuickData(
  allTodayLogs: AttendanceRecord[],
  allTeachers: Teacher[]
): TeacherAttendanceSummaryData {
  return useMemo(() => {
    const teacherLogs = allTodayLogs.filter((log) => isTeacherAttendance(log, allTeachers));

    const presentById = new Set<string>();
    const presentByUid = new Set<string>();
    const presentByNip = new Set<string>();

    const grouped = new Map<
      string,
      {
        key: string;
        name: string;
        position: string;
        latestLog: AttendanceRecord;
      }
    >();

    for (const log of teacherLogs) {
      if (log.teacherId) presentById.add(log.teacherId);
      if (log.rfidUid) presentByUid.add(log.rfidUid.toUpperCase().trim());
      if (log.nip) presentByNip.add(log.nip.trim());

      const key = log.teacherId || log.rfidUid || log.id;
      const existing = grouped.get(key);
      if (!existing) {
        grouped.set(key, {
          key,
          name: log.teacherName || log.studentName || 'Guru / PTK',
          position: log.teacherPosition || 'Guru & PTK',
          latestLog: log
        });
      } else if (
        new Date(log.timestamp).getTime() > new Date(existing.latestLog.timestamp).getTime()
      ) {
        existing.latestLog = log;
      }
    }

    const presentTeachers = Array.from(grouped.values()).sort(
      (a, b) =>
        new Date(b.latestLog.timestamp).getTime() - new Date(a.latestLog.timestamp).getTime()
    );

    const absentTeachers = allTeachers
      .filter((t) => {
        if (t.id && presentById.has(t.id)) return false;
        if (t.rfidUid && presentByUid.has(t.rfidUid.toUpperCase().trim())) return false;
        if (t.nip && presentByNip.has(t.nip.trim())) return false;
        return true;
      })
      .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'id'));

    return { presentTeachers, absentTeachers };
  }, [allTodayLogs, allTeachers]);
}

interface TeacherQuickListProps {
  mode: 'present' | 'absent';
  data: TeacherAttendanceSummaryData;
  searchQuery: string;
  onPreviewLog?: (log: AttendanceRecord) => void;
}

/**
 * Daftar Guru Hadir & Belum Masuk (Read-Only) — khusus Guru Piket (KBM).
 */
export const TeacherQuickList: React.FC<TeacherQuickListProps> = ({
  mode,
  data,
  searchQuery,
  onPreviewLog
}) => {
  const q = searchQuery.trim().toLowerCase();

  if (mode === 'present') {
    const filtered = data.presentTeachers.filter(
      (t) =>
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.position.toLowerCase().includes(q)
    );

    if (filtered.length === 0) {
      return (
        <div className="p-8 text-center rounded-2xl bg-white border border-slate-200/80 space-y-1.5">
          <UserCheck className="w-7 h-7 text-slate-300 mx-auto" />
          <p className="text-xs font-bold text-slate-600">Belum ada guru tercatat hadir</p>
          <p className="text-[11px] text-slate-400">
            {q
              ? 'Tidak ditemukan guru sesuai kata kunci pencarian.'
              : 'Daftar guru yang sudah tap masuk hari ini akan muncul di sini.'}
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-2">
        {filtered.map((t) => (
          <div
            key={t.key}
            onClick={() => onPreviewLog && onPreviewLog(t.latestLog)}
            className="p-3 rounded-xl bg-white border border-slate-200/90 hover:border-blue-300 shadow-2xs flex items-center justify-between gap-2.5 cursor-pointer transition-colors"
          >
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">{t.name}</div>
              <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5 truncate">
                <span className="truncate">{t.position}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-0.5 shrink-0">
                  <MapPin className="w-3 h-3 text-slate-400" />
                  {t.latestLog.gateName || 'Gerbang'}
                </span>
              </div>
            </div>
            <div className="text-right shrink-0 space-y-1">
              <div className="text-xs font-mono font-bold text-emerald-700 tabular-nums">
                {(t.latestLog.timeFormatted || '').slice(0, 5)}
              </div>
              <span
                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  t.latestLog.type === 'PULANG'
                    ? 'bg-sky-50 text-sky-700 border-sky-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                {t.latestLog.type === 'PULANG' ? 'Sudah Pulang' : 'Hadir'}
              </span>
            </div>
          </div>
        ))}
      </div>
    );
  }

  const filtered = data.absentTeachers.filter(
    (t) =>
      !q ||
      t.name.toLowerCase().includes(q) ||
      (t.position || '').toLowerCase().includes(q)
  );

  return (
    <div className="space-y-2">
      <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 font-medium">
        Pantau guru belum tap untuk antisipasi jam kosong KBM — read-only ({filtered.length} guru).
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 text-center rounded-2xl bg-white border border-slate-200/80 space-y-1.5">
          <UserX className="w-7 h-7 text-emerald-400 mx-auto" />
          <p className="text-xs font-bold text-slate-700">Semua guru sudah tercatat hadir</p>
          <p className="text-[11px] text-slate-400">
            {q ? 'Tidak ada guru belum hadir yang cocok dengan pencarian.' : 'Seluruh PTK aktif sudah tap hari ini.'}
          </p>
        </div>
      ) : (
        filtered.map((t) => (
          <div
            key={t.id}
            className="p-3 rounded-xl bg-white border border-slate-200/90 shadow-2xs flex items-center justify-between gap-2.5"
          >
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">{t.name}</div>
              <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                {t.position || 'Guru / PTK'}
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200 shrink-0">
              Belum Tap
            </span>
          </div>
        ))
      )}
    </div>
  );
};
