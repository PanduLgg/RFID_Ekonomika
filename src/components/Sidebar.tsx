import React from 'react';
import { 
  ChevronLeft, 
  Monitor, 
  Sliders, 
  GraduationCap, 
  Minimize2, 
  Maximize2, 
  Sun, 
  Moon, 
  LogOut, 
  ArrowUpRight, 
  Wifi, 
  WifiOff, 
  Database 
} from 'lucide-react';
import { SchoolLogo } from './SchoolLogo';
import { AttendanceStorage } from '../lib/storage';
import { hasPermission } from '../lib/permissions';
import { getFilteredMenuCategories, SidebarCategory, SidebarMenuItem } from '../config/sidebarMenu';
import { AuthUser, Role } from '../types';

export interface SidebarProps {
  activeTab: string;
  onTabChange: (tabId: string, path: string) => void;
  currentUser?: AuthUser | { username?: string; role?: Role | string; name?: string; permissions?: string[]; allowedFeatures?: string[] } | null;
  schoolName?: string;
  roleTitle?: string;
  isSidebarOpen: boolean;
  setIsSidebarOpen: (open: boolean) => void;
  isSidebarPinned?: boolean;
  setIsSidebarPinned?: (pinned: boolean) => void;
  theme?: 'dark' | 'light';
  toggleTheme?: () => void;
  isFullscreen?: boolean;
  toggleFullscreen?: () => void;
  onOpenKioskMode?: () => void;
  onOpenManualCheckin?: () => void;
  onOpenAcademicRollover?: () => void;
  onOpenOfflineModal?: () => void;
  onOpenRecapModal?: () => void;
  syncSummary?: { isOnline: boolean; pendingCount?: number; pendingQueueCount?: number } | null;
  quickStats?: { totalStudents: number; totalPresentToday: number; totalLate: number; presentPercentage?: string | number };
  onLogout?: () => void;
  showBadges?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onTabChange,
  currentUser,
  schoolName = 'SMK Ekonomika Depok',
  roleTitle,
  isSidebarOpen,
  setIsSidebarOpen,
  isSidebarPinned = true,
  theme = 'dark',
  toggleTheme,
  isFullscreen = false,
  toggleFullscreen,
  onOpenKioskMode,
  onOpenManualCheckin,
  onOpenAcademicRollover,
  onOpenOfflineModal,
  onOpenRecapModal,
  syncSummary,
  quickStats,
  onLogout,
  showBadges = false,
}) => {
  // Determine display role title
  const computedRoleTitle = roleTitle || (
    currentUser?.role === 'guru_piket' 
      ? 'Panel Guru Piket'
      : currentUser?.role === 'kesiswaan'
        ? 'Panel Kesiswaan'
        : 'Panel Super Admin'
  );

  // Grouped menu categories filtered by role & permissions
  const categories: SidebarCategory[] = getFilteredMenuCategories(currentUser);

  // Helper to check if a menu item is active, with support for legacy tab aliases
  const isItemActive = (item: SidebarMenuItem): boolean => {
    if (activeTab === item.id) return true;
    if (activeTab === 'monitoring' && item.id === 'overview') return true;
    if (activeTab === 'leaderboard_early' && item.id === 'leaderboard') return true;
    if (activeTab === 'leaderboard_late' && item.id === 'late_reports') return true;
    if (activeTab === 'riwayat_guru' && item.id === 'teacher_leaderboard') return true;
    return false;
  };

  return (
    <>
      {/* Backdrop overlay for mobile / unpinned drawer */}
      {isSidebarOpen && !isSidebarPinned && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 bg-black/75 z-40 backdrop-blur-xs transition-opacity cursor-pointer"
          title="Klik di luar untuk menutup menu samping"
        />
      )}

      {/* Main Sidebar Container */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 flex flex-col transition-all duration-200 ease-in-out shadow-2xl lg:shadow-none shrink-0 ${
          isSidebarPinned
            ? isSidebarOpen
              ? 'lg:relative lg:w-64 lg:shrink-0 lg:translate-x-0 translate-x-0'
              : 'lg:relative lg:w-0 lg:shrink-0 lg:overflow-hidden lg:border-none -translate-x-full'
            : isSidebarOpen
              ? 'translate-x-0'
              : '-translate-x-full'
        }`}
      >
        {/* Sidebar Header with School Brand & Collapse Icon */}
        <div className="h-16 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="bg-white/95 p-1 rounded-lg ring-1 ring-slate-200 dark:ring-white/10 shrink-0 shadow-xs flex items-center justify-center">
              <SchoolLogo size="xs" variant="full" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900 dark:text-white tracking-tight leading-tight select-none">
                {schoolName}
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 tracking-wider truncate leading-tight mt-0.5">
                {computedRoleTitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(false)}
              title="Ciutkan Menu Samping"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Sidebar Body */}
        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-3 slim-scrollbar">
          {categories.map((cat, catIdx) => (
            <div key={catIdx} className="space-y-0.5">
              {/* Clean Uppercase Section Header */}
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 px-3 mt-4 mb-1">
                {cat.name}
              </div>

              {/* Section Menu Items */}
              <div className="space-y-0.5">
                {cat.items.map((tab) => {
                  const Icon = tab.icon;
                  const isSelected = isItemActive(tab);
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        onTabChange(tab.id, tab.path);
                        if (!isSidebarPinned || (typeof window !== 'undefined' && window.innerWidth < 1024)) {
                          setIsSidebarOpen(false);
                        }
                      }}
                      className={`w-full flex items-center gap-2.5 h-9 px-3 rounded-lg text-left text-[13px] font-medium transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 font-semibold border-l-[3px] border-blue-600 dark:border-blue-500 rounded-l-none'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${
                        isSelected 
                          ? 'text-blue-600 dark:text-blue-400' 
                          : 'text-slate-400 dark:text-slate-500'
                      }`} />
                      <span className="truncate flex-1">{tab.label}</span>
                      {showBadges && tab.badge && (
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700/60">
                          {tab.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Quick Actions / Aksi Cepat */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-0.5">
            <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 px-3 pb-1">
              Aksi Cepat
            </div>

            {/* Layar Kiosk */}
            {onOpenKioskMode && hasPermission(currentUser, 'access_kiosk') && (
              <button
                type="button"
                onClick={() => {
                  onOpenKioskMode();
                  if (!isSidebarPinned) setIsSidebarOpen(false);
                }}
                className="w-full flex items-center justify-between h-9 px-3 rounded-lg text-left text-[13px] font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
                title="Buka Layar Kiosk Tap RFID"
              >
                <div className="flex items-center gap-2.5 truncate">
                  <Monitor className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="truncate">
                    <span className="hidden md:inline">Layar Kiosk (Tap Siswa)</span>
                    <span className="inline md:hidden">Pantau Live Kiosk</span>
                  </span>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
            )}

            {/* Absen Manual */}
            {onOpenManualCheckin && hasPermission(currentUser, 'manual_checkin') && (
              <button
                type="button"
                onClick={() => {
                  onOpenManualCheckin();
                  if (!isSidebarPinned) setIsSidebarOpen(false);
                }}
                className="w-full flex items-center justify-between h-9 px-3 rounded-lg text-left text-[13px] font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
                title="Input Presensi Manual Siswa Tanpa Kartu"
              >
                <div className="flex items-center gap-2.5 truncate">
                  <Sliders className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span className="truncate">Input Absensi Manual</span>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
            )}

            {/* Kenaikan Kelas & TA Baru (Admin) */}
            {onOpenAcademicRollover && hasPermission(currentUser, 'manage_alumni') && (
              <button
                type="button"
                onClick={() => {
                  onOpenAcademicRollover();
                  if (!isSidebarPinned) setIsSidebarOpen(false);
                }}
                className="w-full flex items-center justify-between h-9 px-3 rounded-lg text-left text-[13px] font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
                title="Proses Kenaikan Kelas & Tahun Ajaran Baru"
              >
                <div className="flex items-center gap-2.5 truncate">
                  <GraduationCap className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="truncate">Kenaikan Kelas & TA Baru</span>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
            )}

            {/* Status Cloud & Sync Offline (jika ada) */}
            {syncSummary && (
              <button
                type="button"
                onClick={() => {
                  if (onOpenOfflineModal) {
                    onOpenOfflineModal();
                    if (!isSidebarPinned) setIsSidebarOpen(false);
                  }
                }}
                className="w-full flex items-center justify-between h-9 px-3 rounded-lg text-left text-[13px] font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
                title="Status Koneksi Cloud & Antrean Offline"
              >
                <div className="flex items-center gap-2.5 truncate">
                  {syncSummary.isOnline ? (
                    <Wifi className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  )}
                  <span className="truncate">
                    {syncSummary.isOnline ? 'Online Cloud' : 'Offline Tersimpan'}
                  </span>
                </div>
                {((syncSummary.pendingCount ?? syncSummary.pendingQueueCount ?? 0) > 0) && (
                  <span className="px-1.5 py-0.5 text-[9px] font-mono bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 rounded border border-amber-200 dark:border-amber-700/60">
                    {syncSummary.pendingCount ?? syncSummary.pendingQueueCount}
                  </span>
                )}
              </button>
            )}

            {/* Pusat Kontrol Offline */}
            {onOpenOfflineModal && (
              <button
                type="button"
                onClick={() => {
                  onOpenOfflineModal();
                  if (!isSidebarPinned) setIsSidebarOpen(false);
                }}
                className="w-full flex items-center justify-between h-9 px-3 rounded-lg text-left text-[13px] font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
                title="Buka Pusat Kontrol Sinkronisasi Offline"
              >
                <div className="flex items-center gap-2.5 truncate">
                  <Database className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                  <span className="truncate">Pusat Kontrol Offline</span>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
            )}

            {/* Rincian Arsip Harian */}
            {onOpenRecapModal && (
              <button
                type="button"
                onClick={() => {
                  onOpenRecapModal();
                  if (!isSidebarPinned) setIsSidebarOpen(false);
                }}
                className="w-full flex items-center justify-between h-9 px-3 rounded-lg text-left text-[13px] font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
                title="Lihat Rincian Arsip Otomatis / Pergantian Hari"
              >
                <div className="flex items-center gap-2.5 truncate">
                  <Database className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="truncate">Rincian Arsip Harian</span>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
            )}

            {/* Layar Penuh (Fullscreen) */}
            {toggleFullscreen && (
              <button
                type="button"
                onClick={toggleFullscreen}
                className="w-full flex items-center justify-between h-9 px-3 rounded-lg text-left text-[13px] font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
                title={isFullscreen ? 'Keluar dari Mode Layar Penuh (Esc)' : 'Aktifkan Mode Layar Penuh (F11)'}
              >
                <div className="flex items-center gap-2.5 truncate">
                  {isFullscreen ? (
                    <Minimize2 className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                  ) : (
                    <Maximize2 className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                  )}
                  <span className="truncate">{isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh (Fullscreen)'}</span>
                </div>
              </button>
            )}

            {/* Mode Tema (Dark / Light Mode Toggle) */}
            {toggleTheme && (
              <button
                type="button"
                onClick={toggleTheme}
                className="w-full flex items-center justify-between h-9 px-3 rounded-lg text-left text-[13px] font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
                title={theme === 'dark' ? 'Ganti ke Mode Terang (Light Mode)' : 'Ganti ke Mode Gelap (Dark Mode)'}
              >
                <div className="flex items-center gap-2.5 truncate">
                  {theme === 'dark' ? (
                    <Sun className="w-4 h-4 text-amber-500 shrink-0" />
                  ) : (
                    <Moon className="w-4 h-4 text-indigo-500 shrink-0" />
                  )}
                  <span className="truncate">{theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}</span>
                </div>
              </button>
            )}
          </div>

          {/* Quick Stats Box (if provided, e.g. for Guru Piket) */}
          {quickStats && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3 border border-slate-200 dark:border-slate-800 text-[11px] space-y-1.5">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 font-semibold">
                  <span>Total Siswa:</span>
                  <span className="text-slate-900 dark:text-white font-mono font-bold">{quickStats.totalStudents}</span>
                </div>
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span>Hadir Hari Ini:</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-mono font-bold">
                    {quickStats.totalPresentToday}
                    {quickStats.presentPercentage !== undefined ? ` (${quickStats.presentPercentage}%)` : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span>Terlambat:</span>
                  <span className="text-amber-600 dark:text-amber-400 font-mono font-bold">{quickStats.totalLate}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sidebar Footer: User Account Widget */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 shrink-0">
          <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-900 shadow-xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-md flex items-center justify-center shrink-0 font-mono font-bold text-xs border bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700">
                {currentUser?.name ? currentUser.name.charAt(0).toUpperCase() : (currentUser?.role === 'guru_piket' ? 'G' : 'A')}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate text-slate-900 dark:text-slate-200">
                  {currentUser?.name || (currentUser?.role === 'guru_piket' ? 'Petugas Guru Piket' : 'Super Administrator')}
                </p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-md border bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700">
                    {currentUser?.role === 'admin' ? 'ADMIN' : (currentUser?.role ? currentUser.role.replace('_', ' ').toUpperCase() : 'ADMIN')}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500">TA 26/27</span>
                </div>
              </div>
            </div>

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0"
                title="Keluar dari Akun (Logout)"
                aria-label="Keluar dari Akun"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
};
