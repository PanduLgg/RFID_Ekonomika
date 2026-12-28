import React, { useId, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  LabelList
} from 'recharts';
import { motion } from 'motion/react';
import { ChartPalette } from '../../../hooks/useChartTheme';
import { GradeStatItem } from '../../../lib/schoolStatsUtils';

interface StudentsByGradeChartProps {
  data: GradeStatItem[];
  totalFilteredStudents: number;
  activeGrade: string;
  onSelectGrade: (grade: string) => void;
  palette: ChartPalette;
  animKey: number;
}

const EXPO_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const StudentsByGradeChart: React.FC<StudentsByGradeChartProps> = ({
  data,
  totalFilteredStudents,
  activeGrade,
  onSelectGrade,
  palette,
  animKey
}) => {
  const [mode, setMode] = useState<'gender' | 'rombel'>('gender');
  const uid = useId().replace(/:/g, '');

  const handleBarClick = (entry: any) => {
    const grade = entry?.grade || entry?.payload?.grade;
    if (!grade) return;
    onSelectGrade(activeGrade === grade ? 'ALL' : grade);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 14, scale: 0.992 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.6, ease: EXPO_OUT, delay: 0.04 }}
      className="ui-card p-4 sm:p-5 flex flex-col justify-between"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Jumlah Siswa per Tingkat
            </h4>
            <span
              className="px-2 py-0.5 rounded-full text-xs font-mono font-bold"
              style={{
                backgroundColor: `${palette.blue}1f`,
                color: palette.blue
              }}
            >
              {totalFilteredStudents} Siswa
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Hover untuk rincian • Klik batang untuk filter tingkat
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-100/80 dark:bg-slate-800/70 p-0.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMode('gender')}
            className="px-2.5 py-1 rounded-md transition-all duration-200 cursor-pointer"
            style={
              mode === 'gender'
                ? { backgroundColor: palette.blue, color: '#ffffff' }
                : { color: palette.textMuted }
            }
          >
            Gender L/P
          </button>
          <button
            type="button"
            onClick={() => setMode('rombel')}
            className="px-2.5 py-1 rounded-md transition-all duration-200 cursor-pointer"
            style={
              mode === 'rombel'
                ? { backgroundColor: palette.blue, color: '#ffffff' }
                : { color: palette.textMuted }
            }
          >
            Total &amp; Rombel
          </button>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="h-56 flex items-center justify-center text-xs text-slate-400 dark:text-slate-500">
          Belum ada data tingkat kelas.
        </div>
      ) : (
        <div className="h-56 sm:h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              key={`${animKey}-${mode}-${palette.mode}`}
              data={data}
              margin={{ top: 24, right: 14, left: -14, bottom: 4 }}
              barCategoryGap="28%"
            >
              <defs>
                <linearGradient id={`gradBlue-${uid}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={palette.blue} stopOpacity={1} />
                  <stop offset="100%" stopColor={palette.blue} stopOpacity={0.72} />
                </linearGradient>
                <linearGradient id={`gradRose-${uid}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={palette.rose} stopOpacity={1} />
                  <stop offset="100%" stopColor={palette.rose} stopOpacity={0.78} />
                </linearGradient>
                <linearGradient id={`gradViolet-${uid}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={palette.violet} stopOpacity={1} />
                  <stop offset="100%" stopColor={palette.blue} stopOpacity={0.78} />
                </linearGradient>
              </defs>

              <CartesianGrid
                strokeDasharray="4 4"
                stroke={palette.grid}
                vertical={false}
              />
              <XAxis
                dataKey="label"
                stroke={palette.axis}
                fontSize={12}
                tickLine={false}
                axisLine={{ stroke: palette.grid }}
              />
              <YAxis
                stroke={palette.axis}
                fontSize={12}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip
                cursor={{ fill: palette.hoverBand, radius: 10 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const item = payload[0].payload as GradeStatItem;
                  const rfidPct = item.total ? Math.round((item.rfid / item.total) * 100) : 0;
                  return (
                    <div
                      className="rounded-xl p-3 text-xs min-w-[195px] backdrop-blur-md"
                      style={{
                        backgroundColor: palette.tooltipBg,
                        border: `1px solid ${palette.tooltipBorder}`,
                        color: palette.text,
                        boxShadow:
                          palette.mode === 'dark'
                            ? '0 16px 34px -8px rgba(0, 0, 0, 0.55)'
                            : '0 12px 28px -6px rgba(15, 23, 42, 0.16)'
                      }}
                    >
                      <div
                        className="font-bold pb-1.5 mb-1.5 flex items-center justify-between gap-4 border-b"
                        style={{ borderColor: palette.grid }}
                      >
                        <span>{item.label}</span>
                        <span className="font-mono font-extrabold" style={{ color: palette.blue }}>
                          {item.total} siswa
                        </span>
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between gap-4">
                          <span style={{ color: palette.textMuted }}>Laki-laki:</span>
                          <strong className="font-mono">{item.male}</strong>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span style={{ color: palette.textMuted }}>Perempuan:</span>
                          <strong className="font-mono">{item.female}</strong>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span style={{ color: palette.textMuted }}>Jumlah Rombel:</span>
                          <strong className="font-mono">{item.rombel} kelas</strong>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span style={{ color: palette.textMuted }}>RFID Aktif:</span>
                          <strong className="font-mono" style={{ color: palette.emerald }}>
                            {item.rfid}/{item.total} ({rfidPct}%)
                          </strong>
                        </div>
                      </div>
                    </div>
                  );
                }}
              />

              {mode === 'gender' ? (
                <>
                  <Bar
                    dataKey="male"
                    name="Laki-laki"
                    stackId="grade"
                    maxBarSize={58}
                    radius={[0, 0, 4, 4]}
                    isAnimationActive={true}
                    animationDuration={820}
                    animationEasing="ease-out"
                    onClick={handleBarClick}
                    className="cursor-pointer"
                  >
                    {data.map((entry) => (
                      <Cell
                        key={`m-${entry.grade}`}
                        fill={`url(#gradBlue-${uid})`}
                        fillOpacity={activeGrade !== 'ALL' && activeGrade !== entry.grade ? 0.3 : 1}
                      />
                    ))}
                  </Bar>
                  <Bar
                    dataKey="female"
                    name="Perempuan"
                    stackId="grade"
                    maxBarSize={58}
                    radius={[7, 7, 0, 0]}
                    isAnimationActive={true}
                    animationDuration={920}
                    animationEasing="ease-out"
                    onClick={handleBarClick}
                    className="cursor-pointer"
                  >
                    {data.map((entry) => (
                      <Cell
                        key={`f-${entry.grade}`}
                        fill={`url(#gradRose-${uid})`}
                        fillOpacity={activeGrade !== 'ALL' && activeGrade !== entry.grade ? 0.3 : 1}
                      />
                    ))}
                    <LabelList
                      dataKey="total"
                      position="top"
                      fill={palette.text}
                      fontSize={12}
                      fontWeight={800}
                    />
                  </Bar>
                </>
              ) : (
                <Bar
                  dataKey="total"
                  name="Total Siswa"
                  maxBarSize={58}
                  radius={[8, 8, 4, 4]}
                  isAnimationActive={true}
                  animationDuration={860}
                  animationEasing="ease-out"
                  onClick={handleBarClick}
                  className="cursor-pointer"
                >
                  {data.map((entry) => (
                    <Cell
                      key={`t-${entry.grade}`}
                      fill={`url(#gradViolet-${uid})`}
                      fillOpacity={activeGrade !== 'ALL' && activeGrade !== entry.grade ? 0.3 : 1}
                    />
                  ))}
                  <LabelList
                    dataKey="total"
                    position="top"
                    fill={palette.text}
                    fontSize={12}
                    fontWeight={800}
                    formatter={(value: unknown, ...rest: unknown[]) => {
                      const idx = typeof rest[0] === 'number' ? rest[0] : -1;
                      const rombel = idx >= 0 ? data[idx]?.rombel : undefined;
                      return rombel !== undefined ? `${value} (${rombel} kls)` : String(value ?? '');
                    }}
                  />
                </Bar>
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        {mode === 'gender' ? (
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: palette.blue }} />
              Laki-laki
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: palette.rose }} />
              Perempuan
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: palette.violet }} />
            Total Siswa &amp; Rombel per Tingkat
          </div>
        )}
        <span>Klik batang = Filter Tingkat</span>
      </div>
    </motion.div>
  );
};
