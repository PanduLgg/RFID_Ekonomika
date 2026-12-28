import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { 
  GateLocation, 
  SchoolSchedule, 
  AttendanceRecord, 
  AttendanceStats, 
  Role, 
  Student, 
  Teacher, 
  SystemUser,
  AuthUser,
  EarlyCheckoutTicket,
  KioskRemoteCommandState
} from '../../types';
import { AttendanceStorage, isTeacherAttendance } from '../../lib/storage';
import { db, isFirebaseConfigured } from '../../lib/firebase';
import { hasOpenOverlays } from '../../lib/overlayStack';
import { doc, onSnapshot } from 'firebase/firestore';
import { AlertTriangle, Lock, Maximize2, KeyRound } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { KioskPinModal } from './KioskPinModal';
import { OfflineSyncModal } from '../modals/OfflineSyncManager';
import { subscribeTodayEarlyCheckoutTickets } from '../../services/earlyCheckoutService';
import {
  getOrCreateKioskDeviceId,
  mergeRemoteControlIntoSchedule,
  sendKioskHeartbeat,
  subscribeKioskRemoteControl,
  KIOSK_HEARTBEAT_INTERVAL_MS
} from '../../services/kioskRemoteService';
import { 
  useRfidScanner, 
  KioskDesktopPanel, 
  KioskMobileMonitor, 
  KioskTapPopup, 
  KioskNightLock, 
  KioskRunningText, 
  getPopupResultType, 
  POPUP_RESULT_THEME 
} from './';
import { parseTimeToMinutes, isTimeInNightRange, evaluateOperationalState } from '../../services/scheduleService';

// =========================================================================
// STATIC THEME CONFIGURATIONS FOR KIOSK SESSION LAYOUT
// =========================================================================

export type KioskSessionType = 'masuk' | 'terlambat' | 'pulang' | 'standby' | 'closed';

export interface KioskSessionLayoutThemeConfig {
  sessionBadgeClass: string;
  sessionBadgeText: string;
  subtitleClass: string;
  clockContainerBorder: string;
  activeGateBtnClass: string;
  rfidReadyBadgeClass: string;
  rfidReadyDotClass: string;
  statusDotClass: string;
  liveFeedBadgeClass: string;
  liveFeedBadgeText: string;
  liveFeedDotClass: string;
  greetingClass: string;
  standbyCardClass: string;
  clockTopAccentBar: string;
  clockContainerBg: string;
  clockTextColor: string;
  clockSecTextColor: string;
  clockColonColor: string;
  clockChamberClass: string;
  clockSecChamberClass: string;
  clockUnitLabelClass: string;
  clockWibBadgeClass: string;
  mobileClockWrapClass: string;
  mobileClockTextClass: string;
}

