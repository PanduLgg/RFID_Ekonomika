import React, { useMemo } from 'react';
import { AttendanceRecord, EarlyCheckoutTicket, Student, Teacher } from '../../../../types';
import { isTeacherAttendance } from '../../../../lib/storage';
import { Clock, MapPin, ShieldAlert, Ticket, UserCheck, UserX } from 'lucide-react';

export interface StudentAttendanceSummaryData {
  studentLogs: AttendanceRecord[];
  presentStudents: {
    key: string;
    name: string;
    studentClass: string;
    nisn?: string;
    latestLog: AttendanceRecord;
    entryLog: AttendanceRecord;
  }[];
  absentStudents: Student[];
  disciplineItems: {
    key: string;
    name: string;
    studentClass: string;
    time: string;
    badge: 'TERLAMBAT' | 'PULANG_CEPAT' | 'TIKET_AKTIF';
    lateMinutes?: number;
    detailText: string;
    log?: AttendanceRecord;
  }[];
  classes: string[];
}

export function useStudentQuickData(
  allTodayLogs: AttendanceRecord[],
  allStudents: Student[],
  allTeachers: Teacher[],
  todayTickets: EarlyCheckoutTicket[]
): StudentAttendanceSummaryData {
  return useMemo(() => {
    const studentLogs = allTodayLogs.filter((log) => !isTeacherAttendance(log, allTeachers));

    const presentById = new Set<string>();
    const presentByUid = new Set<string>();
    const presentByNisn = new Set<string>();

    const grouped = new Map<
      string,
      {
        key: string;
        name: string;
        studentClass: string;
        nisn?: string;
        latestLog: AttendanceRecord;
        entryLog: AttendanceRecord;
      }
    >();

    // allTodayLogs biasanya terurut terbaru -> terlama; iterasi menjaga latestLog & entryLog
    for (const log of studentLogs) {
      if (log.studentId) presentById.add(log.studentId);
      if (log.rfidUid) presentByUid.add(log.rfidUid.toUpperCase().trim());
      if (log.nisn) presentByNisn.add(log.nisn.trim());

      const key = log.studentId || log.rfidUid || log.id;
      const existing = grouped.get(key);
      if (!existing) {
        grouped.set(key, {
          key,
          name: log.studentName || 'Siswa',
          studentClass: log.studentClass || '-',
          nisn: log.nisn,
          latestLog: log,
          entryLog: log
        });
      } else {
        if (log.type === 'MASUK') {
          existing.entryLog = log;
        }
        if (new Date(log.timestamp).getTime() > new Date(existing.latestLog.timestamp).getTime()) {
          existing.latestLog = log;
        }
      }
    }

    const presentStudents = Array.from(grouped.values()).sort(
      (a, b) =>
        new Date(b.latestLog.timestamp).getTime() - new Date(a.latestLog.timestamp).getTime()
    );

    const absentStudents = allStudents
      .filter((s) => {
        if (s.id && presentById.has(s.id)) return false;
        if (s.rfidUid && presentByUid.has(s.rfidUid.toUpperCase().trim())) return false;
        if (s.nisn && presentByNisn.has(s.nisn.trim())) return false;
        return true;
      })
      .sort((a, b) => {
        const clsCmp = (a.class || '').localeCompare(b.class || '', 'id');
        if (clsCmp !== 0) return clsCmp;
        return (a.name || '').localeCompare(b.name || '', 'id');
      });

    const disciplineItems: StudentAttendanceSummaryData['disciplineItems'] = [];
    const seenTicketStudentIds = new Set<string>();

    for (const ticket of todayTickets) {
      if (ticket.status !== 'active') continue;
      seenTicketStudentIds.add(ticket.studentId);
      disciplineItems.push({
        key: `ticket_${ticket.id}`,
        name: ticket.studentName,
        studentClass: ticket.studentClass || '-',
        time: ticket.entryTime ? ticket.entryTime.slice(0, 5) : '-',
        badge: 'TIKET_AKTIF',
        detailText: `Tiket Pulang Awal: ${ticket.reason}${ticket.approvedByTeacher ? ` • ${ticket.approvedByTeacher}` : ''}`
      });
    }

    for (const item of presentStudents) {
      const log = item.latestLog;
      const entry = item.entryLog;
      if (log.status === 'PULANG_CEPAT' || log.isEarlyCheckout) {
        disciplineItems.push({
          key: `early_${item.key}`,
          name: item.name,
          studentClass: item.studentClass,
          time: (log.timeFormatted || '').slice(0, 5),
          badge: 'PULANG_CEPAT',
          detailText: log.earlyCheckoutReason
            ? `Pulang Awal: ${log.earlyCheckoutReason}`
            : 'Izin Pulang Lebih Awal',
          log
        });
      } else if (entry.status === 'TERLAMBAT') {
        disciplineItems.push({
          key: `late_${item.key}`,
          name: item.name,
          studentClass: item.studentClass,
          time: (entry.timeFormatted || '').slice(0, 5),
          badge: 'TERLAMBAT',
          lateMinutes: entry.lateMinutes,
          detailText: `${entry.gateName || 'Gerbang'}${entry.lateMinutes ? ` • Terlambat ${entry.lateMinutes} menit` : ''}`,
          log: entry
        });
      }
    }

    const classSet = new Set<string>();
    allStudents.forEach((s) => {
      if (s.class) classSet.add(s.class);
    });
    studentLogs.forEach((l) => {
      if (l.studentClass) classSet.add(l.studentClass);
    });
    const classes = Array.from(classSet).sort((a, b) => a.localeCompare(b, 'id'));

    return {
      studentLogs,
      presentStudents,
      absentStudents,
      disciplineItems,
      classes
    };
  }, [allTodayLogs, allStudents, allTeachers, todayTickets]);
}

