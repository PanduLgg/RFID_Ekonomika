import React, { useMemo, useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend
} from 'recharts';
import { AttendanceRecord, Student } from '../../types';
import { AttendanceStorage, isStudentAttendance } from '../../lib/storage';
import { formatChartDate, formatToDDMMYYYY } from '../../lib/dateUtils';
import { BarChart3, TrendingUp, Clock, Users } from 'lucide-react';

interface WeeklyAttendanceBarChartProps {
  records?: AttendanceRecord[];
  students?: Student[];
  className?: string;
  theme?: 'dark' | 'light';
}

interface DailyAttendancePoint {
  dateKey: string;
  displayDate: string;
  fullDate: string;
  onTime: number;
  late: number;
  totalPresent: number;
  totalStudents: number;
  percentage: number;
}

export const WeeklyAttendanceBarChart: React.FC<WeeklyAttendanceBarChartProps> = ({
  records: propRecords,
  students: propStudents,
  className = '',
  theme: propTheme
}) => {
  const [internalTheme, setInternalTheme] = useState<'dark' | 'light'>(() => AttendanceStorage.getTheme());
  const theme = propTheme || internalTheme;

  useEffect(() => {
    const handleSync = (e: any) => {
      if (e.detail?.type === 'THEME_CHANGED') {
        const next = e.detail?.payload || e.detail?.data;
        if (next === 'light' || next === 'dark') {
          setInternalTheme(next);
        }
      }
    };
    window.addEventListener('rfid_sync', handleSync);
    window.addEventListener('rfid_storage_sync', handleSync);
    return () => {
      window.removeEventListener('rfid_sync', handleSync);
      window.removeEventListener('rfid_storage_sync', handleSync);
    };
  }, []);

  const records = useMemo(() => {
    return propRecords || (typeof window !== 'undefined' ? AttendanceStorage.getAttendanceRecords() : []);
  }, [propRecords]);

  const students = useMemo(() => {
    return propStudents || (typeof window !== 'undefined' ? AttendanceStorage.getStudents() : []);
  }, [propStudents]);

  const totalStudents = students.length || 1;

  // Build 7-day data sequence ending today
  const chartData = useMemo<DailyAttendancePoint[]>(() => {
    const points: DailyAttendancePoint[] = [];
    const today = new Date();

    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const dateKey = `${year}-${month}-${day}`;
      const fullDate = formatToDDMMYYYY(dateKey);
      const displayDate = formatChartDate(dateKey);

      // Filter student attendance records for this dateKey
      const dayRecords = records.filter(r => {
        return isStudentAttendance(r, students) && r.dateFormatted === dateKey;
      });

      // Count unique students by entry status
      const studentMap = new Map<string, AttendanceRecord>();
      for (const rec of dayRecords) {
        const sId = rec.studentId || rec.rfidUid;
        if (!studentMap.has(sId)) {
          studentMap.set(sId, rec);
        } else if (rec.type === 'MASUK') {
          studentMap.set(sId, rec);
        }
      }

      let onTime = 0;
      let late = 0;

      for (const rec of studentMap.values()) {
        if (rec.status === 'TERLAMBAT' || rec.notes?.toLowerCase().includes('terlambat')) {
          late++;
        } else {
          onTime++;
        }
      }

      const totalPresent = onTime + late;
      const percentage = Math.min(100, Math.round((totalPresent / totalStudents) * 100));

      points.push({
        dateKey,
        displayDate,
        fullDate,
        onTime,
        late,
        totalPresent,
        totalStudents,
        percentage
      });
    }

    return points;
  }, [records, totalStudents]);

  // Summary statistics for the 7-day period
  const stats = useMemo(() => {
    const totalWeeklyPresent = chartData.reduce((acc, p) => acc + p.totalPresent, 0);
    const totalWeeklyLate = chartData.reduce((acc, p) => acc + p.late, 0);
    const avgPercentage = Math.round(
      chartData.reduce((acc, p) => acc + p.percentage, 0) / chartData.length
    );

    // Day with highest attendance
    const highestDay = [...chartData].sort((a, b) => b.totalPresent - a.totalPresent)[0];

    return {
      totalWeeklyPresent,
      totalWeeklyLate,
      avgPercentage,
      highestDate: highestDay ? `${highestDay.fullDate} (${highestDay.totalPresent} siswa)` : '-'
    };
  }, [chartData]);

  return (
    <div className={`ui-card p-5 space-y-4 ${className}`}>
      {/* Header and Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
              Tren Kehadiran Siswa 7 Hari Terakhir
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-md border bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700">
                DD-MM-YYYY
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Grafik batang bertumpuk membedakan hadir tepat waktu dan terlambat per hari
            </p>
          </div>
        </div>

        {/* Quick Micro Stat Chips */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span className="text-slate-500 dark:text-slate-400">Rata-rata:</span>
            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">{stats.avgPercentage}%</span>
          </div>
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
            <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span className="text-slate-500 dark:text-slate-400">Terlambat:</span>
            <span className="font-mono font-bold text-amber-700 dark:text-amber-400">{stats.totalWeeklyLate}</span>
          </div>
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
            <Users className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span className="text-slate-500 dark:text-slate-400">Puncak:</span>
            <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{stats.highestDate}</span>
          </div>
        </div>
      </div>

      {/* Recharts Stacked Bar Chart */}
      <div className="rounded-xl p-3 sm:p-4 bg-slate-50/50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800/80">
        <div className="h-64 sm:h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 20, right: 15, left: -10, bottom: 5 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={theme === 'light' ? '#E2E8F0' : '#334155'}
                opacity={0.8}
                vertical={false}
              />
              <XAxis
                dataKey="displayDate"
                stroke={theme === 'light' ? '#64748B' : '#94A3B8'}
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: theme === 'light' ? '#E2E8F0' : '#334155' }}
              />
              <YAxis
                stroke={theme === 'light' ? '#64748B' : '#94A3B8'}
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: theme === 'light' ? '#E2E8F0' : '#334155' }}
                allowDecimals={false}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const data = payload[0].payload as DailyAttendancePoint;
                    return (
                      <div className={`${theme === 'light' ? 'bg-white border-slate-200 text-slate-900 shadow-lg' : 'bg-[#151F32] border-slate-700 text-slate-100 shadow-xl'} border rounded-xl p-3.5 text-xs space-y-2 min-w-[200px]`}>
                        <div className="font-bold border-b border-slate-200 dark:border-slate-700 pb-1.5 flex justify-between items-center text-slate-900 dark:text-white">
                          <span>{data.fullDate}</span>
                          <span className="font-mono text-emerald-600 dark:text-emerald-400 font-extrabold">{data.percentage}%</span>
                        </div>
                        <div className="space-y-1.5">
                          <div className="flex justify-between items-center text-slate-700 dark:text-slate-300">
                            <span className="flex items-center gap-1.5">
                              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                              Tepat Waktu:
                            </span>
                            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">{data.onTime} siswa</span>
                          </div>
                          <div className="flex justify-between items-center text-slate-700 dark:text-slate-300">
                            <span className="flex items-center gap-1.5">
                              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
                              Terlambat:
                            </span>
                            <span className="font-mono font-bold text-amber-600 dark:text-amber-400">{data.late} siswa</span>
                          </div>
                          <div className="flex justify-between items-center border-t border-slate-200 dark:border-slate-700/80 pt-1.5 text-slate-500 dark:text-slate-400">
                            <span>Total Hadir:</span>
                            <span className="font-mono font-bold text-slate-900 dark:text-white">{data.totalPresent} / {data.totalStudents}</span>
                          </div>
                        </div>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <Legend
                verticalAlign="top"
                align="right"
                iconType="circle"
                wrapperStyle={{ paddingBottom: '12px', fontSize: '11px' }}
                formatter={(val) => (
                  <span className="text-slate-700 dark:text-slate-300 font-medium text-xs mr-2">
                    {val}
                  </span>
                )}
              />
              <Bar
                dataKey="onTime"
                name="Tepat Waktu"
                stackId="attendance"
                fill="#10b981"
                radius={[0, 0, 0, 0]}
              />
              <Bar
                dataKey="late"
                name="Terlambat"
                stackId="attendance"
                fill="#f59e0b"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
