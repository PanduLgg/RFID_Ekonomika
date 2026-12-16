import React from 'react';
import { SchoolSchedule, MarqueeTheme } from '../../types';
import { Megaphone, LogOut } from 'lucide-react';

export interface KioskRunningTextProps {
  schedule: SchoolSchedule;
  isCheckoutSession: boolean;
  isKioskClosed: boolean;
  sessionKey?: 'masuk' | 'terlambat' | 'pulang' | 'standby' | 'closed';
}

export interface MarqueeThemeStyle {
  bgClass: string;
  borderClass: string;
  textClass: string;
  badgeBgClass: string;
  badgeTextClass: string;
  badgeIconClass: string;
  maskLeft: string;
  maskRight: string;
  dotClass: string;
  statusTextClass: string;
}

export const STATIC_THEME_MAP: Record<string, MarqueeThemeStyle> = {
  emerald: {
    bgClass: 'bg-emerald-950',
    borderClass: 'border-emerald-500',
    textClass: 'text-emerald-300 font-extrabold',
    badgeBgClass: 'bg-emerald-900/90 border border-emerald-400/80',
    badgeTextClass: 'text-emerald-100 font-bold',
    badgeIconClass: 'text-emerald-300',
    maskLeft: 'bg-gradient-to-r from-emerald-950 to-transparent',
    maskRight: 'bg-gradient-to-l from-emerald-950 to-transparent',
    dotClass: 'bg-emerald-400',
    statusTextClass: 'text-emerald-300'
  },
  gold: {
    bgClass: 'bg-amber-950',
    borderClass: 'border-amber-500',
    textClass: 'text-amber-300 font-extrabold',
    badgeBgClass: 'bg-amber-900/90 border border-amber-400/80',
    badgeTextClass: 'text-amber-100 font-bold',
    badgeIconClass: 'text-amber-300',
    maskLeft: 'bg-gradient-to-r from-amber-950 to-transparent',
    maskRight: 'bg-gradient-to-l from-amber-950 to-transparent',
    dotClass: 'bg-amber-400',
    statusTextClass: 'text-amber-300'
  },
  merah_putih: {
    bgClass: 'bg-rose-950',
    borderClass: 'border-rose-500',
    textClass: 'text-white font-black',
    badgeBgClass: 'bg-rose-800 border border-rose-300',
    badgeTextClass: 'text-white font-bold',
    badgeIconClass: 'text-white',
    maskLeft: 'bg-gradient-to-r from-rose-950 to-transparent',
    maskRight: 'bg-gradient-to-l from-rose-950 to-transparent',
    dotClass: 'bg-rose-400',
    statusTextClass: 'text-rose-200'
  },
  cyber_blue: {
    bgClass: 'bg-sky-950',
    borderClass: 'border-sky-500',
    textClass: 'text-sky-300 font-extrabold',
    badgeBgClass: 'bg-sky-900/90 border border-sky-400/80',
    badgeTextClass: 'text-sky-100 font-bold',
    badgeIconClass: 'text-sky-300',
    maskLeft: 'bg-gradient-to-r from-sky-950 to-transparent',
    maskRight: 'bg-gradient-to-l from-sky-950 to-transparent',
    dotClass: 'bg-sky-400',
    statusTextClass: 'text-sky-300'
  },
  royal_purple: {
    bgClass: 'bg-purple-950',
    borderClass: 'border-purple-500',
    textClass: 'text-purple-300 font-extrabold',
    badgeBgClass: 'bg-purple-900/90 border border-purple-400/80',
    badgeTextClass: 'text-purple-100 font-bold',
    badgeIconClass: 'text-purple-300',
    maskLeft: 'bg-gradient-to-r from-purple-950 to-transparent',
    maskRight: 'bg-gradient-to-l from-purple-950 to-transparent',
    dotClass: 'bg-purple-400',
    statusTextClass: 'text-purple-300'
  },
  classic_dark: {
    bgClass: 'bg-zinc-950',
    borderClass: 'border-zinc-700',
    textClass: 'text-zinc-100 font-extrabold',
    badgeBgClass: 'bg-zinc-800/90 border border-zinc-600/80',
    badgeTextClass: 'text-zinc-100 font-bold',
    badgeIconClass: 'text-zinc-200',
    maskLeft: 'bg-gradient-to-r from-zinc-950 to-transparent',
    maskRight: 'bg-gradient-to-l from-zinc-950 to-transparent',
    dotClass: 'bg-zinc-300',
    statusTextClass: 'text-zinc-300'
  },
  teal_vokasi: {
    bgClass: 'bg-teal-950',
    borderClass: 'border-teal-500',
    textClass: 'text-teal-300 font-extrabold',
    badgeBgClass: 'bg-teal-900/90 border border-teal-400/80',
    badgeTextClass: 'text-teal-100 font-bold',
    badgeIconClass: 'text-teal-300',
    maskLeft: 'bg-gradient-to-r from-teal-950 to-transparent',
    maskRight: 'bg-gradient-to-l from-teal-950 to-transparent',
    dotClass: 'bg-teal-400',
    statusTextClass: 'text-teal-300'
  },
  indigo_cendekia: {
    bgClass: 'bg-indigo-950',
    borderClass: 'border-indigo-500',
    textClass: 'text-indigo-300 font-extrabold',
    badgeBgClass: 'bg-indigo-900/90 border border-indigo-400/80',
    badgeTextClass: 'text-indigo-100 font-bold',
    badgeIconClass: 'text-indigo-300',
    maskLeft: 'bg-gradient-to-r from-indigo-950 to-transparent',
    maskRight: 'bg-gradient-to-l from-indigo-950 to-transparent',
    dotClass: 'bg-indigo-400',
    statusTextClass: 'text-indigo-300'
  },
  amber_disiplin: {
    bgClass: 'bg-amber-950',
    borderClass: 'border-amber-600',
    textClass: 'text-amber-400 font-extrabold',
    badgeBgClass: 'bg-amber-900/90 border border-amber-500/80',
    badgeTextClass: 'text-amber-100 font-bold',
    badgeIconClass: 'text-amber-300',
    maskLeft: 'bg-gradient-to-r from-amber-950 to-transparent',
    maskRight: 'bg-gradient-to-l from-amber-950 to-transparent',
    dotClass: 'bg-amber-400',
    statusTextClass: 'text-amber-300'
  },
  rose_prestasi: {
    bgClass: 'bg-rose-950',
    borderClass: 'border-rose-500',
    textClass: 'text-rose-300 font-extrabold',
    badgeBgClass: 'bg-rose-900/90 border border-rose-400/80',
    badgeTextClass: 'text-rose-100 font-bold',
    badgeIconClass: 'text-rose-300',
    maskLeft: 'bg-gradient-to-r from-rose-950 to-transparent',
    maskRight: 'bg-gradient-to-l from-rose-950 to-transparent',
    dotClass: 'bg-rose-400',
    statusTextClass: 'text-rose-300'
  },
  slate_minimal: {
    bgClass: 'bg-slate-900',
    borderClass: 'border-slate-600',
    textClass: 'text-slate-200 font-extrabold',
    badgeBgClass: 'bg-slate-800/90 border border-slate-500/80',
    badgeTextClass: 'text-slate-100 font-bold',
    badgeIconClass: 'text-slate-300',
    maskLeft: 'bg-gradient-to-r from-slate-900 to-transparent',
    maskRight: 'bg-gradient-to-l from-slate-900 to-transparent',
    dotClass: 'bg-slate-400',
    statusTextClass: 'text-slate-300'
  },
  cyan_presisi: {
    bgClass: 'bg-cyan-950',
    borderClass: 'border-cyan-500',
    textClass: 'text-cyan-300 font-extrabold',
    badgeBgClass: 'bg-cyan-900/90 border border-cyan-400/80',
    badgeTextClass: 'text-cyan-100 font-bold',
    badgeIconClass: 'text-cyan-300',
    maskLeft: 'bg-gradient-to-r from-cyan-950 to-transparent',
    maskRight: 'bg-gradient-to-l from-cyan-950 to-transparent',
    dotClass: 'bg-cyan-400',
    statusTextClass: 'text-cyan-300'
  }
};

