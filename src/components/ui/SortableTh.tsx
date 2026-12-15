import React from 'react';
import { ChevronUp, ChevronDown } from 'lucide-react';

export interface SortableThProps {
  label?: string;
  children?: React.ReactNode;
  sortKey: string;
  activeKey?: string;
  currentSortKey?: string;
  direction?: 'asc' | 'desc';
  currentSortDir?: 'asc' | 'desc';
  onSort: (key: string) => void;
  align?: 'left' | 'center' | 'right';
  className?: string;
}

/**
 * Helper to toggle sort state in a predictable 1-click cycle:
 * If clicking the already active key, toggles 'asc' <-> 'desc'.
 * If clicking a different key, activates that key with its default direction ('desc' if in defaultDescKeys, else 'asc').
 */
export function toggleSortState<K extends string = string>(
  prevKey: K,
  prevDir: 'asc' | 'desc',
  clickedKey: K,
  defaultDescKeys: K[] = []
): { key: K; dir: 'asc' | 'desc' } {
  if (prevKey === clickedKey) {
    return {
      key: clickedKey,
      dir: prevDir === 'asc' ? 'desc' : 'asc'
    };
  }
  return {
    key: clickedKey,
    dir: defaultDescKeys.includes(clickedKey) ? 'desc' : 'asc'
  };
}

export const SortableTh: React.FC<SortableThProps> = ({
  label,
  children,
  sortKey,
  activeKey,
  currentSortKey,
  direction,
  currentSortDir,
  onSort,
  align = 'left',
  className = ''
}) => {
  const effectiveActiveKey = activeKey ?? currentSortKey ?? '';
  const effectiveDir = direction ?? currentSortDir ?? 'asc';
  const effectiveLabel = children ?? label ?? sortKey;
  const labelText = typeof effectiveLabel === 'string' ? effectiveLabel : sortKey;
  const isActive = effectiveActiveKey === sortKey;

  const alignThClass = 
    align === 'center' ? 'text-center' : 
    align === 'right' ? 'text-right' : 
    'text-left';

  const alignBtnClass = 
    align === 'center' ? 'justify-center mx-auto' : 
    align === 'right' ? 'justify-end ml-auto' : 
    'justify-start';

  return (
    <th
      scope="col"
      aria-sort={isActive ? (effectiveDir === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={`py-2.5 px-3 sm:py-3.5 sm:px-4 text-[11px] font-semibold uppercase tracking-wider select-none ${alignThClass} ${className}`}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`group inline-flex items-center gap-1.5 focus:outline-none focus:ring-1 focus:ring-blue-500/40 rounded py-0.5 transition-colors cursor-pointer ${alignBtnClass}`}
        title={`Urutkan berdasarkan ${labelText} (${isActive ? (effectiveDir === 'asc' ? 'A-Z' : 'Z-A') : 'Klik untuk urutkan'})`}
      >
        <span
          className={`transition-colors whitespace-nowrap ${
            isActive
              ? 'text-blue-600 dark:text-blue-400 font-bold'
              : 'text-slate-600 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-slate-100'
          }`}
        >
          {effectiveLabel}
        </span>
        <span className="inline-flex flex-col shrink-0" aria-hidden="true">
          <ChevronUp
            className={`w-3 h-3 -mb-1 transition-colors ${
              isActive && effectiveDir === 'asc'
                ? 'text-blue-600 dark:text-blue-400'
                : isActive && effectiveDir === 'desc'
                  ? 'text-slate-300 dark:text-slate-600'
                  : 'text-slate-400/70 dark:text-slate-500/80 group-hover:text-slate-600 dark:group-hover:text-slate-300'
            }`}
          />
          <ChevronDown
            className={`w-3 h-3 -mt-1 transition-colors ${
              isActive && effectiveDir === 'desc'
                ? 'text-blue-600 dark:text-blue-400'
                : isActive && effectiveDir === 'asc'
                  ? 'text-slate-300 dark:text-slate-600'
                  : 'text-slate-400/70 dark:text-slate-500/80 group-hover:text-slate-600 dark:group-hover:text-slate-300'
            }`}
          />
        </span>
      </button>
    </th>
  );
};
