import React from 'react';

export type StatusBadgeVariant = 
  | 'hadir' 
  | 'terlambat' 
  | 'pulang' 
  | 'alpha' 
  | 'netral' 
  | 'mono' 
  | 'kelas' 
  | 'role';

export interface StatusBadgeProps {
  variant: StatusBadgeVariant;
  label: string;
  dot?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  forceLight?: boolean;
}

// Standard responsive Light + Dark mode styling (for Dashboards)
const VARIANT_STYLES: Record<StatusBadgeVariant, { badge: string; dot: string }> = {
  hadir: {
    badge: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/60',
    dot: 'bg-emerald-500'
  },
  terlambat: {
    badge: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/60',
    dot: 'bg-amber-500'
  },
  pulang: {
    badge: 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800/60',
    dot: 'bg-blue-500'
  },
  alpha: {
    badge: 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-800/60',
    dot: 'bg-rose-500'
  },
  netral: {
    badge: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
    dot: 'bg-slate-400 dark:bg-slate-500'
  },
  mono: {
    badge: 'font-mono tabular-nums bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
    dot: 'bg-slate-400 dark:bg-slate-500'
  },
  kelas: {
    badge: 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800/60',
    dot: 'bg-indigo-500'
  },
  role: {
    badge: 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-400 border-purple-200 dark:border-purple-800/60',
    dot: 'bg-purple-500'
  }
};

// Pure light-only styling with high contrast for permanent white/light cards (e.g. Kiosk Live Feed)
const LIGHT_VARIANT_STYLES: Record<StatusBadgeVariant, { badge: string; dot: string }> = {
  hadir: {
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-300',
    dot: 'bg-emerald-500'
  },
  terlambat: {
    badge: 'bg-amber-50 text-amber-800 border-amber-300',
    dot: 'bg-amber-500'
  },
  pulang: {
    badge: 'bg-blue-50 text-blue-700 border-blue-300',
    dot: 'bg-blue-500'
  },
  alpha: {
    badge: 'bg-rose-50 text-rose-700 border-rose-300',
    dot: 'bg-rose-500'
  },
  role: {
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    dot: 'bg-blue-500'
  },
  kelas: {
    badge: 'bg-slate-100 text-slate-700 border-slate-300',
    dot: 'bg-slate-500'
  },
  netral: {
    badge: 'bg-slate-100 text-slate-700 border-slate-300',
    dot: 'bg-slate-500'
  },
  mono: {
    badge: 'font-mono tabular-nums bg-slate-100 text-slate-700 border-slate-300',
    dot: 'bg-slate-500'
  }
};

const SIZE_STYLES: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
  xs: 'text-[9px] px-1.5 py-0.2 rounded',
  sm: 'text-[10px] sm:text-[11px] px-2 py-0.5 rounded-md',
  md: 'text-xs px-2.5 py-0.5 rounded-md',
  lg: 'text-xs sm:text-sm px-3 py-1 rounded-lg'
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  variant,
  label,
  dot = false,
  size = 'md',
  className = '',
  forceLight = false
}) => {
  const stylesMap = forceLight ? LIGHT_VARIANT_STYLES : VARIANT_STYLES;
  const currentVariant = stylesMap[variant] || stylesMap.netral;
  const currentSize = SIZE_STYLES[size] || SIZE_STYLES.md;

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 font-semibold border ${currentVariant.badge} ${currentSize} ${className}`}
    >
      {dot && (
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${currentVariant.dot}`}
          aria-hidden="true"
        />
      )}
      <span>{label}</span>
    </span>
  );
};
