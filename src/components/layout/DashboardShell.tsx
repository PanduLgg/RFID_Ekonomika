import React, { Suspense, lazy, useState } from 'react';
import {
  Menu,
  Monitor,
  ArrowUpRight,
  Sun,
  Moon,
  Maximize2,
  Minimize2,
  ShieldAlert,
  HelpCircle
} from 'lucide-react';
import { Sidebar, SidebarProps } from './Sidebar';
import { AuthUser, Role } from '../../types';
import { hasPermission } from '../../lib/permissions';

const HelpDrawer = lazy(() =>
  import('../ui/HelpDrawer').then((m) => ({ default: m.HelpDrawer }))
);

export interface DashboardShellProps {
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  isFullscreen: boolean;
  toggleFullscreen: () => void;
  pageTitle: string;
  schoolName?: string;
  academicYear?: string;
  roleBadge?: string;
  currentUser?: AuthUser | { username?: string; role?: Role | string; name?: string; permissions?: string[]; allowedFeatures?: string[] } | null;
  syncSummary: { isOnline: boolean; pendingQueueCount: number };
  onOpenOfflineModal?: () => void;
  onOpenKioskMode?: () => void;
  onToggleSidebar: () => void;
  sidebarProps: Omit<SidebarProps, 'theme' | 'toggleTheme' | 'isFullscreen' | 'toggleFullscreen'>;
  topbarExtraActions?: React.ReactNode;
  hasAccess?: boolean;
  onFallbackPermittedRoute?: () => void;
  contentKey: string;
  children: React.ReactNode;
}

/**
 * Unified DashboardShell (Modern Soft Slate & Midnight Slate)
 * Shared by AdminDashboard & GuruPiketDashboard for 100% consistent topbar,
 * utility controls (Cloud Sync, Kiosk, Theme, Fullscreen), sidebar, and 403 state.
 */
