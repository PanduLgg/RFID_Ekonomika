import React from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { AttendanceAttemptResult, GateLocation } from '../../types';
import {
  AlertTriangle,
  Lock,
  X,
  WifiOff,
  UserCheck,
  Clock,
  ShieldCheck,
  Ticket,
  LogOut,
  MapPin,
  GraduationCap,
  Briefcase,
  CreditCard,
  IdCard
} from 'lucide-react';
import { PendingEarlyAuth } from './useRfidScanner';

export type PopupResultType =
  | 'hadir'
  | 'pulang'
  | 'terlambat'
  | 'ditolak'
  | 'cooldown'
  | 'pulang_awal'
  | 'pending_early_auth'
  | 'early_approved'
  | 'early_auth_timeout';

export interface PopupResultThemeConfig {
  cardBorderClass: string;
  ghostVeilClass: string;
  topBarClass: string;
  headerBgClass: string;
  headerTitleClass: string;
  leftBayClass: string;
  iconBoxClass: string;
  bannerBgClass: string;
  pedestalRingClass: string;
  classDotClass: string;
  photoFrameClass: string;
  avatarPlaceholderBgClass: string;
  avatarInitialsClass: string;
  statusBadgeClass: string;
  tileAccentBarClass: string;
  tileIconBoxClass: string;
  noticeBoxClass: string;
  noticeIconClass: string;
  progressTrackClass: string;
  progressFillClass: string;
  edgeGlowClass: string;
  ringStrokeHex: string;
  ringTrackHex: string;
}

/**
 * V5.1 Split-Zone Architectural Porcelain Palette (100% Locked Light Surface, High-Contrast Kiosk).
 * - WCAG AA+/AAA contrast across all 9 semantic states for 1.5-2m kiosk viewing distance.
 * - Zero `dark:*` classes (immune to Dashboard Dark Mode) & zero blur pass (60fps GPU).
 */
