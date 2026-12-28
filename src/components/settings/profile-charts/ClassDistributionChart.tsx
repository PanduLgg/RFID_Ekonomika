import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ChartPalette } from '../../../hooks/useChartTheme';
import { ClassStatRow } from '../../../lib/schoolStatsUtils';

interface ClassDistributionChartProps {
  data: ClassStatRow[];
  majorColorMap: Record<string, string>;
  palette: ChartPalette;
  animKey: number;
  onShowTooltip: (e: React.MouseEvent, content: React.ReactNode) => void;
  onMoveTooltip: (e: React.MouseEvent) => void;
  onHideTooltip: () => void;
}

const EXPO_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];
const SOFT_SPRING: [number, number, number, number] = [0.34, 1.4, 0.64, 1];

export const ClassDistributionChart: React.FC<ClassDistributionChartProps> = ({
  data,
  majorColorMap,
  palette,
  animKey,
  onShowTooltip,
  onMoveTooltip,
  onHideTooltip
}) => {
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const [hoveredClass, setHoveredClass] = useState<string | null>(null);

  const maxTotal = useMemo(() => Math.max(10, ...data.map((r) => r.total)), [data]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 14, scale: 0.992 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.6, ease: EXPO_OUT, delay: 0.16 }}
      className="ui-card p-4 sm:p-5 flex flex-col justify-between"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Distribusi Rombel / Kelas
            </h4>
            <span
              className="px-2 py-0.5 rounded-full text-xs font-mono font-bold"
              style={{
                backgroundColor: `${palette.amber}1f`,
                color: palette.amber
              }}
            >
              {data.length} Rombel
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Tampilan 2 kolom ringkas • Hover untuk detail L/P &amp; RFID
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-100/80 dark:bg-slate-800/70 p-0.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setView('chart')}
            className="px-2.5 py-1 rounded-md transition-all duration-200 cursor-pointer"
            style={
              view === 'chart'
                ? { backgroundColor: palette.blue, color: '#ffffff' }
                : { color: palette.textMuted }
            }
          >
            Grafik
          </button>
          <button
            type="button"
            onClick={() => setView('table')}
            className="px-2.5 py-1 rounded-md transition-all duration-200 cursor-pointer"
            style={
              view === 'table'
                ? { backgroundColor: palette.blue, color: '#ffffff' }
                : { color: palette.textMuted }
            }
          >
            Tabel
          </button>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="h-56 flex items-center justify-center text-xs text-slate-400 dark:text-slate-500">
          Tidak ada rombel pada filter ini.
        </div>
      ) : view === 'table' ? (
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden my-auto">
          <div className="max-h-64 overflow-y-auto slim-scrollbar">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 uppercase text-[11px] font-semibold border-b border-slate-200 dark:border-slate-800 sticky top-0">
                <tr>
                  <th className="py-2 px-3">Rombel</th>
                  <th className="py-2 px-2 text-center">Jurusan</th>
                  <th className="py-2 px-2 text-center">Total</th>
                  <th className="py-2 px-2 text-center">L / P</th>
                  <th className="py-2 px-2 text-center">RFID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 bg-white dark:bg-[#151F32]">
                {data.map((row) => {
                  const col = majorColorMap[row.major] || palette.blue;
                  return (
                    <tr key={row.className} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2 px-3 font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: col }}
                        />
                        <span>{row.className}</span>
                      </td>
                      <td className="py-2 px-2 text-center font-bold" style={{ color: col }}>
                        {row.major}
                      </td>
                      <td className="py-2 px-2 text-center font-mono font-bold text-slate-900 dark:text-white">
                        {row.total}
                      </td>
                      <td className="py-2 px-2 text-center font-mono text-slate-600 dark:text-slate-300">
                        {row.male}/{row.female}
                      </td>
                      <td
                        className="py-2 px-2 text-center font-mono font-bold"
                        style={{ color: palette.emerald }}
                      >
                        {row.rfid}/{row.total}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto slim-scrollbar pr-0.5 my-auto">
          {data.map((row, idx) => {
            const col = majorColorMap[row.major] || palette.blue;
            const scale = maxTotal > 0 ? row.total / maxTotal : 0;
            const rfidPct = row.total ? Math.round((row.rfid / row.total) * 100) : 0;
            const isHovered = hoveredClass === row.className;

            return (
              <motion.div
                key={row.className}
                whileHover={{ y: -1.5 }}
                transition={{ duration: 0.22, ease: SOFT_SPRING }}
                onMouseEnter={(e) => {
                  setHoveredClass(row.className);
                  onShowTooltip(
                    e,
                    <div>
                      <div
                        className="font-bold pb-1 mb-1 border-b flex items-center justify-between gap-3"
                        style={{ borderColor: palette.grid }}
                      >
                        <span>{row.className}</span>
                        <span
                          className="px-1.5 py-0.5 rounded text-xs"
                          style={{ backgroundColor: `${col}22`, color: col }}
                        >
                          {row.major}
                        </span>
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between gap-4">
                          <span style={{ color: palette.textMuted }}>Total Siswa:</span>
                          <strong className="font-mono">{row.total} siswa</strong>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span style={{ color: palette.textMuted }}>Laki-laki / Perempuan:</span>
                          <strong className="font-mono">
                            {row.male} L / {row.female} P
                          </strong>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span style={{ color: palette.textMuted }}>Kartu RFID Aktif:</span>
                          <strong className="font-mono" style={{ color: palette.emerald }}>
                            {row.rfid}/{row.total} ({rfidPct}%)
                          </strong>
                        </div>
                      </div>
                    </div>
                  );
                }}
                onMouseMove={onMoveTooltip}
                onMouseLeave={() => {
                  setHoveredClass(null);
                  onHideTooltip();
                }}
                className="cursor-pointer px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/75 dark:bg-slate-800/50 transition-colors"
                style={{
                  borderColor: isHovered ? col : undefined
                }}
              >
                <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                  <span className="font-bold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: col }}
                    />
                    <span className="truncate">{row.className}</span>
                  </span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white shrink-0">
                    {row.total}
                  </span>
                </div>
                <div
                  className="w-full h-2 rounded-full overflow-hidden"
                  style={{ backgroundColor: palette.trackBg }}
                >
                  <motion.div
                    key={`${animKey}-${row.className}`}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: scale }}
                    transition={{
                      duration: 0.85,
                      ease: EXPO_OUT,
                      delay: Math.min(idx * 0.035, 0.45)
                    }}
                    className="h-full w-full rounded-full origin-left"
                    style={{ backgroundColor: col }}
                  />
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
};
