import React, { useState } from 'react';
import { AuthUser } from '../types';
import { SchoolLogo } from './SchoolLogo';
import { User, KeyRound, ShieldCheck, X, Eye, EyeOff, Shield, Lock, Clock, AlertCircle } from 'lucide-react';
import { AttendanceStorage } from '../lib/storage';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (user: AuthUser) => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  onLoginSuccess
}) => {
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [schoolName, setSchoolName] = useState<string>(() => AttendanceStorage.getSchedule().schoolName || 'Sistem Presensi Sekolah');

  React.useEffect(() => {
    const unsub = AttendanceStorage.subscribeToSync((evt) => {
      if (evt.type === 'SCHEDULE_UPDATED' || evt.type === 'BACKUP_RESTORED') {
        setSchoolName(AttendanceStorage.getSchedule().schoolName || 'Sistem Presensi Sekolah');
      }
    });
    return () => unsub();
  }, []);

  if (!isOpen) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setIsLoading(true);

    try {
      const authResult = await AttendanceStorage.authenticateUser(username, password);

      if (authResult.success && authResult.user) {
        AttendanceStorage.recordUserLogin(authResult.user.id);

        onLoginSuccess({
          id: authResult.user.id,
          username: authResult.user.username,
          role: authResult.user.role,
          name: authResult.user.name,
          allowedFeatures: authResult.user.allowedFeatures
        });
        onClose();
      } else {
        setErrorMessage(authResult.message || 'Nama pengguna atau kata sandi tidak valid. Periksa kembali kredensial Anda.');
      }
    } catch (err) {
      console.error('Login error:', err);
      setErrorMessage('Terjadi kendala saat memproses autentikasi. Silakan coba kembali.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/70 backdrop-blur-sm animate-view-fade">
      <div className="relative w-full max-w-3xl bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col md:flex-row text-slate-900 dark:text-slate-100">
        
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer z-20"
          title="Tutup dialog autentikasi"
        >
          <X className="w-4 h-4" />
        </button>

        {/* LEFT PANEL: School Branding & Visual Identity */}
        <div className="w-full md:w-5/12 bg-slate-50 dark:bg-[#0B1120] p-6 sm:p-8 flex flex-col justify-between border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 relative">
          <div className="relative z-10">
            {/* School Logo */}
            <div className="bg-white px-3.5 py-2 rounded-xl inline-flex items-center justify-center border border-slate-200 dark:border-slate-700 shadow-sm mb-4">
              <SchoolLogo size="md" variant="full" />
            </div>

            <div className="mt-1">
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white uppercase truncate">
                {schoolName}
              </h2>
              <p className="text-xs font-semibold text-blue-600 dark:text-blue-400 mt-0.5">
                Smart RFID Attendance System
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed mt-2.5 font-normal">
                Portal autentikasi petugas piket dan administrator untuk manajemen kehadiran, konfigurasi jadwal gerbang, dan audit log kartu RFID.
              </p>
            </div>

            {/* Feature Highlights */}
            <div className="mt-5 space-y-2.5 pt-4 border-t border-slate-200 dark:border-slate-800 hidden sm:block">
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <Shield className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Multi-Peran: Administrator Utama & Guru Piket</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <Lock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Enkripsi Sesi & Proteksi Akses Pintu</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Sinkronisasi Data Presensi Waktu Nyata</span>
              </div>
            </div>
          </div>

          {/* Institutional Trust Note */}
          <div className="relative z-10 mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Autentikasi Terenkripsi & Terverifikasi</span>
            </div>
          </div>
        </div>

        {/* RIGHT PANEL: Authentication Form */}
        <div className="w-full md:w-7/12 p-6 sm:p-8 bg-white dark:bg-[#151F32] flex flex-col justify-between">
          <div>
            {/* Header */}
            <div className="mb-6">
              <h3 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                Masuk Petugas & Administrator
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Silakan masukkan kredensial akun Anda untuk membuka sesi
              </p>
            </div>

            {/* Error Alert */}
            {errorMessage && (
              <div className="mb-4 p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl text-rose-700 dark:text-rose-300 text-xs font-medium leading-relaxed flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="ui-label">
                  Nama Pengguna
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    placeholder="Masukkan nama pengguna akun Anda"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="ui-input w-full pl-10"
                    required
                    autoFocus
                  />
                </div>
              </div>

              <div>
                <label className="ui-label">
                  Kata Sandi
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Masukkan kata sandi akun Anda"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="ui-input w-full pl-10 pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-3 text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors cursor-pointer"
                    title={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full mt-2 h-11 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shadow-sm"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{isLoading ? 'Memeriksa Kredensial...' : 'Masuk ke Akun'}</span>
              </button>
            </form>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 text-center">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Perlu bantuan akses akun? Hubungi Administrator TI {schoolName}.
            </p>
          </div>
        </div>

      </div>
    </div>
  );
};
