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
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#18181b] border-r border-zinc-800/80 flex flex-col transition-all duration-200 ease-in-out shadow-2xl lg:shadow-none shrink-0 ${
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
        <div className="h-16 px-4 border-b border-zinc-800/80 flex items-center justify-between shrink-0 bg-[#18181b]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="bg-white p-1 rounded-md shrink-0 shadow-xs flex items-center justify-center">
              <SchoolLogo size="xs" variant="full" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white tracking-tight truncate">{schoolName}</p>
              <p className="text-[10px] text-zinc-400 tracking-wider truncate">{computedRoleTitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(false)}
              title="Ciutkan Menu Samping"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Sidebar Body */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          {categories.map((cat, catIdx) => (
            <div key={catIdx} className="space-y-0.5">
              {/* Clean Uppercase Section Header */}
              <div className="px-3 pt-2 pb-1 text-[11px] font-semibold text-zinc-400 tracking-wider uppercase">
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
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-xs font-medium transition-colors cursor-pointer ${
                        isSelected
                          ? theme === 'light'
                            ? 'bg-stone-200/80 text-stone-900 font-semibold shadow-xs'
                            : 'bg-zinc-800 text-white font-semibold shadow-xs'
                          : theme === 'light'
                            ? 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                            : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${
                        isSelected 
                          ? (theme === 'light' ? 'text-stone-900' : 'text-white') 
                          : (theme === 'light' ? 'text-stone-500' : 'text-zinc-400')
                      }`} />
                      <span className="truncate flex-1">{tab.label}</span>
                      {showBadges && tab.badge && (
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400 border border-zinc-700/60">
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
          <div className="pt-3 border-t border-zinc-800/80 space-y-1">
            <div className="px-3 pb-1 text-[11px] font-semibold text-zinc-400 tracking-wider uppercase">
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
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs font-medium text-zinc-400 hover:text-white hover:bg-zinc-800/40 transition-colors cursor-pointer"
                title="Buka Layar Kiosk Tap RFID"
              >
                <div className="flex items-center gap-2.5 truncate">
                  <Monitor className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="truncate">Layar Kiosk (Tap Siswa)</span>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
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
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs font-medium text-zinc-400 hover:text-white hover:bg-zinc-800/40 transition-colors cursor-pointer"
                title="Input Presensi Manual Siswa Tanpa Kartu"
              >
                <div className="flex items-center gap-2.5 truncate">
                  <Sliders className="w-4 h-4 text-blue-400 shrink-0" />
                  <span className="truncate">Input Absensi Manual</span>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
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
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs font-medium text-zinc-400 hover:text-white hover:bg-zinc-800/40 transition-colors cursor-pointer"
                title="Proses Kenaikan Kelas & Tahun Ajaran Baru"
              >
                <div className="flex items-center gap-2.5 truncate">
                  <GraduationCap className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="truncate">Kenaikan Kelas & TA Baru</span>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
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
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs font-medium text-zinc-400 hover:text-white hover:bg-zinc-800/40 transition-colors cursor-pointer"
                title="Status Koneksi Cloud & Antrean Offline"
              >
                <div className="flex items-center gap-2.5 truncate">
                  {syncSummary.isOnline ? (
                    <Wifi className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                  <span className="truncate">
                    {syncSummary.isOnline ? 'Online Cloud' : 'Offline Tersimpan'}
                  </span>
                </div>
                {((syncSummary.pendingCount ?? syncSummary.pendingQueueCount ?? 0) > 0) && (
                  <span className="px-1.5 py-0.5 text-[9px] font-mono bg-amber-900/60 text-amber-300 rounded border border-amber-700/60">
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
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs font-medium text-zinc-400 hover:text-white hover:bg-zinc-800/40 transition-colors cursor-pointer"
                title="Buka Pusat Kontrol Sinkronisasi Offline"
              >
                <div className="flex items-center gap-2.5 truncate">
                  <Database className="w-4 h-4 text-purple-400 shrink-0" />
                  <span className="truncate">Pusat Kontrol Offline</span>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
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
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs font-medium text-zinc-400 hover:text-white hover:bg-zinc-800/40 transition-colors cursor-pointer"
                title="Lihat Rincian Arsip Otomatis / Pergantian Hari"
              >
                <div className="flex items-center gap-2.5 truncate">
                  <Database className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="truncate">Rincian Arsip Harian</span>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
              </button>
            )}

            {/* Layar Penuh (Fullscreen) */}
            {toggleFullscreen && (
              <button
                type="button"
                onClick={toggleFullscreen}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs font-medium text-zinc-400 hover:text-white hover:bg-zinc-800/40 transition-colors cursor-pointer"
                title={isFullscreen ? 'Keluar dari Mode Layar Penuh (Esc)' : 'Aktifkan Mode Layar Penuh (F11)'}
              >
                <div className="flex items-center gap-2.5 truncate">
                  {isFullscreen ? (
                    <Minimize2 className="w-4 h-4 text-purple-400 shrink-0" />
                  ) : (
                    <Maximize2 className="w-4 h-4 text-purple-400 shrink-0" />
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
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs font-medium transition-colors cursor-pointer ${
                  theme === 'light'
                    ? 'text-slate-700 hover:text-slate-950 hover:bg-slate-100'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-800/40'
                }`}
                title={theme === 'dark' ? 'Ganti ke Mode Terang (Light Mode)' : 'Ganti ke Mode Gelap (Dark Mode)'}
              >
                <div className="flex items-center gap-2.5 truncate">
                  {theme === 'dark' ? (
                    <Sun className="w-4 h-4 text-amber-400 shrink-0" />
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
            <div className="pt-2 border-t border-zinc-800/60">
              <div className="bg-zinc-900/80 rounded-lg p-3 border border-zinc-800/80 text-[11px] space-y-1.5">
                <div className="flex items-center justify-between text-zinc-400 font-semibold">
                  <span>Total Siswa:</span>
                  <span className="text-white font-mono font-bold">{quickStats.totalStudents}</span>
                </div>
                <div className="flex items-center justify-between text-zinc-400">
                  <span>Hadir Hari Ini:</span>
                  <span className="text-emerald-400 font-mono font-bold">
                    {quickStats.totalPresentToday}
                    {quickStats.presentPercentage !== undefined ? ` (${quickStats.presentPercentage}%)` : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between text-zinc-400">
                  <span>Terlambat:</span>
                  <span className="text-amber-400 font-mono font-bold">{quickStats.totalLate}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sidebar Footer: User Account Widget */}
        <div className={`p-3 border-t shrink-0 ${theme === 'light' ? 'border-stone-200 bg-stone-50' : 'border-zinc-800/80 bg-[#161618]'}`}>
          <div className={`p-2.5 rounded-sm border flex items-center justify-between gap-2 shadow-xs ${theme === 'light' ? 'bg-white border-stone-200' : 'bg-zinc-900/90 border-zinc-800'}`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`w-8 h-8 rounded-sm flex items-center justify-center shrink-0 font-mono font-bold text-xs border ${
                theme === 'light'
                  ? 'bg-stone-100 text-stone-700 border-stone-300'
                  : 'bg-zinc-800 text-zinc-200 border-zinc-700'
              }`}>
                {currentUser?.name ? currentUser.name.charAt(0).toUpperCase() : (currentUser?.role === 'guru_piket' ? 'G' : 'A')}
              </div>
              <div className="min-w-0">
                <p className={`text-xs font-semibold truncate ${theme === 'light' ? 'text-stone-900' : 'text-zinc-200'}`}>
                  {currentUser?.name || (currentUser?.role === 'guru_piket' ? 'Petugas Guru Piket' : 'Super Administrator')}
                </p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className={`px-1.5 py-0.2 text-[9px] font-bold tracking-wider rounded border uppercase ${
                    theme === 'light'
                      ? 'bg-stone-100 text-stone-700 border-stone-200'
                      : 'bg-zinc-800 text-zinc-300 border-zinc-700/60'
                  }`}>
                    {currentUser?.role === 'admin' ? 'ADMIN' : (currentUser?.role ? currentUser.role.replace('_', ' ').toUpperCase() : 'ADMIN')}
                  </span>
                  <span className={`text-[10px] font-mono ${theme === 'light' ? 'text-stone-400' : 'text-zinc-500'}`}>TA 26/27</span>
                </div>
              </div>
            </div>

            {onLogout && (
              <button
                type="button"
                onClick={() => {
                  AttendanceStorage.logoutCurrentUser();
                  onLogout();
                }}
                className="p-1.5 text-zinc-400 hover:text-rose-400 hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer shrink-0"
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
