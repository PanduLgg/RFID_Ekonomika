import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { KioskClockAccent } from '../../types';
import { KIOSK_CLOCK_ACCENTS_CONFIG } from '../../data/holidayGreetings';

export const parseClockParts = (str?: string) => {
  if (!str) return { hours: '00', minutes: '00', seconds: '00', sep: '.' };
  const sep = str.includes('.') ? '.' : ':';
  const parts = str.split(sep);
  const h = (parts[0] || '00').padStart(2, '0');
  const m = (parts[1] || '00').padStart(2, '0');
  const s = (parts[2] || '00').padStart(2, '0');
  return {
    hours: h,
    minutes: m,
    seconds: s,
    sep
  };
};

export interface AnimatedDigitProps {
  digit: string;
  className?: string;
}

export const AnimatedDigit: React.FC<AnimatedDigitProps> = React.memo(({ digit, className = '' }) => {
  return (
    <span 
      className="relative inline-flex items-center justify-center overflow-hidden h-[1.15em] w-[0.62em] align-middle select-none"
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={digit}
          initial={{ y: '25%', opacity: 0 }}
          animate={{ 
            y: '0%', 
            opacity: 1,
            transition: { duration: 0.14, ease: [0.16, 1, 0.3, 1] }
          }}
          exit={{ 
            y: '-25%', 
            opacity: 0,
            transition: { duration: 0.08, ease: "easeIn" }
          }}
          className={`absolute inset-0 flex items-center justify-center tabular-nums leading-none ${className}`}
        >
          {digit}
        </motion.span>
      </AnimatePresence>
    </span>
  );
});

export interface AnimatedDigitalClockProps {
  timeStr: string;
  className?: string;
  wibClassName?: string;
  variant?: 'open' | 'closed';
  accentTheme?: KioskClockAccent;
  sessionLayoutTheme?: any;
  showUnitLabels?: boolean;
  showWibBadge?: boolean;
  minimalist?: boolean;
}

