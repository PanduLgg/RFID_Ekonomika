import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  GateLocation, 
  SchoolSchedule, 
  AttendanceAttemptResult, 
  AttendanceRecord, 
  AttendanceStats, 
  Role, 
  Student, 
  Teacher, 
  SystemUser,
  AuthUser 
} from '../../types';
import { isTeacherAttendance } from '../../lib/storage';
import { SchoolLogo } from '../SchoolLogo';
import { UserAvatar } from '../UserAvatar';
import { StatusBadge } from '../ui/StatusBadge';
import { AnimatedDigitalClock } from './AnimatedDigitalClock';
import { KioskTapPopup } from './KioskTapPopup';
import {
  MapPin,
  Lock,
  Unlock,
  SlidersHorizontal,
  X,
  Maximize2,
  Minimize2,
  Bell,
  BellOff,
  Database,
  WifiOff,
  ShieldCheck,
  LogOut,
  ChevronRight,
  CalendarDays,
  Users,
  UserCheck,
  Clock,
  CheckCircle2,
  UserX
} from 'lucide-react';

export interface KioskDesktopPanelProps {
  currentSchedule: SchoolSchedule;
  sessionTheme: any;
  dateStr: string;
  timeStr: string;
  dynamicGreeting: string;
  isLocked: boolean;
  isCheckoutSession: boolean;
  isKioskClosed: boolean;
  gateLocation: GateLocation;
  gateTitle: string;
  setGateLocation: (loc: GateLocation) => void;
  stats: AttendanceStats;
  recentLogs: AttendanceRecord[];
  allTeachers: Teacher[];
  studentMap: Map<string, Student>;
  teacherMap: Map<string, Teacher>;
  activeOverlay: AttendanceAttemptResult | null;
  keystrokeBuffer: string;
  currentUser: AuthUser | SystemUser | null;
  onOpenDashboard: (role: Role) => void;
  onOpenLogin: () => void;
  onLogout?: () => void;
  isOnline: boolean;
  pendingOfflineCount: number;
  isKioskLocked: boolean;
  isFullscreen: boolean;
  toggleFullscreen: () => void;
  handleToggleLock: () => void;
  isMuted?: boolean;
  setIsMuted?: (val: boolean) => void;
  executeProtectedAction: (action: () => void, title?: string) => void;
  onPreviewLog: (log: AttendanceRecord) => void;
  onOpenDbInfoModal: () => void;
  onManualLockToggle: () => void;
  dismissOverlay: () => void;
  pendingEarlyAuth?: import('./useRfidScanner').PendingEarlyAuth | null;
  onCancelPendingEarlyAuth?: () => void;
}