export const KIOSK_SESSION_LAYOUT_THEME: Record<KioskSessionType, KioskSessionLayoutThemeConfig> = {
  masuk: {
    sessionBadgeClass: 'bg-emerald-600 text-white shadow-xs',
    sessionBadgeText: 'SESI MASUK',
    subtitleClass: 'text-emerald-700',
    clockContainerBorder: 'border-emerald-300 ring-2 ring-emerald-500/20',
    activeGateBtnClass: 'bg-emerald-600 text-white font-black shadow-xs',
    rfidReadyBadgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-300',
    rfidReadyDotClass: 'bg-emerald-500',
    statusDotClass: 'bg-emerald-400',
    liveFeedBadgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    liveFeedBadgeText: 'LIVE FEED',
    liveFeedDotClass: 'bg-emerald-500 animate-pulse',
    greetingClass: 'text-emerald-900 font-black',
    standbyCardClass: 'bg-emerald-50/20 border-emerald-200/80',
    clockTopAccentBar: 'bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-600',
    clockContainerBg: 'bg-gradient-to-b from-emerald-50/70 via-white to-teal-50/40',
    clockTextColor: 'text-slate-900 font-black',
    clockSecTextColor: 'text-emerald-700 font-black',
    clockColonColor: 'text-emerald-600',
    clockChamberClass: 'bg-white/95 border-2 border-emerald-300/80 rounded-xl px-2.5 sm:px-3.5 py-1 sm:py-2 shadow-xs',
    clockSecChamberClass: 'bg-emerald-50/80 border-2 border-emerald-400/70 rounded-xl px-2.5 sm:px-3.5 py-1 sm:py-2 shadow-xs',
    clockUnitLabelClass: 'text-emerald-600/80 font-bold',
    clockWibBadgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    mobileClockWrapClass: 'bg-emerald-50 border-emerald-200 shadow-2xs',
    mobileClockTextClass: 'text-emerald-700',
  },
  terlambat: {
    sessionBadgeClass: 'bg-amber-600 text-white shadow-xs',
    sessionBadgeText: 'SESI MASUK • LEWAT BATAS',
    subtitleClass: 'text-amber-700',
    clockContainerBorder: 'border-amber-300 ring-2 ring-amber-500/20',
    activeGateBtnClass: 'bg-amber-600 text-white font-black shadow-xs',
    rfidReadyBadgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
    rfidReadyDotClass: 'bg-amber-500',
    statusDotClass: 'bg-amber-400',
    liveFeedBadgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    liveFeedBadgeText: 'LIVE FEED',
    liveFeedDotClass: 'bg-amber-500 animate-pulse',
    greetingClass: 'text-amber-900 font-black',
    standbyCardClass: 'bg-amber-50/20 border-amber-200/80',
    clockTopAccentBar: 'bg-gradient-to-r from-amber-500 via-orange-400 to-amber-600',
    clockContainerBg: 'bg-gradient-to-b from-amber-50/70 via-white to-orange-50/40',
    clockTextColor: 'text-slate-900 font-black',
    clockSecTextColor: 'text-amber-700 font-black',
    clockColonColor: 'text-amber-600',
    clockChamberClass: 'bg-white/95 border-2 border-amber-300/80 rounded-xl px-2.5 sm:px-3.5 py-1 sm:py-2 shadow-xs',
    clockSecChamberClass: 'bg-amber-50/80 border-2 border-amber-400/70 rounded-xl px-2.5 sm:px-3.5 py-1 sm:py-2 shadow-xs',
    clockUnitLabelClass: 'text-amber-600/80 font-bold',
    clockWibBadgeClass: 'bg-amber-100 text-amber-800 border-amber-300',
    mobileClockWrapClass: 'bg-amber-50 border-amber-200 shadow-2xs',
    mobileClockTextClass: 'text-amber-800',
  },
  pulang: {
    sessionBadgeClass: 'bg-blue-600 text-white shadow-xs',
    sessionBadgeText: 'SESI PULANG',
    subtitleClass: 'text-blue-700',
    clockContainerBorder: 'border-blue-300 ring-2 ring-blue-500/20',
    activeGateBtnClass: 'bg-blue-600 text-white font-black shadow-xs',
    rfidReadyBadgeClass: 'bg-blue-50 text-blue-800 border-blue-300',
    rfidReadyDotClass: 'bg-blue-500',
    statusDotClass: 'bg-blue-400',
    liveFeedBadgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    liveFeedBadgeText: 'LIVE FEED',
    liveFeedDotClass: 'bg-blue-500 animate-pulse',
    greetingClass: 'text-blue-900 font-black',
    standbyCardClass: 'bg-blue-50/20 border-blue-200/80',
    clockTopAccentBar: 'bg-gradient-to-r from-blue-500 via-sky-400 to-indigo-600',
    clockContainerBg: 'bg-gradient-to-b from-blue-50/70 via-white to-sky-50/40',
    clockTextColor: 'text-slate-900 font-black',
    clockSecTextColor: 'text-blue-700 font-black',
    clockColonColor: 'text-blue-600',
    clockChamberClass: 'bg-white/95 border-2 border-blue-300/80 rounded-xl px-2.5 sm:px-3.5 py-1 sm:py-2 shadow-xs',
    clockSecChamberClass: 'bg-blue-50/80 border-2 border-blue-400/70 rounded-xl px-2.5 sm:px-3.5 py-1 sm:py-2 shadow-xs',
    clockUnitLabelClass: 'text-blue-600/80 font-bold',
    clockWibBadgeClass: 'bg-blue-100 text-blue-800 border-blue-300',
    mobileClockWrapClass: 'bg-blue-50 border-blue-200 shadow-2xs',
    mobileClockTextClass: 'text-blue-700',
  },
  standby: {
    sessionBadgeClass: 'bg-slate-700 text-white shadow-xs',
    sessionBadgeText: 'PRA-MASUK • KHUSUS GURU',
    subtitleClass: 'text-slate-600',
    clockContainerBorder: 'border-slate-300',
    activeGateBtnClass: 'bg-slate-800 text-white font-black shadow-xs',
    rfidReadyBadgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
    rfidReadyDotClass: 'bg-slate-400',
    statusDotClass: 'bg-slate-400',
    liveFeedBadgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    liveFeedBadgeText: 'STANDBY',
    liveFeedDotClass: 'bg-slate-400',
    greetingClass: 'text-slate-900 font-black',
    standbyCardClass: 'bg-white border-slate-300',
    clockTopAccentBar: 'bg-gradient-to-r from-slate-400 via-slate-500 to-slate-600',
    clockContainerBg: 'bg-gradient-to-b from-white via-slate-50 to-slate-100',
    clockTextColor: 'text-slate-900 font-black',
    clockSecTextColor: 'text-slate-700 font-black',
    clockColonColor: 'text-slate-400',
    clockChamberClass: 'bg-white border-2 border-slate-300 rounded-xl px-2.5 sm:px-3.5 py-1 sm:py-2 shadow-xs',
    clockSecChamberClass: 'bg-slate-50 border-2 border-slate-300 rounded-xl px-2.5 sm:px-3.5 py-1 sm:py-2 shadow-xs',
    clockUnitLabelClass: 'text-slate-500 font-bold',
    clockWibBadgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    mobileClockWrapClass: 'bg-slate-50 border-slate-200 shadow-2xs',
    mobileClockTextClass: 'text-slate-800',
  },
  closed: {
    sessionBadgeClass: 'bg-slate-800 text-white shadow-xs',
    sessionBadgeText: 'TERKUNCI',
    subtitleClass: 'text-slate-400',
    clockContainerBorder: 'border-amber-500/30 ring-2 ring-amber-500/10',
    activeGateBtnClass: 'bg-slate-800 text-white font-black shadow-xs',
    rfidReadyBadgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    rfidReadyDotClass: 'bg-slate-400',
    statusDotClass: 'bg-amber-400',
    liveFeedBadgeClass: 'bg-slate-100 text-slate-600 border-slate-300',
    liveFeedBadgeText: 'TERKUNCI',
    liveFeedDotClass: 'bg-amber-500',
    greetingClass: 'text-amber-300 font-black',
    standbyCardClass: 'bg-slate-900 border-slate-700 text-slate-100',
    clockTopAccentBar: 'bg-gradient-to-r from-amber-500 via-amber-400 to-amber-600',
    clockContainerBg: 'bg-slate-900/95',
    clockTextColor: 'text-amber-300 font-black',
    clockSecTextColor: 'text-amber-400 font-black',
    clockColonColor: 'text-amber-400/80',
    clockChamberClass: 'bg-slate-800 border-2 border-amber-500/40 rounded-xl px-2.5 sm:px-3.5 py-1 sm:py-2 shadow-xs',
    clockSecChamberClass: 'bg-amber-950/40 border-2 border-amber-500/50 rounded-xl px-2.5 sm:px-3.5 py-1 sm:py-2 shadow-xs',
    clockUnitLabelClass: 'text-amber-400/70 font-bold',
    clockWibBadgeClass: 'bg-amber-900/40 text-amber-300 border-amber-500/30',
    mobileClockWrapClass: 'bg-slate-800 border-slate-700 shadow-2xs',
    mobileClockTextClass: 'text-amber-400',
  },
};

