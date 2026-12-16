import React from 'react';
import { motion } from 'motion/react';
import { AttendanceAttemptResult, GateLocation } from '../../types';
import { SchoolLogo } from '../SchoolLogo';
import {
  AlertTriangle,
  Lock,
  XCircle,
  WifiOff,
  UserCheck,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Ticket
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
  photoFrameClass: string;
  avatarPlaceholderBgClass: string;
  statusBadgeClass: string;
  progressTrackClass: string;
  progressFillClass: string;
  edgeGlowClass: string;
}

export const POPUP_RESULT_THEME: Record<PopupResultType, PopupResultThemeConfig> = {
  hadir: {
    cardBorderClass: 'border-2 border-emerald-500 ring-4 ring-emerald-500/20 shadow-[0_0_55px_rgba(16,185,129,0.35)]',
    photoFrameClass: 'border-2 border-emerald-500 shadow-[0_0_24px_rgba(16,185,129,0.28)]',
    avatarPlaceholderBgClass: 'bg-emerald-50/70',
    statusBadgeClass: 'bg-emerald-600 text-white border border-emerald-700',
    progressTrackClass: 'bg-emerald-100',
    progressFillClass: 'bg-gradient-to-r from-emerald-600 to-teal-500',
    edgeGlowClass: 'border-emerald-500 shadow-[inset_0_0_80px_rgba(16,185,129,0.30)]',
  },
  pulang: {
    cardBorderClass: 'border-2 border-blue-500 ring-4 ring-blue-500/20 shadow-[0_0_55px_rgba(37,99,235,0.38)]',
    photoFrameClass: 'border-2 border-blue-500 shadow-[0_0_24px_rgba(59,130,246,0.30)]',
    avatarPlaceholderBgClass: 'bg-blue-50/70',
    statusBadgeClass: 'bg-blue-600 text-white border border-blue-700',
    progressTrackClass: 'bg-blue-100',
    progressFillClass: 'bg-gradient-to-r from-blue-600 to-sky-500',
    edgeGlowClass: 'border-blue-500 shadow-[inset_0_0_80px_rgba(37,99,235,0.30)]',
  },
  terlambat: {
    cardBorderClass: 'border-2 border-amber-500 ring-4 ring-amber-500/20 shadow-[0_0_55px_rgba(245,158,11,0.34)]',
    photoFrameClass: 'border-2 border-amber-500 shadow-[0_0_24px_rgba(245,158,11,0.28)]',
    avatarPlaceholderBgClass: 'bg-amber-50/70',
    statusBadgeClass: 'bg-amber-600 text-white border border-amber-700',
    progressTrackClass: 'bg-amber-100',
    progressFillClass: 'bg-gradient-to-r from-amber-500 to-orange-500',
    edgeGlowClass: 'border-amber-500 shadow-[inset_0_0_80px_rgba(245,158,11,0.30)]',
  },
  ditolak: {
    cardBorderClass: 'border-2 border-rose-500 ring-4 ring-rose-500/20 shadow-[0_0_55px_rgba(244,63,94,0.38)]',
    photoFrameClass: 'border-2 border-rose-500 bg-rose-50 text-rose-600 shadow-[0_0_24px_rgba(244,63,94,0.28)]',
    avatarPlaceholderBgClass: 'bg-rose-50/80',
    statusBadgeClass: 'bg-rose-600 text-white border border-rose-700',
    progressTrackClass: 'bg-rose-100',
    progressFillClass: 'bg-gradient-to-r from-rose-600 to-red-500',
    edgeGlowClass: 'border-rose-500 shadow-[inset_0_0_80px_rgba(244,63,94,0.30)]',
  },
  cooldown: {
    cardBorderClass: 'border-2 border-violet-500 ring-4 ring-violet-500/20 shadow-[0_0_55px_rgba(139,92,246,0.35)]',
    photoFrameClass: 'border-2 border-violet-500 shadow-[0_0_24px_rgba(139,92,246,0.28)]',
    avatarPlaceholderBgClass: 'bg-violet-50/70',
    statusBadgeClass: 'bg-violet-600 text-white border border-violet-700',
    progressTrackClass: 'bg-violet-100',
    progressFillClass: 'bg-gradient-to-r from-violet-600 to-purple-500',
    edgeGlowClass: 'border-violet-500 shadow-[inset_0_0_80px_rgba(139,92,246,0.30)]',
  },
  pulang_awal: {
    cardBorderClass: 'border-2 border-cyan-500 ring-4 ring-cyan-500/20 shadow-[0_0_55px_rgba(6,182,212,0.35)]',
    photoFrameClass: 'border-2 border-cyan-500 shadow-[0_0_24px_rgba(6,182,212,0.28)]',
    avatarPlaceholderBgClass: 'bg-cyan-50/70',
    statusBadgeClass: 'bg-cyan-600 text-white border border-cyan-700',
    progressTrackClass: 'bg-cyan-100',
    progressFillClass: 'bg-gradient-to-r from-cyan-600 to-sky-500',
    edgeGlowClass: 'border-cyan-500 shadow-[inset_0_0_80px_rgba(6,182,212,0.30)]',
  },
  pending_early_auth: {
    cardBorderClass: 'border-2 border-amber-500 ring-4 ring-amber-500/30 shadow-[0_0_65px_rgba(245,158,11,0.45)]',
    photoFrameClass: 'border-2 border-amber-500 shadow-[0_0_28px_rgba(245,158,11,0.35)] ring-2 ring-amber-400/40',
    avatarPlaceholderBgClass: 'bg-amber-50/90',
    statusBadgeClass: 'bg-amber-600 text-white border border-amber-700 shadow-sm',
    progressTrackClass: 'bg-amber-100 border border-amber-300',
    progressFillClass: 'bg-gradient-to-r from-amber-500 to-amber-600',
    edgeGlowClass: 'border-amber-500 shadow-[inset_0_0_90px_rgba(245,158,11,0.35)]',
  },
  early_approved: {
    cardBorderClass: 'border-2 border-emerald-500 ring-4 ring-emerald-500/25 shadow-[0_0_60px_rgba(16,185,129,0.40)]',
    photoFrameClass: 'border-2 border-emerald-500 shadow-[0_0_25px_rgba(16,185,129,0.30)]',
    avatarPlaceholderBgClass: 'bg-emerald-50/70',
    statusBadgeClass: 'bg-emerald-600 text-white border border-emerald-700 shadow-sm',
    progressTrackClass: 'bg-emerald-100',
    progressFillClass: 'bg-gradient-to-r from-emerald-600 to-teal-500',
    edgeGlowClass: 'border-emerald-500 shadow-[inset_0_0_80px_rgba(16,185,129,0.30)]',
  },
  early_auth_timeout: {
    cardBorderClass: 'border-2 border-slate-400 ring-4 ring-slate-400/20 shadow-[0_0_55px_rgba(100,116,139,0.30)]',
    photoFrameClass: 'border-2 border-slate-400 bg-slate-50 text-slate-700 shadow-[0_0_20px_rgba(100,116,139,0.25)]',
    avatarPlaceholderBgClass: 'bg-slate-100',
    statusBadgeClass: 'bg-slate-700 text-white border border-slate-800 shadow-sm',
    progressTrackClass: 'bg-slate-200',
    progressFillClass: 'bg-gradient-to-r from-slate-600 to-slate-500',
    edgeGlowClass: 'border-slate-400 shadow-[inset_0_0_80px_rgba(100,116,139,0.25)]',
  }
};

