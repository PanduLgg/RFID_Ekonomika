import React from 'react';
import { ArrowUp, ArrowDown, ChevronsUpDown } from 'lucide-react';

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
    align === 'right' ? 'justify-end ml-auto -mr-2' : 
    'justify-start -ml-2';

  return (
    <th
      scope="col"
      aria-sort={isActive ? (effectiveDir === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={`py-2.5 px-3 sm:py-3 sm:px-4 text-[11px] font-semibold uppercase tracking-wider select-none ${alignThClass} ${className}`}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`group inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border uppercase tracking-wider focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 transition-all cursor-pointer ${alignBtnClass} ${
          isActive
            ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-200 dark:border-blue-400/40 text-blue-700 dark:text-blue-300 font-bold shadow-2xs'
            : 'bg-transparent border-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:text-slate-900 dark:hover:text-white'
        }`}
        title={`Urutkan berdasarkan ${labelText} (${isActive ? (effectiveDir === 'asc' ? 'A-Z / Naik' : 'Z-A / Turun') : 'Klik untuk urutkan'})`}
      >
        <span className="whitespace-nowrap">
          {effectiveLabel}
        </span>
        <span
          aria-hidden="true"
          className={`inline-flex items-center justify-center w-4 h-4 rounded shrink-0 transition-colors ${
            isActive
              ? 'bg-blue-600 text-white dark:bg-blue-500 dark:text-slate-950'
              : 'bg-slate-200/80 text-slate-500 dark:bg-slate-800/90 dark:text-slate-400 group-hover:bg-slate-300 group-hover:text-slate-800 dark:group-hover:bg-slate-700 dark:group-hover:text-slate-200'
          }`}
        >
          {isActive ? (
            effectiveDir === 'asc' ? (
              <ArrowUp className="w-3 h-3 stroke-[2.6]" />
            ) : (
              <ArrowDown className="w-3 h-3 stroke-[2.6]" />
            )
          ) : (
            <ChevronsUpDown className="w-3 h-3 stroke-[2.2]" />
          )}
        </span>
      </button>
    </th>
  );
};
