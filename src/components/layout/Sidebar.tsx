import React from 'react';
import { 
  ChevronLeft, 
  Plus,
  LogOut, 
  Database
} from 'lucide-react';
import { SchoolLogo } from '../ui/SchoolLogo';
import { hasPermission } from '../../lib/permissions';
import { getFilteredMenuCategories, SidebarCategory, SidebarMenuItem } from '../../config/sidebarMenu';
import { AuthUser, Role } from '../../types';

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
  onOpenEarlyCheckoutModal?: () => void;
  activeTicketCount?: number;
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
  onOpenManualCheckin,
  activeTicketCount = 0,
  onOpenRecapModal,
  quickStats,
  onLogout,
  showBadges = false,
}) => {
  const computedRoleTitle = roleTitle || (
    currentUser?.role === 'guru_piket' 
      ? 'Panel Guru Piket'
      : currentUser?.role === 'kesiswaan'
        ? 'Panel Kesiswaan'
        : 'Panel Super Admin'
  );

  const categories: SidebarCategory[] = getFilteredMenuCategories(currentUser);

  const isItemActive = (item: SidebarMenuItem): boolean => {
    if (activeTab === item.id) return true;
    if (activeTab === 'monitoring' && item.id === 'overview') return true;
    if (activeTab === 'leaderboard_early' && item.id === 'leaderboard') return true;
    if (activeTab === 'leaderboard_late' && item.id === 'late_reports') return true;
    if ((activeTab === 'riwayat_guru' || activeTab === 'teacher_leaderboard') && item.id === 'teacher_reports') return true;
    return false;
  };

  return (
    <>
      {/* Backdrop overlay for mobile / unpinned drawer */}
      {isSidebarOpen && !isSidebarPinned && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 bg-slate-950/60 z-40 backdrop-blur-xs transition-opacity cursor-pointer"
          title="Klik di luar untuk menutup menu samping"
        />
      )}

      {/* Main Sidebar Container */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white dark:bg-[#0F172A] border-r border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 flex flex-col transition-all duration-200 ease-in-out shadow-2xl lg:shadow-none shrink-0 ${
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
        <div className="h-16 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 bg-white dark:bg-[#0F172A]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="bg-white p-1 rounded-lg ring-1 ring-slate-200 dark:ring-white/10 shrink-0 shadow-2xs flex items-center justify-center">
              <SchoolLogo size="xs" variant="full" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900 dark:text-white tracking-tight leading-tight select-none truncate">
                {schoolName}
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 tracking-wider truncate leading-tight mt-0.5">
                {computedRoleTitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsSidebarOpen(false)}
            title="Ciutkan Menu Samping"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>

        {/* Primary CTA: Presensi Manual (Sticky Top Action) */}
        {onOpenManualCheckin && hasPermission(currentUser, 'manual_checkin') && (
          <div className="px-3 pt-3 pb-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                onOpenManualCheckin();
                if (!isSidebarPinned || (typeof window !== 'undefined' && window.innerWidth < 1024)) {
                  setIsSidebarOpen(false);
                }
              }}
              className="w-full h-9 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
              title="Input Presensi Manual Siswa Tanpa Kartu"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Presensi Manual</span>
            </button>
          </div>
        )}

        {/* Scrollable Sidebar Body (4 Clean Groups, No Duplicate Utilities) */}
        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-4 slim-scrollbar">
          {categories.map((cat, catIdx) => (
            <div key={catIdx} className="space-y-0.5">
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 px-3 pt-1 pb-1">
                {cat.name}
              </div>

              <div className="space-y-0.5">
                {cat.items.map((tab) => {
                  const Icon = tab.icon;
                  const isSelected = isItemActive(tab);
                  const showTicketBadge = tab.id === 'early_checkout' && activeTicketCount > 0;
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
                      {showTicketBadge ? (
                        <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                          {activeTicketCount}
                        </span>
                      ) : showBadges && tab.badge ? (
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700/60">
                          {tab.badge}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Optional Subtle Archive Recap Link */}
          {onOpenRecapModal && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  onOpenRecapModal();
                  if (!isSidebarPinned) setIsSidebarOpen(false);
                }}
                className="w-full flex items-center gap-2.5 h-9 px-3 rounded-lg text-left text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
                title="Lihat Rincian Arsip Otomatis / Pergantian Hari"
              >
                <Database className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="truncate">Rincian Arsip Harian</span>
              </button>
            </div>
          )}

          {/* Compact Quick Stats Box (e.g. for Guru Piket) */}
          {quickStats && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 border border-slate-200 dark:border-slate-800 text-[11px] space-y-1.5">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 font-semibold">
                  <span>Total Siswa</span>
                  <span className="text-slate-900 dark:text-white font-mono font-bold tabular-nums">{quickStats.totalStudents}</span>
                </div>
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span>Hadir Hari Ini</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-mono font-bold tabular-nums">
                    {quickStats.totalPresentToday}
                    {quickStats.presentPercentage !== undefined ? ` (${quickStats.presentPercentage}%)` : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span>Terlambat</span>
                  <span className="text-amber-600 dark:text-amber-400 font-mono font-bold tabular-nums">{quickStats.totalLate}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sidebar Footer: User Account Widget */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] shrink-0">
          <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#151F32] shadow-2xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 font-mono font-bold text-xs border bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30">
                {currentUser?.name ? currentUser.name.charAt(0).toUpperCase() : (currentUser?.role === 'guru_piket' ? 'G' : 'A')}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate text-slate-900 dark:text-slate-100">
                  {currentUser?.name || (currentUser?.role === 'guru_piket' ? 'Petugas Guru Piket' : 'Super Administrator')}
                </p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                    {currentUser?.role === 'admin' ? 'ADMIN' : (currentUser?.role ? currentUser.role.replace('_', ' ').toUpperCase() : 'ADMIN')}
                  </span>
                </div>
              </div>
            </div>

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0"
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