export const getPopupResultType = (overlay: any): PopupResultType => {
  if (!overlay) return 'ditolak';

  // 1. Pending Early Auth Dual-Tap (30s Countdown)
  if (overlay.reason === 'PENDING_EARLY_AUTH') {
    return 'pending_early_auth';
  }

  // 2. Early Checkout Approved (Pre-Approval or Dual-Tap)
  if (overlay.reason === 'EARLY_APPROVED' || (overlay.isEarlyCheckout && overlay.success)) {
    return 'early_approved';
  }

  // 3. Early Auth Timeout
  if (overlay.reason === 'EARLY_AUTH_TIMEOUT') {
    return 'early_auth_timeout';
  }

  // 4. Pulang Awal / Early Checkout Legacy
  if (
    overlay.status === 'PULANG_AWAL' ||
    overlay.type === 'PULANG_AWAL' ||
    overlay.reason === 'EARLY_CHECKOUT' ||
    overlay.record?.note?.toLowerCase().includes('pulang awal')
  ) {
    return 'pulang_awal';
  }

  // 5. Cooldown / Already Checked / Warning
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

  // 6. Rejection / Unregistered / Outside hours / Errors
  if (!overlay.success) {
    return 'ditolak';
  }

  // 7. Pulang (Student & Teacher)
  if (overlay.record?.type === 'PULANG' || overlay.type === 'PULANG') {
    return 'pulang';
  }

  // 8. Terlambat
  if (overlay.status === 'TERLAMBAT') {
    return 'terlambat';
  }

  // 9. Hadir Tepat Waktu (Default Success)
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
}

/**
 * Kiosk Tap Popup Component
 * Presents enlarged result card with photo 3:4, masked IDs, status badge,
 * and 100% keyboardless Dual-Tap / Ticket Early Checkout presentation.
 */
