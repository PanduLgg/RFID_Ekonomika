import React, { useState } from 'react';
import { AuthUser } from '../../types';
import { AttendanceStorage } from '../../lib/storage';
import { User, KeyRound, ShieldCheck, Eye, EyeOff, AlertCircle, Smartphone } from 'lucide-react';

export interface LoginFormProps {
  onLoginSuccess: (user: AuthUser) => void;
  onCancel?: () => void;
  isModal?: boolean;
  schoolName?: string;
}

export const LoginForm: React.FC<LoginFormProps> = ({
  onLoginSuccess,
  onCancel,
  isModal = false,
  schoolName
}) => {
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);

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
      } else {
        setErrorMessage(
          authResult.message || 'Nama pengguna atau kata sandi tidak valid. Periksa kembali kredensial Anda.'
        );
      }
    } catch (err) {
      console.error('Login error:', err);
      setErrorMessage('Terjadi kendala saat memproses autentikasi. Silakan coba kembali.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full flex flex-col justify-between">
      <div>
        {/* Form Header for Non-Modal Page or Modal */}
        {!isModal && (
          <div className="mb-6">
            <h3 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Masuk Petugas & Administrator
            </h3>
            <p className="text-xs mt-1 text-slate-500 dark:text-slate-400">
              Silakan masukkan kredensial akun Anda untuk membuka sesi
            </p>
          </div>
        )}

        {/* Error Alert */}
        {errorMessage && (
          <div className="mb-4 p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/50 rounded-xl text-rose-700 dark:text-rose-200 text-xs font-medium leading-relaxed flex items-start gap-2.5 animate-shake">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Input Form */}
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5 text-slate-700 dark:text-slate-300">
              Nama Pengguna / Username
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                placeholder="Masukkan nama pengguna akun Anda"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-xl pl-10 pr-4 py-2.5 text-xs font-medium transition-all focus:outline-none focus:ring-2 focus:ring-blue-500/40 border bg-slate-50 dark:bg-[#0B1120] border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:border-blue-500"
                required
                autoFocus
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5 text-slate-700 dark:text-slate-300">
              Kata Sandi / Password
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="Masukkan kata sandi akun Anda"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl pl-10 pr-10 py-2.5 text-xs font-medium transition-all focus:outline-none focus:ring-2 focus:ring-blue-500/40 border bg-slate-50 dark:bg-[#0B1120] border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:border-blue-500"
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

          {/* Device Limit Security Notice */}
          <div className="rounded-xl p-2.5 bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2">
            <Smartphone className="w-3.5 h-3.5 text-blue-500 shrink-0" />
            <span>Maksimal 2 perangkat aktif per akun (sesi terlama otomatis dirotasi).</span>
          </div>

          <div className="pt-1 flex items-center gap-2">
            {isModal && onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="w-1/3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold transition-colors cursor-pointer"
              >
                Batal
              </button>
            )}
            <button
              type="submit"
              disabled={isLoading}
              className={`${isModal && onCancel ? 'w-2/3' : 'w-full'} py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold text-xs sm:text-sm rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shadow-sm`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{isLoading ? 'Memeriksa Kredensial...' : 'Masuk ke Akun'}</span>
            </button>
          </div>
        </form>
      </div>

      <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 text-center text-slate-500 dark:text-slate-400">
        <p className="text-[11px]">
          Perlu bantuan akses akun? Hubungi Administrator TI {schoolName || 'Sekolah'}.
        </p>
      </div>
    </div>
  );
};
