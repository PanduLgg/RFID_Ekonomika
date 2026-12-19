import React from 'react';

export type PageHeaderAccent = 'blue' | 'emerald' | 'amber' | 'rose';

const ACCENT_CLASSES: Record<PageHeaderAccent, string> = {
  blue: 'bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-200/70 dark:border-blue-500/25',
  emerald: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-200/70 dark:border-emerald-500/25',
  amber: 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-200/70 dark:border-amber-500/25',
  rose: 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-200/70 dark:border-rose-500/25'
};

export interface PageHeaderProps {
  icon: React.ReactNode;
  accent?: PageHeaderAccent;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}

/**
 * Standar Header Halaman untuk seluruh 18 menu/submenu Sidebar:
 * - Mobile (< 640px): Ikon kompak sejajar tepat dengan baris judul (tidak mengambang di tengah teks),
 *   deskripsi full-width rata kiri tanpa terpotong (`truncate`), tanpa pill dekoratif judul.
 * - Desktop (>= 640px): Kotak ikon `w-9 h-9` rata atas (`items-start`), judul `text-xl`, aksi rata kanan.
 */
export const PageHeader: React.FC<PageHeaderProps> = ({
  icon,
  accent = 'blue',
  title,
  description,
  actions
}) => {
  const accentCls = ACCENT_CLASSES[accent];

  return (
    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 w-full min-w-0">
      {/* Mobile Header Block (< sm): Inline icon beside title, full-width description */}
      <div className="sm:hidden space-y-1 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 [&>svg]:w-4 [&>svg]:h-4 ${accentCls}`}
          >
            {icon}
          </div>
          <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-white leading-snug">
            {title}
          </h1>
        </div>
        {description && (
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {description}
          </p>
        )}
      </div>

      {/* Desktop Header Block (>= sm): Top-aligned icon box beside title + description */}
      <div className="hidden sm:flex items-start gap-3 min-w-0">
        <div
          className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 [&>svg]:w-5 [&>svg]:h-5 ${accentCls}`}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            {title}
          </h1>
          {description && (
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              {description}
            </p>
          )}
        </div>
      </div>

      {/* Action Buttons Slot */}
      {actions && (
        <div className="w-full sm:w-auto shrink-0 flex items-center gap-2">
          {actions}
        </div>
      )}
    </div>
  );
};