export const POPUP_RESULT_THEME: Record<PopupResultType, PopupResultThemeConfig> = {
  hadir: {
    cardBorderClass: 'border-2 border-emerald-400 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.22)]',
    ghostVeilClass: 'bg-gradient-to-br from-emerald-400/40 via-emerald-100/70 to-white/95',
    topBarClass: 'bg-gradient-to-r from-emerald-700 via-emerald-500 to-teal-600',
    headerBgClass: 'border-emerald-300/90 bg-emerald-50',
    headerTitleClass: 'text-emerald-950',
    leftBayClass: 'from-emerald-50/90 via-slate-50 to-slate-100/85',
    iconBoxClass: 'bg-gradient-to-br from-emerald-600 to-teal-700 text-white',
    bannerBgClass: 'bg-emerald-700 text-white',
    pedestalRingClass: 'ring-emerald-600/15',
    classDotClass: 'bg-emerald-600',
    photoFrameClass: 'border border-emerald-200/90',
    avatarPlaceholderBgClass: 'bg-gradient-to-b from-emerald-100/80 to-teal-50',
    avatarInitialsClass: 'text-emerald-950',
    statusBadgeClass: 'bg-emerald-700 text-white',
    tileAccentBarClass: 'bg-emerald-600',
    tileIconBoxClass: 'bg-emerald-50 text-emerald-700 border-emerald-300/80',
    noticeBoxClass: 'bg-emerald-50 border-emerald-300 text-emerald-950',
    noticeIconClass: 'text-emerald-700',
    progressTrackClass: 'bg-emerald-100',
    progressFillClass: 'bg-gradient-to-r from-emerald-700 via-teal-600 to-emerald-600',
    edgeGlowClass: 'border-emerald-500',
    ringStrokeHex: '#047857',
    ringTrackHex: '#d1fae5',
  },
  pulang: {
    cardBorderClass: 'border-2 border-blue-400 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.22)]',
    ghostVeilClass: 'bg-gradient-to-br from-blue-400/40 via-blue-100/70 to-white/95',
    topBarClass: 'bg-gradient-to-r from-blue-700 via-sky-500 to-indigo-700',
    headerBgClass: 'border-blue-300/90 bg-blue-50',
    headerTitleClass: 'text-blue-950',
    leftBayClass: 'from-blue-50/90 via-slate-50 to-slate-100/85',
    iconBoxClass: 'bg-gradient-to-br from-blue-600 to-indigo-700 text-white',
    bannerBgClass: 'bg-blue-700 text-white',
    pedestalRingClass: 'ring-blue-600/15',
    classDotClass: 'bg-blue-600',
    photoFrameClass: 'border border-blue-200/90',
    avatarPlaceholderBgClass: 'bg-gradient-to-b from-blue-100/80 to-sky-50',
    avatarInitialsClass: 'text-blue-950',
    statusBadgeClass: 'bg-blue-700 text-white',
    tileAccentBarClass: 'bg-blue-600',
    tileIconBoxClass: 'bg-blue-50 text-blue-700 border-blue-300/80',
    noticeBoxClass: 'bg-blue-50 border-blue-300 text-blue-950',
    noticeIconClass: 'text-blue-700',
    progressTrackClass: 'bg-blue-100',
    progressFillClass: 'bg-gradient-to-r from-blue-700 via-sky-500 to-indigo-700',
    edgeGlowClass: 'border-blue-500',
    ringStrokeHex: '#1d4ed8',
    ringTrackHex: '#dbeafe',
  },
  terlambat: {
    cardBorderClass: 'border-2 border-amber-400 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.22)]',
    ghostVeilClass: 'bg-gradient-to-br from-amber-400/40 via-amber-100/70 to-white/95',
    topBarClass: 'bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600',
    headerBgClass: 'border-amber-300/90 bg-amber-50',
    headerTitleClass: 'text-amber-950',
    leftBayClass: 'from-amber-50/90 via-slate-50 to-slate-100/85',
    iconBoxClass: 'bg-gradient-to-br from-amber-600 to-orange-700 text-white',
    bannerBgClass: 'bg-amber-400 text-slate-950',
    pedestalRingClass: 'ring-amber-500/20',
    classDotClass: 'bg-amber-500',
    photoFrameClass: 'border border-amber-200/90',
    avatarPlaceholderBgClass: 'bg-gradient-to-b from-amber-100/85 to-orange-50',
    avatarInitialsClass: 'text-amber-950',
    statusBadgeClass: 'bg-amber-400 text-slate-950 ring-1 ring-amber-600/35',
    tileAccentBarClass: 'bg-amber-500',
    tileIconBoxClass: 'bg-amber-50 text-amber-800 border-amber-300/90',
    noticeBoxClass: 'bg-amber-50 border-amber-300 text-amber-950',
    noticeIconClass: 'text-amber-700',
    progressTrackClass: 'bg-amber-100',
    progressFillClass: 'bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600',
    edgeGlowClass: 'border-amber-500',
    ringStrokeHex: '#d97706',
    ringTrackHex: '#fef3c7',
  },
  ditolak: {
    cardBorderClass: 'border-2 border-rose-400 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.24)]',
    ghostVeilClass: 'bg-gradient-to-br from-rose-400/40 via-rose-100/70 to-white/95',
    topBarClass: 'bg-gradient-to-r from-rose-700 via-rose-600 to-red-700',
    headerBgClass: 'border-rose-300/90 bg-rose-50',
    headerTitleClass: 'text-rose-950',
    leftBayClass: 'from-rose-50/90 via-slate-50 to-slate-100/85',
    iconBoxClass: 'bg-gradient-to-br from-rose-600 to-red-700 text-white',
    bannerBgClass: 'bg-rose-700 text-white',
    pedestalRingClass: 'ring-rose-600/20',
    classDotClass: 'bg-rose-600',
    photoFrameClass: 'border border-rose-300/90 bg-rose-50 text-rose-700',
    avatarPlaceholderBgClass: 'bg-gradient-to-b from-rose-100/85 to-red-50',
    avatarInitialsClass: 'text-rose-950',
    statusBadgeClass: 'bg-rose-700 text-white',
    tileAccentBarClass: 'bg-rose-600',
    tileIconBoxClass: 'bg-rose-50 text-rose-700 border-rose-300/90',
    noticeBoxClass: 'bg-rose-50 border-rose-300 text-rose-950',
    noticeIconClass: 'text-rose-700',
    progressTrackClass: 'bg-rose-100',
    progressFillClass: 'bg-gradient-to-r from-rose-700 via-rose-600 to-red-700',
    edgeGlowClass: 'border-rose-500',
    ringStrokeHex: '#be123c',
    ringTrackHex: '#ffe4e6',
  },
  cooldown: {
    cardBorderClass: 'border-2 border-violet-400 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.22)]',
    ghostVeilClass: 'bg-gradient-to-br from-violet-400/40 via-violet-100/70 to-white/95',
    topBarClass: 'bg-gradient-to-r from-violet-700 via-purple-600 to-violet-700',
    headerBgClass: 'border-violet-300/90 bg-violet-50',
    headerTitleClass: 'text-violet-950',
    leftBayClass: 'from-violet-50/90 via-slate-50 to-slate-100/85',
    iconBoxClass: 'bg-gradient-to-br from-violet-600 to-purple-700 text-white',
    bannerBgClass: 'bg-violet-700 text-white',
    pedestalRingClass: 'ring-violet-600/15',
    classDotClass: 'bg-violet-600',
    photoFrameClass: 'border border-violet-200/90',
    avatarPlaceholderBgClass: 'bg-gradient-to-b from-violet-100/80 to-purple-50',
    avatarInitialsClass: 'text-violet-950',
    statusBadgeClass: 'bg-violet-700 text-white',
    tileAccentBarClass: 'bg-violet-600',
    tileIconBoxClass: 'bg-violet-50 text-violet-700 border-violet-300/90',
    noticeBoxClass: 'bg-violet-50 border-violet-300 text-violet-950',
    noticeIconClass: 'text-violet-700',
    progressTrackClass: 'bg-violet-100',
    progressFillClass: 'bg-gradient-to-r from-violet-700 to-purple-600',
    edgeGlowClass: 'border-violet-500',
    ringStrokeHex: '#6d28d9',
    ringTrackHex: '#ede9fe',
  },
  pulang_awal: {
    cardBorderClass: 'border-2 border-cyan-400 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.22)]',
    ghostVeilClass: 'bg-gradient-to-br from-cyan-400/40 via-cyan-100/70 to-white/95',
    topBarClass: 'bg-gradient-to-r from-cyan-700 via-sky-500 to-cyan-700',
    headerBgClass: 'border-cyan-300/90 bg-cyan-50',
    headerTitleClass: 'text-cyan-950',
    leftBayClass: 'from-cyan-50/90 via-slate-50 to-slate-100/85',
    iconBoxClass: 'bg-gradient-to-br from-cyan-600 to-sky-700 text-white',
    bannerBgClass: 'bg-cyan-700 text-white',
    pedestalRingClass: 'ring-cyan-600/15',
    classDotClass: 'bg-cyan-600',
    photoFrameClass: 'border border-cyan-200/90',
    avatarPlaceholderBgClass: 'bg-gradient-to-b from-cyan-100/80 to-sky-50',
    avatarInitialsClass: 'text-cyan-950',
    statusBadgeClass: 'bg-cyan-700 text-white',
    tileAccentBarClass: 'bg-cyan-600',
    tileIconBoxClass: 'bg-cyan-50 text-cyan-700 border-cyan-300/90',
    noticeBoxClass: 'bg-cyan-50 border-cyan-300 text-cyan-950',
    noticeIconClass: 'text-cyan-700',
    progressTrackClass: 'bg-cyan-100',
    progressFillClass: 'bg-gradient-to-r from-cyan-700 to-sky-600',
    edgeGlowClass: 'border-cyan-500',
    ringStrokeHex: '#0e7490',
    ringTrackHex: '#cffafe',
  },
  pending_early_auth: {
    cardBorderClass: 'border-2 border-orange-400 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.24)]',
    ghostVeilClass: 'bg-gradient-to-br from-orange-400/40 via-orange-100/70 to-white/95',
    topBarClass: 'bg-gradient-to-r from-orange-600 via-amber-500 to-orange-600',
    headerBgClass: 'border-orange-300 bg-orange-50',
    headerTitleClass: 'text-orange-950',
    leftBayClass: 'from-orange-50/90 via-slate-50 to-slate-100/85',
    iconBoxClass: 'bg-gradient-to-br from-orange-600 to-amber-700 text-white',
    bannerBgClass: 'bg-orange-700 text-white',
    pedestalRingClass: 'ring-orange-500/25',
    classDotClass: 'bg-orange-600',
    photoFrameClass: 'border border-orange-200/90',
    avatarPlaceholderBgClass: 'bg-gradient-to-b from-orange-100/85 to-amber-50',
    avatarInitialsClass: 'text-orange-950',
    statusBadgeClass: 'bg-orange-700 text-white',
    tileAccentBarClass: 'bg-orange-600',
    tileIconBoxClass: 'bg-orange-50 text-orange-800 border-orange-300/90',
    noticeBoxClass: 'bg-orange-50 border-orange-300 text-orange-950',
    noticeIconClass: 'text-orange-700',
    progressTrackClass: 'bg-orange-100',
    progressFillClass: 'bg-gradient-to-r from-orange-600 to-amber-600',
    edgeGlowClass: 'border-orange-500',
    ringStrokeHex: '#c2410c',
    ringTrackHex: '#ffedd5',
  },
  early_approved: {
    cardBorderClass: 'border-2 border-emerald-400 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.22)]',
    ghostVeilClass: 'bg-gradient-to-br from-emerald-400/40 via-emerald-100/70 to-white/95',
    topBarClass: 'bg-gradient-to-r from-emerald-700 via-emerald-500 to-teal-600',
    headerBgClass: 'border-emerald-300/90 bg-emerald-50',
    headerTitleClass: 'text-emerald-950',
    leftBayClass: 'from-emerald-50/90 via-slate-50 to-slate-100/85',
    iconBoxClass: 'bg-gradient-to-br from-emerald-600 to-teal-700 text-white',
    bannerBgClass: 'bg-emerald-700 text-white',
    pedestalRingClass: 'ring-emerald-600/20',
    classDotClass: 'bg-emerald-600',
    photoFrameClass: 'border border-emerald-200/90',
    avatarPlaceholderBgClass: 'bg-gradient-to-b from-emerald-100/80 to-teal-50',
    avatarInitialsClass: 'text-emerald-950',
    statusBadgeClass: 'bg-emerald-700 text-white',
    tileAccentBarClass: 'bg-emerald-600',
    tileIconBoxClass: 'bg-emerald-50 text-emerald-700 border-emerald-300/80',
    noticeBoxClass: 'bg-emerald-50 border-emerald-300 text-emerald-950',
    noticeIconClass: 'text-emerald-700',
    progressTrackClass: 'bg-emerald-100',
    progressFillClass: 'bg-gradient-to-r from-emerald-700 via-teal-600 to-emerald-600',
    edgeGlowClass: 'border-emerald-500',
    ringStrokeHex: '#047857',
    ringTrackHex: '#d1fae5',
  },
  early_auth_timeout: {
    cardBorderClass: 'border-2 border-slate-400 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.18)]',
    ghostVeilClass: 'bg-gradient-to-br from-slate-400/35 via-slate-100/70 to-white/95',
    topBarClass: 'bg-gradient-to-r from-slate-700 via-slate-600 to-slate-800',
    headerBgClass: 'border-slate-300 bg-slate-100',
    headerTitleClass: 'text-slate-900',
    leftBayClass: 'from-slate-100/90 via-slate-50 to-slate-100',
    iconBoxClass: 'bg-gradient-to-br from-slate-700 to-slate-900 text-white',
    bannerBgClass: 'bg-slate-800 text-white',
    pedestalRingClass: 'ring-slate-400/20',
    classDotClass: 'bg-slate-600',
    photoFrameClass: 'border border-slate-300 bg-slate-50 text-slate-800',
    avatarPlaceholderBgClass: 'bg-gradient-to-b from-slate-200/80 to-slate-100',
    avatarInitialsClass: 'text-slate-900',
    statusBadgeClass: 'bg-slate-800 text-white',
    tileAccentBarClass: 'bg-slate-700',
    tileIconBoxClass: 'bg-slate-100 text-slate-700 border-slate-300',
    noticeBoxClass: 'bg-slate-100 border-slate-300 text-slate-900',
    noticeIconClass: 'text-slate-700',
    progressTrackClass: 'bg-slate-200',
    progressFillClass: 'bg-gradient-to-r from-slate-700 to-slate-600',
    edgeGlowClass: 'border-slate-500',
    ringStrokeHex: '#475569',
    ringTrackHex: '#e2e8f0',
  }
};

