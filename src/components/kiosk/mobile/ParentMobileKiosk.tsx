import React, { useState, useEffect, useRef } from 'react';
import {
  SchoolSchedule,
  Role,
  SystemUser,
  AuthUser,
  ParentAttendanceStatusDoc,
  SavedParentChild
} from '../../../types';
import { SchoolLogo } from '../../ui/SchoolLogo';
import { ParentAttendanceChecker } from '../ParentAttendanceChecker';
import { getCompactSessionBadge } from './mobileKioskConfig';
import {
  checkParentLookupRateLimit,
  getSavedParentChildren,
  lookupAndSubscribeParentStatus,
  recordParentLookupFailure,
  removeParentChild,
  resetParentLookupRateLimit,
  subscribeParentStatusByHash
} from '../../../services/parentStatusService';
import { Unsubscribe } from '../../../services/firestoreCore';
import {
  Search,
  ShieldCheck,
  Lock,
  Trash2,
  WifiOff,
  LayoutDashboard,
  AlertCircle,
  HelpCircle,
  X
} from 'lucide-react';
import { PARENT_PORTAL_HELP_STEPS } from '../../../data/inAppHelp';

export interface ParentMobileKioskProps {
  currentSchedule: SchoolSchedule;
  timeStr: string;
  isLocked: boolean;
  isCheckoutSession: boolean;
  currentUser: AuthUser | SystemUser | null;
  onOpenDashboard: (role: Role) => void;
  onOpenLogin: () => void;
  isOnline: boolean;
  sessionTheme?: { sessionBadgeText?: string };
}

/**
 * Portal Orang Tua & Jadwal Mobile (Publik / Tidak Login)
 *
 * - Live Feed siswa disembunyikan total demi privasi.
 * - Header 2 baris tanpa terpotong (zero truncation).
 * - Form verifikasi NISN + Tanggal Lahir terenkripsi SHA-256.
 * - Hasil kehadiran dibuka pada Mobile Bottom Sheet real-time.
 * - Akses login Admin/Petugas disembunyikan di footer halus ("Portal Petugas") & ketuk logo 5x.
 */
