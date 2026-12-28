import { useEffect, useMemo, useState } from 'react';
import { AttendanceStorage } from '../lib/storage';

export type ChartThemeMode = 'light' | 'dark';

export interface MajorIdentityColors {
  mplb: string; // Ungu Muda
  akl: string;  // Hijau Muda
  ph: string;   // Biru Muda
  dkv: string;  // Orange Muda
}

export interface ChartPalette {
  mode: ChartThemeMode;
  blue: string;
  rose: string;
  violet: string;
  emerald: string;
  amber: string;
  cyan: string;
  indigo: string;
  orange: string;
  majorColors: MajorIdentityColors;
  series: string[];
  grid: string;
  axis: string;
  text: string;
  textMuted: string;
  tooltipBg: string;
  tooltipBorder: string;
  hoverBand: string;
  trackBg: string;
}

export const LIGHT_CHART_PALETTE: ChartPalette = {
  mode: 'light',
  blue: '#0ea5e9',
  rose: '#f43f5e',
  violet: '#a855f7',
  emerald: '#22c55e',
  amber: '#f97316',
  cyan: '#06b6d4',
  indigo: '#6366f1',
  orange: '#fb923c',
  majorColors: {
    mplb: '#a855f7', // Ungu Muda
    akl: '#22c55e',  // Hijau Muda
    ph: '#0ea5e9',   // Biru Muda
    dkv: '#f97316'   // Orange Muda
  },
  series: [
    '#a855f7',
    '#22c55e',
    '#0ea5e9',
    '#f97316',
    '#f43f5e',
    '#06b6d4',
    '#6366f1',
    '#ec4899'
  ],
  grid: '#e2e8f0',
  axis: '#475569',
  text: '#0f172a',
  textMuted: '#64748b',
  tooltipBg: 'rgba(255, 255, 255, 0.96)',
  tooltipBorder: '#cbd5e1',
  hoverBand: 'rgba(14, 165, 233, 0.07)',
  trackBg: '#e2e8f0'
};

export const DARK_CHART_PALETTE: ChartPalette = {
  mode: 'dark',
  blue: '#38bdf8',
  rose: '#fb7185',
  violet: '#c084fc',
  emerald: '#4ade80',
  amber: '#fb923c',
  cyan: '#22d3ee',
  indigo: '#818cf8',
  orange: '#fdba74',
  majorColors: {
    mplb: '#c084fc', // Ungu Muda
    akl: '#4ade80',  // Hijau Muda
    ph: '#38bdf8',   // Biru Muda
    dkv: '#fb923c'   // Orange Muda
  },
  series: [
    '#c084fc',
    '#4ade80',
    '#38bdf8',
    '#fb923c',
    '#fb7185',
    '#22d3ee',
    '#818cf8',
    '#f472b6'
  ],
  grid: 'rgba(148, 163, 184, 0.16)',
  axis: '#94a3b8',
  text: '#f8fafc',
  textMuted: '#94a3b8',
  tooltipBg: 'rgba(15, 23, 42, 0.96)',
  tooltipBorder: '#475569',
  hoverBand: 'rgba(56, 189, 248, 0.09)',
  trackBg: '#334155'
};

const MAJOR_MATCHERS: Array<{ key: keyof MajorIdentityColors; pattern: RegExp }> = [
  { key: 'mplb', pattern: /\b(MPLB|OTKP|PERKANTORAN)\b/i },
  { key: 'akl', pattern: /\b(AKL|AKUNTANSI)\b/i },
  { key: 'ph', pattern: /\b(PH|PERHOTELAN)\b/i },
  { key: 'dkv', pattern: /\b(DKV|MULTIMEDIA|DESAIN)\b/i }
];

/**
 * Memetakan warna identitas resmi jurusan (MPLB ungu muda, AKL hijau muda,
 * PH biru muda, DKV oranye muda). Untuk kelas gabungan (mis. "DKV & AKL"),
 * warna mengikuti jurusan yang muncul pertama pada nama kelas.
 */
export function resolveMajorColor(
  major: string,
  palette: ChartPalette,
  fallbackIndex = 0
): string {
  const normalized = (major || '').trim();
  if (normalized) {
    let bestKey: keyof MajorIdentityColors | null = null;
    let bestIndex = Number.POSITIVE_INFINITY;

    for (const matcher of MAJOR_MATCHERS) {
      const match = normalized.match(matcher.pattern);
      if (match && typeof match.index === 'number' && match.index < bestIndex) {
        bestIndex = match.index;
        bestKey = matcher.key;
      }
    }

    if (bestKey) {
      return palette.majorColors[bestKey];
    }
  }

  return palette.series[Math.abs(fallbackIndex) % palette.series.length];
}

function detectCurrentTheme(): ChartThemeMode {
  if (typeof document !== 'undefined') {
    const html = document.documentElement;
    if (html.classList.contains('dark') || html.getAttribute('data-theme') === 'dark') {
      return 'dark';
    }
    if (html.classList.contains('light') || html.getAttribute('data-theme') === 'light') {
      return 'light';
    }
  }
  try {
    return AttendanceStorage.getTheme() === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

/**
 * Sinkronisasi palet warna chart secara real-time dengan Dark & Light mode aplikasi.
 */
export function useChartTheme(): ChartPalette {
  const [mode, setMode] = useState<ChartThemeMode>(() => detectCurrentTheme());

  useEffect(() => {
    const syncFromDom = () => {
      setMode(detectCurrentTheme());
    };

    const handleCustomSync = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.type === 'THEME_CHANGED') {
        const next = detail?.payload || detail?.data;
        if (next === 'dark' || next === 'light') {
          setMode(next);
          return;
        }
      }
      syncFromDom();
    };

    window.addEventListener('rfid_sync', handleCustomSync);
    window.addEventListener('rfid_storage_sync', handleCustomSync);

    let observer: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
      observer = new MutationObserver(syncFromDom);
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class', 'data-theme']
      });
    }

    return () => {
      window.removeEventListener('rfid_sync', handleCustomSync);
      window.removeEventListener('rfid_storage_sync', handleCustomSync);
      observer?.disconnect();
    };
  }, []);

  return useMemo(() => (mode === 'dark' ? DARK_CHART_PALETTE : LIGHT_CHART_PALETTE), [mode]);
}