export const getPopupResultType = (overlay: any): PopupResultType => {
  if (!overlay) return 'ditolak';

  if (overlay.reason === 'PENDING_EARLY_AUTH') {
    return 'pending_early_auth';
  }

  if (overlay.reason === 'EARLY_APPROVED' || (overlay.isEarlyCheckout && overlay.success)) {
    return 'early_approved';
  }

  if (overlay.reason === 'EARLY_AUTH_TIMEOUT') {
    return 'early_auth_timeout';
  }

  if (
    overlay.status === 'PULANG_AWAL' ||
    overlay.type === 'PULANG_AWAL' ||
    overlay.reason === 'EARLY_CHECKOUT' ||
    overlay.record?.note?.toLowerCase().includes('pulang awal')
  ) {
    return 'pulang_awal';
  }

  if (
    !overlay.success && (
      overlay.reason === 'COOLDOWN_ACTIVE' ||
      overlay.reason === 'ALREADY_CHECKED_IN' ||
      overlay.reason === 'ALREADY_CHECKED_OUT' ||
      overlay.reason === 'ALREADY_COMPLETED_TODAY'
    )
  ) {
    return 'cooldown';
  }

  if (!overlay.success) {
    return 'ditolak';
  }

  if (overlay.record?.type === 'PULANG' || overlay.type === 'PULANG') {
    return 'pulang';
  }

  if (overlay.status === 'TERLAMBAT') {
    return 'terlambat';
  }

  return 'hadir';
};

