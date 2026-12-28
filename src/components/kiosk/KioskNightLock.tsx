import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { SchoolSchedule } from '../../types';
import { SchoolLogo } from '../ui/SchoolLogo';
import { AnimatedDigitalClock } from './AnimatedDigitalClock';
import { Lock, KeyRound } from 'lucide-react';

export interface KioskNightLockProps {
  isLocked: boolean;
  manualLock?: boolean;
  lockReason?: 'manual_scanner_lock' | 'night_lock' | null;
  schedule: SchoolSchedule;
  timeStr: string;
  dateStr: string;
  sessionTheme?: any;
  onUnlockClick: () => void;
}

/**
 * KioskNightLock Component
 * Renders fullscreen night security / anti-spam lock overlay when kiosk is outside operating hours or manually locked.
 */
export const KioskNightLock: React.FC<KioskNightLockProps> = ({
  isLocked,
  manualLock = false,
  lockReason,
  schedule,
  timeStr,
  dateStr,
  sessionTheme,
  onUnlockClick
}) => {
  const isManual = lockReason === 'manual_scanner_lock' || manualLock;

  return (
    <AnimatePresence>
      {isLocked && (
        <motion.div
          key="night-security-lock-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center select-none text-white overflow-y-auto"
        >
          <div className="max-w-md w-full flex flex-col items-center gap-5 my-auto py-8">
            {/* School Logo */}
            <div className="isolate bg-slate-100 px-5 py-3 rounded-2xl border border-white/25 ring-4 ring-white/10 shadow-xl shadow-black/40">
              <SchoolLogo size="lg" variant="full" customUrl={schedule.schoolLogo} className="mix-blend-multiply" />
            </div>

            {/* School Name */}
            <div className="space-y-1">
              <h2 className="text-lg sm:text-xl font-black uppercase tracking-tight text-white">
                {schedule.schoolName || 'Sistem Presensi Sekolah'}
              </h2>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-widest">
                SMART SYSTEM RFID ATTENDANCE
              </p>
            </div>

            {/* Calm Digital Clock */}
            <div className="my-2 px-6 py-4 bg-slate-900/90 rounded-2xl border border-slate-700/80 shadow-inner w-full">
              <AnimatedDigitalClock
                timeStr={timeStr}
                className="text-4xl sm:text-5xl font-black font-mono tracking-tight tabular-nums text-slate-200"
                variant="closed"
                accentTheme={schedule.kioskClockAccent || 'emerald'}
                sessionLayoutTheme={sessionTheme}
              />
              <p className="text-[11px] text-slate-400 font-mono mt-2 uppercase tracking-wider">
                {dateStr}
              </p>
            </div>

            {/* Lock Badge */}
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs sm:text-sm font-bold shadow-lg">
              <Lock className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{isManual ? 'MESIN KIOSK TERKUNCI' : 'MODE KUNCI MALAM AKTIF'}</span>
            </div>

            {/* Remote Custom Announcement Note */}
            {isManual && schedule.kioskRemoteNote?.trim() && (
              <div className="w-full max-w-sm px-4 py-3 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-center shadow-lg">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 block mb-0.5">
                  Pemberitahuan Khusus
                </span>
                <p className="text-xs sm:text-sm font-medium text-amber-100 leading-snug">
                  {schedule.kioskRemoteNote.trim()}
                </p>
              </div>
            )}

            {/* Description */}
            <p className="text-xs sm:text-sm text-slate-300 max-w-sm leading-relaxed">
              {isManual
                ? 'Pemindai kartu RFID dinonaktifkan sementara secara manual oleh pengelola sistem.'
                : `Pemindai kartu RFID dinonaktifkan sementara. Terbuka otomatis pukul ${schedule.nightLockEnd || '05:00'} WIB.`}
            </p>

            {/* Unlock Button triggering KioskPinModal (tabIndex=-1 + blur prevents RFID Enter accidental click) */}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onUnlockClick();
              }}
              className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-emerald-950/40 border border-emerald-400/40 transition-all cursor-pointer hover:scale-105 active:scale-95"
            >
              <KeyRound className="w-4 h-4" />
              <span>Buka Kunci</span>
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