export const KioskTapPopup: React.FC<KioskTapPopupProps> = ({
  activeOverlay,
  gateLocation = 'pintu_depan',
  pendingEarlyAuth,
  onCancelPendingEarlyAuth,
  onClose,
  customLogoUrl
}) => {
  const resultType = getPopupResultType(activeOverlay);
  const popupTheme = POPUP_RESULT_THEME[resultType];
  const gateTitle = gateLocation === 'pintu_depan' ? 'PINTU DEPAN' : 'PINTU BELAKANG';
  const infoBoxClass = "bg-slate-50 border border-slate-300 p-3.5 sm:p-4 rounded-xl transition-all cursor-default shadow-xs";

  const isPendingAuth = resultType === 'pending_early_auth';
  const isEarlyApproved = resultType === 'early_approved';
  const remainingSeconds = pendingEarlyAuth?.remainingSeconds ?? 30;

  const handleClose = () => {
    if (isPendingAuth && onCancelPendingEarlyAuth) {
      onCancelPendingEarlyAuth();
    }
    onClose();
  };

  return (
    <motion.div
      key={`inline-result-${activeOverlay.teacher?.id || activeOverlay.student?.id || activeOverlay.rfidUid}-${activeOverlay.scanTime}-${resultType}`}
      initial={{ opacity: 0, scale: 0.95, y: 14 }}
      animate={{
        opacity: 1,
        scale: 1,
        y: 0
      }}
      exit={{ opacity: 0, scale: 0.96, y: -10 }}
      transition={{
        opacity: { duration: 0.2 },
        scale: { type: "spring", stiffness: 300, damping: 30 },
        y: { type: "spring", stiffness: 300, damping: 30 }
      }}
      className={`w-full h-full p-4 sm:p-5 lg:p-6 rounded-2xl text-center flex flex-col items-center justify-between relative overflow-y-auto transition-all bg-white text-slate-900 ${popupTheme.cardBorderClass}`}
    >
      {/* Official School Header - Centered with Logo */}
      <div className="w-full relative flex flex-col items-center justify-center pb-3 border-b border-slate-200/80 mb-2">
        {/* Manual Close Button */}
        <button
          type="button"
          onClick={handleClose}
          className="absolute right-0 top-0 p-2 text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-all border border-slate-300 cursor-pointer z-10 shadow-xs"
          title="Tutup Hasil Tap"
        >
          <XCircle className="w-5 h-5" />
        </button>

        <div className="flex items-center justify-center py-1">
          <SchoolLogo size="lg" variant="full" customUrl={customLogoUrl} />
        </div>
      </div>

      {/* SPECIAL PROMINENT CALLOUT BANNER FOR DUAL-TAP AUTHORIZATION */}
      {isPendingAuth && (
        <div className="w-full max-w-4xl mx-auto mb-3 px-4 py-3 bg-amber-50 border-2 border-amber-500 rounded-xl text-center shadow-sm flex items-center justify-center gap-3">
          <UserCheck className="w-6 h-6 text-amber-600 shrink-0 animate-bounce" />
          <div className="text-left">
            <span className="text-sm sm:text-base font-extrabold text-amber-900 block uppercase tracking-tight">
              TEMPELKAN KARTU RFID GURU PIKET UNTUK MENGIZINKAN
            </span>
            <span className="text-xs text-amber-800/90 font-medium block">
              Siswa tap sebelum jam pulang normal. Dekatkan kartu RFID Guru Piket di pemindai yang sama.
            </span>
          </div>
          <div className="ml-auto px-3 py-1.5 bg-amber-600 text-white font-mono font-bold text-sm rounded-lg shrink-0 shadow-xs">
            {remainingSeconds}s
          </div>
        </div>
      )}

      {/* SPECIAL CALLOUT BANNER FOR APPROVED EARLY CHECKOUT */}
      {isEarlyApproved && (
        <div className="w-full max-w-4xl mx-auto mb-3 px-4 py-2.5 bg-emerald-50 border-2 border-emerald-500 rounded-xl text-center shadow-sm flex items-center justify-center gap-3">
          <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
          <div className="text-left flex-1 min-w-0">
            <span className="text-sm sm:text-base font-extrabold text-emerald-900 block uppercase tracking-tight">
              IZIN PULANG CEPAT TELAH DISETUJUI
            </span>
            <span className="text-xs text-emerald-800 font-medium truncate block">
              {activeOverlay.earlyCheckoutMethod === 'pre_approval_ticket' ? (
                <>
                  <Ticket className="w-3.5 h-3.5 inline mr-1 text-emerald-600" />
                  Disetujui via Tiket Pre-Approval oleh <strong>{activeOverlay.approvedBy || 'Guru Piket'}</strong>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 inline mr-1 text-emerald-600" />
                  Disetujui Langsung via Dual-Tap Kartu Guru: <strong>{activeOverlay.approvedBy || activeOverlay.teacher?.name || 'Guru Piket'}</strong>
                </>
              )}
            </span>
          </div>
        </div>
      )}

      <div className="flex flex-col lg:flex-row items-center justify-center gap-6 sm:gap-8 lg:gap-10 w-full max-w-5xl mx-auto my-auto py-2">
        {/* Avatar / Photo 3:4 */}
        <motion.div
          whileHover={{ scale: 1.03 }}
          transition={{ type: "spring", stiffness: 300, damping: 25 }}
          className="relative shrink-0 cursor-default"
        >
          {activeOverlay.reason === 'UNREGISTERED_CARD' ? (
            <div className={`w-52 sm:w-60 md:w-64 lg:w-72 aspect-[3/4] shrink-0 rounded-xl flex flex-col items-center justify-center p-4 text-center ${popupTheme.photoFrameClass}`}>
              <AlertTriangle className="w-14 h-14 text-rose-700 mb-3 drop-shadow-sm" />
              <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-rose-900">KARTU BELUM TERDAFTAR</span>
              <span className="text-xs sm:text-sm font-mono text-rose-800 mt-1 font-bold">UID: {maskSensitiveId(activeOverlay.rfidUid)}</span>
            </div>
          ) : activeOverlay.reason === 'OUTSIDE_HOURS' || activeOverlay.reason === 'KIOSK_CLOSED' ? (
            <div className={`w-52 sm:w-60 md:w-64 lg:w-72 aspect-[3/4] shrink-0 rounded-xl flex flex-col items-center justify-center p-4 text-center ${popupTheme.photoFrameClass}`}>
              <Lock className="w-14 h-14 text-amber-700 mb-3 drop-shadow-sm" />
              <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-amber-900">MESIN TERKUNCI</span>
              <span className="text-xs sm:text-sm font-mono text-amber-800 mt-1 font-bold">Kiosk Ditutup</span>
            </div>
          ) : activeOverlay.reason === 'BEFORE_ENTRY_OPEN' ? (
            <div className={`w-52 sm:w-60 md:w-64 lg:w-72 aspect-[3/4] shrink-0 rounded-xl flex flex-col items-center justify-center p-4 text-center ${popupTheme.photoFrameClass}`}>
              <Clock className="w-14 h-14 text-amber-700 mb-3 drop-shadow-sm" />
              <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-amber-900">BELUM DIBUKA</span>
              <span className="text-xs sm:text-sm font-mono text-amber-800 mt-1 font-bold">Pra-Masuk Siswa</span>
            </div>
          ) : activeOverlay.reason === 'EARLY_AUTH_TIMEOUT' ? (
            <div className={`w-52 sm:w-60 md:w-64 lg:w-72 aspect-[3/4] shrink-0 rounded-xl flex flex-col items-center justify-center p-4 text-center ${popupTheme.photoFrameClass}`}>
              <Clock className="w-14 h-14 text-slate-600 mb-3 drop-shadow-sm" />
              <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-800">WAKTU HABIS</span>
              <span className="text-xs sm:text-sm text-slate-600 mt-1 font-medium">Otorisasi Guru Batal</span>
            </div>
          ) : (
            <div className={`relative w-52 sm:w-60 md:w-64 lg:w-72 aspect-[3/4] shrink-0 rounded-xl overflow-hidden bg-slate-50 transition-all flex items-center justify-center ${popupTheme.photoFrameClass}`}>
              {activeOverlay.teacher?.avatarUrl || activeOverlay.student?.avatarUrl ? (
                <img
                  src={activeOverlay.teacher?.avatarUrl || activeOverlay.student?.avatarUrl}
                  alt={activeOverlay.teacher?.name || activeOverlay.student?.name || "Kartu RFID"}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <div className={`w-full h-full flex flex-col items-center justify-center text-slate-900 ${popupTheme.avatarPlaceholderBgClass}`}>
                  <span className="text-3xl sm:text-4xl font-black text-slate-900 font-mono tracking-wider">
                    {(activeOverlay.teacher?.name || activeOverlay.student?.name || 'ID').slice(0, 2).toUpperCase()}
                  </span>
                  <span className="text-xs text-slate-600 mt-2 uppercase tracking-widest font-mono font-bold">
                    {activeOverlay.teacher ? 'GURU / TENAGA PENDIDIK' : 'SISWA'}
                  </span>
                </div>
              )}
            </div>
          )}
        </motion.div>

        {/* Details Info */}
        <div className="text-left space-y-3 sm:space-y-4 flex-1 min-w-0 w-full">
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {/* Role Badge */}
            <span className={`inline-block px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider shadow-xs ${
              activeOverlay.teacher || activeOverlay.userType === 'TEACHER'
                ? 'bg-slate-900 text-white'
                : activeOverlay.reason === 'UNREGISTERED_CARD'
                ? 'bg-rose-900 text-white'
                : activeOverlay.reason === 'OUTSIDE_HOURS'
                ? 'bg-amber-900 text-white'
                : 'bg-slate-900 text-white'
            }`}>
              {activeOverlay.teacher || activeOverlay.userType === 'TEACHER' 
                ? 'GURU / TENAGA PENDIDIK' 
                : activeOverlay.reason === 'UNREGISTERED_CARD'
                ? 'KARTU TIDAK DIKENALI'
                : activeOverlay.reason === 'OUTSIDE_HOURS'
                ? 'SISTEM TERKUNCI'
                : 'SISWA'}
            </span>

            {/* Status Badge */}
            <span className={`inline-block px-3.5 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider shadow-xs ${popupTheme.statusBadgeClass}`}>
              {isPendingAuth
                ? 'IZIN PULANG CEPAT - MENUNGGU GURU'
                : isEarlyApproved
                ? 'IZIN PULANG CEPAT DISETUJUI'
                : activeOverlay.reason === 'EARLY_AUTH_TIMEOUT'
                ? 'WAKTU OTORISASI HABIS'
                : activeOverlay.success
                ? activeOverlay.userType === 'TEACHER' || activeOverlay.teacher
                  ? activeOverlay.record?.type === 'PULANG' || activeOverlay.type === 'PULANG'
                    ? 'ABSENSI PULANG DITERIMA'
                    : 'HADIR MASUK (PRESENSI DITERIMA)'
                  : activeOverlay.status === 'TERLAMBAT'
                  ? 'PRESENSI DITERIMA (TERLAMBAT)'
                  : activeOverlay.record?.type === 'PULANG'
                  ? 'ABSENSI PULANG DITERIMA'
                  : 'PRESENSI DITERIMA (TEPAT WAKTU)'
                : activeOverlay.reason === 'BEFORE_ENTRY_OPEN'
                ? 'SESI MASUK BELUM DIBUKA'
                : activeOverlay.reason === 'KIOSK_CLOSED' || activeOverlay.reason === 'OUTSIDE_HOURS'
                ? 'MESIN KIOSK TERKUNCI'
                : activeOverlay.reason === 'UNREGISTERED_CARD'
                ? 'PRESENSI DITOLAK: KARTU BELUM TERDAFTAR'
                : activeOverlay.reason === 'COOLDOWN_ACTIVE'
                ? 'PRESENSI DITOLAK: JEDA COOLDOWN AKTIF'
                : activeOverlay.reason === 'ALREADY_CHECKED_IN'
                ? 'PRESENSI DITOLAK: SUDAH ABSEN MASUK'
                : activeOverlay.reason === 'ALREADY_CHECKED_OUT'
                ? 'PRESENSI DITOLAK: SUDAH ABSEN PULANG'
                : activeOverlay.reason === 'ALREADY_COMPLETED_TODAY'
                ? 'PRESENSI HARI INI SUDAH LENGKAP'
                : activeOverlay.reason === 'NO_CHECKIN_FOUND'
                ? 'BELUM ABSEN MASUK PAGI'
                : 'PRESENSI DITOLAK'}
            </span>

            {/* Gate Badge */}
            <span className="px-3 py-1.5 bg-slate-100 text-slate-800 rounded-lg text-xs font-bold border border-slate-300 shadow-2xs">
              {gateTitle}
            </span>
          </div>

          {/* Full Name */}
          <div className="space-y-1.5">
            <h3 className="text-[1.25rem] sm:text-[1.375rem] font-semibold text-slate-950 leading-snug tracking-tight break-words whitespace-normal">
              {activeOverlay.teacher 
                ? activeOverlay.teacher.name
                : activeOverlay.student?.name || 
                (activeOverlay.reason === 'UNREGISTERED_CARD' 
                  ? 'Kartu RFID Belum Terdaftar' 
                  : activeOverlay.reason === 'OUTSIDE_HOURS' || activeOverlay.reason === 'KIOSK_CLOSED'
                  ? 'Mesin Terkunci' 
                  : activeOverlay.reason === 'BEFORE_ENTRY_OPEN'
                  ? 'Sesi Masuk Belum Dibuka'
                  : activeOverlay.reason === 'ALREADY_COMPLETED_TODAY'
                  ? 'Presensi Hari Ini Sudah Lengkap'
                  : activeOverlay.reason === 'NO_CHECKIN_FOUND'
                  ? 'Data Absen Masuk Belum Ada'
                  : 'Presensi Ditolak')}
            </h3>

            {/* Reason description */}
            <p className="text-slate-700 text-xs sm:text-sm font-medium leading-relaxed break-words whitespace-normal max-w-2xl">
              {isPendingAuth
                ? `Siswa terdaftar melakukan tap sebelum sesi kepulangan dibuka. Untuk mengizinkan siswa meninggalkan lingkungan sekolah lebih awal, Guru Piket wajib menempelkan kartu RFID pada pembaca kartu yang sama dalam ${remainingSeconds} detik.`
                : isEarlyApproved
                ? `Izin kepulangan awal berhasil diverifikasi dan dicatat ke sistem. Siswa diizinkan meninggalkan sekolah.`
                : activeOverlay.reason === 'EARLY_AUTH_TIMEOUT'
                ? `Batas waktu otorisasi 30 detik telah berakhir tanpa adanya pemindaian kartu Guru Piket. Silakan hubungi petugas Guru Piket secara langsung.`
                : activeOverlay.reason === 'UNREGISTERED_CARD'
                ? `Kartu RFID dengan nomor UID [${maskSensitiveId(activeOverlay.rfidUid)}] belum terdaftar dalam sistem sekolah. Silakan daftarkan kartu ini melalui menu Master Siswa atau Master Guru.`
                : activeOverlay.reason === 'BEFORE_ENTRY_OPEN'
                ? (activeOverlay.message || 'Sesi absen masuk siswa belum dibuka.')
                : activeOverlay.reason === 'KIOSK_CLOSED'
                ? (activeOverlay.message || 'Mesin Kiosk sedang ditutup.')
                : activeOverlay.reason === 'ALREADY_COMPLETED_TODAY'
                ? (activeOverlay.message || 'Presensi Anda hari ini sudah lengkap (Sudah Absen Masuk & Pulang). Silakan tap kartu kembali pada hari kerja berikutnya.')
                : activeOverlay.reason === 'NO_CHECKIN_FOUND'
                ? (activeOverlay.message || 'Data Absen Masuk Pagi Tidak Ditemukan. Silakan Lapor Guru Piket.')
                : activeOverlay.reason === 'COOLDOWN_ACTIVE'
                ? `Kartu baru saja dipindai. Mohon tunggu beberapa detik sebelum memindai ulang untuk mencegah pencatatan ganda.`
                : activeOverlay.reason === 'OUTSIDE_HOURS'
                ? 'Mesin Terkunci. Silakan Pindai Kartu pada Jam Operasional'
                : activeOverlay.message}
            </p>
          </div>

          {/* Offline Save Alert */}
          {activeOverlay.isOfflineSaved && (
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold shadow-2xs">
              <WifiOff className="w-4 h-4 text-amber-700 shrink-0" />
              <span>Penyimpanan Otomatis Luring Aktif: Presensi tersimpan aman di penyimpanan lokal dan akan otomatis diunggah ke basis data saat daring.</span>
            </div>
          )}

          {/* 2-Column Info Grid */}
          {(() => {
            if (activeOverlay.teacher || activeOverlay.userType === 'TEACHER') {
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5 pt-1 text-xs">
                  <motion.div whileHover={{ scale: 1.02 }} className={infoBoxClass}>
                    <span className="text-slate-500 text-xs font-bold block uppercase tracking-wider">JABATAN / MATA PELAJARAN</span>
                    <strong className="text-slate-900 text-sm sm:text-base font-bold break-words block mt-1">
                      {activeOverlay.teacher?.position || '-'}
                    </strong>
                  </motion.div>
                  <motion.div whileHover={{ scale: 1.02 }} className={infoBoxClass}>
                    <span className="text-slate-500 text-xs font-bold block uppercase tracking-wider">NIP / NUPTK</span>
                    <strong className="text-slate-900 font-mono text-sm sm:text-base font-bold break-words block mt-1 tabular-nums">
                      {activeOverlay.teacher?.nip || '-'}
                    </strong>
                  </motion.div>
                  <motion.div whileHover={{ scale: 1.02 }} className={infoBoxClass}>
                    <span className="text-slate-500 text-xs font-bold block uppercase tracking-wider">NOMOR KARTU RFID</span>
                    <strong className="text-slate-900 font-mono text-sm sm:text-base font-bold break-words block mt-1">
                      {maskSensitiveId(activeOverlay.teacher?.rfidUid || activeOverlay.rfidUid)}
                    </strong>
                  </motion.div>
                  <motion.div whileHover={{ scale: 1.02 }} className={infoBoxClass}>
                    <span className="text-slate-500 text-xs font-bold block uppercase tracking-wider">JENIS KELAMIN</span>
                    <strong className="text-slate-900 text-sm sm:text-base font-bold break-words block mt-1">
                      {activeOverlay.teacher?.gender === 'P' ? 'Perempuan (P)' : activeOverlay.teacher?.gender === 'L' ? 'Laki-laki (L)' : '-'}
                    </strong>
                  </motion.div>
                  <motion.div whileHover={{ scale: 1.02 }} className={infoBoxClass}>
                    <span className="text-slate-500 text-xs font-bold block uppercase tracking-wider">LOKASI GERBANG</span>
                    <strong className="text-slate-900 text-sm sm:text-base font-bold break-words block mt-1">
                      {activeOverlay.record?.gateName || gateTitle}
                    </strong>
                  </motion.div>
                  <motion.div whileHover={{ scale: 1.02 }} className={infoBoxClass}>
                    <span className="text-slate-500 text-xs font-bold block uppercase tracking-wider">WAKTU PRESENSI</span>
                    <strong className="text-slate-900 font-mono text-[0.875rem] font-medium break-words block mt-1 tabular-nums">
                      {activeOverlay.record?.timeFormatted 
                        ? `${activeOverlay.record.timeFormatted} WIB` 
                        : activeOverlay.scanTime || `${new Date().toLocaleTimeString('id-ID')} WIB`}
                    </strong>
                  </motion.div>

                  {(activeOverlay.workDurationMinutes || activeOverlay.record?.workDurationMinutes) ? (
                    <motion.div whileHover={{ scale: 1.02 }} className={`${infoBoxClass} col-span-1 sm:col-span-2`}>
                      <span className="text-slate-500 text-xs font-bold block uppercase tracking-wider">DURASI KERJA HARI INI</span>
                      <strong className="text-slate-900 font-mono text-sm sm:text-base font-bold break-words block mt-1 tabular-nums">
                        {Math.floor(((activeOverlay.workDurationMinutes || activeOverlay.record?.workDurationMinutes) ?? 0) / 60)} Jam {((activeOverlay.workDurationMinutes || activeOverlay.record?.workDurationMinutes) ?? 0) % 60} Menit
                      </strong>
                    </motion.div>
                  ) : null}
                </div>
              );
            }

            if (activeOverlay.student) {
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5 pt-1 text-xs">
                  <motion.div whileHover={{ scale: 1.02 }} className={infoBoxClass}>
                    <span className="text-slate-500 text-xs font-bold block uppercase tracking-wider">KELAS</span>
                    <strong className="text-slate-900 text-sm sm:text-base font-bold break-words block mt-1">
                      {activeOverlay.student.class || '-'}
                    </strong>
                  </motion.div>
                  <motion.div whileHover={{ scale: 1.02 }} className={infoBoxClass}>
                    <span className="text-slate-500 text-xs font-bold block uppercase tracking-wider">NISN</span>
                    <strong className="text-slate-900 font-mono text-sm sm:text-base font-bold break-words block mt-1 tabular-nums">
                      {maskSensitiveId(activeOverlay.student.nisn)}
                    </strong>
                  </motion.div>
                  <motion.div whileHover={{ scale: 1.02 }} className={infoBoxClass}>
                    <span className="text-slate-500 text-xs font-bold block uppercase tracking-wider">NOMOR KARTU RFID</span>
                    <strong className="text-slate-900 font-mono text-sm sm:text-base font-bold break-words block mt-1">
                      {maskSensitiveId(activeOverlay.student.rfidUid || activeOverlay.rfidUid)}
                    </strong>
                  </motion.div>
                  <motion.div whileHover={{ scale: 1.02 }} className={infoBoxClass}>
                    <span className="text-slate-500 text-xs font-bold block uppercase tracking-wider">STATUS IZIN / WAKTU</span>
                    <strong className="text-slate-900 text-sm sm:text-base font-bold break-words block mt-1">
                      {isPendingAuth 
                        ? `Menunggu (${remainingSeconds} dtk)` 
                        : isEarlyApproved 
                        ? 'Izin Pulang Resmi' 
                        : (activeOverlay.student.gender === 'P' ? 'Perempuan (P)' : activeOverlay.student.gender === 'L' ? 'Laki-laki (L)' : '-')}
                    </strong>
                  </motion.div>

                  {/* Early checkout specific info: Method & Approved By */}
                  {isEarlyApproved && (
                    <>
                      <motion.div whileHover={{ scale: 1.02 }} className={`${infoBoxClass} bg-emerald-50/60 border-emerald-300`}>
                        <span className="text-emerald-700 text-xs font-bold block uppercase tracking-wider">METODE VERIFIKASI</span>
                        <strong className="text-emerald-950 text-sm sm:text-base font-bold break-words block mt-1">
                          {activeOverlay.earlyCheckoutMethod === 'pre_approval_ticket' ? 'Tiket Disetujui HP/Web' : 'Dual-Tap Kartu Guru Piket'}
                        </strong>
                      </motion.div>
                      <motion.div whileHover={{ scale: 1.02 }} className={`${infoBoxClass} bg-emerald-50/60 border-emerald-300`}>
                        <span className="text-emerald-700 text-xs font-bold block uppercase tracking-wider">DISETUJUI OLEH</span>
                        <strong className="text-emerald-950 text-sm sm:text-base font-bold break-words block mt-1">
                          {activeOverlay.approvedBy || (activeOverlay as any).teacher?.name || 'Petugas Guru Piket'}
                        </strong>
                      </motion.div>
                    </>
                  )}

                  <motion.div whileHover={{ scale: 1.02 }} className={infoBoxClass}>
                    <span className="text-slate-500 text-xs font-bold block uppercase tracking-wider">LOKASI GERBANG</span>
                    <strong className="text-slate-900 text-sm sm:text-base font-bold break-words block mt-1">
                      {activeOverlay.record?.gateName || gateTitle}
                    </strong>
                  </motion.div>
                  <motion.div whileHover={{ scale: 1.02 }} className={infoBoxClass}>
                    <span className="text-slate-500 text-xs font-bold block uppercase tracking-wider">WAKTU KELUAR</span>
                    <strong className="text-slate-900 font-mono text-[0.875rem] font-medium break-words block mt-1 tabular-nums">
                      {activeOverlay.record?.timeFormatted 
                        ? `${activeOverlay.record.timeFormatted} WIB` 
                        : activeOverlay.scanTime || `${new Date().toLocaleTimeString('id-ID')} WIB`}
                    </strong>
                  </motion.div>
                </div>
              );
            }

            return (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5 pt-1 text-xs">
                <motion.div
                  whileHover={{ scale: 1.02 }}
                  className={activeOverlay.reason === 'OUTSIDE_HOURS' ? 'bg-amber-50 border border-amber-300 p-3.5 sm:p-4 rounded-xl transition-all cursor-default shadow-xs' : 'bg-rose-50 border border-rose-300 p-3.5 sm:p-4 rounded-xl transition-all cursor-default shadow-xs'}
                >
                  <span className={`${activeOverlay.reason === 'OUTSIDE_HOURS' ? 'text-amber-800' : 'text-rose-800'} text-xs font-bold block uppercase tracking-wider`}>
                    {activeOverlay.reason === 'OUTSIDE_HOURS' ? 'STATUS MESIN' : 'STATUS KARTU'}
                  </span>
                  <strong className={`${activeOverlay.reason === 'OUTSIDE_HOURS' ? 'text-amber-950' : 'text-rose-950'} text-sm sm:text-base font-bold break-words block mt-1`}>
                    {activeOverlay.reason === 'OUTSIDE_HOURS' ? 'Mesin Terkunci' : 'Belum Terdaftar'}
                  </strong>
                </motion.div>
                <motion.div whileHover={{ scale: 1.02 }} className={infoBoxClass}>
                  <span className="text-slate-500 text-xs font-bold block uppercase tracking-wider">UID RFID TERBACA</span>
                  <strong className="text-slate-900 font-mono text-sm sm:text-base font-bold break-words block mt-1">
                    {maskSensitiveId(activeOverlay.rfidUid)}
                  </strong>
                </motion.div>
                <motion.div whileHover={{ scale: 1.02 }} className={infoBoxClass}>
                  <span className="text-slate-500 text-xs font-bold block uppercase tracking-wider">LOKASI GERBANG</span>
                  <strong className="text-slate-900 text-sm sm:text-base font-bold break-words block mt-1">
                    {gateTitle}
                  </strong>
                </motion.div>
                <motion.div whileHover={{ scale: 1.02 }} className={infoBoxClass}>
                  <span className="text-slate-500 text-xs font-bold block uppercase tracking-wider">WAKTU PRESENSI</span>
                  <strong className="text-slate-900 font-mono text-[0.875rem] font-medium break-words block mt-1 tabular-nums">
                    {activeOverlay.scanTime || `${new Date().toLocaleTimeString('id-ID')} WIB`}
                  </strong>
                </motion.div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Visual Countdown Progress Line */}
      <div className="w-full max-w-3xl mx-auto space-y-1.5 pt-2 shrink-0">
        <div className={`w-full rounded-full h-2.5 overflow-hidden border border-slate-300 shadow-inner ${popupTheme.progressTrackClass}`}>
          {isPendingAuth ? (
            <motion.div
              key={`pending-progress-${remainingSeconds}`}
              initial={{ width: `${(remainingSeconds / 30) * 100}%` }}
              animate={{ width: `${Math.max(0, ((remainingSeconds - 1) / 30) * 100)}%` }}
              transition={{ duration: 1, ease: "linear" }}
              className={`h-full rounded-full shadow-xs ${popupTheme.progressFillClass}`}
            />
          ) : (
            <motion.div
              initial={{ width: "100%" }}
              animate={{ width: "0%" }}
              transition={{ duration: isEarlyApproved ? 4 : 3, ease: "linear" }}
              className={`h-full rounded-full shadow-xs ${popupTheme.progressFillClass}`}
            />
          )}
        </div>
        <div className="text-xs text-slate-600 font-bold font-mono tracking-wide flex items-center justify-center gap-2">
          <span className={`w-2 h-2 rounded-full ${isPendingAuth ? 'bg-amber-500 animate-ping' : 'bg-slate-400'}`} />
          <span>
            {isPendingAuth 
              ? `Menunggu otorisasi Guru Piket (${remainingSeconds} detik)...` 
              : isEarlyApproved 
              ? 'Layar tertutup otomatis dalam 4 detik' 
              : 'Layar tertutup otomatis dalam 3 detik'}
          </span>
        </div>
      </div>
    </motion.div>
  );
};