/**
 * Sensor privasi layar publik:
 * NISN dan UID RFID WAJIB hanya menampilkan 4 digit terakhir.
 */
export const maskSensitiveId = (value?: string | null): string => {
  if (!value || typeof value !== 'string') return '-';
  const trimmed = value.trim();
  if (!trimmed) return '-';
  if (trimmed.length <= 4) return trimmed;
  const visible = trimmed.slice(-4);
  const maskedCount = trimmed.length - 4;
  return '*'.repeat(maskedCount) + visible;
};

export interface KioskTapPopupProps {
  activeOverlay: AttendanceAttemptResult;
  gateLocation?: GateLocation;
  pendingEarlyAuth?: PendingEarlyAuth | null;
  onCancelPendingEarlyAuth?: () => void;
  onClose: () => void;
  customLogoUrl?: string;
  schoolName?: string;
  entryTimeRange?: string;
}

const EXPAND_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const OPACITY_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const SHRINK_EASE: [number, number, number, number] = [0.36, 0, 0.18, 1];
const RADIAL_CIRCUMFERENCE = 106.82; // 2 * PI * 17

/**
 * KioskTapPopup — V5 Layout (Model 3 Unified Radial Close Ring + Layout B Dense Metadata Capsule)
 * - Preserves V3 Small-Box Ghost Morph animation 100% untouched
 * - Model 3 Top-Right Unified Radial Close Ring: colored SVG ring depletes around ✕ (zero '3s' numeric text)
 * - Enlarged proportional Role & Class badges (`h-11`, icon + `KELAS • ...` / `JABATAN • ...`)
 * - Layout B Compact Dense Segmented `NISN & RFID` Capsule (`w-fit`) neatly below the 2 Primary Bento Cards
 */
