import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ChartPalette } from '../../../hooks/useChartTheme';
import { MajorStatItem } from '../../../lib/schoolStatsUtils';

interface StudentsByMajorChartProps {
  data: MajorStatItem[];
  rfidStudents: number;
  totalFilteredStudents: number;
  rfidPercentage: number;
  activeMajor: string;
  majorColorMap: Record<string, string>;
  onSelectMajor: (major: string) => void;
  palette: ChartPalette;
  animKey: number;
  onShowTooltip: (e: React.MouseEvent, content: React.ReactNode) => void;
  onMoveTooltip: (e: React.MouseEvent) => void;
  onHideTooltip: () => void;
}

const EXPO_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];
const SOFT_SPRING: [number, number, number, number] = [0.34, 1.4, 0.64, 1];

export const StudentsByMajorChart: React.FC<StudentsByMajorChartProps> = ({
  data,
  rfidStudents,
  totalFilteredStudents,
  rfidPercentage,
  activeMajor,
  majorColorMap,
  onSelectMajor,
  palette,
  animKey,
  onShowTooltip,
  onMoveTooltip,
  onHideTooltip
}) => {
  const [hoveredMajor, setHoveredMajor] = useState<string | null>(null);

  const size = 196;
  const cx = size / 2;
  const cy = size / 2;
  const r = 68;
  const baseStrokeW = 24;
  const circ = 2 * Math.PI * r;

  const { slices, grandTotal } = useMemo(() => {
    const total = data.reduce((sum, item) => sum + item.total, 0);
    const denom = total || 1;
    let offset = 0;
    const computed = data.map((item, idx) => {
      const frac = item.total / denom;
      const dash = frac * circ;
      const gap = data.length > 1 ? 3 : 0;
      const slice = {
        ...item,
        color: majorColorMap[item.major] || palette.series[idx % palette.series.length],
        dash: Math.max(0, dash - gap),
        offset
      };
      offset += dash;
      return slice;
    });
    return { slices: computed, grandTotal: total };
  }, [data, circ, majorColorMap, palette.series]);

  const focused = hoveredMajor
    ? slices.find((s) => s.major === hoveredMajor)
    : activeMajor !== 'ALL'
      ? slices.find((s) => s.major === activeMajor)
      : null;

  const renderTooltip = (s: (typeof slices)[number]) => (
    <div>
      <div
        className="font-bold pb-1 mb-1 border-b flex items-center gap-2"
        style={{ borderColor: palette.grid }}
      >
        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
        <span>Jurusan {s.major}</span>
      </div>
      <div className="space-y-1">
        <div className="flex justify-between gap-4">
          <span style={{ color: palette.textMuted }}>Total Siswa:</span>
          <strong className="font-mono">
            {s.total} ({s.percentage}%)
          </strong>
        </div>
        <div className="flex justify-between gap-4">
          <span style={{ color: palette.textMuted }}>L / P:</span>
          <strong className="font-mono">
            {s.male} L / {s.female} P
          </strong>
        </div>
        <div className="flex justify-between gap-4">
          <span style={{ color: palette.textMuted }}>Rombel:</span>
          <strong className="font-mono">{s.rombel} kelas</strong>
        </div>
      </div>
    </div>
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 14, scale: 0.992 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.6, ease: EXPO_OUT, delay: 0.1 }}
      className="ui-card p-4 sm:p-5 flex flex-col justify-between"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Sebaran Siswa per Jurusan
            </h4>
            <span
              className="px-2 py-0.5 rounded-full text-xs font-mono font-bold"
              style={{
                backgroundColor: `${palette.violet}1f`,
                color: palette.violet
              }}
            >
              {slices.length} Jurusan
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Hover segmen/legend untuk detail • Klik untuk filter jurusan
          </p>
        </div>
      </div>

      {slices.length === 0 ? (
        <div className="h-56 flex items-center justify-center text-xs text-slate-400 dark:text-slate-500">
          Belum ada data jurusan.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center my-auto py-1">
          {/* Interactive Animated Donut */}
          <div className="flex items-center justify-center">
            <svg
              width={size}
              height={size}
              viewBox={`0 0 ${size} ${size}`}
              role="img"
              aria-label="Grafik Donat Sebaran Siswa per Jurusan"
            >
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke={palette.trackBg}
                strokeWidth={baseStrokeW}
                opacity={0.35}
              />
              <g transform={`rotate(-90 ${cx} ${cy})`}>
                {slices.map((s, idx) => {
                  const isHovered = hoveredMajor === s.major;
                  const isSelected = activeMajor === s.major;
                  const isDimmed = hoveredMajor
                    ? !isHovered
                    : activeMajor !== 'ALL' && !isSelected;

                  return (
                    <motion.circle
                      key={`${animKey}-${s.major}`}
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill="none"
                      stroke={s.color}
                      strokeDashoffset={-s.offset}
                      initial={{ strokeDasharray: `0 ${circ}`, strokeWidth: baseStrokeW, opacity: 1 }}
                      animate={{
                        strokeDasharray: `${s.dash} ${circ}`,
                        strokeWidth: isHovered ? baseStrokeW + 6 : isSelected ? baseStrokeW + 4 : baseStrokeW,
                        opacity: isDimmed ? 0.3 : 1
                      }}
                      transition={{
                        strokeDasharray: { duration: 0.9, ease: EXPO_OUT, delay: idx * 0.07 },
                        strokeWidth: { duration: 0.32, ease: SOFT_SPRING },
                        opacity: { duration: 0.24, ease: 'easeOut' }
                      }}
                      className="cursor-pointer"
                      onMouseEnter={(e) => {
                        setHoveredMajor(s.major);
                        onShowTooltip(e, renderTooltip(s));
                      }}
                      onMouseMove={onMoveTooltip}
                      onMouseLeave={() => {
                        setHoveredMajor(null);
                        onHideTooltip();
                      }}
                      onClick={() => onSelectMajor(activeMajor === s.major ? 'ALL' : s.major)}
                    />
                  );
                })}
              </g>

              <text
                x={cx}
                y={cy - 14}
                textAnchor="middle"
                fill={focused ? focused.color : palette.textMuted}
                fontSize={12}
                fontWeight={700}
              >
                {focused ? (focused.major.length > 10 ? focused.major.slice(0, 10) + '…' : focused.major) : 'TOTAL'}
              </text>
              <text
                x={cx}
                y={cy + 10}
                textAnchor="middle"
                fill={palette.text}
                fontSize={24}
                fontWeight={900}
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {focused ? focused.total : grandTotal}
              </text>
              <text
                x={cx}
                y={cy + 27}
                textAnchor="middle"
                fill={palette.textMuted}
                fontSize={12}
              >
                {focused ? `${focused.percentage}% (${focused.rombel} kls)` : `${slices.length} jurusan`}
              </text>
            </svg>
          </div>

          {/* Interactive Legend with GPU scaleX bars */}
          <div className="space-y-2 max-h-56 overflow-y-auto slim-scrollbar pr-0.5">
            {slices.map((s, idx) => {
              const isHighlighted = hoveredMajor === s.major || activeMajor === s.major;
              return (
                <motion.button
                  key={s.major}
                  type="button"
                  whileHover={{ y: -1.5 }}
                  transition={{ duration: 0.22, ease: SOFT_SPRING }}
                  onMouseEnter={(e) => {
                    setHoveredMajor(s.major);
                    onShowTooltip(e, renderTooltip(s));
                  }}
                  onMouseMove={onMoveTooltip}
                  onMouseLeave={() => {
                    setHoveredMajor(null);
                    onHideTooltip();
                  }}
                  onClick={() => onSelectMajor(activeMajor === s.major ? 'ALL' : s.major)}
                  className="w-full text-left px-3 py-2 rounded-xl border bg-slate-50/75 dark:bg-slate-800/50 cursor-pointer transition-colors"
                  style={{
                    borderColor: isHighlighted ? s.color : undefined
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-xs mb-1">
                    <span className="font-bold text-slate-900 dark:text-white flex items-center gap-2 truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: s.color }}
                      />
                      <span className="truncate">{s.major}</span>
                    </span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white shrink-0">
                      {s.total}{' '}
                      <span className="text-slate-500 dark:text-slate-400 font-normal">
                        ({s.percentage}%)
                      </span>
                    </span>
                  </div>
                  <div
                    className="w-full h-1.5 rounded-full overflow-hidden"
                    style={{ backgroundColor: palette.trackBg }}
                  >
                    <motion.div
                      key={`${animKey}-${s.major}-bar`}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: s.percentage / 100 }}
                      transition={{ duration: 0.85, ease: EXPO_OUT, delay: idx * 0.06 }}
                      className="h-full w-full rounded-full origin-left"
                      style={{ backgroundColor: s.color }}
                    />
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span>
          RFID Siswa Aktif:{' '}
          <strong className="font-mono" style={{ color: palette.emerald }}>
            {rfidStudents}/{totalFilteredStudents} ({rfidPercentage}%)
          </strong>
        </span>
        <span>Klik jurusan = Toggle Filter</span>
      </div>
    </motion.div>
  );
};
