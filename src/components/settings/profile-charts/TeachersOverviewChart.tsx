import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ChartPalette } from '../../../hooks/useChartTheme';
import { TeacherAnalytics } from '../../../lib/schoolStatsUtils';

interface TeachersOverviewChartProps {
  data: TeacherAnalytics;
  palette: ChartPalette;
  animKey: number;
  onShowTooltip: (e: React.MouseEvent, content: React.ReactNode) => void;
  onMoveTooltip: (e: React.MouseEvent) => void;
  onHideTooltip: () => void;
}

const EXPO_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];
const SOFT_SPRING: [number, number, number, number] = [0.34, 1.4, 0.64, 1];

export const TeachersOverviewChart: React.FC<TeachersOverviewChartProps> = ({
  data,
  palette,
  animKey,
  onShowTooltip,
  onMoveTooltip,
  onHideTooltip
}) => {
  const [hoveredGender, setHoveredGender] = useState<'L' | 'P' | null>(null);
  const [hoveredRole, setHoveredRole] = useState<string | null>(null);

  const size = 168;
  const cx = size / 2;
  const cy = size / 2;
  const r = 58;
  const baseStrokeW = 21;
  const circ = 2 * Math.PI * r;

  const genderSlices = useMemo(() => {
    const knownGenderTotal = data.male + data.female;
    const denom = knownGenderTotal || 1;
    const maleFrac = data.male / denom;
    const femaleFrac = data.female / denom;
    const hasBoth = data.male > 0 && data.female > 0;
    const gap = hasBoth ? 3 : 0;

    const maleDash = Math.max(0, maleFrac * circ - gap);
    const femaleDash = Math.max(0, femaleFrac * circ - gap);

    return [
      {
        key: 'L' as const,
        label: 'Guru Laki-laki',
        short: 'LAKI-LAKI',
        count: data.male,
        pct: knownGenderTotal ? Math.round((data.male / knownGenderTotal) * 100) : 0,
        color: palette.blue,
        dash: maleDash,
        offset: 0
      },
      {
        key: 'P' as const,
        label: 'Guru Perempuan',
        short: 'PEREMPUAN',
        count: data.female,
        pct: knownGenderTotal ? Math.round((data.female / knownGenderTotal) * 100) : 0,
        color: palette.rose,
        dash: femaleDash,
        offset: maleDash + gap
      }
    ].filter((s) => s.count > 0);
  }, [data.male, data.female, circ, palette.blue, palette.rose]);

  const roleColorMap: Record<string, string> = {
    general: palette.blue,
    productive: palette.cyan,
    leadership: palette.amber,
    kaprog: palette.violet,
    staff: palette.emerald
  };

  const maxCategoryCount = useMemo(
    () => Math.max(1, ...data.categories.map((c) => c.count)),
    [data.categories]
  );

  const focusedGender = hoveredGender
    ? genderSlices.find((s) => s.key === hoveredGender)
    : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 14, scale: 0.992 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.6, ease: EXPO_OUT, delay: 0.22 }}
      className="ui-card p-4 sm:p-5 flex flex-col justify-between"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Visualisasi Guru &amp; PTK
            </h4>
            <span
              className="px-2 py-0.5 rounded-full text-xs font-mono font-bold"
              style={{
                backgroundColor: `${palette.emerald}1f`,
                color: palette.emerald
              }}
            >
              {data.total} PTK
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Komposisi gender, RFID aktif &amp; kategori jabatan
          </p>
        </div>

        <span
          className="px-2.5 py-1 rounded-full text-xs font-mono font-bold"
          style={{
            backgroundColor: `${palette.cyan}1f`,
            color: palette.cyan
          }}
        >
          Rasio 1 : {data.studentToTeacherRatio}
        </span>
      </div>

      {data.total === 0 ? (
        <div className="h-56 flex items-center justify-center text-xs text-slate-400 dark:text-slate-500">
          Belum ada data guru / PTK.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center my-auto">
          {/* Left: Animated Donut Gender & RFID */}
          <div className="sm:col-span-5 flex flex-col items-center gap-2.5">
            <svg
              width={size}
              height={size}
              viewBox={`0 0 ${size} ${size}`}
              role="img"
              aria-label="Grafik Donat Komposisi Guru & PTK"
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
                {genderSlices.map((s, idx) => {
                  const isHovered = hoveredGender === s.key;
                  const isDimmed = hoveredGender !== null && !isHovered;

                  return (
                    <motion.circle
                      key={`${animKey}-t-${s.key}`}
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill="none"
                      stroke={s.color}
                      strokeDashoffset={-s.offset}
                      initial={{ strokeDasharray: `0 ${circ}`, strokeWidth: baseStrokeW, opacity: 1 }}
                      animate={{
                        strokeDasharray: `${s.dash} ${circ}`,
                        strokeWidth: isHovered ? baseStrokeW + 5 : baseStrokeW,
                        opacity: isDimmed ? 0.32 : 1
                      }}
                      transition={{
                        strokeDasharray: { duration: 0.9, ease: EXPO_OUT, delay: idx * 0.1 },
                        strokeWidth: { duration: 0.32, ease: SOFT_SPRING },
                        opacity: { duration: 0.24, ease: 'easeOut' }
                      }}
                      className="cursor-pointer"
                      onMouseEnter={(e) => {
                        setHoveredGender(s.key);
                        onShowTooltip(
                          e,
                          <div>
                            <div
                              className="font-bold pb-1 mb-1 border-b"
                              style={{ borderColor: palette.grid }}
                            >
                              {s.label}
                            </div>
                            <div className="space-y-1">
                              <div className="flex justify-between gap-4">
                                <span style={{ color: palette.textMuted }}>Jumlah:</span>
                                <strong className="font-mono">
                                  {s.count} orang ({s.pct}%)
                                </strong>
                              </div>
                              <div className="flex justify-between gap-4">
                                <span style={{ color: palette.textMuted }}>RFID Guru Aktif:</span>
                                <strong className="font-mono" style={{ color: palette.emerald }}>
                                  {data.rfid}/{data.total} ({data.rfidPercentage}%)
                                </strong>
                              </div>
                            </div>
                          </div>
                        );
                      }}
                      onMouseMove={onMoveTooltip}
                      onMouseLeave={() => {
                        setHoveredGender(null);
                        onHideTooltip();
                      }}
                    />
                  );
                })}
              </g>

              <text
                x={cx}
                y={cy - 12}
                textAnchor="middle"
                fill={focusedGender ? focusedGender.color : palette.textMuted}
                fontSize={12}
                fontWeight={700}
              >
                {focusedGender ? focusedGender.short : 'GURU & PTK'}
              </text>
              <text
                x={cx}
                y={cy + 10}
                textAnchor="middle"
                fill={palette.text}
                fontSize={22}
                fontWeight={900}
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {focusedGender ? focusedGender.count : data.total}
              </text>
              <text
                x={cx}
                y={cy + 26}
                textAnchor="middle"
                fill={focusedGender ? palette.textMuted : palette.emerald}
                fontSize={12}
                fontWeight={700}
              >
                {focusedGender ? `${focusedGender.pct}% PTK` : `RFID ${data.rfidPercentage}%`}
              </text>
            </svg>

            <div className="flex items-center justify-center gap-2 text-xs w-full">
              <span className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/75 dark:bg-slate-800/50 font-mono font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: palette.blue }} />
                L: {data.male}
              </span>
              <span className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/75 dark:bg-slate-800/50 font-mono font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: palette.rose }} />
                P: {data.female}
              </span>
            </div>
          </div>

          {/* Right: Role Category Horizontal Bars */}
          <div className="sm:col-span-7 border-t sm:border-t-0 sm:border-l border-slate-200 dark:border-slate-800 pt-3 sm:pt-0 sm:pl-4">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2.5">
              Kategori Jabatan PTK
            </div>
            <div className="space-y-2.5">
              {data.categories.map((cat, idx) => {
                const col = roleColorMap[cat.key] || palette.series[idx % palette.series.length];
                const scale = cat.count / maxCategoryCount;
                const isHovered = hoveredRole === cat.key;

                return (
                  <motion.div
                    key={cat.key}
                    whileHover={{ y: -1.5 }}
                    transition={{ duration: 0.22, ease: SOFT_SPRING }}
                    onMouseEnter={(e) => {
                      setHoveredRole(cat.key);
                      onShowTooltip(
                        e,
                        <div>
                          <div
                            className="font-bold pb-1 mb-1 border-b"
                            style={{ borderColor: palette.grid }}
                          >
                            {cat.label}
                          </div>
                          <div className="space-y-1">
                            <div className="flex justify-between gap-4">
                              <span style={{ color: palette.textMuted }}>Jumlah PTK:</span>
                              <strong className="font-mono">
                                {cat.count} orang ({cat.percentage}%)
                              </strong>
                            </div>
                            <div style={{ color: palette.textMuted }} className="pt-0.5">
                              {cat.description}
                            </div>
                          </div>
                        </div>
                      );
                    }}
                    onMouseMove={onMoveTooltip}
                    onMouseLeave={() => {
                      setHoveredRole(null);
                      onHideTooltip();
                    }}
                    className="cursor-pointer px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/75 dark:bg-slate-800/50 transition-colors"
                    style={{
                      borderColor: isHovered ? col : undefined
                    }}
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-slate-900 dark:text-white truncate pr-2">
                        {cat.label}
                      </span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white shrink-0">
                        {cat.count}{' '}
                        <span className="text-slate-500 dark:text-slate-400 font-normal">
                          ({cat.percentage}%)
                        </span>
                      </span>
                    </div>
                    <div
                      className="w-full h-2 rounded-full overflow-hidden"
                      style={{ backgroundColor: palette.trackBg }}
                    >
                      <motion.div
                        key={`${animKey}-role-${cat.key}`}
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: scale }}
                        transition={{ duration: 0.85, ease: EXPO_OUT, delay: idx * 0.065 }}
                        className="h-full w-full rounded-full origin-left"
                        style={{ backgroundColor: col }}
                      />
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
};