export const DashboardShell: React.FC<DashboardShellProps> = ({
  theme,
  toggleTheme,
  isFullscreen,
  toggleFullscreen,
  pageTitle,
  schoolName = 'SMK Ekonomika',
  academicYear = '2026/2027',
  roleBadge,
  currentUser,
  syncSummary,
  onOpenOfflineModal,
  onOpenKioskMode,
  onToggleSidebar,
  sidebarProps,
  topbarExtraActions,
  hasAccess = true,
  onFallbackPermittedRoute,
  contentKey,
  children,
}) => {
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const canAccessKiosk = Boolean(onOpenKioskMode && hasPermission(currentUser, 'access_kiosk'));
  const isSynced = syncSummary.isOnline && syncSummary.pendingQueueCount === 0;

  return (
    <div
      className={`h-screen w-full max-w-full flex relative overflow-hidden font-sans transition-colors ${
        theme === 'light'
          ? 'theme-light bg-slate-100 text-slate-900'
          : 'theme-dark dark bg-[#0B1120] text-slate-100'
      }`}
    >
      {/* Unified Sidebar */}
      <Sidebar
        {...sidebarProps}
        theme={theme}
        toggleTheme={toggleTheme}
        isFullscreen={isFullscreen}
        toggleFullscreen={toggleFullscreen}
      />

      {/* Main Viewport Container */}
      <div
        className={`flex-1 min-w-0 flex flex-col h-screen overflow-hidden ${
          theme === 'light' ? 'bg-slate-100' : 'bg-[#0B1120]'
        }`}
      >
        {/* Unified Top Header Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0">
          {/* Left: Sidebar Trigger + Page Title + School Meta */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onToggleSidebar}
              title={sidebarProps.isSidebarOpen && sidebarProps.isSidebarPinned ? 'Ciutkan Menu Samping' : 'Buka Menu Samping'}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2.5 min-w-0">
              <h1 className="text-sm sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white truncate max-w-[180px] sm:max-w-none">
                {pageTitle}
              </h1>
              <div className="hidden xl:inline-flex items-center gap-2 shrink-0">
                <span className="h-4 w-px bg-slate-200 dark:bg-slate-700" />
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {schoolName}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-mono font-medium text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700">
                  TA {academicYear}
                </span>
                {roleBadge && (
                  <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-500/10 text-[11px] font-semibold text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/25">
                    {roleBadge}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right: Consistent Utility Controls */}
          <div className="flex items-center gap-2 shrink-0">
            {topbarExtraActions}

            {/* Cloud Sync Pill */}
            <button
              type="button"
              onClick={onOpenOfflineModal}
              className={`inline-flex items-center gap-1.5 h-9 rounded-lg px-2.5 sm:px-3 text-xs font-medium border cursor-pointer transition-colors ${
                isSynced
                  ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/25 hover:bg-emerald-100/80 dark:hover:bg-emerald-500/20'
                  : 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/25 hover:bg-amber-100/80'
              }`}
              title="Pusat Sinkronisasi Database & Offline"
            >
              <span className={`w-2 h-2 rounded-full shrink-0 ${isSynced ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'}`} />
              <span className="hidden sm:inline">
                {isSynced
                  ? 'Cloud Synced'
                  : syncSummary.pendingQueueCount > 0
                  ? `${syncSummary.pendingQueueCount} Antrean`
                  : 'Offline'}
              </span>
            </button>

            {/* Layar Kiosk Button (Responsive: Compact on mobile, full on md+) */}
            {canAccessKiosk && (
              <button
                type="button"
                onClick={onOpenKioskMode}
                className="inline-flex items-center gap-1.5 h-9 px-2.5 md:px-3 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer shrink-0"
                title="Buka Layar Kiosk"
                aria-label="Buka Layar Kiosk"
              >
                <Monitor className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="md:hidden">Kiosk</span>
                <span className="hidden md:inline">Layar Kiosk</span>
                <ArrowUpRight className="hidden md:inline w-3 h-3 text-slate-400" />
              </button>
            )}

            {/* In-App Help Trigger (Contextual per activeTab & role) */}
            <button
              type="button"
              onClick={() => setIsHelpOpen(true)}
              className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-500/15 hover:border-blue-300 dark:hover:border-blue-500/40 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 flex items-center justify-center transition-colors cursor-pointer"
              title="Panduan & Bantuan Halaman Ini"
              aria-label="Panduan dan Bantuan"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            {/* Theme Toggle (Moved from Sidebar) */}
            <button
              type="button"
              onClick={toggleTheme}
              className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
              title={theme === 'dark' ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
              aria-label={theme === 'dark' ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-600" />
              )}
            </button>

            {/* Fullscreen Toggle (Moved from Sidebar) */}
            <button
              type="button"
              onClick={toggleFullscreen}
              className="hidden sm:flex h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 items-center justify-center transition-colors cursor-pointer"
              title={isFullscreen ? 'Keluar Layar Penuh (Esc)' : 'Layar Penuh (F11)'}
              aria-label={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Scrollable Content Area */}
        <main className="flex-1 overflow-y-auto dashboard-main-scroll">
          <div key={contentKey} className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto w-full animate-view-fade">
            {!hasAccess ? (
              <div className="ui-card p-8 sm:p-12 flex flex-col items-center justify-center text-center shadow-lg my-8 border-rose-500/30">
                <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500 mb-4">
                  <ShieldAlert className="w-8 h-8" />
                </div>
                <span className="px-2.5 py-1 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-[11px] font-mono font-bold rounded uppercase tracking-wider mb-2">
                  Akses Ditolak (403 Forbidden)
                </span>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Hak Akses Modul Dibatasi</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mb-6 leading-relaxed">
                  Akun Anda (<strong className="text-slate-700 dark:text-slate-200">@{currentUser?.username || 'user'}</strong>)
                  tidak memiliki izin untuk membuka modul{' '}
                  <strong className="text-blue-600 dark:text-blue-400">{pageTitle}</strong>. Silakan hubungi
                  Administrator untuk meminta hak akses fitur ini.
                </p>
                {onFallbackPermittedRoute && (
                  <button
                    type="button"
                    onClick={onFallbackPermittedRoute}
                    className="h-10 px-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg shadow-sm transition-colors cursor-pointer"
                  >
                    Beralih ke Menu yang Diizinkan
                  </button>
                )}
              </div>
            ) : (
              children
            )}
          </div>
        </main>
      </div>

      {/* Lazy-loaded Contextual In-App Help Drawer */}
      {isHelpOpen && (
        <Suspense fallback={null}>
          <HelpDrawer
            isOpen={isHelpOpen}
            onClose={() => setIsHelpOpen(false)}
            activeTab={sidebarProps.activeTab}
            userRole={currentUser?.role}
          />
        </Suspense>
      )}
    </div>
  );
};
