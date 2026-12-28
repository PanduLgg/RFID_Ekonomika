import { useEffect, useMemo, useState } from 'react';
import { AttendanceStorage } from '../lib/storage';

export type ChartThemeMode = 'light' | 'dark';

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

const LIGHT_PALETTE: ChartPalette = {
  mode: 'light',
  blue: '#2563eb',
  rose: '#e11d48',
  violet: '#7c3aed',
  emerald: '#059669',
  amber: '#d97706',
  cyan: '#0891b2',
  indigo: '#4f46e5',
  orange: '#ea580c',
  series: [
    '#2563eb',
    '#7c3aed',
    '#d97706',
    '#059669',
    '#e11d48',
    '#0891b2',
    '#4f46e5',
    '#ea580c'
  ],
  grid: '#e2e8f0',
  axis: '#475569',
  text: '#0f172a',
  textMuted: '#64748b',
  tooltipBg: 'rgba(255, 255, 255, 0.96)',
  tooltipBorder: '#cbd5e1',
  hoverBand: 'rgba(37, 99, 235, 0.06)',
  trackBg: '#e2e8f0'
};

const DARK_PALETTE: ChartPalette = {
  mode: 'dark',
  blue: '#60a5fa',
  rose: '#fb7185',
  violet: '#a78bfa',
  emerald: '#34d399',
  amber: '#fbbf24',
  cyan: '#22d3ee',
  indigo: '#818cf8',
  orange: '#fb923c',
  series: [
    '#60a5fa',
    '#a78bfa',
    '#fbbf24',
    '#34d399',
    '#fb7185',
    '#22d3ee',
    '#818cf8',
    '#fb923c'
  ],
  grid: 'rgba(148, 163, 184, 0.16)',
  axis: '#94a3b8',
  text: '#f8fafc',
  textMuted: '#94a3b8',
  tooltipBg: 'rgba(15, 23, 42, 0.96)',
  tooltipBorder: '#475569',
  hoverBand: 'rgba(96, 165, 250, 0.09)',
  trackBg: '#334155'
};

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

  return useMemo(() => (mode === 'dark' ? DARK_PALETTE : LIGHT_PALETTE), [mode]);
}