export const KioskDesktopPanel: React.FC<KioskDesktopPanelProps> = ({
  currentSchedule,
  sessionTheme,
  dateStr,
  timeStr,
  dynamicGreeting,
  isLocked,
  isCheckoutSession,
  isKioskClosed,
  gateLocation,
  gateTitle,
  setGateLocation,
  stats,
  recentLogs,
  allTeachers,
  studentMap,
  teacherMap,
  activeOverlay,
  keystrokeBuffer,
  currentUser,
  onOpenDashboard,
  onOpenLogin,
  onLogout,
  isOnline,
  pendingOfflineCount,
  isKioskLocked,
  isFullscreen,
  toggleFullscreen,
  handleToggleLock,
  isMuted,
  setIsMuted,
  executeProtectedAction,
  onPreviewLog,
  onOpenDbInfoModal,
  onManualLockToggle,
  dismissOverlay,
  pendingEarlyAuth,
  onCancelPendingEarlyAuth
}) => {
  const [isActionMenuOpen, setIsActionMenuOpen] = useState(false);
  const actionMenuRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside or escape key
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (actionMenuRef.current && !actionMenuRef.current.contains(event.target as Node)) {
        setIsActionMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsActionMenuOpen(false);
      }
    };

    if (isActionMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);

      // Auto-close control dropdown after 30 seconds of inactivity
      const autoCloseTimer = setTimeout(() => {
        setIsActionMenuOpen(false);
      }, 30000);

      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
        document.removeEventListener('keydown', handleKeyDown);
        clearTimeout(autoCloseTimer);
      };
    }
  }, [isActionMenuOpen]);

  return (
    <div className="hidden md:flex flex-col flex-1 min-h-0 w-full overflow-hidden justify-between gap-2 sm:gap-2.5">
      {/* 1. DESKTOP KIOSK TOP INFO HEADER (AUTOMATICALLY HIDES ON TAP FOR 3 SECONDS TO HIGHLIGHT USER DATA) */}
      <AnimatePresence>
        {!activeOverlay && (
          <motion.div
            key="desktop-kiosk-top-navbar"
            initial={{ opacity: 0, height: 0, y: -20 }}
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={{ opacity: 0, height: 0, y: -20 }}
            transition={{ duration: 0.25, ease: 'easeInOut' }}
            className="bg-white border border-slate-200 rounded-2xl p-2 sm:p-2.5 px-3 sm:px-4 shadow-xs shrink-0 w-full max-w-full text-slate-900"
          >
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 xl:gap-4 w-full min-w-0">
              {/* Left: School Logo & Brand Title */}
              <div className="justify-self-start flex items-center gap-2.5 xl:gap-3.5 shrink-0">
                <div className="bg-white p-1 xl:p-1.5 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-center shrink-0">
                  <SchoolLogo size="sm" variant="full" customUrl={currentSchedule.schoolLogo} />
                </div>
                
                <div className="flex flex-col justify-center min-w-0">
                  <span className="font-black text-sm sm:text-base xl:text-lg text-slate-900 tracking-tight uppercase leading-tight select-none truncate">
                    {currentSchedule.schoolName || 'Sistem Presensi Sekolah'}
                  </span>
                  <span className={`text-[9px] sm:text-[10px] xl:text-[11px] font-black tracking-wider uppercase leading-tight select-none mt-0.5 ${sessionTheme.subtitleClass}`}>
                    {currentSchedule.schoolSubtitle || 'SMART SYSTEM RFID ATTENDANCE'}
                  </span>
                </div>
              </div>

              {/* Center: Symmetrical Date Display */}
              <div className="justify-self-center flex items-center justify-center gap-2 text-center min-w-0">
                <CalendarDays className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="text-xs sm:text-sm xl:text-base font-black text-slate-900 uppercase tracking-wide truncate">
                  {dateStr}
                </span>
              </div>

              {/* Right: Consolidated Action Container (Connection Pill + Lock Button + Dropdown Control) */}
              <div className="justify-self-end relative shrink-0 flex items-center gap-2">
                {/* Pill Status Koneksi Ringkas */}
                <div className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border shadow-2xs select-none ${
                  isOnline && pendingOfflineCount === 0
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-300 animate-pulse'
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${
                    isOnline && pendingOfflineCount === 0 ? 'bg-emerald-500' : 'bg-amber-500'
                  }`} />
                  <span>{isOnline && pendingOfflineCount === 0 ? 'Online' : pendingOfflineCount > 0 ? `${pendingOfflineCount} Antrean` : 'Offline'}</span>
                </div>

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onManualLockToggle();
                  }}
                  className={`flex items-center justify-center w-9 h-9 rounded-xl border transition-all cursor-pointer shadow-xs ${
                    isLocked 
                      ? 'bg-amber-600 hover:bg-amber-500 text-white border-amber-700 shadow-amber-500/25 ring-2 ring-amber-400/30' 
                      : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                  }`}
                  title={isLocked ? 'Buka Kunci Layar Kiosk (PIN)' : 'Kunci Keamanan Layar Kiosk (Anti-Spam RFID)'}
                  aria-label="Kunci Keamanan Layar Kiosk"
                >
                  {isLocked ? (
                    <Lock className="w-4 h-4 text-white" />
                  ) : (
                    <Unlock className="w-4 h-4 text-slate-700" />
                  )}
                </button>

                <div className="relative" ref={actionMenuRef}>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setIsActionMenuOpen(prev => !prev);
                    }}
                    className={`relative flex items-center justify-center w-9 h-9 rounded-xl border transition-all cursor-pointer shadow-xs ${
                      isActionMenuOpen 
                        ? 'bg-slate-800 text-white border-slate-700 shadow-md ring-2 ring-slate-400/30' 
                        : 'bg-slate-900 hover:bg-slate-800 text-white border-slate-800'
                    }`}
                    title="Menu Kontrol Kiosk"
                    aria-label="Menu Kontrol Kiosk"
                    aria-expanded={isActionMenuOpen}
                  >
                    {isActionMenuOpen ? (
                      <X className="w-4 h-4 text-white" />
                    ) : (
                      <SlidersHorizontal className="w-4 h-4 text-white" />
                    )}

                    {/* Ambient Status Dot */}
                    <span 
                      className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ring-2 ring-slate-900 dark:ring-[#151F32] ${
                        !isOnline || pendingOfflineCount > 0
                          ? 'bg-amber-400 animate-pulse'
                          : isKioskLocked 
                          ? 'bg-amber-400' 
                          : sessionTheme.statusDotClass
                      }`}
                    />
                  </button>

                  {/* DESKTOP POPOVER DROPDOWN (DASHBOARD DESIGN SYSTEM) */}
                  <AnimatePresence>
                    {isActionMenuOpen && (
                      <motion.div
                        key="kiosk-action-dropdown"
                        initial={{ opacity: 0, scale: 0.95, y: -8 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: -8 }}
                        transition={{ duration: 0.15, ease: 'easeOut' }}
                        className="absolute right-0 top-full mt-2 w-72 sm:w-80 bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl p-2.5 z-50 text-slate-700 dark:text-slate-200 flex flex-col gap-1.5 select-none"
                      >
                        {/* Header Info */}
                        <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                          <div className="flex flex-col">
                            <span className="text-[10px] font-bold tracking-widest text-slate-400 dark:text-slate-500 uppercase">Status Operasional</span>
                            <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5 mt-0.5">
                              <span className={`w-2 h-2 rounded-full ${sessionTheme.statusDotClass}`} />
                              <span>{isKioskClosed ? 'STANDBY' : isCheckoutSession ? 'SESI PULANG' : 'SESI MASUK'}</span>
                            </span>
                          </div>
                          <span className="text-[10px] font-mono font-semibold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
                            {gateTitle}
                          </span>
                        </div>

                        {/* KIOSK SCREEN LOCK GUARDIAN */}
                        <button
                          type="button"
                          onClick={() => {
                            setIsActionMenuOpen(false);
                            handleToggleLock();
                          }}
                          className={`w-full px-3 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer border ${
                            isKioskLocked
                              ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-amber-500/20'
                              : 'bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700/80'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {isKioskLocked ? (
                              <Lock className="w-4 h-4 text-amber-500 shrink-0" />
                            ) : (
                              <Unlock className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                            <div className="flex flex-col text-left min-w-0">
                              <span className="truncate">{isKioskLocked ? 'Mode Kiosk Terkunci' : 'Kunci Mode Layar Kiosk'}</span>
                              <span className="text-[9px] font-normal text-slate-500 dark:text-slate-400 truncate">
                                {isKioskLocked ? 'PIN keamanan aktif (Aman dari pembajakan)' : 'Cegah akses keluar/minimize tanpa PIN'}
                              </span>
                            </div>
                          </div>
                          <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-lg shrink-0 ml-1.5 ${
                            isKioskLocked 
                              ? 'bg-amber-500 text-white' 
                              : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                          }`}>
                            {isKioskLocked ? 'PIN AKTIF' : 'KUNCI'}
                          </span>
                        </button>

                        {/* FULLSCREEN TOGGLE */}
                        <button
                          type="button"
                          onClick={() => {
                            setIsActionMenuOpen(false);
                            executeProtectedAction(() => {
                              toggleFullscreen();
                            }, 'Buka Kunci untuk Mengubah Mode Layar Penuh');
                          }}
                          className="w-full px-3 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors flex items-center justify-between cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5">
                            {isFullscreen ? (
                              <Minimize2 className="w-4 h-4 text-slate-400 shrink-0" />
                            ) : (
                              <Maximize2 className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                            <span>{isFullscreen ? 'Keluar Mode Layar Penuh' : 'Mode Layar Penuh (Fullscreen)'}</span>
                          </div>
                          <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">F11</span>
                        </button>

                        {/* AUDIO BELL TOGGLE */}
                        {setIsMuted && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsMuted(!isMuted);
                            }}
                            className="w-full px-3 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors flex items-center justify-between cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5">
                              {isMuted ? (
                                <BellOff className="w-4 h-4 text-rose-500 shrink-0" />
                              ) : (
                                <Bell className="w-4 h-4 text-emerald-500 shrink-0" />
                              )}
                              <span>Suara Bel Notifikasi</span>
                            </div>
                            <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-lg ${
                              isMuted 
                                ? 'bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/40' 
                                : 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40'
                            }`}>
                              {isMuted ? 'SENYAP' : 'AKTIF'}
                            </span>
                          </button>
                        )}

                        {/* DATABASE & AUTO-SAVE OFFLINE DIAGNOSTIC */}
                        <button
                          type="button"
                          onClick={() => {
                            setIsActionMenuOpen(false);
                            executeProtectedAction(() => {
                              onOpenDbInfoModal();
                            }, 'Buka Kunci untuk Melihat Status Auto-Save Offline');
                          }}
                          className={`w-full px-3 py-2 rounded-xl text-xs font-bold transition-colors flex items-center justify-between cursor-pointer ${
                            isOnline && pendingOfflineCount === 0
                              ? 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                              : 'bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 border border-amber-200 dark:border-amber-800/40'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {isOnline && pendingOfflineCount === 0 ? (
                              <Database className="w-4 h-4 text-emerald-500 shrink-0" />
                            ) : (
                              <WifiOff className="w-4 h-4 text-amber-500 shrink-0 animate-pulse" />
                            )}
                            <div className="flex flex-col text-left min-w-0">
                              <span className="truncate">Auto-Save Offline</span>
                              <span className="text-[9px] font-normal text-slate-500 dark:text-slate-400 truncate">
                                {isOnline && pendingOfflineCount === 0
                                  ? 'Basis Data Cloud Terkoneksi'
                                  : `${pendingOfflineCount} Data Tertunda (Tersimpan Lokal)`}
                              </span>
                            </div>
                          </div>
                          <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-lg shrink-0 ml-1.5 ${
                            isOnline && pendingOfflineCount === 0
                              ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40'
                              : 'bg-amber-500 text-white'
                          }`}>
                            {isOnline && pendingOfflineCount === 0 ? 'CLOUD' : `${pendingOfflineCount} ANTRIAN`}
                          </span>
                        </button>

                        {/* DASHBOARD / LOGIN NAVIGATION */}
                        <div className="pt-1.5 mt-1 border-t border-slate-200 dark:border-slate-800">
                          {currentUser ? (
                            <div>
                              <button
                                type="button"
                                onClick={() => {
                                  setIsActionMenuOpen(false);
                                  executeProtectedAction(() => {
                                    onOpenDashboard(currentUser.role);
                                  }, `Buka Kunci untuk Masuk Dashboard ${currentUser.role === 'admin' ? 'Super Admin' : 'Guru Piket'}`);
                                }}
                                className="w-full px-3.5 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl text-xs font-semibold transition-all flex items-center justify-between cursor-pointer shadow-sm"
                              >
                                <div className="flex items-center gap-2">
                                  <ShieldCheck className="w-4 h-4 text-white" />
                                  <span>Buka Panel Dashboard ({currentUser.role === 'admin' ? 'Admin' : 'Guru Piket'})</span>
                                </div>
                                <ChevronRight className="w-4 h-4 text-white/80" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setIsActionMenuOpen(false);
                                onOpenLogin();
                              }}
                              className="w-full px-3.5 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl text-xs font-semibold transition-all flex items-center justify-between cursor-pointer shadow-sm"
                            >
                              <div className="flex items-center gap-2">
                                <LogOut className="w-4 h-4 rotate-180 text-white" />
                                <span>Login Petugas / Admin</span>
                              </div>
                              <ChevronRight className="w-4 h-4 text-white/80" />
                            </button>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2. MAIN CENTER CONTENT BOX (RFID TAP WORKSPACE + DIGITAL CLOCK + HOVER DETAIL) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 flex flex-col justify-between gap-2.5 relative shadow-xs overflow-hidden flex-1 min-h-0 text-slate-900">
        
        {/* SESSION HEADER STRIP: Status Sesi, Jam Operasional, & Pemilih Titik Gerbang */}
        <AnimatePresence>
          {!activeOverlay && (
            <motion.div
              key="session-header-strip"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5 shrink-0 overflow-hidden"
            >
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                {/* Clean Session Title Badge */}
                <span className={`px-3 py-1 rounded-full text-xs sm:text-sm font-black uppercase tracking-wider shadow-xs ${sessionTheme.sessionBadgeClass}`}>
                  {sessionTheme.sessionBadgeText}
                </span>
              </div>

              {/* Gate Switcher Below Navbar */}
              <div className="flex items-center gap-1.5 shrink-0">
                <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200 text-xs shrink-0 shadow-inner">
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      executeProtectedAction(() => {
                        setGateLocation('pintu_depan');
                      }, 'Buka Kunci untuk Ganti Gerbang');
                    }}
                    className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                      gateLocation === 'pintu_depan'
                        ? `${sessionTheme.activeGateBtnClass} shadow-xs`
                        : 'bg-slate-100 text-slate-600 border border-slate-200 hover:text-slate-900 hover:bg-slate-200'
                    }`}
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Pintu Depan</span>
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      executeProtectedAction(() => {
                        setGateLocation('pintu_belakang');
                      }, 'Buka Kunci untuk Ganti Gerbang');
                    }}
                    className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                      gateLocation === 'pintu_belakang'
                        ? `${sessionTheme.activeGateBtnClass} shadow-xs`
                        : 'bg-slate-100 text-slate-600 border border-slate-200 hover:text-slate-900 hover:bg-slate-200'
                    }`}
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Pintu Belakang</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* MAIN INLINE TAP CARD CONTAINER (WITHOUT NESTED GRAY BOX) */}
        <div className="flex-1 min-h-0 flex flex-col justify-center items-center w-full relative overflow-hidden">
          <AnimatePresence mode="popLayout">
            {activeOverlay ? (
              <KioskTapPopup
                activeOverlay={activeOverlay}
                gateLocation={gateLocation}
                pendingEarlyAuth={pendingEarlyAuth}
                onCancelPendingEarlyAuth={onCancelPendingEarlyAuth}
                onClose={dismissOverlay}
                customLogoUrl={currentSchedule.schoolLogo}
              />
            ) : (
              /* STANDBY TAP CARD TARGET BOX (CLEAN, SPACIOUS, HIGH-CONTRAST) */
              <motion.div
                key="standby-target"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.2 }}
                className={`w-full h-full py-4 sm:py-6 px-4 sm:px-8 rounded-2xl border text-center flex flex-col items-center justify-center gap-2.5 sm:gap-3.5 transition-colors duration-500 shadow-xs overflow-y-auto ${sessionTheme.standbyCardClass || 'bg-white border-slate-200'}`}
              >
                {/* Dynamic Greeting Title (High Contrast Solid Text) */}
                <div className="space-y-1 sm:space-y-1.5 max-w-2xl shrink-0 text-center">
                  <h2 className={`text-xl sm:text-2xl md:text-3xl lg:text-4xl font-black uppercase tracking-tight leading-none pt-0.5 ${sessionTheme.greetingClass || 'text-slate-900'}`}>
                    {dynamicGreeting}
                  </h2>
                </div>

                {/* Realtime Big Digital Clock Console */}
                <div className={`my-1 sm:my-2 px-4 sm:px-6 py-3.5 sm:py-4 min-h-fit ${sessionTheme.clockContainerBg || 'bg-gradient-to-b from-white via-slate-50 to-slate-100'} rounded-2xl border ${sessionTheme.clockContainerBorder} text-center max-w-2xl w-full shrink-0 shadow-xs relative overflow-hidden transition-all duration-500`}>
                  {/* Top Accent Gradient Bar */}
                  <div className={`absolute top-0 inset-x-0 h-1 ${sessionTheme.clockTopAccentBar || 'bg-emerald-500'}`} />

                  <AnimatedDigitalClock
                    timeStr={timeStr}
                    className="text-4xl sm:text-5xl md:text-6xl lg:text-[4.25rem] tabular-nums font-black font-mono tracking-tight leading-none py-1 block"
                    variant="open"
                    accentTheme={currentSchedule.kioskClockAccent || 'emerald'}
                    sessionLayoutTheme={sessionTheme}
                    showUnitLabels
                    showWibBadge
                  />
                </div>

                <p className="text-slate-600 font-semibold text-xs sm:text-sm max-w-xl mx-auto leading-relaxed shrink-0">
                  {isCheckoutSession
                    ? 'Tempelkan Kartu Pelajar RFID Anda ke alat pembaca sebelum keluar area sekolah'
                    : 'Tempelkan Kartu Pelajar RFID Anda ke alat pembaca di gerbang untuk verifikasi kehadiran'}
                </p>

                <div className="flex flex-wrap items-center justify-center gap-2 shrink-0">
                  {/* Active Reader Status with Dynamic Session Themed Styling */}
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={`${gateLocation}-${isCheckoutSession}-${keystrokeBuffer.length > 0 ? 'reading' : 'ready'}`}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                      className={`inline-flex items-center gap-2 border px-3.5 py-1.5 rounded-full text-xs font-mono font-bold shadow-xs select-none ${sessionTheme.rfidReadyBadgeClass}`}
                    >
                      <span className={`w-2 h-2 rounded-full animate-pulse ${sessionTheme.rfidReadyDotClass}`} />
                      <span>MESIN RFID SIAP</span>
                      {keystrokeBuffer.length > 0 && (
                        <span className="bg-slate-900 text-white px-2 py-0.5 rounded text-[10px] font-bold font-mono ml-1.5 animate-pulse">
                          Memindai Kartu RFID...
                        </span>
                      )}
                    </motion.div>
                  </AnimatePresence>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* BOTTOM QUICK STATS ROW (PERBESAR 4 KARTU STATISTIK DENGAN IKON & ANGKA TEBAL) */}
        <AnimatePresence>
          {!activeOverlay && (
            <motion.div
              key="bottom-stats-row"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-4 gap-3 pt-2.5 border-t border-slate-200 text-center text-xs shrink-0 overflow-hidden"
            >
              {isCheckoutSession ? (
                <>
                  <div className="bg-slate-50/70 px-4 py-2.5 sm:py-3 rounded-xl border border-slate-200 shadow-2xs">
                    <span className="text-slate-500 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 truncate">
                      <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>TOTAL SISWA</span>
                    </span>
                    <strong className="text-slate-900 text-xl sm:text-2xl xl:text-3xl font-black font-mono tabular-nums block mt-0.5">{stats.totalStudents}</strong>
                  </div>
                  <div className="bg-emerald-50/50 px-4 py-2.5 sm:py-3 rounded-xl border border-emerald-200 shadow-2xs">
                    <span className="text-emerald-700 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 truncate">
                      <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>SISWA MASUK</span>
                    </span>
                    <strong className="text-emerald-700 text-xl sm:text-2xl xl:text-3xl font-black font-mono tabular-nums block mt-0.5">{stats.totalPresentToday}</strong>
                  </div>
                  <div className="bg-sky-50/50 px-4 py-2.5 sm:py-3 rounded-xl border border-sky-200 shadow-2xs">
                    <span className="text-sky-700 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 truncate">
                      <LogOut className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>SUDAH PULANG</span>
                    </span>
                    <strong className="text-sky-700 text-xl sm:text-2xl xl:text-3xl font-black font-mono tabular-nums block mt-0.5">{stats.totalCheckoutsToday}</strong>
                  </div>
                  <div className="bg-amber-50/50 px-4 py-2.5 sm:py-3 rounded-xl border border-amber-200 shadow-2xs">
                    <span className="text-amber-700 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 truncate">
                      <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>BELUM PULANG</span>
                    </span>
                    <strong className="text-amber-700 text-xl sm:text-2xl xl:text-3xl font-black font-mono tabular-nums block mt-0.5">{Math.max(0, stats.totalPresentToday - stats.totalCheckoutsToday)}</strong>
                  </div>
                </>
              ) : (
                <>
                  <div className="bg-slate-50/70 px-4 py-2.5 sm:py-3 rounded-xl border border-slate-200 shadow-2xs">
                    <span className="text-slate-500 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 truncate">
                      <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>TOTAL SISWA</span>
                    </span>
                    <strong className="text-slate-900 text-xl sm:text-2xl xl:text-3xl font-black font-mono tabular-nums block mt-0.5">{stats.totalStudents}</strong>
                  </div>
                  <div className="bg-emerald-50/50 px-4 py-2.5 sm:py-3 rounded-xl border border-emerald-200 shadow-2xs">
                    <span className="text-emerald-700 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 truncate">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>TEPAT WAKTU</span>
                    </span>
                    <strong className="text-emerald-700 text-xl sm:text-2xl xl:text-3xl font-black font-mono tabular-nums block mt-0.5">{stats.totalOnTime}</strong>
                  </div>
                  <div className="bg-amber-50/50 px-4 py-2.5 sm:py-3 rounded-xl border border-amber-200 shadow-2xs">
                    <span className="text-amber-700 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 truncate">
                      <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>TERLAMBAT</span>
                    </span>
                    <strong className="text-amber-700 text-xl sm:text-2xl xl:text-3xl font-black font-mono tabular-nums block mt-0.5">{stats.totalLate}</strong>
                  </div>
                  <div className="bg-rose-50/50 px-4 py-2.5 sm:py-3 rounded-xl border border-rose-200 shadow-2xs">
                    <span className="text-rose-700 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 truncate">
                      <UserX className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>TIDAK MASUK</span>
                    </span>
                    <strong className={`${stats.totalPresentToday === 0 ? 'text-slate-500' : 'text-rose-700'} text-xl sm:text-2xl xl:text-3xl font-black font-mono tabular-nums block mt-0.5`}>{stats.totalAlpha}</strong>
                  </div>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>

      </div>

      {/* 3. BOTTOM HORIZONTAL STRIP: FEED ABSENSI TERKINI (6 KARTU SIMETRIS & LEGA) */}
      <AnimatePresence>
        {!activeOverlay && (
          <motion.div
            key="recent-attendance-bar"
            initial={{ opacity: 0, height: 0, scale: 0.98 }}
            animate={{ opacity: 1, height: 'auto', scale: 1 }}
            exit={{ opacity: 0, height: 0, scale: 0.98 }}
            transition={{ duration: 0.25, ease: 'easeInOut' }}
            className="bg-white border border-slate-200 rounded-2xl p-2.5 sm:p-3 flex flex-col justify-between shadow-xs shrink-0 w-full overflow-hidden text-slate-900"
          >
            <div className="flex flex-wrap items-center justify-between pb-1.5 border-b border-slate-200 shrink-0 mb-2 gap-2">
              <div className="flex items-center">
                <h3 className="font-extrabold text-slate-900 text-xs sm:text-sm">
                  {isKioskClosed ? 'Feed Riwayat Absensi Hari Ini' : 'Feed Absensi Terkini'}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border font-bold flex items-center gap-1.5 ${sessionTheme.liveFeedBadgeClass}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${sessionTheme.liveFeedDotClass}`} />
                  {sessionTheme.liveFeedBadgeText}
                </span>
                {!isKioskClosed && (
                  <span className="text-[10px] text-slate-500 font-semibold hidden sm:inline-block">
                    • Cooldown: {currentSchedule.cooldownSeconds}s
                  </span>
                )}
              </div>
            </div>

            {/* HORIZONTAL GRID FOR TAP LOGS (6 KARTU) */}
            {(() => {
              const logsToRender = recentLogs.slice(0, 6);

              if (logsToRender.length === 0) {
                return (
                  <div className="col-span-full text-center py-3 text-slate-500 font-bold text-xs bg-slate-50 rounded-xl border border-dashed border-slate-200 p-2">
                    Belum ada data pemindaian kartu hari ini.
                  </div>
                );
              }

              return (
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5 w-full">
                  {logsToRender.map((log, idx) => {
                    const isTeacher = isTeacherAttendance(log, allTeachers);
                    const matchedStudent = !isTeacher ? studentMap.get(log.studentId || log.rfidUid) : undefined;
                    const matchedTeacher = isTeacher ? teacherMap.get(log.teacherId || log.rfidUid) : undefined;
                    
                    const displayName = isTeacher 
                      ? (log.teacherName || matchedTeacher?.name || 'Guru') 
                      : (log.studentName || matchedStudent?.name || 'Siswa');
                    const subLabel = isTeacher 
                      ? (log.teacherPosition || matchedTeacher?.position || 'Guru / PTK') 
                      : (log.studentClass || matchedStudent?.class || 'Siswa');
                    const isLatestTapped = idx === 0;
                    const isEntry = log.type === 'MASUK';

                    // Derive StatusBadge variant & label
                    let statusVariant: 'hadir' | 'terlambat' | 'pulang' | 'netral' = 'hadir';
                    let statusLabel = 'MASUK';

                    if (isEntry) {
                      if (log.status === 'TERLAMBAT') {
                        statusVariant = 'terlambat';
                        statusLabel = 'TERLAMBAT';
                      } else if (log.status === 'TEPAT_WAKTU') {
                        statusVariant = 'hadir';
                        statusLabel = 'TEPAT WAKTU';
                      } else {
                        statusVariant = 'hadir';
                        statusLabel = isTeacher ? 'MASUK' : 'HADIR';
                      }
                    } else if (log.type === 'PULANG') {
                      if (log.status === 'PULANG_CEPAT') {
                        statusVariant = 'terlambat';
                        statusLabel = 'PULANG AWAL';
                      } else {
                        statusVariant = 'pulang';
                        statusLabel = 'PULANG';
                      }
                    } else {
                      statusVariant = 'netral';
                      statusLabel = log.status || 'HADIR';
                    }

                    return (
                      <div
                        key={log.id}
                        onClick={() => onPreviewLog(log)}
                        title={`Klik untuk melihat detail: ${displayName} • ${isEntry ? 'Presensi Masuk' : 'Presensi Pulang'} (${log.timeFormatted})`}
                        className={`p-2.5 border rounded-xl flex items-center gap-2.5 transition-all shadow-2xs relative cursor-pointer hover:scale-[1.02] hover:shadow-md ${
                          isLatestTapped
                            ? (log.status === 'TERLAMBAT'
                                ? 'ring-2 ring-amber-500 bg-amber-50/80 border-amber-300 shadow-sm'
                                : !isEntry
                                ? 'ring-2 ring-blue-500 bg-blue-50/80 border-blue-300 shadow-sm'
                                : 'ring-2 ring-emerald-500 bg-emerald-50/80 border-emerald-300 shadow-sm')
                            : 'bg-slate-50/80 border-slate-200 hover:border-slate-300 hover:bg-slate-100/90'
                        }`}
                      >
                        {/* Foto Kecil Avatar */}
                        <div className="relative shrink-0">
                          <UserAvatar
                            name={displayName}
                            avatarUrl={isTeacher ? matchedTeacher?.avatarUrl : matchedStudent?.avatarUrl}
                            gender={isTeacher ? matchedTeacher?.gender : matchedStudent?.gender}
                            role={isTeacher ? 'GURU' : 'SISWA'}
                            size="sm"
                            shape="square"
                            className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg shadow-2xs"
                          />
                        </div>

                        {/* Info Identitas, Waktu & Status Badge (3 Tingkat Rapi) */}
                        <div className="min-w-0 flex-1 flex flex-col justify-between overflow-hidden">
                          {/* Baris 1: Nama Lengkap */}
                          <p className="font-extrabold text-slate-900 text-xs truncate leading-tight" title={displayName}>
                            {displayName}
                          </p>

                          {/* Baris 2: Kelas / Jabatan */}
                          <p className="text-[11px] text-slate-500 font-semibold truncate leading-tight mt-0.5">
                            {subLabel}
                          </p>

                          {/* Baris 3: Jam + Status Badge */}
                          <div className="flex items-center justify-between gap-1.5 mt-1 pt-1 border-t border-slate-200/60">
                            <span className="text-[10px] font-mono text-slate-600 font-bold leading-none tabular-nums shrink-0">
                              {log.timeFormatted}
                            </span>
                            <StatusBadge
                              variant={statusVariant}
                              label={statusLabel}
                              size="xs"
                              forceLight
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}

          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