export function renderStudentStatusBadge(log: AttendanceRecord): React.ReactNode {
  if (log.status === 'PULANG_CEPAT' || log.isEarlyCheckout) {
    return (
      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap">
        Pulang Awal
      </span>
    );
  }
  if (log.status === 'PULANG' || log.type === 'PULANG') {
    return (
      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200 whitespace-nowrap">
        Sudah Pulang
      </span>
    );
  }
  if (log.status === 'TERLAMBAT') {
    return (
      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
        Terlambat{log.lateMinutes ? ` +${log.lateMinutes}m` : ''}
      </span>
    );
  }
  if (log.status === 'SAKIT' || log.status === 'IZIN') {
    return (
      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 whitespace-nowrap">
        {log.status}
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
      Tepat Waktu
    </span>
  );
}

interface StudentQuickListProps {
  mode: 'present' | 'absent' | 'discipline';
  data: StudentAttendanceSummaryData;
  searchQuery: string;
  classFilter: string;
  onPreviewLog?: (log: AttendanceRecord) => void;
}

/**
 * Daftar Siswa Cepat (Read-Only) untuk Guru Piket & Kesiswaan.
 */
export const StudentQuickList: React.FC<StudentQuickListProps> = ({
  mode,
  data,
  searchQuery,
  classFilter,
  onPreviewLog
}) => {
  const q = searchQuery.trim().toLowerCase();

  if (mode === 'present') {
    const filtered = data.presentStudents.filter((item) => {
      const matchCls = classFilter === 'ALL' || item.studentClass === classFilter;
      const matchQ =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.studentClass.toLowerCase().includes(q) ||
        (item.nisn && item.nisn.toLowerCase().includes(q));
      return matchCls && matchQ;
    });

    if (filtered.length === 0) {
      return (
        <div className="p-8 text-center rounded-2xl bg-white border border-slate-200/80 space-y-1.5">
          <UserCheck className="w-7 h-7 text-slate-300 mx-auto" />
          <p className="text-xs font-bold text-slate-600">Belum ada riwayat siswa masuk</p>
          <p className="text-[11px] text-slate-400">
            {q || classFilter !== 'ALL'
              ? 'Tidak ditemukan siswa sesuai kata kunci / filter kelas.'
              : 'Log kehadiran siswa hari ini akan muncul otomatis secara real-time.'}
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-2">
        {filtered.map((item) => (
          <div
            key={item.key}
            onClick={() => onPreviewLog && onPreviewLog(item.latestLog)}
            className="p-3 rounded-xl bg-white border border-slate-200/90 hover:border-emerald-300 shadow-2xs flex items-center justify-between gap-2.5 cursor-pointer transition-colors"
          >
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">{item.name}</div>
              <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5 truncate">
                <span className="font-semibold text-slate-600">{item.studentClass}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-0.5 truncate">
                  <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                  {item.latestLog.gateName || 'Gerbang'}
                </span>
              </div>
            </div>
            <div className="text-right shrink-0 space-y-1">
              <div className="text-xs font-mono font-bold text-slate-800 tabular-nums">
                {(item.latestLog.timeFormatted || '').slice(0, 5)}
              </div>
              <div>{renderStudentStatusBadge(item.latestLog)}</div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (mode === 'absent') {
    const filtered = data.absentStudents.filter((s) => {
      const matchCls = classFilter === 'ALL' || s.class === classFilter;
      const matchQ =
        !q ||
        s.name.toLowerCase().includes(q) ||
        (s.class || '').toLowerCase().includes(q) ||
        (s.nisn || '').toLowerCase().includes(q);
      return matchCls && matchQ;
    });

    return (
      <div className="space-y-2">
        <div className="px-3 py-2 rounded-xl bg-slate-100 border border-slate-200/80 text-[11px] text-slate-600 font-medium">
          Daftar read-only siswa aktif yang belum tercatat masuk hari ini ({filtered.length} siswa).
        </div>

        {filtered.length === 0 ? (
          <div className="p-8 text-center rounded-2xl bg-white border border-slate-200/80 space-y-1.5">
            <UserX className="w-7 h-7 text-emerald-400 mx-auto" />
            <p className="text-xs font-bold text-slate-700">Tidak ada siswa belum masuk</p>
            <p className="text-[11px] text-slate-400">
              {q || classFilter !== 'ALL'
                ? 'Semua siswa pada filter ini sudah tercatat hadir.'
                : 'Seluruh siswa aktif telah hadir hari ini.'}
            </p>
          </div>
        ) : (
          filtered.map((s) => (
            <div
              key={s.id}
              className="p-3 rounded-xl bg-white border border-slate-200/90 shadow-2xs flex items-center justify-between gap-2.5"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 truncate">{s.name}</div>
                <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                  {s.class || '-'}{s.nisn ? ` • NISN ${s.nisn}` : ''}
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200 shrink-0">
                Belum Masuk
              </span>
            </div>
          ))
        )}
      </div>
    );
  }

  // mode === 'discipline' (Terlambat & Izin Pulang Awal)
  const filtered = data.disciplineItems.filter((item) => {
    const matchCls = classFilter === 'ALL' || item.studentClass === classFilter;
    const matchQ =
      !q ||
      item.name.toLowerCase().includes(q) ||
      item.studentClass.toLowerCase().includes(q) ||
      item.detailText.toLowerCase().includes(q);
    return matchCls && matchQ;
  });

  if (filtered.length === 0) {
    return (
      <div className="p-8 text-center rounded-2xl bg-white border border-slate-200/80 space-y-1.5">
        <ShieldAlert className="w-7 h-7 text-emerald-400 mx-auto" />
        <p className="text-xs font-bold text-slate-700">Tidak ada catatan terlambat / pulang awal</p>
        <p className="text-[11px] text-slate-400">
          Catatan keterlambatan dan tiket izin pulang awal hari ini akan tampil di sini.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {filtered.map((item) => (
        <div
          key={item.key}
          onClick={() => item.log && onPreviewLog && onPreviewLog(item.log)}
          className={`p-3 rounded-xl bg-white border border-slate-200/90 shadow-2xs flex items-center justify-between gap-2.5 ${
            item.log ? 'cursor-pointer hover:border-amber-300 transition-colors' : ''
          }`}
        >
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-900 truncate">{item.name}</div>
            <div className="text-[11px] text-slate-500 mt-0.5 truncate">
              <span className="font-semibold text-slate-600">{item.studentClass}</span> •{' '}
              {item.detailText}
            </div>
          </div>
          <div className="text-right shrink-0 space-y-1">
            <div className="text-xs font-mono font-bold text-slate-800 tabular-nums inline-flex items-center gap-1 justify-end">
              <Clock className="w-3 h-3 text-slate-400" />
              {item.time}
            </div>
            <div>
              {item.badge === 'TIKET_AKTIF' ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 whitespace-nowrap">
                  <Ticket className="w-3 h-3" />
                  Tiket Aktif
                </span>
              ) : item.badge === 'PULANG_CEPAT' ? (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap">
                  Pulang Awal
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                  Terlambat{item.lateMinutes ? ` +${item.lateMinutes}m` : ''}
                </span>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};
