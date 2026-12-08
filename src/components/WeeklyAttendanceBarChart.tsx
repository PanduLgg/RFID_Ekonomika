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
import { AttendanceRecord, Student } from '../types';
import { AttendanceStorage } from '../lib/storage';
import { formatChartDate, formatToDDMMYYYY } from '../lib/dateUtils';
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
        const isStudent = r.userType === 'STUDENT' || (!r.userType && !r.teacherId);
        return isStudent && r.dateFormatted === dateKey;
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
    <div className={`card-container space-y-4 ${className} ${theme === 'light' ? 'bg-white border-slate-200 text-slate-900 shadow-xs' : 'bg-[#18181b] border-zinc-800 text-white'}`}>
      {/* Header and Title */}
      <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3 ${theme === 'light' ? 'border-slate-200' : 'border-zinc-800'}`}>
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 border ${theme === 'light' ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'}`}>
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h3 className={`text-sm sm:text-base font-bold tracking-tight flex items-center gap-2 ${theme === 'light' ? 'text-slate-900' : 'text-white'}`}>
              Tren Kehadiran Siswa 7 Hari Terakhir
              <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${theme === 'light' ? 'bg-slate-100 text-slate-600 border-slate-200' : 'bg-zinc-800 text-zinc-300 border-zinc-700'}`}>
                DD-MM-YYYY
              </span>
            </h3>
            <p className={`text-xs ${theme === 'light' ? 'text-slate-500' : 'text-zinc-400'}`}>
              Grafik batang bertumpuk membedakan hadir tepat waktu dan terlambat per hari
            </p>
          </div>
        </div>

        {/* Quick Micro Stat Chips */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs border ${theme === 'light' ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-zinc-900 border-zinc-800 text-zinc-300'}`}>
            <TrendingUp className={`w-3.5 h-3.5 ${theme === 'light' ? 'text-emerald-600' : 'text-emerald-400'}`} />
            <span className={theme === 'light' ? 'text-slate-500' : 'text-zinc-400'}>Rata-rata:</span>
            <span className={`font-mono font-bold ${theme === 'light' ? 'text-emerald-700' : 'text-emerald-300'}`}>{stats.avgPercentage}%</span>
          </div>
          <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs border ${theme === 'light' ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-zinc-900 border-zinc-800 text-zinc-300'}`}>
            <Clock className={`w-3.5 h-3.5 ${theme === 'light' ? 'text-amber-600' : 'text-amber-400'}`} />
            <span className={theme === 'light' ? 'text-slate-500' : 'text-zinc-400'}>Terlambat:</span>
            <span className={`font-mono font-bold ${theme === 'light' ? 'text-amber-700' : 'text-amber-300'}`}>{stats.totalWeeklyLate}</span>
          </div>
          <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs border ${theme === 'light' ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-zinc-900 border-zinc-800 text-zinc-300'}`}>
            <Users className={`w-3.5 h-3.5 ${theme === 'light' ? 'text-blue-600' : 'text-blue-400'}`} />
            <span className={theme === 'light' ? 'text-slate-500' : 'text-zinc-400'}>Puncak:</span>
            <span className={`font-mono font-bold ${theme === 'light' ? 'text-slate-800' : 'text-zinc-200'}`}>{stats.highestDate}</span>
          </div>
        </div>
      </div>

      {/* Recharts Stacked Bar Chart */}
      <div className={`border rounded-lg p-3 sm:p-4 ${theme === 'light' ? 'bg-white border-slate-200 shadow-xs' : 'bg-[#18181b] border-zinc-800'}`}>
        <div className="h-64 sm:h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 20, right: 15, left: -10, bottom: 5 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={theme === 'light' ? '#e7e5e4' : '#27272a'}
                opacity={theme === 'light' ? 0.7 : 0.6}
                vertical={false}
              />
              <XAxis
                dataKey="displayDate"
                stroke={theme === 'light' ? '#78716c' : '#71717a'}
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: theme === 'light' ? '#e7e5e4' : '#27272a' }}
              />
              <YAxis
                stroke={theme === 'light' ? '#78716c' : '#71717a'}
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: theme === 'light' ? '#e7e5e4' : '#27272a' }}
                allowDecimals={false}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const data = payload[0].payload as DailyAttendancePoint;
                    return (
                      <div className={`${theme === 'light' ? 'bg-white/95 border-stone-200 text-stone-900 shadow-md' : 'bg-zinc-900/95 border-zinc-700 text-zinc-100 shadow-xl'} border rounded-lg p-3 text-xs space-y-1.5 min-w-[190px]`}>
                        <div className={`font-bold border-b pb-1 flex justify-between items-center ${theme === 'light' ? 'text-stone-900 border-stone-200' : 'text-zinc-200 border-zinc-800'}`}>
                          <span>{data.fullDate}</span>
                          <span className="font-mono text-emerald-500 font-extrabold">{data.percentage}%</span>
                        </div>
                        <div className="space-y-1">
                          <div className={`flex justify-between items-center ${theme === 'light' ? 'text-stone-700' : 'text-zinc-300'}`}>
                            <span className="flex items-center gap-1.5">
                              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" />
                              Tepat Waktu:
                            </span>
                            <span className="font-mono font-bold text-emerald-500">{data.onTime} siswa</span>
                          </div>
                          <div className={`flex justify-between items-center ${theme === 'light' ? 'text-stone-700' : 'text-zinc-300'}`}>
                            <span className="flex items-center gap-1.5">
                              <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
                              Terlambat:
                            </span>
                            <span className="font-mono font-bold text-amber-500">{data.late} siswa</span>
                          </div>
                          <div className={`flex justify-between items-center border-t pt-1 ${theme === 'light' ? 'text-stone-500 border-stone-200' : 'text-zinc-400 border-zinc-800'}`}>
                            <span>Total Hadir:</span>
                            <span className={`font-mono font-bold ${theme === 'light' ? 'text-stone-900' : 'text-white'}`}>{data.totalPresent} / {data.totalStudents}</span>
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
                  <span className={`${theme === 'light' ? 'text-stone-700' : 'text-zinc-300'} font-medium text-xs mr-2`}>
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