export const KioskTapPopup: React.FC<KioskTapPopupProps> = ({
  activeOverlay,
  gateLocation = 'pintu_depan',
  pendingEarlyAuth,
  onCancelPendingEarlyAuth,
  onClose
}) => {
  const prefersReducedMotion = useReducedMotion();
  const resultType = getPopupResultType(activeOverlay);
  const popupTheme = POPUP_RESULT_THEME[resultType];
  const gateTitle = gateLocation === 'pintu_depan' ? 'Pintu Depan' : 'Pintu Belakang';

  const isPendingAuth = resultType === 'pending_early_auth';
  const isEarlyApproved = resultType === 'early_approved';
  const remainingSeconds = pendingEarlyAuth?.remainingSeconds ?? 30;
  const isTeacher = Boolean(activeOverlay.teacher || activeOverlay.userType === 'TEACHER');
  const isExitRecord =
    activeOverlay.record?.type === 'PULANG' ||
    activeOverlay.type === 'PULANG' ||
    isEarlyApproved ||
    isPendingAuth;

  const autoCloseDurationSec = isEarlyApproved
    ? 4
    : activeOverlay.reason === 'UNREGISTERED_CARD' ||
        activeOverlay.reason === 'COOLDOWN_ACTIVE' ||
        activeOverlay.reason === 'EARLY_AUTH_TIMEOUT'
      ? 2.5
      : 3;

  const tapContentKey = `${activeOverlay.teacher?.id || activeOverlay.student?.id || activeOverlay.rfidUid || 'tap'}-${activeOverlay.scanTime}-${resultType}`;

  const lateMinutes = activeOverlay.record?.lateMinutes;
  const workDurationMinutes = activeOverlay.workDurationMinutes || activeOverlay.record?.workDurationMinutes;

  const { title, pillText } = (() => {
    if (isPendingAuth) return { title: 'IZIN PULANG CEPAT', pillText: 'MENUNGGU GURU PIKET' };
    if (isEarlyApproved) return { title: 'IZIN PULANG CEPAT', pillText: 'DISETUJUI' };
    if (activeOverlay.reason === 'EARLY_AUTH_TIMEOUT') return { title: 'OTORISASI HABIS', pillText: 'BATAL' };
    if (activeOverlay.success) {
      if (isTeacher && isExitRecord && workDurationMinutes) {
        const hrs = Math.floor(workDurationMinutes / 60);
        const mins = workDurationMinutes % 60;
        const durText = hrs > 0 ? `${hrs} JAM ${mins} MENIT` : `${mins} MENIT`;
        return { title: 'PRESENSI PULANG', pillText: durText };
      }
      if (activeOverlay.status === 'TERLAMBAT') {
        const lateText = typeof lateMinutes === 'number' && lateMinutes > 0 ? `TERLAMBAT +${lateMinutes}M` : 'TERLAMBAT';
        return { title: 'PRESENSI MASUK', pillText: lateText };
      }
      if (isExitRecord) {
        return { title: 'PRESENSI PULANG', pillText: 'DITERIMA' };
      }
      return { title: 'PRESENSI MASUK', pillText: 'TEPAT WAKTU' };
    }
    if (activeOverlay.reason === 'BEFORE_ENTRY_OPEN') return { title: 'BELUM DIBUKA', pillText: 'PRA-MASUK' };
    if (activeOverlay.reason === 'KIOSK_CLOSED' || activeOverlay.reason === 'OUTSIDE_HOURS') {
      return { title: 'KIOSK TERKUNCI', pillText: 'TUTUP' };
    }
    if (activeOverlay.reason === 'UNREGISTERED_CARD') return { title: 'PRESENSI DITOLAK', pillText: 'BELUM TERDAFTAR' };
    if (activeOverlay.reason === 'COOLDOWN_ACTIVE') return { title: 'JEDA PEMINDAIAN', pillText: 'COOLDOWN' };
    if (activeOverlay.reason === 'ALREADY_CHECKED_IN') return { title: 'SUDAH ABSEN MASUK', pillText: 'TERCATAT' };
    if (activeOverlay.reason === 'ALREADY_CHECKED_OUT') return { title: 'SUDAH ABSEN PULANG', pillText: 'TERCATAT' };
    if (activeOverlay.reason === 'ALREADY_COMPLETED_TODAY') return { title: 'PRESENSI LENGKAP', pillText: 'SELESAI' };
    if (activeOverlay.reason === 'NO_CHECKIN_FOUND') return { title: 'BELUM ABSEN MASUK', pillText: 'DITOLAK' };
    return { title: 'PRESENSI DITOLAK', pillText: 'DITOLAK' };
  })();

  const displayName = activeOverlay.teacher
    ? activeOverlay.teacher.name
    : activeOverlay.student?.name ||
      (activeOverlay.reason === 'UNREGISTERED_CARD'
        ? 'Kartu Belum Terdaftar'
        : activeOverlay.reason === 'OUTSIDE_HOURS' || activeOverlay.reason === 'KIOSK_CLOSED'
        ? 'Kiosk Terkunci'
        : activeOverlay.reason === 'BEFORE_ENTRY_OPEN'
        ? 'Sesi Masuk Belum Dibuka'
        : activeOverlay.reason === 'ALREADY_COMPLETED_TODAY'
        ? 'Presensi Hari Ini Lengkap'
        : activeOverlay.reason === 'NO_CHECKIN_FOUND'
        ? 'Data Absen Masuk Belum Ada'
        : 'Presensi Ditolak');

  const roleBadgeLabel = isTeacher
    ? 'GURU'
    : activeOverlay.reason === 'UNREGISTERED_CARD'
    ? 'KARTU ASING'
    : activeOverlay.reason === 'OUTSIDE_HOURS' || activeOverlay.reason === 'KIOSK_CLOSED'
    ? 'KIOSK TERKUNCI'
    : 'SISWA';

  const classPrefixLabel = isTeacher
    ? 'JABATAN'
    : activeOverlay.student?.class
    ? 'KELAS'
    : 'STATUS';

  const subtitleLabel = isTeacher
    ? (activeOverlay.teacher?.position || 'Tenaga Pendidik')
    : activeOverlay.student?.class ||
      (activeOverlay.reason === 'UNREGISTERED_CARD' ? 'BELUM TERDAFTAR' : '');

  const timeLabel = isPendingAuth
    ? 'WAKTU TAP'
    : !activeOverlay.success
    ? 'WAKTU PINDAI'
    : isExitRecord
    ? 'WAKTU PULANG'
    : 'WAKTU MASUK';

  const formattedTime = activeOverlay.record?.timeFormatted
    ? `${activeOverlay.record.timeFormatted} WIB`
    : activeOverlay.scanTime || `${new Date().toLocaleTimeString('id-ID')} WIB`;

  const avatarUrl = activeOverlay.teacher?.avatarUrl || activeOverlay.student?.avatarUrl;

  const primaryIdLabel = activeOverlay.student?.nisn
    ? 'NISN'
    : activeOverlay.teacher?.nip
    ? 'NIP'
    : 'STATUS';

  const primaryIdValue = activeOverlay.student?.nisn
    ? maskSensitiveId(activeOverlay.student.nisn)
    : activeOverlay.teacher?.nip
    ? maskSensitiveId(activeOverlay.teacher.nip)
    : activeOverlay.reason === 'UNREGISTERED_CARD'
    ? 'UNREGISTERED'
    : '-';

  const maskedRfidValue = maskSensitiveId(
    activeOverlay.student?.rfidUid || activeOverlay.teacher?.rfidUid || activeOverlay.rfidUid
  );

  const headerIcon = (() => {
    if (isPendingAuth) return <UserCheck className="w-5 h-5" />;
    if (!activeOverlay.success) return <AlertTriangle className="w-5 h-5" />;
    if (activeOverlay.status === 'TERLAMBAT') return <Clock className="w-5 h-5" />;
    if (isExitRecord) return <LogOut className="w-5 h-5" />;
    return <ShieldCheck className="w-5 h-5" />;
  })();

  const handleClose = (e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    if (isPendingAuth && onCancelPendingEarlyAuth) {
      onCancelPendingEarlyAuth();
      return;
    }
    onClose();
  };

  // Pending 30s radial ring offset calculation
  const pendingRingOffset = RADIAL_CIRCUMFERENCE * (1 - Math.max(0, Math.min(1, remainingSeconds / 30)));

  return (
    <motion.div
      key="kiosk-fullstage-popup-shell"
      initial={
        prefersReducedMotion
          ? { opacity: 0 }
          : { opacity: 0.38, scaleX: 0.26, scaleY: 0.3, borderRadius: 44 }
      }
      animate={{
        opacity: 1,
        scaleX: 1,
        scaleY: 1,
        borderRadius: 16,
        transition: {
          opacity: { duration: 0.32, ease: OPACITY_EASE },
          scaleX: { duration: 0.48, ease: EXPAND_EASE },
          scaleY: { duration: 0.48, ease: EXPAND_EASE },
          borderRadius: { duration: 0.48, ease: EXPAND_EASE }
        }
      }}
      exit={
        prefersReducedMotion
          ? { opacity: 0, transition: { duration: 0.16 } }
          : {
              opacity: 0,
              scaleX: 0.28,
              scaleY: 0.32,
              borderRadius: 42,
              transition: {
                opacity: { duration: 0.33, ease: 'easeOut' },
                scaleX: { duration: 0.38, ease: SHRINK_EASE },
                scaleY: { duration: 0.38, ease: SHRINK_EASE },
                borderRadius: { duration: 0.38, ease: SHRINK_EASE }
              }
            }
      }
      style={{
        transformOrigin: 'center center',
        contain: 'layout paint',
        willChange: 'transform, opacity'
      }}
      className={`relative w-full h-full max-h-full overflow-hidden flex flex-col justify-between bg-[#f8fafc] text-slate-900 select-none ${popupTheme.cardBorderClass}`}
    >
      {/* GHOST SILHOUETTE VEIL (V3 Animation Untouched) */}
      {!prefersReducedMotion && (
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 0.85 }}
          animate={{ opacity: 0, transition: { duration: 0.48, ease: EXPAND_EASE } }}
          exit={{ opacity: 0.65, transition: { duration: 0.22, ease: 'easeIn' } }}
          className={`absolute inset-0 z-20 pointer-events-none ${popupTheme.ghostVeilClass}`}
        />
      )}

      {/* 1. TOP 6px SEMANTIC CROWN */}
      <div className={`relative z-10 h-1.5 w-full shrink-0 ${popupTheme.topBarClass}`} />

      {/* DELAYED INNER CONTENT MATERIALIZATION (V3 Animation Untouched) */}
      <motion.div
        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 10 }}
        animate={{
          opacity: 1,
          scale: 1,
          y: 0,
          transition: prefersReducedMotion
            ? { duration: 0.16 }
            : {
                opacity: { duration: 0.3, delay: 0.135, ease: OPACITY_EASE },
                scale: { duration: 0.3, delay: 0.135, ease: EXPAND_EASE },
                y: { duration: 0.3, delay: 0.135, ease: EXPAND_EASE }
              }
        }}
        exit={
          prefersReducedMotion
            ? { opacity: 0, transition: { duration: 0.12 } }
            : {
                opacity: 0,
                scale: 0.96,
                transition: { duration: 0.145, ease: 'easeOut' }
              }
        }
        style={{ willChange: 'transform, opacity' }}
        className="relative z-10 flex-1 min-h-0 flex flex-col justify-between"
      >
        {/* 2. PROPORTIONAL TINTED HEADER BAR + MODEL 3 UNIFIED RADIAL CLOSE RING */}
        <div className={`w-full px-6 sm:px-8 lg:px-10 py-3.5 sm:py-4 border-b flex items-center justify-between gap-4 shrink-0 ${popupTheme.headerBgClass}`}>
          <div className="flex items-center gap-3.5 min-w-0">
            <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shadow-xs shrink-0 ${popupTheme.iconBoxClass}`}>
              {headerIcon}
            </div>
            <span className={`text-lg sm:text-xl lg:text-2xl font-black uppercase tracking-wide truncate ${popupTheme.headerTitleClass}`}>
              {title}
            </span>
            <span className={`inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-1 sm:py-1.5 rounded-full text-xs sm:text-sm font-black uppercase tracking-wider shadow-2xs shrink-0 ${popupTheme.statusBadgeClass}`}>
              <span className="w-2 h-2 rounded-full bg-current opacity-90 shrink-0" />
              <span>{pillText}</span>
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {activeOverlay.isOfflineSaved && (
              <span className="hidden sm:inline-flex items-center gap-1.5 h-9 sm:h-10 px-3.5 rounded-xl bg-amber-100 border border-amber-400 text-xs font-extrabold text-amber-950">
                <WifiOff className="w-4 h-4 text-amber-800 shrink-0" />
                <span>OFFLINE</span>
              </span>
            )}

            {/* MODEL 3: UNIFIED COLORED RADIAL CIRCLE WRAPPING CLOSE (✕) BUTTON (ZERO '3s' TEXT) */}
            <button
              type="button"
              tabIndex={-1}
              onClick={handleClose}
              className="relative w-11 h-11 rounded-full bg-white hover:bg-slate-50 shadow-2xs flex items-center justify-center transition-colors cursor-pointer group shrink-0"
              title="Tutup"
              aria-label="Tutup"
            >
              <svg viewBox="0 0 40 40" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
                <circle
                  cx="20"
                  cy="20"
                  r="17"
                  fill="none"
                  stroke={popupTheme.ringTrackHex}
                  strokeWidth="3.2"
                />
                {isPendingAuth ? (
                  <circle
                    cx="20"
                    cy="20"
                    r="17"
                    fill="none"
                    stroke={popupTheme.ringStrokeHex}
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeDasharray={RADIAL_CIRCUMFERENCE}
                    strokeDashoffset={pendingRingOffset}
                    transform="rotate(-90 20 20)"
                    style={{ transition: 'stroke-dashoffset 1s linear' }}
                  />
                ) : (
                  <circle
                    key={`radial-close-${tapContentKey}`}
                    cx="20"
                    cy="20"
                    r="17"
                    fill="none"
                    stroke={popupTheme.ringStrokeHex}
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeDasharray={RADIAL_CIRCUMFERENCE}
                    strokeDashoffset={0}
                    transform="rotate(-90 20 20)"
                    style={{
                      animation: `kioskRadialDeplete ${autoCloseDurationSec}s linear forwards`
                    }}
                  />
                )}
              </svg>
              <X className="relative z-10 w-4 h-4 sm:w-5 sm:h-5 text-slate-700 group-hover:text-slate-950 transition-colors" />
            </button>
          </div>
        </div>

        {/* 3. SPLIT-STAGE ARCHITECTURAL BODY (35% Portrait Bay : 65% Balanced Dense Data Zone) */}
        <div className="flex-1 min-h-0 w-full flex overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={tapContentKey}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -14 }}
              transition={{ duration: 0.18, ease: EXPAND_EASE }}
              className="flex-1 min-h-0 w-full grid grid-cols-1 md:grid-cols-[35%_65%] overflow-y-auto md:overflow-hidden"
            >
              {/* LEFT ZONE (35%): TINTED ARCHITECTURAL PORTRAIT SHOWCASE BAY */}
              <div className={`relative border-b md:border-b-0 md:border-r border-slate-200/90 bg-gradient-to-b ${popupTheme.leftBayClass} flex items-center justify-center p-5 sm:p-7 lg:p-9 overflow-hidden`}>
                <div className="absolute inset-0 pointer-events-none kiosk-luxury-dots opacity-85" />

                <div className={`relative z-10 bg-white p-3 sm:p-3.5 lg:p-4 rounded-2xl border border-slate-200/95 shadow-[0_20px_44px_-12px_rgba(15,23,42,0.20)] ring-4 ${popupTheme.pedestalRingClass} w-48 sm:w-56 lg:w-64 xl:w-[296px] 2xl:w-[330px]`}>
                  {activeOverlay.reason === 'UNREGISTERED_CARD' ? (
                    <div className="w-full aspect-[3/4] rounded-xl bg-rose-50 border border-rose-300/80 flex flex-col items-center justify-center p-5 text-center gap-3">
                      <div className="w-16 h-16 rounded-2xl bg-white border border-rose-300 shadow-xs flex items-center justify-center">
                        <AlertTriangle className="w-8 h-8 text-rose-700" />
                      </div>
                      <span className="text-xs font-extrabold uppercase tracking-wider text-rose-900">
                        KARTU TIDAK DIKENAL
                      </span>
                      <span className="text-sm font-mono font-black text-rose-800 tabular-nums">
                        {maskedRfidValue}
                      </span>
                    </div>
                  ) : activeOverlay.reason === 'OUTSIDE_HOURS' || activeOverlay.reason === 'KIOSK_CLOSED' ? (
                    <div className="w-full aspect-[3/4] rounded-xl bg-rose-50 border border-rose-300/80 flex flex-col items-center justify-center p-5 text-center gap-3">
                      <div className="w-16 h-16 rounded-2xl bg-white border border-rose-300 shadow-xs flex items-center justify-center">
                        <Lock className="w-8 h-8 text-rose-700" />
                      </div>
                      <span className="text-xs font-extrabold uppercase tracking-wider text-rose-900">
                        KIOSK TERKUNCI
                      </span>
                    </div>
                  ) : activeOverlay.reason === 'BEFORE_ENTRY_OPEN' || activeOverlay.reason === 'EARLY_AUTH_TIMEOUT' ? (
                    <div className="w-full aspect-[3/4] rounded-xl bg-slate-100 border border-slate-300 flex flex-col items-center justify-center p-5 text-center gap-3">
                      <div className="w-16 h-16 rounded-2xl bg-white border border-slate-300 shadow-xs flex items-center justify-center">
                        <Clock className="w-8 h-8 text-slate-700" />
                      </div>
                      <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                        {activeOverlay.reason === 'BEFORE_ENTRY_OPEN' ? 'BELUM DIBUKA' : 'WAKTU HABIS'}
                      </span>
                    </div>
                  ) : (
                    <div className={`w-full aspect-[3/4] rounded-xl overflow-hidden bg-slate-100 flex items-center justify-center ${popupTheme.photoFrameClass}`}>
                      {avatarUrl ? (
                        <img
                          src={avatarUrl}
                          alt={displayName}
                          loading="eager"
                          decoding="sync"
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <div className={`w-full h-full flex items-center justify-center ${popupTheme.avatarPlaceholderBgClass}`}>
                          <span className={`text-5xl sm:text-6xl font-black font-mono tracking-wider ${popupTheme.avatarInitialsClass}`}>
                            {(activeOverlay.teacher?.name || activeOverlay.student?.name || 'ID').slice(0, 2).toUpperCase()}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* RIGHT ZONE (65%): PROPORTIONAL BADGES + MONUMENTAL NAME + 2 BENTO + LAYOUT B COMPACT CAPSULE */}
              <div className="bg-[#f8fafc] px-6 sm:px-10 lg:px-14 xl:px-16 py-6 sm:py-8 flex flex-col justify-center overflow-y-auto">
                <div className="w-full max-w-4xl flex flex-col justify-center gap-5 lg:gap-6 my-auto">

                  {/* Concise Dual-Tap Notice */}
                  {isPendingAuth && (
                    <div className="w-full px-4 py-3.5 rounded-2xl bg-orange-50 border-2 border-orange-400 flex items-center justify-between gap-3">
                      <span className="text-sm sm:text-base font-bold text-orange-950">
                        Tempelkan <strong>Kartu RFID Guru Piket</strong> pada pemindai yang sama untuk menyetujui izin pulang cepat.
                      </span>
                      <span className="px-3.5 py-1.5 rounded-xl bg-orange-800 text-white font-mono font-black text-sm sm:text-base tabular-nums shrink-0">
                        {remainingSeconds}s
                      </span>
                    </div>
                  )}

                  {/* Concise Early Checkout Approved Notice */}
                  {isEarlyApproved && (
                    <div className="w-full px-4 py-3.5 rounded-2xl bg-emerald-50 border-2 border-emerald-300 flex items-center gap-2.5 text-left">
                      {activeOverlay.earlyCheckoutMethod === 'pre_approval_ticket' ? (
                        <Ticket className="w-5 h-5 text-emerald-700 shrink-0" />
                      ) : (
                        <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
                      )}
                      <span className="text-sm sm:text-base text-emerald-950 font-bold truncate">
                        Disetujui oleh {activeOverlay.approvedBy || activeOverlay.teacher?.name || 'Guru Piket'}
                      </span>
                    </div>
                  )}

                  {/* 1. SYMMETRIC 50% / 50% ROLE & CLASS BARS + MONUMENTAL NAME */}
                  <div className="space-y-4 text-center md:text-left">
                    <div className={`grid grid-cols-1 ${subtitleLabel ? 'sm:grid-cols-2' : ''} gap-4 lg:gap-5`}>
                      {/* Left 50%: Role Bar */}
                      <div className={`h-12 sm:h-13 px-5 rounded-2xl flex items-center justify-between gap-2 shadow-xs ${
                        isTeacher
                          ? 'bg-indigo-700 text-white'
                          : !activeOverlay.success && !activeOverlay.student
                          ? 'bg-rose-700 text-white'
                          : 'bg-slate-900 text-white'
                      }`}>
                        <div className="flex items-center gap-2.5 min-w-0">
                          {isTeacher ? (
                            <Briefcase className="w-5 h-5 opacity-95 shrink-0" />
                          ) : (
                            <GraduationCap className="w-5 h-5 opacity-95 shrink-0" />
                          )}
                          <span className="text-sm sm:text-base font-black uppercase tracking-wider truncate">
                            {roleBadgeLabel}
                          </span>
                        </div>
                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                            !activeOverlay.success && !activeOverlay.student
                              ? 'bg-rose-200'
                              : popupTheme.classDotClass
                          }`}
                        />
                      </div>

                      {/* Right 50%: Class / Position Bar */}
                      {subtitleLabel && (
                        <div className="h-12 sm:h-13 px-5 rounded-2xl bg-white border-2 border-slate-300/90 text-slate-900 flex items-center justify-between gap-2 shadow-2xs">
                          <div className="flex items-center gap-2 min-w-0 shrink-0">
                            <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-600">
                              {classPrefixLabel}
                            </span>
                            <span className={`w-2 h-2 rounded-full shrink-0 ${popupTheme.classDotClass}`} />
                          </div>
                          <strong className="text-sm sm:text-base lg:text-lg font-black uppercase tracking-wide text-slate-950 truncate">
                            {subtitleLabel}
                          </strong>
                        </div>
                      )}
                    </div>

                    <h2 className="text-3xl sm:text-5xl lg:text-[3.35rem] xl:text-[3.75rem] font-black text-slate-950 tracking-tight leading-[1.06] break-words">
                      {displayName}
                    </h2>

                    {!activeOverlay.success && !isPendingAuth && (
                      <div className={`w-full px-4 py-3 rounded-2xl border-2 flex items-start gap-3 text-left ${popupTheme.noticeBoxClass}`}>
                        <AlertTriangle className={`w-5 h-5 mt-0.5 shrink-0 ${popupTheme.noticeIconClass}`} />
                        <p className="text-sm sm:text-base font-bold leading-snug">
                          {activeOverlay.reason === 'UNREGISTERED_CARD'
                            ? 'Daftarkan kartu ini melalui menu Data Siswa atau Data Guru di Dashboard.'
                            : activeOverlay.reason === 'COOLDOWN_ACTIVE'
                            ? 'Kartu baru saja dipindai. Mohon tunggu beberapa detik.'
                            : activeOverlay.reason === 'EARLY_AUTH_TIMEOUT'
                            ? 'Waktu tunggu kartu Guru Piket (30 detik) telah habis.'
                            : activeOverlay.message}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* 2. TWO HIGH-PRESENCE PRIMARY BENTO CARDS (50% / 50%) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:gap-5 text-left">
                    {/* Primary Bento 1: Time */}
                    <div className="relative overflow-hidden bg-white border border-slate-300/85 rounded-2xl p-5 sm:p-6 shadow-xs flex items-center justify-between gap-3">
                      <div className={`absolute left-0 inset-y-3.5 w-1.5 rounded-r-full ${popupTheme.tileAccentBarClass}`} />
                      <div className="pl-2.5 min-w-0">
                        <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-600 block">
                          {timeLabel}
                        </span>
                        <strong className="text-2xl sm:text-3xl xl:text-[2.1rem] font-black font-mono text-slate-950 tabular-nums block mt-1.5 leading-none">
                          {formattedTime}
                        </strong>
                      </div>
                      <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${popupTheme.tileIconBoxClass}`}>
                        <Clock className="w-6 h-6" />
                      </div>
                    </div>

                    {/* Primary Bento 2: Gate */}
                    <div className="relative overflow-hidden bg-white border border-slate-300/85 rounded-2xl p-5 sm:p-6 shadow-xs flex items-center justify-between gap-3">
                      <div className="absolute left-0 inset-y-3.5 w-1.5 rounded-r-full bg-slate-800" />
                      <div className="pl-2.5 min-w-0">
                        <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-600 block">
                          GERBANG
                        </span>
                        <strong className="text-2xl sm:text-3xl xl:text-[2.1rem] font-black text-slate-950 block mt-1.5 leading-none truncate">
                          {activeOverlay.record?.gateName || gateTitle}
                        </strong>
                      </div>
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 border border-slate-300 flex items-center justify-center shrink-0">
                        <MapPin className="w-6 h-6" />
                      </div>
                    </div>
                  </div>

                  {/* 3. SYMMETRIC 50% / 50% ENLARGED NISN & RFID BENTO CARDS */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:gap-5 text-left">
                    {/* Col 1: NISN / NIP */}
                    <div className="relative overflow-hidden bg-white border border-slate-300/85 rounded-2xl p-5 sm:p-6 shadow-2xs flex items-center justify-between gap-3">
                      <div className="absolute left-0 inset-y-3.5 w-1.5 rounded-r-full bg-slate-400" />
                      <div className="pl-2.5 min-w-0">
                        <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-600 block">
                          {primaryIdLabel}
                        </span>
                        <strong className={`text-2xl sm:text-3xl xl:text-[2.1rem] font-black font-mono tabular-nums block mt-1.5 leading-none truncate ${
                          activeOverlay.reason === 'UNREGISTERED_CARD' ? 'text-rose-700' : 'text-slate-950'
                        }`}>
                          {primaryIdValue}
                        </strong>
                      </div>
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 border border-slate-300 flex items-center justify-center shrink-0">
                        <IdCard className="w-6 h-6" />
                      </div>
                    </div>

                    {/* Col 2: RFID */}
                    <div className="relative overflow-hidden bg-white border border-slate-300/85 rounded-2xl p-5 sm:p-6 shadow-2xs flex items-center justify-between gap-3">
                      <div className="absolute left-0 inset-y-3.5 w-1.5 rounded-r-full bg-slate-400" />
                      <div className="pl-2.5 min-w-0">
                        <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-600 block">
                          RFID
                        </span>
                        <strong className="text-2xl sm:text-3xl xl:text-[2.1rem] font-black font-mono text-slate-950 tabular-nums block mt-1.5 leading-none truncate">
                          {maskedRfidValue}
                        </strong>
                      </div>
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 border border-slate-300 flex items-center justify-center shrink-0">
                        <CreditCard className="w-6 h-6" />
                      </div>
                    </div>
                  </div>

                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.div>

      {/* 4. BOTTOM 8px FULL-WIDTH GPU PROGRESS RIBBON (scaleX — Untouched) */}
      <div className={`relative z-10 w-full h-2 overflow-hidden shrink-0 ${popupTheme.progressTrackClass}`}>
        {isPendingAuth ? (
          <div
            className={`h-full w-full origin-left transition-transform duration-1000 ease-linear ${popupTheme.progressFillClass}`}
            style={{
              transform: `scaleX(${Math.max(0, Math.min(1, remainingSeconds / 30))})`,
              willChange: 'transform'
            }}
          />
        ) : (
          <div
            key={`gpu-progress-${tapContentKey}`}
            className={`h-full w-full origin-left ${popupTheme.progressFillClass}`}
            style={{
              animation: `toastProgress ${autoCloseDurationSec}s linear forwards`,
              willChange: 'transform'
            }}
          />
        )}
      </div>
    </motion.div>
  );
};