export const AnimatedDigitalClock: React.FC<AnimatedDigitalClockProps> = React.memo(({
  timeStr,
  className = '',
  variant = 'open',
  accentTheme = 'emerald',
  sessionLayoutTheme,
  showUnitLabels = false,
  showWibBadge = false,
  minimalist = false
}) => {
  const { hours, minutes, seconds } = useMemo(() => parseClockParts(timeStr), [timeStr]);

  const isClosed = variant === 'closed';
  const effectiveAccent = accentTheme || 'emerald';
  const accentConfig = KIOSK_CLOCK_ACCENTS_CONFIG[effectiveAccent] || KIOSK_CLOCK_ACCENTS_CONFIG.emerald;

  const textColor = sessionLayoutTheme?.clockTextColor 
    || (isClosed ? 'text-slate-900 font-black' : (accentConfig.textColor || 'text-emerald-700'));

  const secTextColor = sessionLayoutTheme?.clockSecTextColor 
    || (isClosed ? 'text-amber-700 font-black' : (accentConfig.secTextColor || 'text-teal-600'));

  const colonColor = sessionLayoutTheme?.clockColonColor 
    || (isClosed ? 'text-slate-400 font-black' : (accentConfig.colonColor || 'text-emerald-500'));

  const chamberClass = minimalist
    ? 'px-0.5 sm:px-1 py-0'
    : (sessionLayoutTheme?.clockChamberClass 
      || (isClosed ? 'bg-white border-2 border-slate-300 rounded-xl px-2.5 sm:px-3.5 py-1 sm:py-2 shadow-xs' : (accentConfig.chamberClass || 'bg-white border-2 border-emerald-300 rounded-xl px-2.5 sm:px-3.5 py-1 sm:py-2 shadow-xs')));

  const secChamberClass = minimalist
    ? 'px-0.5 sm:px-1 py-0'
    : (sessionLayoutTheme?.clockSecChamberClass 
      || (isClosed ? 'bg-amber-50/80 border-2 border-amber-400/70 rounded-xl px-2.5 sm:px-3.5 py-1 sm:py-2 shadow-xs' : (accentConfig.secChamberClass || 'bg-emerald-50 border-2 border-emerald-400 rounded-xl px-2.5 sm:px-3.5 py-1 sm:py-2 shadow-xs')));

  const unitLabelClass = sessionLayoutTheme?.clockUnitLabelClass || 'text-slate-500 font-bold';
  const wibBadgeClass = sessionLayoutTheme?.clockWibBadgeClass || 'bg-slate-100 text-slate-700 border-slate-200';

  return (
    <div className="flex flex-col items-center justify-center select-none w-full mx-auto">
      <div className={`inline-flex items-center justify-center gap-1.5 sm:gap-2.5 font-mono font-black tabular-nums tracking-tight ${className}`}>
        {/* Hours Module */}
        <div className="flex flex-col items-center">
          <div className={chamberClass}>
            <div className="inline-flex items-center">
              <AnimatedDigit digit={hours[0]} className={textColor} />
              <AnimatedDigit digit={hours[1]} className={textColor} />
            </div>
          </div>
          {showUnitLabels && (
            <span className={`text-[9px] sm:text-[10px] tracking-wider uppercase mt-1 sm:mt-1.5 font-mono select-none ${unitLabelClass}`}>
              JAM
            </span>
          )}
        </div>

        {/* Symmetrical Round Dots Colon Separator */}
        <div className="flex flex-col items-center justify-center gap-1.5 sm:gap-2 self-center px-0.5 sm:px-1 select-none">
          <span className={`w-1.5 sm:w-2 h-1.5 sm:h-2 rounded-full animate-pulse bg-current ${colonColor}`} />
          <span className={`w-1.5 sm:w-2 h-1.5 sm:h-2 rounded-full animate-pulse bg-current ${colonColor}`} />
        </div>

        {/* Minutes Module */}
        <div className="flex flex-col items-center">
          <div className={chamberClass}>
            <div className="inline-flex items-center">
              <AnimatedDigit digit={minutes[0]} className={textColor} />
              <AnimatedDigit digit={minutes[1]} className={textColor} />
            </div>
          </div>
          {showUnitLabels && (
            <span className={`text-[9px] sm:text-[10px] tracking-wider uppercase mt-1 sm:mt-1.5 font-mono select-none ${unitLabelClass}`}>
              MENIT
            </span>
          )}
        </div>

        {/* Symmetrical Round Dots Colon Separator */}
        <div className="flex flex-col items-center justify-center gap-1.5 sm:gap-2 self-center px-0.5 sm:px-1 select-none">
          <span className={`w-1.5 sm:w-2 h-1.5 sm:h-2 rounded-full animate-pulse bg-current ${colonColor}`} />
          <span className={`w-1.5 sm:w-2 h-1.5 sm:h-2 rounded-full animate-pulse bg-current ${colonColor}`} />
        </div>

        {/* Seconds Module */}
        <div className="flex flex-col items-center">
          <div className={secChamberClass}>
            <div className="inline-flex items-center">
              <AnimatedDigit digit={seconds[0]} className={secTextColor} />
              <AnimatedDigit digit={seconds[1]} className={secTextColor} />
            </div>
          </div>
          {showUnitLabels && (
            <span className={`text-[9px] sm:text-[10px] tracking-wider uppercase mt-1 sm:mt-1.5 font-mono select-none ${unitLabelClass}`}>
              DETIK
            </span>
          )}
        </div>

        {/* Optional WIB Badge */}
        {showWibBadge && (
          <div className="flex flex-col items-center justify-center self-center pl-1 sm:pl-2">
            <span className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md text-[10px] sm:text-xs font-mono font-bold uppercase tracking-wider border shadow-2xs select-none ${wibBadgeClass}`}>
              WIB
            </span>
          </div>
        )}
      </div>
    </div>
  );
});