interface KioskMonitorProps {
  schedule?: SchoolSchedule;
  currentUser?: AuthUser | SystemUser | null;
  gateLocation?: GateLocation;
  setGateLocation?: (gate: GateLocation) => void;
  onOpenDashboard?: (role: Role) => void;
  onOpenLogin?: () => void;
  isMuted?: boolean;
  setIsMuted?: (muted: boolean) => void;
}

/**
 * KioskMonitor (Orchestrator Tipis)
 * 1) Memuat data real-time siswa, guru, jadwal Kiosk, dan log kehadiran
 * 2) Menjalankan hook useRfidScanner
 * 3) Merender KioskDesktopPanel (layar monitor gerbang desktop) & KioskMobileMonitor (layar HP)
 * 4) Merender overlay global (tap result popup, night lock, marquee footer, PIN modal, sync modal)
 */
export const KioskMonitor: React.FC<KioskMonitorProps> = ({ 
  schedule, 
  currentUser = null,
  gateLocation: propGateLocation,
  setGateLocation: propSetGateLocation,
  onOpenDashboard = () => {},
  onOpenLogin = () => {},
  isMuted = false,
  setIsMuted
}) => {
  // Gate location state (Front Gate / Back Gate) with support for external prop
  const [localGateLocation, setLocalGateLocation] = useState<GateLocation>(() => propGateLocation || 'pintu_depan');
  const gateLocation = propGateLocation || localGateLocation;
  const setGateLocation = (loc: GateLocation) => {
    setLocalGateLocation(loc);
    if (propSetGateLocation) {
      propSetGateLocation(loc);
    }
  };

  // Real-time schedule
  const [currentSchedule, setCurrentSchedule] = useState<SchoolSchedule>(() => {
    const stored = AttendanceStorage.getSchedule();
    return {
      ...stored,
      ...schedule,
      schoolName: schedule?.schoolName || stored?.schoolName || 'SMK Ekonomika Depok',
      schoolSubtitle: schedule?.schoolSubtitle || stored?.schoolSubtitle || 'SMART SYSTEM RFID ATTENDANCE',
      kioskClockAccent: schedule?.kioskClockAccent || stored?.kioskClockAccent || 'emerald',
      marqueeTheme: schedule?.marqueeTheme || stored?.marqueeTheme || 'emerald',
      marqueeDisplayMode: schedule?.marqueeDisplayMode || stored?.marqueeDisplayMode || 'marquee_scroll',
      marqueeSpeed: schedule?.marqueeSpeed || stored?.marqueeSpeed || 'normal'
    };
  });

  // Recent attendance logs & stats
  const [recentLogs, setRecentLogs] = useState<AttendanceRecord[]>([]);
  const [allTodayLogs, setAllTodayLogs] = useState<AttendanceRecord[]>([]);

  // Kiosk Lock Screen & Security PIN state
  const [isKioskLocked, setIsKioskLocked] = useState<boolean>(() => {
    if (schedule?.isKioskLocked !== undefined) return Boolean(schedule.isKioskLocked);
    return AttendanceStorage.isKioskLocked();
  });
  const [manualLock, setManualLock] = useState<boolean>(() => {
    if (schedule?.manualScannerLock !== undefined) return Boolean(schedule.manualScannerLock);
    return Boolean(AttendanceStorage.getSchedule()?.manualScannerLock);
  });
  const [manualUnlockOverride, setManualUnlockOverride] = useState<boolean>(false);
  const [isPinModalOpen, setIsPinModalOpen] = useState<boolean>(false);
  const [pinModalTitle, setPinModalTitle] = useState<string>('Buka Kunci Layar Kiosk');
  const [pendingProtectedAction, setPendingProtectedAction] = useState<(() => void) | null>(null);

  // Pre-Approved Early Checkout Tickets (Tiket Pulang Cepat dari HP Guru Piket)
  const [todayTickets, setTodayTickets] = useState<EarlyCheckoutTicket[]>([]);

  // Ref tracking remote timestamp to distinguish our own updates from new remote commands
  const lastAppliedRemoteAtRef = useRef<string | undefined>(currentSchedule.kioskRemoteUpdatedAt);
  const kioskDeviceIdRef = useRef<string>(getOrCreateKioskDeviceId());
  const latestRemoteControlRef = useRef<KioskRemoteCommandState | null>(null);
  const [remoteControlState, setRemoteControlState] = useState<KioskRemoteCommandState | null>(null);
  const lastAppliedCommandIdRef = useRef<string>('');
  const [remoteAckTick, setRemoteAckTick] = useState<number>(0);

  // Track Desktop vs Mobile viewport (< 1024px) to guard PC Kiosk heartbeat
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 1024
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      setIsDesktopViewport(window.innerWidth >= 1024);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Centralized schedule & lock state synchronizer for both props & remote cloud events
  const applyIncomingSchedule = useCallback((nextSchedule: SchoolSchedule) => {
    if (!nextSchedule) return;
    // Pertahankan state kunci remote dari dokumen terisolasi `kiosk_remote_control/active`
    // agar perubahan jadwal/tampilan tidak menimpa perintah remote terbaru.
    const effectiveIncoming = mergeRemoteControlIntoSchedule(nextSchedule, latestRemoteControlRef.current);

    setCurrentSchedule(prev => ({
      ...prev,
      ...effectiveIncoming,
      schoolName: effectiveIncoming.schoolName || prev.schoolName,
      schoolSubtitle: effectiveIncoming.schoolSubtitle || prev.schoolSubtitle,
      marqueeSpeed: effectiveIncoming.marqueeSpeed || prev.marqueeSpeed || 'normal'
    }));

    if (effectiveIncoming.isKioskLocked !== undefined) {
      setIsKioskLocked(Boolean(effectiveIncoming.isKioskLocked));
    }

    // Sinkronkan status scanner lock langsung dari remote cloud
    setManualLock(Boolean(effectiveIncoming.manualScannerLock));

    // Reset override lokal HANYA jika ada perintah tutup manual atau perintah baru dari HP Admin
    const isNewRemoteCommand = Boolean(
      effectiveIncoming.kioskRemoteUpdatedAt &&
      effectiveIncoming.kioskRemoteUpdatedAt !== lastAppliedRemoteAtRef.current
    );

    if (
      effectiveIncoming.manualScannerLock === true ||
      (isNewRemoteCommand && effectiveIncoming.manualGateOverride === false)
    ) {
      setManualUnlockOverride(false);
    }

    lastAppliedRemoteAtRef.current = effectiveIncoming.kioskRemoteUpdatedAt;
  }, []);

  const applyScheduleUpdate = applyIncomingSchedule;

  useEffect(() => {
    if (schedule) {
      applyIncomingSchedule(schedule);
    }
  }, [schedule, applyIncomingSchedule]);

  const [stats, setStats] = useState<AttendanceStats>({
    totalStudents: 0,
    totalPresentToday: 0,
    totalOnTime: 0,
    totalLate: 0,
    totalCheckoutsToday: 0,
    totalAlpha: 0,
    frontGateCount: 0,
    backGateCount: 0
  });

  // Network & Database Real-time Health State
  const [isOnline, setIsOnline] = useState<boolean>(() => AttendanceStorage.isNetworkOnline());
  const [pendingOfflineCount, setPendingOfflineCount] = useState<number>(() => AttendanceStorage.getPendingSyncQueue().length);
  const [isDbInfoModalOpen, setIsDbInfoModalOpen] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Mouseless Idle Cursor Auto-Hide (5s)
  const [isCursorHidden, setIsCursorHidden] = useState<boolean>(false);
  const cursorTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const handleActivity = () => {
      setIsCursorHidden(false);
      if (cursorTimeoutRef.current) clearTimeout(cursorTimeoutRef.current);
      cursorTimeoutRef.current = setTimeout(() => {
        setIsCursorHidden(true);
      }, 5000);
    };

    window.addEventListener('mousemove', handleActivity);
    window.addEventListener('pointerdown', handleActivity);
    cursorTimeoutRef.current = setTimeout(() => setIsCursorHidden(true), 5000);

    return () => {
      window.removeEventListener('mousemove', handleActivity);
      window.removeEventListener('pointerdown', handleActivity);
      if (cursorTimeoutRef.current) clearTimeout(cursorTimeoutRef.current);
    };
  }, []);

  const isBrowserKioskMode = typeof window !== 'undefined' && window.innerHeight >= window.screen.height - 4;

  // Protected action executor that checks lock status
  const executeProtectedAction = (action: () => void, title: string = 'Buka Kunci Layar Kiosk') => {
    if (isKioskLocked) {
      setPinModalTitle(title);
      setPendingProtectedAction(() => () => action());
      setIsPinModalOpen(true);
    } else {
      action();
    }
  };

  const handleUnlockSuccess = () => {
    setIsPinModalOpen(false);
    if (pendingProtectedAction) {
      const action = pendingProtectedAction;
      setPendingProtectedAction(null);
      action();
    } else {
      setIsKioskLocked(false);
      AttendanceStorage.setKioskLocked(false);
      try {
        if ('keyboard' in navigator && (navigator as any).keyboard?.unlock) {
          (navigator as any).keyboard.unlock();
        }
      } catch {
        // Ignore if not supported
      }
    }
  };

  const handleToggleLock = () => {
    if (isKioskLocked) {
      setPinModalTitle('Buka Kunci Layar Kiosk');
      setPendingProtectedAction(() => () => {
        setIsKioskLocked(false);
        AttendanceStorage.setKioskLocked(false);
      });
      setIsPinModalOpen(true);
    } else {
      setIsKioskLocked(true);
      AttendanceStorage.setKioskLocked(true);

      const docEl = document.documentElement as any;
      const isCurrentlyFs = !!(document.fullscreenElement || docEl.webkitFullscreenElement || docEl.mozFullScreenElement || docEl.msFullscreenElement);
      if (!isCurrentlyFs) {
        const reqFs = docEl.requestFullscreen || docEl.webkitRequestFullscreen || docEl.mozRequestFullScreen || docEl.msRequestFullscreen;
        if (reqFs) {
          reqFs.call(docEl).catch(() => {});
        }
      }
    }
  };

  const toggleFullscreen = () => {
    const docEl = document.documentElement as any;
    const isCurrentlyFs = !!(document.fullscreenElement || docEl.webkitFullscreenElement || docEl.mozFullScreenElement || docEl.msFullscreenElement);

    if (!isCurrentlyFs) {
      const reqFs = docEl.requestFullscreen || docEl.webkitRequestFullscreen || docEl.mozRequestFullScreen || docEl.msRequestFullscreen;
      if (reqFs) {
        reqFs.call(docEl).then(() => setIsFullscreen(true)).catch(() => {});
      }
    } else {
      const exitFs = document.exitFullscreen || (document as any).webkitExitFullscreen || (document as any).mozCancelFullScreen || (document as any).msExitFullscreen;
      if (exitFs) {
        exitFs.call(document).then(() => setIsFullscreen(false)).catch(() => {});
      }
    }
  };

  // Listen for fullscreen change
  useEffect(() => {
    const handleFsChange = () => {
      const isFs = !!(document.fullscreenElement || (document as any).webkitFullscreenElement || (document as any).mozFullScreenElement || (document as any).msFullscreenElement);
      setIsFullscreen(isFs);
    };

    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    document.addEventListener('mozfullscreenchange', handleFsChange);
    document.addEventListener('MSFullscreenChange', handleFsChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
      document.removeEventListener('mozfullscreenchange', handleFsChange);
      document.removeEventListener('MSFullscreenChange', handleFsChange);
    };
  }, []);

  // Realtime Clock State
  const [currentTime, setCurrentTime] = useState<Date>(() => new Date());
  const [timeStr, setTimeStr] = useState<string>('');
  const [dateStr, setDateStr] = useState<string>('');
  const [dynamicGreeting, setDynamicGreeting] = useState<string>('Selamat Datang');

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(now);
      setTimeStr(now.toLocaleTimeString('id-ID', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }).replace(/:/g, '.'));
      
      const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
      const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
      setDateStr(`${days[now.getDay()]}, ${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear()}`);

      const h = now.getHours();
      if (h >= 4 && h < 11) setDynamicGreeting('Selamat Pagi');
      else if (h >= 11 && h < 15) setDynamicGreeting('Selamat Siang');
      else if (h >= 15 && h < 18) setDynamicGreeting('Selamat Sore');
      else setDynamicGreeting('Selamat Malam');
    };

    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  // Network listener
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const interval = setInterval(() => {
      if (typeof navigator !== 'undefined') {
        setIsOnline(navigator.onLine);
      }
    }, 5000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(interval);
    };
  }, []);

  // Students and Teachers cache for UID lookup and rich biodata
  const [allStudents, setAllStudents] = useState<Student[]>(() => AttendanceStorage.getStudents());
  const [allTeachers, setAllTeachers] = useState<Teacher[]>(() => AttendanceStorage.getTeachers());

  const studentMap = useMemo(() => {
    const map = new Map<string, Student>();
    allStudents.forEach(s => {
      if (s.id) map.set(s.id, s);
      if (s.rfidUid) map.set(s.rfidUid.toUpperCase().trim(), s);
    });
    return map;
  }, [allStudents]);

  const teacherMap = useMemo(() => {
    const map = new Map<string, Teacher>();
    allTeachers.forEach(t => {
      if (t.id) map.set(t.id, t);
      if (t.rfidUid) map.set(t.rfidUid.toUpperCase().trim(), t);
    });
    return map;
  }, [allTeachers]);

  // Refresh recent logs & stats for today
  const refreshLogsAndStats = useCallback(() => {
    AttendanceStorage.checkAndProcessDayRollover();
    const all = AttendanceStorage.getAttendanceRecords();
    const todayStr = AttendanceStorage.getTodayDate();
    const todayLogs = all.filter(r => r.dateFormatted === todayStr);
    setAllTodayLogs(todayLogs);
    setRecentLogs(todayLogs.slice(0, 10));
    setStats(AttendanceStorage.getStatsToday());
    setAllStudents(AttendanceStorage.getStudents());
    setAllTeachers(AttendanceStorage.getTeachers());
  }, []);

  // Open inspection overlay for any log (without student/teacher arrival rank — rank is exclusive to Dashboard Leaderboard)
  const handlePreviewLog = (log: AttendanceRecord) => {
    const isTeacher = isTeacherAttendance(log, allTeachers);
    const student = !isTeacher ? studentMap.get(log.studentId || log.rfidUid) : undefined;
    const teacher = isTeacher ? teacherMap.get(log.teacherId || log.rfidUid) : undefined;

    setActiveOverlay({
      success: true,
      message: log.type === 'MASUK'
        ? (log.status === 'TERLAMBAT' ? 'Presensi Masuk (Terlambat)' : 'Presensi Masuk (Tepat Waktu)')
        : 'Presensi Pulang Tercatat',
      userType: isTeacher ? 'TEACHER' : 'STUDENT',
      status: log.status,
      record: log,
      student,
      teacher,
      rfidUid: log.rfidUid,
      scanTime: `${log.timeFormatted} WIB`
    });
  };

  // Date watcher for automatic midnight rollover
  const [currentDateKey, setCurrentDateKey] = useState(() => AttendanceStorage.getTodayDate());

  useEffect(() => {
    const checkDateInterval = setInterval(() => {
      const todayStr = AttendanceStorage.getTodayDate();
      if (todayStr !== currentDateKey) {
        setCurrentDateKey(todayStr);
        AttendanceStorage.checkAndProcessDayRollover();
        refreshLogsAndStats();
      }
    }, 30000);
    return () => clearInterval(checkDateInterval);
  }, [currentDateKey]);

  useEffect(() => {
    refreshLogsAndStats();

    const updateConnHealth = () => {
      setIsOnline(AttendanceStorage.isNetworkOnline());
      setPendingOfflineCount(AttendanceStorage.getPendingSyncQueue().length);
    };

    const unsubscribe = AttendanceStorage.onSyncEvent((type, payload) => {
      const eventType = String(type || '').toUpperCase();

      if (
        eventType === 'ATTENDANCE_SYNC' ||
        eventType === 'ATTENDANCE_UPDATED' ||
        eventType === 'STUDENTS_UPDATED' ||
        eventType === 'TEACHERS_UPDATED' ||
        eventType === 'BACKUP_RESTORED' ||
        eventType === 'DAY_CHANGED'
      ) {
        refreshLogsAndStats();
      }

      if (eventType === 'SCHEDULE_UPDATED') {
        const latestSchedule = (payload as SchoolSchedule) || AttendanceStorage.getSchedule();
        applyScheduleUpdate(latestSchedule);
      }

      if (eventType === 'BACKUP_RESTORED') {
        applyScheduleUpdate(AttendanceStorage.getSchedule());
      }

      if (eventType === 'KIOSK_LOCK_CHANGED') {
        setIsKioskLocked(AttendanceStorage.isKioskLocked());
      }

      updateConnHealth();
    });

    return () => {
      unsubscribe();
    };
  }, [applyScheduleUpdate, refreshLogsAndStats]);

  // Single source of truth for Kiosk operational state & theme
  const opState = useMemo(() => {
    const effectiveSchedule: SchoolSchedule = {
      ...currentSchedule,
      manualScannerLock: manualLock || currentSchedule.manualScannerLock
    };
    return evaluateOperationalState(effectiveSchedule, {
      now: currentTime,
      localUnlockOverride: manualUnlockOverride
    });
  }, [currentSchedule, currentTime, manualLock, manualUnlockOverride]);

  const isLocked = opState.isKioskClosed;
  const isKioskClosed = opState.isKioskClosed;
  const isCheckoutSession = opState.isStudentExitWindow;
  const sessionStatusKey: KioskSessionType = opState.kioskThemeKey;

  const sessionTheme = useMemo(() => {
    return KIOSK_SESSION_LAYOUT_THEME[sessionStatusKey];
  }, [sessionStatusKey]);

  // Centralized kiosk unlock handler
  const performKioskUnlock = useCallback(() => {
    const isNight = opState.isNightWindow;
    setManualLock(false);
    setManualUnlockOverride(true);

    const nowIso = new Date().toISOString();
    const lockFields = {
      manualScannerLock: false,
      // Jika dibuka saat jam Kunci Malam aktif, wajib aktifkan manualGateOverride agar tidak langsung terkunci lagi
      manualGateOverride: isNight ? true : Boolean(currentSchedule.manualGateOverride),
      kioskRemoteUpdatedAt: nowIso,
      kioskRemoteUpdatedBy: currentUser?.name || 'Petugas Gerbang',
    };
    lastAppliedRemoteAtRef.current = nowIso;
    setCurrentSchedule(prev => ({
      ...prev,
      ...lockFields
    }));
    AttendanceStorage.updateKioskLockStatus(lockFields);
  }, [opState.isNightWindow, currentSchedule.manualGateOverride, currentUser]);

  // Reset manualUnlockOverride when day changes
  const todayDateString = AttendanceStorage.getTodayDate();
  const lastActiveDateRef = useRef<string>(todayDateString);
  useEffect(() => {
    if (lastActiveDateRef.current !== todayDateString) {
      lastActiveDateRef.current = todayDateString;
      setManualUnlockOverride(false);
      setManualLock(false);
    }
  }, [todayDateString]);

  // Subscribe to real-time Early Checkout Tickets for today
  useEffect(() => {
    const unsub = subscribeTodayEarlyCheckoutTickets(todayDateString, (tickets) => {
      setTodayTickets(tickets);
    });
    return () => {
      unsub();
    };
  }, [todayDateString]);

  // Subscribe to isolated Remote Control commands (`kiosk_remote_control/active`)
  useEffect(() => {
    const unsub = subscribeKioskRemoteControl((remote) => {
      latestRemoteControlRef.current = remote;
      setRemoteControlState(remote);
      if (!remote) return;

      const isNewCommand = remote.commandId !== lastAppliedCommandIdRef.current;
      lastAppliedCommandIdRef.current = remote.commandId;
      lastAppliedRemoteAtRef.current = remote.updatedAt;

      setCurrentSchedule((prev) => mergeRemoteControlIntoSchedule(prev, remote));
      if (remote.isKioskLocked !== undefined) {
        setIsKioskLocked(Boolean(remote.isKioskLocked));
      }
      setManualLock(Boolean(remote.manualScannerLock));

      if (remote.manualScannerLock === true || (isNewCommand && remote.manualGateOverride === false)) {
        setManualUnlockOverride(false);
      }

      if (isNewCommand) {
        setRemoteAckTick((t) => t + 1);
      }
    });
    return () => {
      unsub();
    };
  }, []);

  // Periodic & event-driven Kiosk Heartbeat + ACK ke `kiosk_heartbeats/{deviceId}`
  // GUARDRAIL: Hanya aktif pada PC Kiosk Desktop (>= 1024px) atau akun khusus role 'kiosk'
  // agar perangkat mobile milik Orang Tua, Admin, Guru Piket, atau Kesiswaan tidak tercatat sebagai terminal PC gerbang.
  const shouldEmitKioskHeartbeat = isDesktopViewport || currentUser?.role === 'kiosk';

  useEffect(() => {
    if (!shouldEmitKioskHeartbeat) return;

    const deviceLabel =
      gateLocation === 'pintu_belakang' ? 'Kiosk Gerbang Belakang' : 'Kiosk Gerbang Depan';

    const pushHeartbeat = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return;
      }
      void sendKioskHeartbeat({
        deviceId: kioskDeviceIdRef.current,
        deviceLabel,
        gateLocation,
        lastAppliedCommandId: lastAppliedCommandIdRef.current,
        effectivePhase: opState.phase,
        isKioskClosed: opState.isKioskClosed,
        isKioskLocked,
        manualScannerLock: Boolean(manualLock || currentSchedule.manualScannerLock),
        manualGateOverride: Boolean(currentSchedule.manualGateOverride),
        localUnlockOverride: manualUnlockOverride,
        isOnline
      });
    };

    const pushPeriodicHeartbeat = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      pushHeartbeat();
    };

    pushHeartbeat();

    const interval = setInterval(pushPeriodicHeartbeat, KIOSK_HEARTBEAT_INTERVAL_MS);
    const handleVisibilityOrOnline = () => {
      if (document.visibilityState !== 'hidden') {
        pushHeartbeat();
      }
    };

    window.addEventListener('online', handleVisibilityOrOnline);
    document.addEventListener('visibilitychange', handleVisibilityOrOnline);

    return () => {
      clearInterval(interval);
      window.removeEventListener('online', handleVisibilityOrOnline);
      document.removeEventListener('visibilitychange', handleVisibilityOrOnline);
    };
  }, [
    shouldEmitKioskHeartbeat,
    gateLocation,
    opState.phase,
    opState.isKioskClosed,
    isKioskLocked,
    manualLock,
    currentSchedule.manualScannerLock,
    currentSchedule.manualGateOverride,
    manualUnlockOverride,
    isOnline,
    remoteAckTick
  ]);

  // Hook Pemindai Kartu RFID USB HID & Manajemen Tap (100% Keyboardless & Mouseless)
  const {
    activeOverlay,
    setActiveOverlay,
    keystrokeBuffer,
    isSpamCooldownActive,
    pendingEarlyAuth,
    cancelPendingEarlyAuth,
    dismissOverlay,
  } = useRfidScanner({
    gateLocation,
    schedule: currentSchedule,
    isMuted,
    isLocked,
    isKioskLocked,
    localUnlockOverride: manualUnlockOverride,
    isModalOpen: isPinModalOpen || isDbInfoModalOpen,
    isCheckoutSession,
    teacherMap,
    studentMap,
    todayTickets,
    onRefreshLogsAndStats: refreshLogsAndStats,
  });

  // Global Keypress Listener untuk Shortcut Kiosk (F11 Fullscreen, Escape PIN Intercept, DevTools Lock)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // 1. Intercept F11 (Fullscreen Toggle / Minimize)
      if (e.key === 'F11' || e.code === 'F11' || (e as any).keyCode === 122) {
        e.preventDefault();
        e.stopPropagation();
        if (isPinModalOpen) return;
        if (isKioskLocked) {
          setPinModalTitle('Buka Kunci Layar Kiosk untuk Ubah Layar Penuh / Minimize');
          setPendingProtectedAction(() => () => {
            toggleFullscreen();
          });
          setIsPinModalOpen(true);
        } else {
          toggleFullscreen();
        }
        return;
      }

      // 2. Intercept Escape when locked (Prevent exiting fullscreen without PIN)
      // Do NOT hijack Escape if a modal/toast/overlay is currently open — let the top overlay close first.
      if (e.key === 'Escape' || e.code === 'Escape' || (e as any).keyCode === 27) {
        if (isKioskLocked && !isPinModalOpen && !isDbInfoModalOpen && !hasOpenOverlays()) {
          e.preventDefault();
          e.stopPropagation();
          setPinModalTitle('Buka Kunci Layar Kiosk untuk Keluar');
          setPendingProtectedAction(() => () => {
            const doc = document as any;
            const exitFs = doc.exitFullscreen || doc.webkitExitFullscreen || doc.mozCancelFullScreen || doc.msExitFullscreen;
            if (exitFs) {
              exitFs.call(doc).catch(() => {});
            }
          });
          setIsPinModalOpen(true);
          return;
        }
      }

      // 3. Block Developer tools shortcuts if Kiosk is locked
      if (isKioskLocked) {
        if (
          e.key === 'F12' ||
          (e.ctrlKey && e.shiftKey && ['I', 'i', 'J', 'j', 'C', 'c', 'K', 'k'].includes(e.key)) ||
          (e.ctrlKey && ['u', 'U', 'r', 'R', 'w', 'W'].includes(e.key))
        ) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isKioskLocked, isPinModalOpen, isDbInfoModalOpen]);

  const gateTitle = gateLocation === 'pintu_depan' ? 'PINTU DEPAN' : 'PINTU BELAKANG';
  const entryTimeRange =
    currentSchedule.entryStartTime && currentSchedule.entryDeadlineTime
      ? `${currentSchedule.entryStartTime}–${currentSchedule.entryDeadlineTime}`
      : undefined;

  return (
    <div className={`kiosk-light-lock h-full w-full max-w-full overflow-hidden bg-slate-200/80 text-slate-900 flex flex-col justify-between gap-2 sm:gap-2.5 p-2 sm:p-3.5 font-sans select-none relative ${isCursorHidden && !isPinModalOpen && !isDbInfoModalOpen ? 'cursor-none' : ''}`}>
      
      {/* LIGHTWEIGHT BORDER PULSE ON TAP (PURE OPACITY — ZERO HEAVY INSET BOX-SHADOW REPAINT) */}
      <AnimatePresence>
        {activeOverlay && (() => {
          const resultType = getPopupResultType(activeOverlay);
          const popupTheme = POPUP_RESULT_THEME[resultType];
          return (
            <motion.div
              key={`edge-glow-${activeOverlay.scanTime}`}
              initial={{ opacity: 0.75 }}
              animate={{ opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              className={`fixed inset-0 pointer-events-none z-40 border-[4px] sm:border-[5px] ${popupTheme.edgeGlowClass}`}
            />
          );
        })()}
      </AnimatePresence>

      {/* ANTI-SPAM COOLDOWN FLOATING BANNER */}
      <AnimatePresence>
        {isSpamCooldownActive && (
          <motion.div
            initial={{ opacity: 0, y: -20, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: -20, x: '-50%' }}
            className="fixed top-3 left-1/2 z-50 bg-amber-950/95 text-amber-200 border border-amber-500/60 px-4 py-2.5 rounded-xl text-xs font-bold shadow-2xl flex items-center gap-2.5 backdrop-blur-md"
          >
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 animate-bounce" />
            <span>Terdeteksi aktivitas tap beruntun kartu tidak dikenal. Pemindai dijeda selama 30 detik untuk keamanan.</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 1. DESKTOP VIEW (MD AND ABOVE / >= 768px) */}
      <KioskDesktopPanel
        currentSchedule={currentSchedule}
        sessionTheme={sessionTheme}
        dateStr={dateStr}
        timeStr={timeStr}
        dynamicGreeting={dynamicGreeting}
        isLocked={isLocked}
        isCheckoutSession={isCheckoutSession}
        isKioskClosed={isKioskClosed}
        sessionKey={sessionStatusKey}
        gateLocation={gateLocation}
        gateTitle={gateTitle}
        setGateLocation={setGateLocation}
        stats={stats}
        recentLogs={recentLogs}
        allTeachers={allTeachers}
        studentMap={studentMap}
        teacherMap={teacherMap}
        activeOverlay={activeOverlay}
        keystrokeBuffer={keystrokeBuffer}
        currentUser={currentUser}
        onOpenDashboard={onOpenDashboard}
        onOpenLogin={onOpenLogin}
        isOnline={isOnline}
        pendingOfflineCount={pendingOfflineCount}
        isKioskLocked={isKioskLocked}
        isFullscreen={isFullscreen}
        toggleFullscreen={toggleFullscreen}
        handleToggleLock={handleToggleLock}
        isMuted={isMuted}
        setIsMuted={setIsMuted}
        executeProtectedAction={executeProtectedAction}
        onPreviewLog={handlePreviewLog}
        onOpenDbInfoModal={() => setIsDbInfoModalOpen(true)}
        onManualLockToggle={() => {
          if (isLocked) {
            setPinModalTitle('Buka Kunci Keamanan Layar Kiosk');
            setPendingProtectedAction(() => () => {
              performKioskUnlock();
            });
            setIsPinModalOpen(true);
          } else {
            const nowIso = new Date().toISOString();
            setManualLock(true);
            setManualUnlockOverride(false);
            const lockFields = {
              manualScannerLock: true,
              manualGateOverride: false,
              kioskRemoteUpdatedAt: nowIso,
              kioskRemoteUpdatedBy: currentUser?.name || 'Petugas Gerbang'
            };
            lastAppliedRemoteAtRef.current = nowIso;
            setCurrentSchedule(prev => ({
              ...prev,
              ...lockFields
            }));
            AttendanceStorage.updateKioskLockStatus(lockFields);
          }
        }}
        dismissOverlay={dismissOverlay}
        pendingEarlyAuth={pendingEarlyAuth}
        onCancelPendingEarlyAuth={cancelPendingEarlyAuth}
      />

      {/* 2. MOBILE VIEW (BELOW LG / < 1024px — Role-Adaptive Mobile Kiosk) */}
      <KioskMobileMonitor
        currentSchedule={currentSchedule}
        timeStr={timeStr}
        isLocked={isLocked}
        isCheckoutSession={isCheckoutSession}
        sessionTheme={sessionTheme}
        gateLocation={gateLocation}
        setGateLocation={setGateLocation}
        allTodayLogs={allTodayLogs}
        allStudents={allStudents}
        allTeachers={allTeachers}
        todayTickets={todayTickets}
        remoteControlState={remoteControlState}
        studentMap={studentMap}
        teacherMap={teacherMap}
        currentUser={currentUser}
        onOpenDashboard={onOpenDashboard}
        onOpenLogin={onOpenLogin}
        onPreviewLog={handlePreviewLog}
        isOnline={isOnline}
        pendingOfflineCount={pendingOfflineCount}
        isKioskLocked={isKioskLocked}
        isFullscreen={isFullscreen}
        toggleFullscreen={toggleFullscreen}
        handleToggleLock={handleToggleLock}
        isMuted={isMuted}
        setIsMuted={setIsMuted}
        executeProtectedAction={executeProtectedAction}
        onOpenDbInfoModal={() => setIsDbInfoModalOpen(true)}
      />

      {/* 3. MOBILE TAP POPUP OVERLAY (HANYA MUNCUL DI LAYAR HP SAAT TAP/PREVIEW LOG AKTIF) */}
      <AnimatePresence>
        {activeOverlay && (
          <motion.div
            key="mobile-tap-overlay-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="md:hidden fixed inset-0 z-50 p-2.5 sm:p-4 bg-slate-950/75 flex items-center justify-center"
          >
            <div className="w-full max-w-lg h-[92vh] max-h-[740px] flex items-center justify-center">
              <KioskTapPopup
                activeOverlay={activeOverlay}
                gateLocation={gateLocation}
                pendingEarlyAuth={pendingEarlyAuth}
                onCancelPendingEarlyAuth={cancelPendingEarlyAuth}
                onClose={dismissOverlay}
                customLogoUrl={currentSchedule.schoolLogo}
                schoolName={currentSchedule.schoolName}
                entryTimeRange={entryTimeRange}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 4. FOOTER MARQUEE BANNER (DESKTOP KIOSK ONLY — HIDDEN ON MOBILE PARENT PORTAL) */}
      <div className="hidden lg:block shrink-0">
        <KioskRunningText
          schedule={currentSchedule}
          isCheckoutSession={isCheckoutSession}
          isKioskClosed={isKioskClosed}
          sessionKey={sessionStatusKey}
        />
      </div>

      {/* 5. MODAL STATUS KONEKSI & DIAGNOSTIK DATABASE / AUTO-SAVE OFFLINE */}
      <OfflineSyncModal
        isOpen={isDbInfoModalOpen}
        onClose={() => setIsDbInfoModalOpen(false)}
        onSyncCompleted={() => {
          refreshLogsAndStats();
        }}
      />

      {/* 6. KIOSK LOCKED & WINDOWED MODE WARNING / RE-ENTER FULLSCREEN GUARDIAN (DESKTOP ONLY) */}
      <AnimatePresence>
        {isKioskLocked && !isFullscreen && !isBrowserKioskMode && (
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 30 }}
            className="hidden lg:flex fixed bottom-3 left-1/2 -translate-x-1/2 z-50 bg-white border-2 border-amber-400 text-slate-900 px-4 py-2.5 rounded-2xl shadow-2xl items-center gap-3 max-w-lg w-[94%]"
          >
            <div className="p-2 rounded-xl bg-amber-50 text-amber-600 shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-black text-amber-700">Mode Kiosk Terkunci</p>
              <p className="text-[11px] text-slate-600 truncate">Layar penuh tidak aktif. Masuk kembali untuk mengunci tampilan.</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  toggleFullscreen();
                }}
                className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-black transition-colors cursor-pointer flex items-center gap-1 shadow-xs"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Layar Penuh</span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleToggleLock();
                }}
                className="p-1.5 hover:bg-slate-100 text-slate-500 hover:text-slate-900 rounded-xl text-xs transition-colors cursor-pointer"
                title="Buka Kunci PIN"
              >
                <KeyRound className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 7. KIOSK PIN SECURITY MODAL */}
      <KioskPinModal
        isOpen={isPinModalOpen}
        onClose={() => {
          setIsPinModalOpen(false);
          setPendingProtectedAction(null);
        }}
        onSuccess={handleUnlockSuccess}
        title={pinModalTitle}
        subtitle="Masukkan 4-6 Digit PIN Keamanan Kiosk untuk Melanjutkan"
      />



      {/* 9. FULLSCREEN NIGHT SECURITY LOCK SCREEN OVERLAY (DESKTOP KIOSK ONLY — MOBILE USES BANNER) */}
      <div className="hidden lg:block">
        <KioskNightLock
          isLocked={isLocked}
          manualLock={opState.lockReason === 'manual_scanner_lock' || manualLock}
          lockReason={opState.lockReason}
          schedule={currentSchedule}
          timeStr={timeStr}
          dateStr={dateStr}
          sessionTheme={sessionTheme}
          onUnlockClick={() => {
            setPinModalTitle('Buka Kunci Keamanan Layar Kiosk');
            setPendingProtectedAction(() => () => {
              performKioskUnlock();
            });
            setIsPinModalOpen(true);
          }}
        />
      </div>

    </div>
  );
};
