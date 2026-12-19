import React from 'react';
import { ArrowLeft, WifiOff } from 'lucide-react';
import { getCompactSessionBadge } from './mobileKioskConfig';

export interface MobileKioskShellProps {
  roleBadgeLabel: string;
  roleBadgeClass: string;
  timeStr: string;
  isLocked: boolean;
  isCheckoutSession: boolean;
  isOnline: boolean;
  sessionTheme?: { sessionBadgeText?: string };
  onBackToDashboard: () => void;
  headerRight?: React.ReactNode;
  subHeader?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Kerangka seragam untuk Mobile Kiosk Staf (< 1024px).
 * Menyediakan header 2 baris ringkas (tombol <- Dashboard, badge role, status sesi & jam WIB)
 * serta slot opsional untuk subHeader (search/filter), headerRight (toggle preview Admin), dan footer (bottom nav).
 */
export const MobileKioskShell: React.FC<MobileKioskShellProps> = ({
  roleBadgeLabel,
  roleBadgeClass,
  timeStr,
  isLocked,
  isCheckoutSession,
  isOnline,
  sessionTheme,
  onBackToDashboard,
  headerRight,
  subHeader,
  footer,
  children
}) => {
  const todayShortDate = new Date().toLocaleDateString('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

  const compactTime = timeStr ? `${timeStr.slice(0, 5)} WIB` : '--.-- WIB';
  const sessionBadge = getCompactSessionBadge(isLocked, isCheckoutSession, sessionTheme);

  return (
    <div className="flex lg:hidden flex-col flex-1 min-h-0 h-full bg-[#F8FAFC] text-slate-900 relative overflow-hidden">
      {/* Sticky Top Header */}
      <header className="bg-white/95 backdrop-blur border-b border-slate-200/90 px-3.5 pt-3 pb-2.5 space-y-2 shrink-0 z-20">
        {/* Baris 1: Back to Dashboard + Role Badge + Right Control */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBackToDashboard}
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-800 text-xs font-bold transition-colors cursor-pointer shrink-0"
            title="Kembali ke Dashboard"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Dashboard</span>
          </button>

          <div className="min-w-0 flex-1 flex justify-center">
            <span
              className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-extrabold tracking-wide truncate max-w-full ${roleBadgeClass}`}
            >
              {roleBadgeLabel}
            </span>
          </div>

          <div className="shrink-0 flex items-center">
            {headerRight ?? (
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                  isOnline ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                  }`}
                />
                <span>{isOnline ? 'Live' : 'Offline'}</span>
              </span>
            )}
          </div>
        </div>

        {/* Baris 2: Tanggal + Status Fase Gerbang + Jam WIB */}
        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100 text-xs">
          <span className="text-slate-500 font-medium whitespace-nowrap truncate">
            {todayShortDate}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${sessionBadge.pillCls}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${sessionBadge.dotCls}`} />
              {sessionBadge.label}
            </span>
            <span className="font-mono font-bold text-slate-800 tabular-nums whitespace-nowrap">
              {compactTime}
            </span>
          </div>
        </div>
      </header>

      {/* Optional Offline Banner */}
      {!isOnline && (
        <div className="px-3.5 py-2 bg-amber-50 border-b border-amber-200 text-amber-800 text-xs flex items-center gap-2 font-medium shrink-0">
          <WifiOff className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span>Mode offline: menampilkan data terakhir tersimpan di perangkat.</span>
        </div>
      )}

      {/* Optional Sticky Subheader (Search / Filter / KPI) */}
      {subHeader}

      {/* Main Scrollable Content */}
      <div className="flex-1 min-h-0 overflow-y-auto">{children}</div>

      {/* Optional Sticky Bottom Nav */}
      {footer}
    </div>
  );
};
