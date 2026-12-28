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
import { SchoolLogo } from '../ui/SchoolLogo';
import { UserAvatar } from '../ui/UserAvatar';
import { StatusBadge } from '../ui/StatusBadge';
import { AnimatedDigitalClock } from './AnimatedDigitalClock';
import { KioskTapPopup } from './KioskTapPopup';
import { getKioskAttendanceBadge } from './kioskStatusBadge';
import {
  MapPin,
  Lock,
  Unlock,
  Settings,
  X,
  Maximize2,
  Minimize2,
  Bell,
  BellOff,
  Database,
  WifiOff,
  LogOut,
  LogIn,
  LayoutDashboard,
  AlertCircle,
  Users,
  UserCheck,
  Clock,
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
  sessionKey?: 'masuk' | 'terlambat' | 'pulang' | 'standby' | 'closed';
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

/**
 * KioskDesktopPanel — Rekomendasi B (Refined Original + Ambient Canvas)
 * - Mempertahankan struktur asli 3 zona (Top Header, Main Workspace + 4 KPI Besar, Feed 6 Kartu)
 * - Melebur 1 garis kotak standby ke Ambient Canvas agar Konsol Jam Digital (dengan digit chambers) lebih menonjol
 * - Micro-accent bar tipis pada 4 kartu KPI besar & soft highlight pada 6 kartu Live Feed
 * - True Overlay untuk KioskTapPopup tanpa layout-jump (height: 0)
 */
export const KioskDesktopPanel: React.FC<KioskDesktopPanelProps> = ({
  currentSchedule,
  sessionTheme,
  dateStr,
  timeStr,
  dynamicGreeting,
  isLocked,
  isCheckoutSession,
  isKioskClosed,
  sessionKey,
  gateLocation,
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

  const sessionConfig = (() => {
    if (sessionKey === 'pulang' || isCheckoutSession) {
      return {
        badgeBg: 'bg-blue-600',
        capsuleBg: 'bg-blue-50/80 border-blue-200/90 text-blue-900',
        ambientCanvas: 'bg-gradient-to-b from-blue-50/45 via-white to-white',
        icon: <LogOut className="w-3.5 h-3.5 shrink-0" />,
        label: 'SESI PULANG',
        timeRange: `${currentSchedule.exitStartTime} – ${currentSchedule.nightLockStart || '20:00'}`,
        note: 'PULANG SEKOLAH'
      };
    }
    if (sessionKey === 'terlambat') {
      return {
        badgeBg: 'bg-amber-600',
        capsuleBg: 'bg-amber-50/80 border-amber-200/90 text-amber-900',
        ambientCanvas: 'bg-gradient-to-b from-amber-50/45 via-white to-white',
        icon: <AlertCircle className="w-3.5 h-3.5 shrink-0" />,
        label: 'MASUK • LEWAT BATAS',
        timeRange: `> ${currentSchedule.entryDeadlineTime}`,
        note: 'MASUK TERLAMBAT'
      };
    }
    if (sessionKey === 'masuk') {
      return {
        badgeBg: 'bg-emerald-600',
        capsuleBg: 'bg-emerald-50/80 border-emerald-200/90 text-emerald-900',
        ambientCanvas: 'bg-gradient-to-b from-emerald-50/45 via-white to-white',
        icon: <LogIn className="w-3.5 h-3.5 shrink-0" />,
        label: 'SESI MASUK',
        timeRange: `${currentSchedule.entryStartTime} – ${currentSchedule.entryDeadlineTime}`,
        note: 'TEPAT WAKTU'
      };
    }
    if (sessionKey === 'closed' || isKioskClosed) {
      return {
        badgeBg: 'bg-slate-800',
        capsuleBg: 'bg-slate-100 border-slate-300 text-slate-800',
        ambientCanvas: 'bg-gradient-to-b from-slate-100/70 via-white to-white',
        icon: <Lock className="w-3.5 h-3.5 shrink-0" />,
        label: 'TERKUNCI',
        timeRange: 'MALAM / TUTUP',
        note: 'TERKUNCI'
      };
    }
    return {
      badgeBg: 'bg-slate-700',
      capsuleBg: 'bg-slate-50/90 border-slate-200 text-slate-800',
      ambientCanvas: 'bg-gradient-to-b from-slate-50/70 via-white to-white',
      icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
      label: 'PRA-MASUK',
      timeRange: `BUKA ${currentSchedule.entryStartTime}`,
      note: 'JAM KHUSUS'
    };
  })();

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
      const autoCloseTimer = setTimeout(() => setIsActionMenuOpen(false), 30000);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
        document.removeEventListener('keydown', handleKeyDown);
        clearTimeout(autoCloseTimer);
      };
    }
  }, [isActionMenuOpen]);

  const logsToRender = recentLogs.slice(0, 6);
  const isOverlayActive = Boolean(activeOverlay);
  const entryTimeRange =
    currentSchedule.entryStartTime && currentSchedule.entryDeadlineTime
      ? `${currentSchedule.entryStartTime}–${currentSchedule.entryDeadlineTime}`
      : undefined;

  return (
    <div className="hidden md:flex flex-col flex-1 min-h-0 w-full overflow-hidden justify-between gap-2 sm:gap-2.5 relative">
      {/* 1. DESKTOP KIOSK TOP INFO HEADER (ALWAYS BRIGHT, NEVER COVERED OR DIMMED BY TAP MODAL) */}
      <header className="bg-white border border-slate-200/80 rounded-2xl p-2 sm:p-2.5 px-3 sm:px-4 shadow-xs shrink-0 w-full max-w-full text-slate-900 relative z-40">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 xl:gap-4 w-full min-w-0">
          {/* Left: School Logo & Brand Title */}
          <div className="justify-self-start flex items-center gap-2.5 xl:gap-3.5 shrink-0 min-w-0">
            <div className="bg-white p-1 xl:p-1.5 rounded-xl border border-slate-200/90 shadow-2xs flex items-center justify-center shrink-0">
              <SchoolLogo size="sm" variant="full" customUrl={currentSchedule.schoolLogo} />
            </div>
            <div className="flex flex-col justify-center min-w-0">
              <span className="font-black text-sm sm:text-base xl:text-lg text-slate-900 tracking-tight uppercase leading-tight select-none truncate">
                {currentSchedule.schoolName || 'Sistem Presensi Sekolah'}
              </span>
              <span className={`text-[9px] sm:text-[10px] xl:text-[11px] font-black tracking-wider uppercase leading-tight select-none mt-0.5 truncate ${sessionTheme.subtitleClass}`}>
                {currentSchedule.schoolSubtitle || 'SMART SYSTEM RFID ATTENDANCE'}
              </span>
            </div>
          </div>

          {/* Center: Symmetrical Date Display */}
          <div className="justify-self-center flex items-center justify-center text-center min-w-0">
            <span className="text-sm sm:text-base xl:text-lg font-black text-slate-900 uppercase tracking-wide truncate">
              {dateStr}
            </span>
          </div>

          {/* Right: Consolidated Action Container */}
          <div className="justify-self-end relative shrink-0 flex items-center gap-2">
            {/* Connection Pill */}
            <div className={`hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold border shadow-2xs select-none ${isOnline && pendingOfflineCount === 0
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-300 animate-pulse'
              }`}>
              <span className={`w-2 h-2 rounded-full ${isOnline && pendingOfflineCount === 0 ? 'bg-emerald-500' : 'bg-amber-500'
                }`} />
              <span>{isOnline && pendingOfflineCount === 0 ? 'Online' : pendingOfflineCount > 0 ? `${pendingOfflineCount} Antrean` : 'Offline'}</span>
            </div>

            <div className="hidden sm:block h-5 w-px bg-slate-200 mx-0.5" />

            {/* Operational Lock Button */}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                executeProtectedAction(() => {
                  onManualLockToggle();
                }, isLocked ? 'Buka Kunci untuk Mengaktifkan Scanner' : 'Buka Kunci untuk Menutup Kiosk');
              }}
              className={`h-9 px-3 rounded-xl border font-bold text-xs inline-flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs ${isLocked
                  ? 'bg-amber-600 hover:bg-amber-500 text-white border-amber-700 ring-2 ring-amber-400/30'
                  : 'bg-amber-50/80 hover:bg-amber-100/80 text-amber-800 border-amber-200/90'
                }`}
              title={isLocked ? 'Buka Kembali Scanner Kiosk' : 'Tutup & Nonaktifkan Scanner Kiosk'}
              aria-label={isLocked ? 'Buka Kembali Scanner Kiosk' : 'Tutup & Nonaktifkan Scanner Kiosk'}
            >
              <Lock className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">{isLocked ? 'Terkunci' : 'Tutup Kiosk'}</span>
            </button>

            {/* Settings Dropdown */}
            <div className="relative" ref={actionMenuRef}>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setIsActionMenuOpen(prev => !prev);
                }}
                className={`bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl h-9 px-3 text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer ${isActionMenuOpen ? 'bg-slate-100 ring-2 ring-slate-400/30' : ''
                  }`}
                title="Menu Pengaturan Kiosk"
                aria-label="Menu Pengaturan Kiosk"
                aria-expanded={isActionMenuOpen}
              >
                {isActionMenuOpen ? (
                  <X className="w-4 h-4 text-slate-600 shrink-0" />
                ) : (
                  <Settings className="w-4 h-4 text-slate-600 shrink-0" />
                )}
                <span className="hidden sm:inline">Pengaturan</span>
              </button>

              <AnimatePresence>
                {isActionMenuOpen && (
                  <motion.div
                    key="kiosk-action-dropdown"
                    initial={{ opacity: 0, scale: 0.95, y: -8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: -8 }}
                    transition={{ duration: 0.15, ease: 'easeOut' }}
                    className="absolute right-0 top-full mt-2 w-64 bg-white border border-slate-200 rounded-2xl shadow-xl p-1.5 text-slate-800 z-50 flex flex-col gap-1 select-none"
                  >
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        setIsActionMenuOpen(false);
                        executeProtectedAction(() => toggleFullscreen(), 'Buka Kunci untuk Mengubah Mode Layar Penuh');
                      }}
                      className="w-full px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors flex items-center justify-between cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        {isFullscreen ? <Minimize2 className="w-4 h-4 text-slate-500 shrink-0" /> : <Maximize2 className="w-4 h-4 text-slate-500 shrink-0" />}
                        <span>Layar Penuh</span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                        {isFullscreen ? 'AKTIF' : 'F11'}
                      </span>
                    </button>

                    {setIsMuted && (
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          setIsMuted(!isMuted);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors flex items-center justify-between cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          {isMuted ? <BellOff className="w-4 h-4 text-rose-500 shrink-0" /> : <Bell className="w-4 h-4 text-emerald-600 shrink-0" />}
                          <span>Suara Bel</span>
                        </div>
                        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-lg border ${isMuted ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}>
                          {isMuted ? 'SENYAP' : 'AKTIF'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        setIsActionMenuOpen(false);
                        handleToggleLock();
                      }}
                      className="w-full px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors flex items-center justify-between cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        {isKioskLocked ? <Lock className="w-4 h-4 text-amber-500 shrink-0" /> : <Unlock className="w-4 h-4 text-slate-500 shrink-0" />}
                        <span>Kunci Layar PIN</span>
                      </div>
                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-lg border ${isKioskLocked ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}>
                        {isKioskLocked ? 'AKTIF' : 'NONAKTIF'}
                      </span>
                    </button>

                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        setIsActionMenuOpen(false);
                        executeProtectedAction(() => onOpenDbInfoModal(), 'Buka Kunci untuk Melihat Status Auto-Save Offline');
                      }}
                      className="w-full px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors flex items-center justify-between cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {isOnline && pendingOfflineCount === 0 ? (
                          <Database className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <WifiOff className="w-4 h-4 text-amber-500 shrink-0 animate-pulse" />
                        )}
                        <span>Sinkron Cloud</span>
                      </div>
                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-lg border ${isOnline && pendingOfflineCount === 0
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}>
                        {isOnline && pendingOfflineCount === 0 ? 'TERHUBUNG' : pendingOfflineCount > 0 ? `OFFLINE (${pendingOfflineCount})` : 'OFFLINE'}
                      </span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Dashboard / Login */}
            {currentUser ? (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  executeProtectedAction(() => {
                    onOpenDashboard(currentUser.role);
                  }, `Buka Dashboard ${currentUser.role === 'admin' ? 'Super Admin' : 'Guru Piket'}`);
                }}
                className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl h-9 px-3.5 text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-all cursor-pointer shrink-0"
                title="Buka Panel Dashboard"
              >
                <LayoutDashboard className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Dashboard</span>
              </button>
            ) : (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  executeProtectedAction(() => onOpenLogin(), 'Buka Kunci untuk Login Petugas');
                }}
                className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl h-9 px-3.5 text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-all cursor-pointer shrink-0"
                title="Login Petugas / Admin"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Login</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* CENTRAL STAGE ARENA (BETWEEN TOP KIOSK HEADER & BOTTOM RUNNING MARQUEE) */}
      <div className="relative flex-1 min-h-0 w-full">
        {/* STANDBY LAYER: SMOOTH SIMULTANEOUS MORPH WITHOUT FREEZING KIOSK */}
        <div
          className={`kiosk-arena-standby h-full w-full flex flex-col justify-between gap-2 sm:gap-2.5 ${isOverlayActive ? 'kiosk-arena-standby-morphed' : ''
            }`}
        >
          {/* 2. MAIN WORKSPACE — AMBIENT CANVAS (TANPA KOTAK STANDBY BERLAPIS) + KONSOL JAM + 4 KPI BESAR */}
          <section className={`border border-slate-200/80 rounded-2xl p-3 sm:p-4 flex flex-col justify-between gap-2.5 relative shadow-xs overflow-hidden flex-1 min-h-0 text-slate-900 transition-colors duration-500 ${sessionConfig.ambientCanvas}`}>
            {/* Top Subtle Session Accent Line */}
            <div className={`absolute top-0 inset-x-0 h-1 ${sessionTheme.clockTopAccentBar || 'bg-emerald-500'}`} />

            {/* SESSION HEADER STRIP: Dual-Segment Session Capsule + Gate Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-2.5 shrink-0">
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <div className={`inline-flex items-center h-8 rounded-full p-0.5 pr-3.5 border shadow-2xs gap-2.5 select-none ${sessionConfig.capsuleBg}`}>
                  <span className={`inline-flex items-center justify-center gap-1.5 h-full px-3 rounded-full text-[11px] font-black uppercase tracking-wider text-white leading-none ${sessionConfig.badgeBg}`}>
                    {sessionConfig.icon}
                    <span>{sessionConfig.label}</span>
                  </span>
                  <div className="inline-flex items-center gap-2.5 leading-none">
                    <div className="inline-flex items-center gap-1.5 leading-none">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span className="font-mono font-extrabold text-xs tabular-nums tracking-tight leading-none">{sessionConfig.timeRange}</span>
                    </div>
                    <span className="h-3.5 w-px bg-current/25 shrink-0" />
                    <span className="hidden lg:inline text-[11px] font-extrabold uppercase tracking-wider leading-none">{sessionConfig.note}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <div className="flex items-center bg-slate-100/90 p-0.5 rounded-xl border border-slate-200 text-xs shrink-0">
                  <button
                    type="button"
                    tabIndex={-1}
                    disabled={gateLocation === 'pintu_depan'}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      if (gateLocation === 'pintu_depan') return;
                      executeProtectedAction(() => setGateLocation('pintu_depan'), 'Buka Kunci untuk Ganti Gerbang');
                    }}
                    className={`px-3 py-1 rounded-lg font-bold transition-all whitespace-nowrap flex items-center gap-1.5 ${gateLocation === 'pintu_depan'
                        ? `${sessionTheme.activeGateBtnClass} shadow-xs cursor-default`
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer'
                      }`}
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Pintu Depan</span>
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    disabled={gateLocation === 'pintu_belakang'}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      if (gateLocation === 'pintu_belakang') return;
                      executeProtectedAction(() => setGateLocation('pintu_belakang'), 'Buka Kunci untuk Ganti Gerbang');
                    }}
                    className={`px-3 py-1 rounded-lg font-bold transition-all whitespace-nowrap flex items-center gap-1.5 ${gateLocation === 'pintu_belakang'
                        ? `${sessionTheme.activeGateBtnClass} shadow-xs cursor-default`
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer'
                      }`}
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Pintu Belakang</span>
                  </button>
                </div>
              </div>
            </div>

            {/* HERO CLOCK & TAP AREA (DIRECTLY ON AMBIENT CANVAS — NO REDUNDANT STANDBY BORDER) */}
            <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center gap-2.5 sm:gap-3.5 py-2 px-4 overflow-y-auto">
              {/* Dynamic Greeting */}
              <h2 className={`text-2xl sm:text-3xl lg:text-4xl xl:text-5xl font-black uppercase tracking-wide leading-none ${sessionTheme.greetingClass || 'text-slate-900'}`}>
                {dynamicGreeting}
              </h2>

              {/* Realtime Big Digital Clock Console (Digit Chambers Dipertahankan Penuh) */}
              <div className={`my-1 px-6 sm:px-10 py-4 sm:py-6 min-h-fit ${sessionTheme.clockContainerBg || 'bg-gradient-to-b from-white via-slate-50 to-slate-100'} rounded-2xl border ${sessionTheme.clockContainerBorder} text-center max-w-3xl w-full shrink-0 shadow-sm relative overflow-hidden transition-all duration-500`}>
                <div className={`absolute top-0 inset-x-0 h-1 ${sessionTheme.clockTopAccentBar || 'bg-emerald-500'}`} />
                <AnimatedDigitalClock
                  timeStr={timeStr}
                  className="text-5xl sm:text-6xl lg:text-7xl xl:text-[5.25rem] tabular-nums font-black font-mono tracking-tight leading-none py-1 block"
                  variant="open"
                  accentTheme={currentSchedule.kioskClockAccent || 'emerald'}
                  sessionLayoutTheme={sessionTheme}
                  showUnitLabels={false}
                  showWibBadge={false}
                />
              </div>

              <p className="text-slate-600 font-semibold text-sm sm:text-base xl:text-lg max-w-2xl mx-auto leading-relaxed shrink-0">
                {isCheckoutSession
                  ? 'Tempelkan Kartu Presensi Anda ke alat pembaca sebelum keluar area sekolah'
                  : 'Tempelkan Kartu Presensi Anda ke alat pembaca di gerbang untuk verifikasi kehadiran'}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2 shrink-0">
                <div
                  className={`inline-flex items-center gap-2 border px-5 py-2 rounded-full text-xs sm:text-sm font-mono font-extrabold shadow-2xs select-none transition-colors duration-150 ${sessionTheme.rfidReadyBadgeClass}`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full animate-pulse ${sessionTheme.rfidReadyDotClass}`} />
                  <span>MESIN RFID SIAP MEMINDAI</span>
                  {keystrokeBuffer.length > 0 && (
                    <span className="bg-slate-900 text-white px-2.5 py-0.5 rounded text-[10px] font-bold font-mono ml-1.5">
                      Memindai Kartu...
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* BOTTOM QUICK STATS ROW: 4 KARTU KPI BESAR DENGAN MICRO-ACCENT TOP BAR */}
            <div className="grid grid-cols-4 gap-3 pt-2.5 border-t border-slate-200/70 text-center text-xs shrink-0">
              {isCheckoutSession ? (
                <>
                  <div className="relative overflow-hidden bg-slate-50/90 px-4 py-2.5 sm:py-3 rounded-xl border border-slate-200/90 shadow-2xs">
                    <div className="absolute top-0 inset-x-0 h-1 bg-slate-400/70" />
                    <span className="text-slate-500 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 truncate">
                      <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>TOTAL SISWA</span>
                    </span>
                    <strong className="text-slate-900 text-2xl sm:text-3xl xl:text-4xl font-black font-mono tabular-nums block mt-0.5">{stats.totalStudents}</strong>
                  </div>
                  <div className="relative overflow-hidden bg-emerald-50/60 px-4 py-2.5 sm:py-3 rounded-xl border border-emerald-200/90 shadow-2xs">
                    <div className="absolute top-0 inset-x-0 h-1 bg-emerald-500" />
                    <span className="text-emerald-700 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 truncate">
                      <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>SISWA MASUK</span>
                    </span>
                    <strong className="text-emerald-700 text-2xl sm:text-3xl xl:text-4xl font-black font-mono tabular-nums block mt-0.5">{stats.totalPresentToday}</strong>
                  </div>
                  <div className="relative overflow-hidden bg-sky-50/60 px-4 py-2.5 sm:py-3 rounded-xl border border-sky-200/90 shadow-2xs">
                    <div className="absolute top-0 inset-x-0 h-1 bg-sky-500" />
                    <span className="text-sky-700 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 truncate">
                      <LogOut className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>SUDAH PULANG</span>
                    </span>
                    <strong className="text-sky-700 text-2xl sm:text-3xl xl:text-4xl font-black font-mono tabular-nums block mt-0.5">{stats.totalCheckoutsToday}</strong>
                  </div>
                  <div className="relative overflow-hidden bg-amber-50/60 px-4 py-2.5 sm:py-3 rounded-xl border border-amber-200/90 shadow-2xs">
                    <div className="absolute top-0 inset-x-0 h-1 bg-amber-500" />
                    <span className="text-amber-700 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 truncate">
                      <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>BELUM PULANG</span>
                    </span>
                    <strong className="text-amber-700 text-2xl sm:text-3xl xl:text-4xl font-black font-mono tabular-nums block mt-0.5">{Math.max(0, stats.totalPresentToday - stats.totalCheckoutsToday)}</strong>
                  </div>
                </>
              ) : (
                <>
                  <div className="relative overflow-hidden bg-slate-50/90 px-4 py-2.5 sm:py-3 rounded-xl border border-slate-200/90 shadow-2xs">
                    <div className="absolute top-0 inset-x-0 h-1 bg-slate-400/70" />
                    <span className="text-slate-500 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 truncate">
                      <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>TOTAL SISWA</span>
                    </span>
                    <strong className="text-slate-900 text-2xl sm:text-3xl xl:text-4xl font-black font-mono tabular-nums block mt-0.5">{stats.totalStudents}</strong>
                  </div>
                  <div className="relative overflow-hidden bg-emerald-50/60 px-4 py-2.5 sm:py-3 rounded-xl border border-emerald-200/90 shadow-2xs">
                    <div className="absolute top-0 inset-x-0 h-1 bg-emerald-500" />
                    <span className="text-emerald-700 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 truncate">
                      <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>TEPAT WAKTU</span>
                    </span>
                    <strong className="text-emerald-700 text-2xl sm:text-3xl xl:text-4xl font-black font-mono tabular-nums block mt-0.5">{stats.totalOnTime}</strong>
                  </div>
                  <div className="relative overflow-hidden bg-amber-50/60 px-4 py-2.5 sm:py-3 rounded-xl border border-amber-200/90 shadow-2xs">
                    <div className="absolute top-0 inset-x-0 h-1 bg-amber-500" />
                    <span className="text-amber-700 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 truncate">
                      <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>TERLAMBAT</span>
                    </span>
                    <strong className="text-amber-700 text-2xl sm:text-3xl xl:text-4xl font-black font-mono tabular-nums block mt-0.5">{stats.totalLate}</strong>
                  </div>
                  <div className="relative overflow-hidden bg-rose-50/60 px-4 py-2.5 sm:py-3 rounded-xl border border-rose-200/90 shadow-2xs">
                    <div className="absolute top-0 inset-x-0 h-1 bg-rose-500" />
                    <span className="text-rose-700 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 truncate">
                      <UserX className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>BELUM ABSEN</span>
                    </span>
                    <strong className={`${stats.totalPresentToday === 0 ? 'text-slate-500' : 'text-rose-700'} text-2xl sm:text-3xl xl:text-4xl font-black font-mono tabular-nums block mt-0.5`}>{stats.totalAlpha}</strong>
                  </div>
                </>
              )}
            </div>
          </section>

          {/* 3. BOTTOM HORIZONTAL STRIP: FEED ABSENSI TERKINI (6 KARTU SIMETRIS — REFINED ORIGINAL) */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-2.5 sm:p-3 flex flex-col justify-between shadow-xs shrink-0 w-full overflow-hidden text-slate-900">
            <div className="flex flex-wrap items-center justify-between pb-1.5 border-b border-slate-200/70 shrink-0 mb-2 gap-2">
              <h3 className="font-extrabold text-slate-900 text-xs sm:text-sm">
                {isKioskClosed ? 'Feed Riwayat Absensi Hari Ini' : 'Feed Absensi Terkini'}
              </h3>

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

            {logsToRender.length === 0 ? (
              <div className="text-center py-3 text-slate-500 font-bold text-xs bg-slate-50 rounded-xl border border-dashed border-slate-200 p-2">
                Belum ada data pemindaian kartu hari ini.
              </div>
            ) : (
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
                  const isLatestTapped = idx === 0 && (() => {
                    if (!log.timestamp) return true;
                    const timeMs = new Date(log.timestamp).getTime();
                    return isNaN(timeMs) || Date.now() - timeMs <= 10 * 60 * 1000;
                  })();
                  const isEntry = log.type === 'MASUK';
                  const { variant: statusVariant, label: statusLabel } = getKioskAttendanceBadge(log, isTeacher);

                  return (
                    <div
                      key={log.id}
                      onClick={() => onPreviewLog(log)}
                      title={`Klik untuk melihat detail: ${displayName} • ${isEntry ? 'Presensi Masuk' : 'Presensi Pulang'} (${log.timeFormatted})`}
                      className={`p-2.5 border rounded-xl flex items-center gap-2.5 transition-all shadow-2xs relative cursor-pointer hover:shadow-sm ${isLatestTapped
                          ? (log.status === 'TERLAMBAT'
                            ? 'ring-2 ring-amber-400/70 bg-amber-50/70 border-amber-300'
                            : !isEntry
                              ? 'ring-2 ring-blue-400/70 bg-blue-50/70 border-blue-300'
                              : 'ring-2 ring-emerald-400/70 bg-emerald-50/70 border-emerald-300')
                          : 'bg-slate-50/70 border-slate-200/80 hover:border-slate-300 hover:bg-slate-100/80'
                        }`}
                    >
                      <div className="relative shrink-0">
                        <UserAvatar
                          name={displayName}
                          avatarUrl={isTeacher ? matchedTeacher?.avatarUrl : matchedStudent?.avatarUrl}
                          gender={isTeacher ? matchedTeacher?.gender : matchedStudent?.gender}
                          role={isTeacher ? 'GURU' : 'SISWA'}
                          size="sm"
                          shape="square"
                          className="w-9 h-9 rounded-lg"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-slate-900 text-xs truncate">{displayName}</span>
                          <span className="font-mono text-[10px] font-bold text-slate-500 tabular-nums shrink-0">
                            {(log.timeFormatted || '').slice(0, 5)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1 mt-1">
                          <span className="text-[10px] text-slate-500 font-medium truncate">{subLabel}</span>
                          <StatusBadge variant={statusVariant} label={statusLabel} size="xs" forceLight />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* 4. FULL-STAGE HERO IDENTITY TAKEOVER (EXPANDS EDGE-TO-EDGE FILLING 100% CENTRAL ARENA) */}
        <AnimatePresence>
          {activeOverlay && (
            <div className="absolute inset-0 z-30 flex items-stretch justify-center">
              <KioskTapPopup
                activeOverlay={activeOverlay}
                gateLocation={gateLocation}
                pendingEarlyAuth={pendingEarlyAuth}
                onCancelPendingEarlyAuth={onCancelPendingEarlyAuth}
                onClose={dismissOverlay}
                customLogoUrl={currentSchedule.schoolLogo}
                schoolName={currentSchedule.schoolName}
                entryTimeRange={entryTimeRange}
              />
            </div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
