import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthUser } from '../../types';
import { SchoolLogo } from '../ui/SchoolLogo';
import { ShieldCheck, Shield, Lock, Clock, Sun, Moon, ArrowLeft } from 'lucide-react';
import { AttendanceStorage } from '../../lib/storage';
import { LoginForm } from './LoginForm';

interface LoginPageProps {
  onLoginSuccess: (user: AuthUser) => void;
  currentUser: AuthUser | null;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onLoginSuccess,
  currentUser
}) => {
  const navigate = useNavigate();
  const [schoolName, setSchoolName] = useState<string>(() => AttendanceStorage.getSchedule().schoolName || 'Sistem Presensi Sekolah');
  const [theme, setTheme] = useState<'dark' | 'light'>(() => AttendanceStorage.getTheme());

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    AttendanceStorage.setTheme(nextTheme);
    setTheme(nextTheme);
  };

  useEffect(() => {
    if (currentUser) {
      if (currentUser.role === 'kiosk') {
        navigate('/kiosk', { replace: true });
      } else {
        navigate('/dashboard', { replace: true });
      }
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

  return (
    <div className={`min-h-screen w-full flex items-center justify-center p-4 sm:p-6 relative overflow-hidden transition-colors ${
      theme === 'light' ? 'theme-light bg-slate-100 text-slate-900' : 'theme-dark bg-[#0B1120] text-slate-100'
    }`}>
      {/* Background ambient lighting */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-blue-500/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-blue-500/5 rounded-full blur-3xl pointer-events-none" />

      {/* Back to Kiosk Button */}
      <button
        type="button"
        onClick={() => navigate('/kiosk')}
        className={`fixed top-4 left-4 z-20 h-9 px-3 rounded-lg border flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
          theme === 'light'
            ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 shadow-xs'
            : 'bg-slate-800/90 border-slate-700 text-slate-200 hover:bg-slate-700'
        }`}
        title="Kembali ke Layar Monitor Kiosk"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Layar Kiosk</span>
      </button>

      {/* Theme Toggle Button */}
      <button
        type="button"
        onClick={toggleTheme}
        className={`fixed top-4 right-4 z-20 h-9 w-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
          theme === 'light'
            ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 shadow-xs'
            : 'bg-slate-800/90 border-slate-700 text-amber-400 hover:bg-slate-700'
        }`}
        title={theme === 'dark' ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
        aria-label={theme === 'dark' ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
      >
        {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      </button>

      <div className={`relative w-full max-w-4xl border rounded-2xl shadow-xl overflow-hidden flex flex-col md:flex-row z-10 transition-colors ${
        theme === 'light' ? 'bg-white border-slate-200 shadow-slate-200/50' : 'bg-[#151F32] border-slate-700/70 shadow-black/80'
      }`}>
        
        {/* LEFT PANEL: School Branding & Visual Identity */}
        <div className={`w-full md:w-5/12 p-6 sm:p-8 flex flex-col justify-between border-b md:border-b-0 md:border-r relative transition-colors ${
          theme === 'light' ? 'bg-slate-50 border-slate-200' : 'bg-[#0f172a] border-slate-700/70'
        }`}>
          <div className="relative z-10">
            {/* Branding Wrapper: Logo, Nama Sekolah & Judul Center */}
            <div className="flex flex-col items-center text-center">
              {/* School Logo */}
              <div className="bg-white px-3.5 py-2 rounded-xl inline-flex items-center justify-center border border-slate-200 shadow-xs mb-4">
                <SchoolLogo size="md" variant="full" />
              </div>

              <div className="mt-1 w-full">
                <h2 className={`text-base sm:text-lg font-bold tracking-tight uppercase ${
                  theme === 'light' ? 'text-slate-900' : 'text-white'
                }`}>
                  {schoolName}
                </h2>
                <p className="text-xs font-semibold text-blue-600 dark:text-blue-400 mt-0.5">
                  Smart RFID Attendance System
                </p>
                <p className={`text-[11px] leading-relaxed mt-2.5 font-normal max-w-xs mx-auto ${
                  theme === 'light' ? 'text-slate-600' : 'text-slate-400'
                }`}>
                  Portal autentikasi petugas piket dan administrator untuk manajemen kehadiran, konfigurasi jadwal gerbang, dan audit log kartu RFID.
                </p>
              </div>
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
          <div className={`relative z-10 mt-6 pt-4 border-t flex items-center justify-between gap-2 ${
            theme === 'light' ? 'border-slate-200 text-slate-500' : 'border-slate-800 text-slate-400'
          }`}>
            <div className="flex items-center gap-2 text-[11px]">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Autentikasi Terenkripsi</span>
            </div>
            <span className="text-[10px] font-medium opacity-80 text-right">
              Akun Kiosk → Layar Gerbang
            </span>
          </div>
        </div>

        {/* RIGHT PANEL: Authentication Form */}
        <div className={`w-full md:w-7/12 p-6 sm:p-8 flex flex-col justify-between transition-colors ${
          theme === 'light' ? 'bg-white' : 'bg-[#151F32]'
        }`}>
          <LoginForm
            onLoginSuccess={onLoginSuccess}
            schoolName={schoolName}
          />
        </div>

      </div>
    </div>
  );
};