/**
 * KioskRunningText Component
 * Renders the bottom announcement bar with smooth continuous marquee or centered pulsing glow.
 */
export const KioskRunningText: React.FC<KioskRunningTextProps> = ({
  schedule,
  isCheckoutSession,
  isKioskClosed,
  sessionKey
}) => {
  const selectedThemeKey = schedule.marqueeTheme || 'emerald';
  let activeStyle = STATIC_THEME_MAP[selectedThemeKey] || STATIC_THEME_MAP.emerald;

  // Auto/default theme adapts dynamically to session state
  if (!schedule.marqueeTheme || selectedThemeKey === 'emerald' || selectedThemeKey === 'auto') {
    if (sessionKey === 'terlambat') {
      activeStyle = STATIC_THEME_MAP.amber_disiplin;
    } else if (sessionKey === 'pulang' || isCheckoutSession) {
      activeStyle = STATIC_THEME_MAP.cyber_blue;
    } else if (sessionKey === 'closed' || isKioskClosed) {
      activeStyle = STATIC_THEME_MAP.classic_dark;
    } else {
      activeStyle = STATIC_THEME_MAP.emerald;
    }
  }

  const displayMode = schedule.marqueeDisplayMode || 'marquee_scroll';
  const isCentered = displayMode === 'center_pulse' || displayMode === 'center_static';
  const isPulsing = displayMode === 'center_pulse';

  const speedClass = schedule.marqueeSpeed === 'slow'
    ? 'animate-marquee-slow'
    : schedule.marqueeSpeed === 'fast'
    ? 'animate-marquee-fast'
    : schedule.marqueeSpeed === 'ultra_fast'
    ? 'animate-marquee-ultra-fast'
    : 'animate-marquee-normal';

  const fontSizeClass = schedule.marqueeFontSize === 'sm'
    ? 'text-xs sm:text-sm lg:text-base font-bold'
    : schedule.marqueeFontSize === 'lg'
    ? 'text-base sm:text-lg lg:text-xl font-black'
    : schedule.marqueeFontSize === 'xl'
    ? 'text-lg sm:text-xl lg:text-2xl font-black'
    : 'text-sm sm:text-base lg:text-lg font-extrabold';

  const isPulang = sessionKey === 'pulang' || isCheckoutSession;
  const isLate = sessionKey === 'terlambat';
  const isClosed = sessionKey === 'closed' || isKioskClosed;

  const badgeIcon = schedule.marqueeBadgeIcon 
    ? <span className="text-sm leading-none">{schedule.marqueeBadgeIcon}</span>
    : (isPulang ? <LogOut className="w-3.5 h-3.5" /> : <Megaphone className="w-3.5 h-3.5" />);
  
  const badgeText = schedule.marqueeBadgeText || (
    isLate ? 'SESI MASUK • LEWAT BATAS' :
    isPulang ? 'SESI PULANG' :
    isClosed ? 'KIOSK TUTUP' :
    'PENGUMUMAN'
  );

  const announcementText = isPulang
    ? (schedule.announcementTextExit || schedule.announcementText || `Selamat Pulang Siswa-Siswi & Guru ${schedule.schoolName || 'SMK Ekonomika Depok'}! Hati-hati di perjalanan pulang.`)
    : (schedule.announcementTextEntry || schedule.announcementText || `Selamat Datang di ${schedule.schoolName || 'SMK Ekonomika Depok'}! Awali hari dengan disiplin & pindai kartu RFID.`);

  const tickerTextColor = activeStyle.textClass;
  const tickerBadgeBg = activeStyle.badgeBgClass;
  const tickerBadgeText = activeStyle.badgeTextClass;
  const tickerBadgeIcon = activeStyle.badgeIconClass;

  return (
    <div className={`${activeStyle.bgClass} border-2 ${activeStyle.borderClass} rounded-lg h-12 sm:h-13 flex items-center px-3 sm:px-4 overflow-hidden shadow-sm shrink-0 w-full relative transition-all duration-300`}>
      {/* Badge Indicator */}
      <div className={`flex items-center gap-1.5 ${tickerBadgeBg} px-2.5 sm:px-3 py-1 rounded text-xs font-semibold shrink-0 shadow-xs z-10 mr-3 select-none`}>
        <span className={`text-sm leading-none flex items-center justify-center ${tickerBadgeIcon}`}>{badgeIcon}</span>
        <span className={`uppercase tracking-wider text-[10px] sm:text-xs ${tickerBadgeText} hidden xs:inline`}>
          {badgeText}
        </span>
      </div>

      {/* Mode 1: Center Mode */}
      {isCentered ? (
        <div className="flex-1 flex items-center justify-center text-center overflow-hidden px-2">
          <div className={`flex items-center justify-center gap-2 max-w-full ${isPulsing ? 'animate-pulse-glow' : ''}`}>
            <span className={`${fontSizeClass} ${tickerTextColor} uppercase tracking-wide truncate block`}>
              {announcementText}
            </span>
          </div>
        </div>
      ) : (
        /* Mode 2: Continuous Marquee Scrolling with Smooth Edge Fading Masks */
        <div className="overflow-hidden whitespace-nowrap flex-1 flex items-center relative ml-2">
          {/* Left gradient mask */}
          <div className={`absolute left-0 top-0 bottom-0 w-12 ${activeStyle.maskLeft} z-10 pointer-events-none`} />
          
          <div
            key={`kiosk-marquee-${schedule.marqueeSpeed || 'normal'}-${displayMode}`}
            className={`${speedClass} gap-12 flex items-center`}
            style={{
              animationDuration:
                schedule.marqueeSpeed === 'slow' ? '38s' :
                schedule.marqueeSpeed === 'fast' ? '16s' :
                schedule.marqueeSpeed === 'ultra_fast' ? '10s' : '24s'
            }}
          >
            <span className={`shrink-0 ${fontSizeClass} ${tickerTextColor} uppercase tracking-wide`}>
              {announcementText} &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
            </span>
            <span className={`shrink-0 ${fontSizeClass} ${tickerTextColor} uppercase tracking-wide`}>
              {announcementText} &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
            </span>
          </div>

          {/* Right gradient mask */}
          <div className={`absolute right-0 top-0 bottom-0 w-12 ${activeStyle.maskRight} z-10 pointer-events-none`} />
        </div>
      )}

      {/* Live status dot */}
      <div className="hidden md:flex items-center gap-1.5 ml-3 shrink-0 z-10">
        <span className={`w-1.5 h-1.5 rounded-full ${activeStyle.dotClass}`} />
        <span className={`text-[10px] font-mono font-bold uppercase tracking-wider ${activeStyle.statusTextClass}`}>
          LIVE
        </span>
      </div>
    </div>
  );
};