export const ParentMobileKiosk: React.FC<ParentMobileKioskProps> = ({
  currentSchedule,
  timeStr,
  isLocked,
  isCheckoutSession,
  currentUser,
  onOpenDashboard,
  onOpenLogin,
  isOnline,
  sessionTheme
}) => {
  const [nisnInput, setNisnInput] = useState<string>('');
  const [birthDateInput, setBirthDateInput] = useState<string>('');
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [rateLimitSecs, setRateLimitSecs] = useState<number>(() => {
    const rl = checkParentLookupRateLimit();
    return rl.isBlocked ? rl.remainingSeconds : 0;
  });

  const [savedChildren, setSavedChildren] = useState<SavedParentChild[]>(() =>
    getSavedParentChildren()
  );
  const [isSheetOpen, setIsSheetOpen] = useState<boolean>(false);
  const [isHelpOpen, setIsHelpOpen] = useState<boolean>(false);
  const [activeStatusDoc, setActiveStatusDoc] = useState<ParentAttendanceStatusDoc | null>(null);
  const [activeLookupHash, setActiveLookupHash] = useState<string>('');

  const unsubRef = useRef<Unsubscribe | null>(null);
  const nisnInputRef = useRef<HTMLInputElement | null>(null);

  // Secret 5-tap gesture on school logo to open Staff Login
  const logoTapCountRef = useRef<number>(0);
  const logoTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const detachSubscription = () => {
    if (unsubRef.current) {
      try {
        unsubRef.current();
      } catch {
        // Ignore
      }
      unsubRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      detachSubscription();
      if (logoTapTimerRef.current) clearTimeout(logoTapTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (rateLimitSecs <= 0) return;
    const t = setInterval(() => {
      const rl = checkParentLookupRateLimit();
      setRateLimitSecs(rl.isBlocked ? rl.remainingSeconds : 0);
    }, 1000);
    return () => clearInterval(t);
  }, [rateLimitSecs]);

  const handleLogoSecretTap = () => {
    logoTapCountRef.current += 1;
    if (logoTapTimerRef.current) clearTimeout(logoTapTimerRef.current);
    if (logoTapCountRef.current >= 5) {
      logoTapCountRef.current = 0;
      if (currentUser && currentUser.role !== 'kiosk') {
        onOpenDashboard(currentUser.role);
      } else {
        onOpenLogin();
      }
      return;
    }
    logoTapTimerRef.current = setTimeout(() => {
      logoTapCountRef.current = 0;
    }, 1800);
  };

  const handleSubmitCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    const rl = checkParentLookupRateLimit();
    if (rl.isBlocked) {
      setRateLimitSecs(rl.remainingSeconds);
      setErrorMsg(`Terlalu banyak percobaan. Coba lagi dalam ${rl.remainingSeconds} detik.`);
      return;
    }

    const cleanNisn = nisnInput.trim();
    const cleanDob = birthDateInput.trim();
    if (!cleanNisn || !cleanDob) {
      setErrorMsg('Harap isi NISN dan Tanggal Lahir siswa.');
      return;
    }

    setIsSearching(true);
    setErrorMsg('');
    detachSubscription();

    let failureCounted = false;
    unsubRef.current = await lookupAndSubscribeParentStatus(cleanNisn, cleanDob, (res) => {
      setIsSearching(false);
      if (res.status === 'found' && res.data && res.lookupHash) {
        resetParentLookupRateLimit();
        setRateLimitSecs(0);
        setActiveStatusDoc(res.data);
        setActiveLookupHash(res.lookupHash);
        setIsSheetOpen(true);
        setErrorMsg('');
      } else if (res.status === 'not_found') {
        setActiveStatusDoc(null);
        setActiveLookupHash('');
        setIsSheetOpen(false);
        if (!failureCounted) {
          failureCounted = true;
          const failRes = recordParentLookupFailure();
          if (failRes.isBlocked) {
            setRateLimitSecs(failRes.remainingSeconds);
            setErrorMsg(
              `Data tidak ditemukan. Tunggu ${failRes.remainingSeconds} detik sebelum mencoba kembali.`
            );
          } else {
            setErrorMsg(
              'NISN atau Tanggal Lahir tidak cocok. Pastikan data sesuai atau hubungi Tata Usaha sekolah.'
            );
          }
        }
        detachSubscription();
      } else {
        setErrorMsg(res.errorMessage || 'Gagal memeriksa status kehadiran.');
      }
    });
  };

  const handleOpenSavedChild = (hash: string) => {
    setIsSearching(true);
    setErrorMsg('');
    detachSubscription();

    unsubRef.current = subscribeParentStatusByHash(hash, (res) => {
      setIsSearching(false);
      if (res.status === 'found' && res.data) {
        setActiveStatusDoc(res.data);
        setActiveLookupHash(hash);
        setIsSheetOpen(true);
        setErrorMsg('');
      } else if (res.status === 'not_found') {
        setIsSheetOpen(false);
        setErrorMsg(
          'Data anak tersimpan tidak lagi cocok. Silakan verifikasi ulang dengan NISN & Tanggal Lahir.'
        );
        detachSubscription();
      } else {
        setErrorMsg(res.errorMessage || 'Gagal memuat status anak.');
      }
    });
  };

  const handleCloseSheet = () => {
    setIsSheetOpen(false);
    detachSubscription();
  };

  const handleRemoveSaved = (e: React.MouseEvent, hash: string) => {
    e.stopPropagation();
    setSavedChildren(removeParentChild(hash));
  };

  const todayShortDate = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

  const compactTime = timeStr ? `${timeStr.slice(0, 5)} WIB` : '--.-- WIB';
  const sessionBadge = getCompactSessionBadge(isLocked, isCheckoutSession, sessionTheme);
  const isStaffLoggedIn = Boolean(currentUser && currentUser.role !== 'kiosk');

  return (
    <div className="flex lg:hidden flex-col flex-1 min-h-0 h-full bg-[#F8FAFC] text-slate-900 overflow-y-auto">
      {/* Header 2-Baris Bersih (Zero Truncation) */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200/80 px-5 pt-3.5 pb-3 space-y-2.5">
        {/* Baris 1: Logo + Nama Sekolah Penuh */}
        <div
          onClick={handleLogoSecretTap}
          className="flex items-center gap-3 select-none cursor-pointer"
        >
          <SchoolLogo
            customUrl={currentSchedule.schoolLogo}
            size="sm"
            variant="icon"
            className="shrink-0"
          />
          <div className="min-w-0">
            <h1 className="text-[15px] font-extrabold tracking-tight text-slate-900 leading-tight">
              {currentSchedule.schoolName || 'SMK Ekonomika Depok'}
            </h1>
            <p className="text-xs text-slate-500 font-medium leading-tight mt-0.5">
              Portal Wali Murid
            </p>
          </div>
        </div>

        {/* Baris 2: Tanggal & Status Sesi Sejajar 1 Baris */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <span className="text-slate-500 font-medium whitespace-nowrap">{todayShortDate}</span>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border font-semibold whitespace-nowrap ${sessionBadge.pillCls}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${sessionBadge.dotCls}`} />
              {sessionBadge.label}
            </span>
            <span className="font-mono font-bold text-slate-800 tabular-nums whitespace-nowrap">
              {compactTime}
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 px-4 py-4 space-y-4 max-w-md w-full mx-auto flex flex-col">
        {!isOnline && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2 font-medium">
            <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Koneksi internet terputus. Cek kehadiran memerlukan akses internet.</span>
          </div>
        )}

        {/* Kartu Utama: Form Cek Kehadiran Inline */}
        <section className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 space-y-4 overflow-hidden">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1 min-w-0">
              <h2 className="text-base font-extrabold tracking-tight text-slate-900">
                Cek Kehadiran Siswa
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Masukkan NISN dan Tanggal Lahir untuk melihat status masuk &amp; pulang anak hari ini.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsHelpOpen(true)}
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-200 text-xs font-semibold text-slate-600 hover:text-emerald-700 transition-colors cursor-pointer"
              aria-label="Cara Cek Kehadiran"
            >
              <HelpCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Cara Cek</span>
            </button>
          </div>

          <form onSubmit={handleSubmitCheck} className="space-y-3.5 min-w-0">
            <div className="space-y-1.5 min-w-0">
              <label htmlFor="parent-nisn-input" className="block text-xs font-semibold text-slate-700">
                NISN Siswa
              </label>
              <input
                ref={nisnInputRef}
                id="parent-nisn-input"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={nisnInput}
                onChange={(e) => setNisnInput(e.target.value)}
                placeholder="Contoh: 0068492011"
                className="block w-full min-w-0 max-w-full box-border h-11 px-3.5 rounded-xl border border-slate-300 bg-slate-50/70 text-sm font-mono font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600 focus:bg-white transition-all"
                required
              />
            </div>

            <div className="space-y-1.5 min-w-0">
              <label htmlFor="parent-dob-input" className="block text-xs font-semibold text-slate-700">
                Tanggal Lahir Siswa
              </label>
              <div className="min-w-0 w-full overflow-hidden rounded-xl">
                <input
                  id="parent-dob-input"
                  type="date"
                  autoComplete="off"
                  value={birthDateInput}
                  onChange={(e) => setBirthDateInput(e.target.value)}
                  className="block w-full min-w-0 max-w-full box-border appearance-none [-webkit-appearance:none] h-11 px-3.5 rounded-xl border border-slate-300 bg-slate-50/70 text-sm font-mono font-semibold text-slate-900 text-left focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600 focus:bg-white transition-all"
                  required
                />
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2 leading-relaxed">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSearching || rateLimitSecs > 0}
              className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-50 text-white text-sm font-bold shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Search className="w-4 h-4" />
              <span>
                {isSearching
                  ? 'Memeriksa Data...'
                  : rateLimitSecs > 0
                    ? `Tunggu ${rateLimitSecs} detik...`
                    : 'Cek Status Kehadiran'}
              </span>
            </button>
          </form>

          <div className="flex items-center justify-center gap-1.5 text-xs text-slate-400 pt-0.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Terlindungi enkripsi SHA-256</span>
          </div>
        </section>

        {/* Pintasan Cepat: Anak Tersimpan di HP Ini */}
        {savedChildren.length > 0 && (
          <section className="space-y-2">
            <div className="flex items-center justify-between px-1 text-xs">
              <span className="font-bold text-slate-600">Tersimpan di HP Ini</span>
              <span className="text-slate-400">Ketuk untuk cek cepat</span>
            </div>

            <div className="space-y-2">
              {savedChildren.map((child) => (
                <div
                  key={child.lookupHash}
                  onClick={() => handleOpenSavedChild(child.lookupHash)}
                  className="p-3.5 rounded-2xl bg-white border border-slate-200/90 hover:border-emerald-400 shadow-2xs flex items-center justify-between gap-3 cursor-pointer transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">{child.studentName}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Kelas {child.studentClass} • NISN {child.nisnMasked}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-bold">
                      Lihat Live
                    </span>
                    <button
                      type="button"
                      onClick={(e) => handleRemoveSaved(e, child.lookupHash)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      title="Hapus dari daftar tersimpan"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Kartu Jadwal Hari Ini */}
        <section className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 whitespace-nowrap">
              Jadwal Hari Ini
            </span>
            <span className="text-xs font-medium text-slate-400 whitespace-nowrap">Waktu WIB</span>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="py-2.5 px-2 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
              <div className="text-xs font-semibold text-emerald-700">Masuk</div>
              <div className="text-base font-mono font-extrabold text-slate-900 tabular-nums mt-0.5">
                {currentSchedule.entryStartTime || '06:00'}
              </div>
            </div>
            <div className="py-2.5 px-2 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
              <div className="text-xs font-semibold text-amber-700">Batas</div>
              <div className="text-base font-mono font-extrabold text-slate-900 tabular-nums mt-0.5">
                {currentSchedule.entryDeadlineTime || '07:15'}
              </div>
            </div>
            <div className="py-2.5 px-2 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
              <div className="text-xs font-semibold text-blue-700">Pulang</div>
              <div className="text-base font-mono font-extrabold text-slate-900 tabular-nums mt-0.5">
                {currentSchedule.exitStartTime || '14:00'}
              </div>
            </div>
          </div>

          {isLocked && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <Lock className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>
                {currentSchedule.kioskRemoteNote
                  ? `Kiosk sedang ditutup: ${currentSchedule.kioskRemoteNote}`
                  : 'Pemindaian gerbang sedang ditutup sementara di luar jam operasional.'}
              </span>
            </div>
          )}
        </section>

        {/* Tombol kembali ke Dashboard jika staf biasa jatuh ke mode ini */}
        {isStaffLoggedIn && currentUser && (
          <button
            type="button"
            onClick={() => onOpenDashboard(currentUser.role)}
            className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <LayoutDashboard className="w-4 h-4" />
            <span>Kembali ke Dashboard ({currentUser.name})</span>
          </button>
        )}
      </div>

      {/* Footer Bersih & Login Petugas Tersembunyi */}
      <footer className="mt-auto px-5 py-4 bg-white border-t border-slate-200/80 text-center space-y-1.5">
        <div className="text-xs text-slate-400">
          {currentSchedule.schoolName || 'SMK Ekonomika Depok'} • TA {currentSchedule.academicYear || '2026/2027'}
        </div>
        {!isStaffLoggedIn && (
          <button
            type="button"
            onClick={onOpenLogin}
            className="text-xs text-slate-400 hover:text-slate-600 underline decoration-slate-300 underline-offset-4 transition-colors cursor-pointer"
          >
            Portal Petugas
          </button>
        )}
      </footer>

      {/* Dedicated Mobile Bottom Sheet Hasil Cek Kehadiran */}
      <ParentAttendanceChecker
        isOpen={isSheetOpen}
        onClose={handleCloseSheet}
        onCheckAnother={() => {
          setNisnInput('');
          setBirthDateInput('');
          setTimeout(() => nisnInputRef.current?.focus(), 100);
        }}
        statusDoc={activeStatusDoc}
        lookupHash={activeLookupHash}
        onSavedChildrenChanged={(next) => setSavedChildren(next)}
      />

      {/* Ringkasan Cara Pakai Portal Wali Murid (Publik / Terisolasi) */}
      {isHelpOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-end justify-center p-3"
          onClick={() => setIsHelpOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Panduan Portal Wali Murid"
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4 animate-view-fade"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                  <HelpCircle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">Cara Cek Kehadiran Anak</h3>
                  <p className="text-[11px] text-slate-500">Panduan singkat Portal Wali Murid</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsHelpOpen(false)}
                className="h-8 w-8 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                aria-label="Tutup Panduan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="space-y-2.5">
              {PARENT_PORTAL_HELP_STEPS.map((item) => (
                <li
                  key={item.step}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start gap-2.5"
                >
                  <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-mono font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {item.step}
                  </span>
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-slate-900">{item.title}</div>
                    <p className="text-xs text-slate-600 leading-relaxed">{item.description}</p>
                  </div>
                </li>
              ))}
            </ol>

            <p className="text-[11px] text-slate-500 leading-relaxed bg-amber-50 border border-amber-200/80 rounded-xl p-3">
              Jika data anak tidak ditemukan, pastikan NISN dan Tanggal Lahir sudah benar atau hubungi Wali Kelas / Kesiswaan sekolah.
            </p>

            <button
              type="button"
              onClick={() => setIsHelpOpen(false)}
              className="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
