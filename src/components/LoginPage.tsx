import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthUser } from '../types';
import { SchoolLogo } from './SchoolLogo';
import { User, KeyRound, ShieldCheck, Eye, EyeOff, Shield, Lock, Clock, AlertCircle, ArrowLeft } from 'lucide-react';
import { AttendanceStorage } from '../lib/storage';

interface LoginPageProps {
  onLoginSuccess: (user: AuthUser) => void;
  currentUser: AuthUser | null;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onLoginSuccess,
  currentUser
}) => {
  const navigate = useNavigate();
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [schoolName, setSchoolName] = useState<string>(() => AttendanceStorage.getSchedule().schoolName || 'Sistem Presensi Sekolah');

  const [theme] = useState<'dark' | 'light'>(() => AttendanceStorage.getTheme());

  useEffect(() => {
    if (currentUser) {
      navigate('/dashboard', { replace: true });
    }
  }, [currentUser, navigate]);

  useEffect(() => {
    const unsub = AttendanceStorage.subscribeToSync((evt) => {
      if (evt.type === 'SCHEDULE_UPDATED' || evt.type === 'BACKUP_RESTORED') {
        setSchoolName(AttendanceStorage.getSchedule().schoolName || 'Sistem Presensi Sekolah');
      }
    });
    return () => unsub();
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setIsLoading(true);

    try {
      const authResult = await AttendanceStorage.authenticateUser(username, password);

      if (authResult.success && authResult.user) {
        AttendanceStorage.recordUserLogin(authResult.user.id);
        const userObj: AuthUser = {
          id: authResult.user.id,
          username: authResult.user.username,
          role: authResult.user.role,
          name: authResult.user.name,
          allowedFeatures: authResult.user.allowedFeatures
        };
        onLoginSuccess(userObj);
        navigate('/dashboard', { replace: true });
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
    <div className={`min-h-screen w-full flex items-center justify-center p-4 sm:p-6 relative overflow-hidden transition-colors ${
      theme === 'light' ? 'theme-light bg-slate-100 text-slate-900' : 'theme-dark bg-[#0B1120] text-slate-100'
    }`}>
      {/* Background ambient lighting */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-blue-500/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-blue-500/5 rounded-full blur-3xl pointer-events-none" />

      <div className={`relative w-full max-w-4xl border rounded-2xl shadow-xl overflow-hidden flex flex-col md:flex-row z-10 transition-colors ${
        theme === 'light' ? 'bg-white border-slate-200 shadow-slate-200/50' : 'bg-[#151F32] border-slate-700/70 shadow-black/80'
      }`}>
        
        {/* LEFT PANEL: School Branding & Visual Identity */}
        <div className={`w-full md:w-5/12 p-6 sm:p-8 flex flex-col justify-between border-b md:border-b-0 md:border-r relative transition-colors ${
          theme === 'light' ? 'bg-slate-50 border-slate-200' : 'bg-[#0f172a] border-slate-700/70'
        }`}>
          <div className="relative z-10">
            {/* School Logo */}
            <div className="bg-white px-3.5 py-2 rounded-xl inline-flex items-center justify-center border border-slate-200 shadow-xs mb-4">
              <SchoolLogo size="md" variant="full" />
            </div>

            <div className="mt-1">
              <h2 className={`text-base sm:text-lg font-bold tracking-tight uppercase truncate ${
                theme === 'light' ? 'text-slate-900' : 'text-white'
              }`}>
                {schoolName}
              </h2>
              <p className="text-xs font-semibold text-blue-600 dark:text-blue-400 mt-0.5">
                Smart RFID Attendance System
              </p>
              <p className={`text-[11px] leading-relaxed mt-2.5 font-normal ${
                theme === 'light' ? 'text-slate-600' : 'text-slate-400'
              }`}>
                Portal autentikasi petugas piket dan administrator untuk manajemen kehadiran, konfigurasi jadwal gerbang, dan audit log kartu RFID.
              </p>
            </div>

            {/* Feature Highlights */}
            <div className={`mt-5 space-y-2.5 pt-4 border-t hidden sm:block ${
              theme === 'light' ? 'border-slate-200' : 'border-slate-800'
            }`}>
              <div className={`flex items-center gap-2 text-xs ${theme === 'light' ? 'text-slate-700' : 'text-slate-300'}`}>
                <Shield className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Multi-Peran: Administrator Utama & Guru Piket</span>
              </div>
              <div className={`flex items-center gap-2 text-xs ${theme === 'light' ? 'text-slate-700' : 'text-slate-300'}`}>
                <Lock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Enkripsi Sesi & Proteksi Akses Pintu</span>
              </div>
              <div className={`flex items-center gap-2 text-xs ${theme === 'light' ? 'text-slate-700' : 'text-slate-300'}`}>
                <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Sinkronisasi Data Presensi Waktu Nyata</span>
              </div>
            </div>
          </div>

          {/* Bottom Bar in Left Panel */}
          <div className={`relative z-10 mt-6 pt-4 border-t flex items-center justify-between ${
            theme === 'light' ? 'border-slate-200 text-slate-500' : 'border-slate-800 text-slate-400'
          }`}>
            <div className="flex items-center gap-2 text-[11px]">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Autentikasi Terenkripsi</span>
            </div>
            <button
              type="button"
              onClick={() => navigate('/kiosk')}
              className={`text-xs flex items-center gap-1 transition-colors cursor-pointer ${
                theme === 'light' ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-white'
              }`}
            >
              <ArrowLeft className="w-3 h-3" />
              <span>Kiosk RFID</span>
            </button>
          </div>
        </div>

        {/* RIGHT PANEL: Authentication Form */}
        <div className={`w-full md:w-7/12 p-6 sm:p-8 flex flex-col justify-between transition-colors ${
          theme === 'light' ? 'bg-white' : 'bg-[#151F32]'
        }`}>
          <div>
            {/* Header */}
            <div className="mb-6">
              <h3 className={`text-xl font-bold tracking-tight ${theme === 'light' ? 'text-slate-900' : 'text-white'}`}>
                Masuk Petugas & Administrator
              </h3>
              <p className={`text-xs mt-1 ${theme === 'light' ? 'text-slate-500' : 'text-slate-400'}`}>
                Silakan masukkan kredensial akun Anda untuk membuka sesi
              </p>
            </div>

            {/* Error Alert */}
            {errorMessage && (
              <div className="mb-4 p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/50 rounded-lg text-rose-700 dark:text-rose-200 text-xs font-medium leading-relaxed flex items-start gap-2.5 animate-shake">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className={`block text-xs font-semibold mb-1.5 ${theme === 'light' ? 'text-slate-700' : 'text-slate-300'}`}>
                  Nama Pengguna
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    placeholder="Masukkan nama pengguna akun Anda"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className={`w-full rounded-lg pl-10 pr-4 py-2.5 text-xs font-medium transition-all focus:outline-none focus:ring-2 focus:ring-blue-500/40 border ${
                      theme === 'light'
                        ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:border-blue-500'
                        : 'bg-slate-800/90 border-slate-700 text-slate-100 placeholder-slate-500 focus:border-blue-500'
                    }`}
                    required
                    autoFocus
                  />
                </div>
              </div>

              <div>
                <label className={`block text-xs font-semibold mb-1.5 ${theme === 'light' ? 'text-slate-700' : 'text-slate-300'}`}>
                  Kata Sandi
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Masukkan kata sandi akun Anda"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`w-full rounded-lg pl-10 pr-10 py-2.5 text-xs font-medium transition-all focus:outline-none focus:ring-2 focus:ring-blue-500/40 border ${
                      theme === 'light'
                        ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:border-blue-500'
                        : 'bg-slate-800/90 border-slate-700 text-slate-100 placeholder-slate-500 focus:border-blue-500'
                    }`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                    title={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full mt-2 py-2.5 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white font-semibold text-xs sm:text-sm rounded-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shadow-sm shadow-blue-500/20"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{isLoading ? 'Memeriksa Kredensial...' : 'Masuk ke Akun'}</span>
              </button>
            </form>
          </div>

          <div className={`mt-6 pt-4 border-t text-center ${theme === 'light' ? 'border-slate-200 text-slate-500' : 'border-slate-800 text-slate-400'}`}>
            <p className="text-[11px]">
              Perlu bantuan akses akun? Hubungi Administrator TI {schoolName}.
            </p>
          </div>
        </div>

      </div>
    </div>
  );
};
