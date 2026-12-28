import React, { useState, useEffect, useRef, useId } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { Lock, Unlock, KeyRound, ShieldAlert, X, Check } from 'lucide-react';
import { AttendanceStorage } from '../../lib/storage';
import { useActionLock } from '../../hooks/useActionLock';
import { pushOverlay, popOverlay, isTopOverlay } from '../../lib/overlayStack';

interface KioskPinModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  actionTitle?: string;
  title?: string;
  subtitle?: string;
  allowChangePin?: boolean;
}

export const KioskPinModal: React.FC<KioskPinModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  actionTitle,
  title,
  subtitle,
  allowChangePin = false
}) => {
  const displayTitle = title || actionTitle || 'Buka Kunci Layar Kiosk';
  const [pin, setPin] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [showPin, setShowPin] = useState<boolean>(false);
  const [isChangingPin, setIsChangingPin] = useState<boolean>(false);
  const [newPin, setNewPin] = useState<string>('');
  const [confirmNewPin, setConfirmNewPin] = useState<string>('');
  const [successMessage, setSuccessMessage] = useState<string>('');
  const [failedAttempts, setFailedAttempts] = useState<number>(0);
  const [lockoutRemaining, setLockoutRemaining] = useState<number>(0);
  const hasTriggeredSuccessRef = useRef<boolean>(false);
  const overlayId = `kiosk-pin-modal-${useId()}`;
  const { isLocked: isVerifying, runLocked: runVerifyLocked } = useActionLock();
  const { isLocked: isSavingPin, runLocked: runSavePinLocked } = useActionLock();

  useEffect(() => {
    if (isOpen) {
      hasTriggeredSuccessRef.current = false;
      setPin('');
      setSuccessMessage('');
      setIsChangingPin(false);
      setNewPin('');
      setConfirmNewPin('');
      if (lockoutRemaining <= 0) {
        setErrorMessage('');
      }
    }
    // Intentionally omit lockoutRemaining so 1-second lockout ticks do not reset modal state
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Countdown timer for 30s lockout after 5 failed attempts
  useEffect(() => {
    if (lockoutRemaining <= 0) return;
    const timer = setInterval(() => {
      setLockoutRemaining(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          setErrorMessage('');
          setFailedAttempts(0);
          return 0;
        }
        const next = prev - 1;
        setErrorMessage(`Terlalu banyak percobaan PIN salah. Coba lagi dalam ${next} detik.`);
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [lockoutRemaining]);

  const triggerSuccess = () => {
    if (hasTriggeredSuccessRef.current) return;
    hasTriggeredSuccessRef.current = true;
    setFailedAttempts(0);
    setLockoutRemaining(0);
    setErrorMessage('');
    onSuccess();
  };

  // Support direct keyboard input (0-9, Backspace, Enter, Esc)
  useEffect(() => {
    if (!isOpen) return;
    pushOverlay(overlayId);

    const handleModalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isTopOverlay(overlayId)) {
          e.preventDefault();
          e.stopImmediatePropagation();
          onClose();
        }
        return;
      }

      // In Change PIN mode, allow normal typing/Backspace/Enter inside <input> fields
      const targetTag = (e.target as HTMLElement | null)?.tagName;
      if (isChangingPin && (targetTag === 'INPUT' || targetTag === 'TEXTAREA')) {
        return;
      }

      if (lockoutRemaining > 0) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.key === 'Enter' || e.key === 'NumpadEnter') {
        e.preventDefault();
        e.stopPropagation();
        if (!isChangingPin) {
          handleVerify();
        }
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        e.stopPropagation();
        handleKeypadPress('BACKSPACE');
        return;
      }
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        handleKeypadPress(e.key);
        return;
      }
    };

    window.addEventListener('keydown', handleModalKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleModalKeyDown, true);
      popOverlay(overlayId);
    };
  }, [isOpen, pin, isChangingPin, newPin, confirmNewPin, lockoutRemaining, overlayId]);

  const handleKeypadPress = (val: string) => {
    if (lockoutRemaining > 0) return;
    setErrorMessage('');
    if (isChangingPin) {
      if (val === 'BACKSPACE') {
        if (confirmNewPin.length > 0) {
          setConfirmNewPin(prev => prev.slice(0, -1));
        } else if (newPin.length > 0) {
          setNewPin(prev => prev.slice(0, -1));
        }
      } else if (val === 'CLEAR') {
        setNewPin('');
        setConfirmNewPin('');
      } else {
        if (newPin.length < 6) {
          setNewPin(prev => prev + val);
        } else if (confirmNewPin.length < 6) {
          setConfirmNewPin(prev => prev + val);
        }
      }
      return;
    }

    if (val === 'BACKSPACE') {
      setPin(prev => prev.slice(0, -1));
    } else if (val === 'CLEAR') {
      setPin('');
    } else {
      if (pin.length < 6) {
        const nextPin = pin + val;
        setPin(nextPin);
        if (nextPin.length >= 4) {
          AttendanceStorage.verifyKioskPinAsync(nextPin).then((isValid) => {
            if (isValid) {
              setTimeout(() => {
                triggerSuccess();
              }, 100);
            }
          });
        }
      }
    }
  };

  const handleVerify = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (lockoutRemaining > 0) return;
    if (!pin) {
      setErrorMessage('Silakan masukkan PIN Kiosk');
      return;
    }

    await runVerifyLocked(async () => {
      const isValid = await AttendanceStorage.verifyKioskPinAsync(pin);
      if (isValid) {
        triggerSuccess();
      } else {
        const nextAttempts = failedAttempts + 1;
        setFailedAttempts(nextAttempts);
        setPin('');
        if (nextAttempts >= 5) {
          setLockoutRemaining(30);
          setErrorMessage('Terlalu banyak percobaan PIN salah. Coba lagi dalam 30 detik.');
        } else {
          setErrorMessage(`PIN Salah! Silakan masukkan PIN yang benar. (${nextAttempts}/5)`);
        }
      }
    });
  };

  const handleSaveNewPin = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSavePinLocked(async () => {
      const isOldPinValid = await AttendanceStorage.verifyKioskPinAsync(pin);
      if (!isOldPinValid) {
        setErrorMessage('PIN Lama tidak sesuai!');
        return;
      }
      if (newPin.length < 4) {
        setErrorMessage('PIN Baru minimal 4 angka!');
        return;
      }
      if (newPin !== confirmNewPin) {
        setErrorMessage('Konfirmasi PIN Baru tidak cocok!');
        return;
      }

      const res = await AttendanceStorage.setKioskPin(newPin);
      if (res.success) {
        setSuccessMessage('PIN Baru berhasil disimpan!');
        setTimeout(() => {
          setIsChangingPin(false);
          setPin(newPin);
          setSuccessMessage('');
          triggerSuccess();
        }, 1000);
      } else {
        setErrorMessage(res.message);
      }
    });
  };

  if (!isOpen) return null;

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={displayTitle}
      className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 w-full max-w-sm max-h-[90vh] overflow-y-auto custom-scrollbar p-6 text-slate-900 dark:text-slate-100 space-y-4 bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl"
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer absolute top-4 right-4"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Modal Header */}
        <div className="text-center space-y-1.5 pt-1">
          <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800/40 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold">{displayTitle}</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {subtitle ? subtitle : isChangingPin 
              ? 'Atur PIN Keamanan baru untuk mengunci monitor Kiosk.' 
              : 'Masukkan 4-6 digit PIN untuk membuka kontrol atau keluar mode Kiosk.'}
          </p>
        </div>

        {/* Normal Unlock Mode */}
        {!isChangingPin ? (
          <form onSubmit={handleVerify} className="space-y-4">
            {/* PIN Display Boxes */}
            <div className="bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-col items-center justify-center space-y-2">
              <div className="flex items-center gap-2">
                {[0, 1, 2, 3].map((idx) => {
                  const hasVal = pin.length > idx;
                  return (
                    <div
                      key={idx}
                      className={`w-9 h-11 rounded-lg border font-mono font-bold text-base flex items-center justify-center transition-all ${
                        hasVal
                          ? 'bg-white dark:bg-slate-800 border-blue-500 text-blue-600 dark:text-blue-400 shadow-sm'
                          : 'bg-slate-100 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 text-slate-400'
                      }`}
                    >
                      {hasVal ? (showPin ? pin[idx] : '•') : ''}
                    </div>
                  );
                })}
              </div>

              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2">
                <span className="font-mono">{showPin ? `PIN: ${pin || '-'}` : 'PIN Terproteksi'}</span>
                {pin.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowPin(!showPin)}
                    className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline font-semibold cursor-pointer"
                  >
                    {showPin ? 'Sembunyikan' : 'Lihat'}
                  </button>
                )}
              </div>
            </div>

            {/* Error Message */}
            {errorMessage && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs font-semibold text-center flex items-center justify-center gap-1.5">
                <ShieldAlert className="w-4 h-4 shrink-0 text-rose-500" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Numeric Keypad (Touch / Clickable) */}
            <div className="grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLEAR', '0', 'BACKSPACE'].map((btn) => {
                const isClear = btn === 'CLEAR';
                const isBack = btn === 'BACKSPACE';
                const isDisabled = lockoutRemaining > 0;
                return (
                  <button
                    key={btn}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => handleKeypadPress(btn)}
                    className={`h-10 rounded-lg font-mono font-semibold text-sm flex items-center justify-center transition-all select-none ${
                      isDisabled
                        ? 'opacity-40 cursor-not-allowed bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-400'
                        : isClear
                        ? 'bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-xs active:scale-[0.98] cursor-pointer'
                        : isBack
                        ? 'bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800 text-xs active:scale-[0.98] cursor-pointer'
                        : 'bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 active:scale-[0.98] cursor-pointer'
                    }`}
                  >
                    {isClear ? 'C' : isBack ? '⌫' : btn}
                  </button>
                );
              })}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="submit"
                disabled={lockoutRemaining > 0 || isVerifying}
                className={`w-full h-10 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm rounded-lg transition-colors flex items-center justify-center gap-2 shadow-sm ${
                  lockoutRemaining > 0 || isVerifying ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                }`}
              >
                <Unlock className="w-4 h-4" />
                <span>{lockoutRemaining > 0 ? `Terkunci (${lockoutRemaining}d)` : isVerifying ? 'Memverifikasi...' : 'Buka Kunci Layar'}</span>
              </button>

              {allowChangePin && (
                <button
                  type="button"
                  onClick={() => {
                    setIsChangingPin(true);
                    setErrorMessage('');
                  }}
                  className="text-xs text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 text-center py-1 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Ganti PIN Keamanan Kiosk</span>
                </button>
              )}
            </div>
          </form>
        ) : (
          /* Change PIN Mode */
          <form onSubmit={handleSaveNewPin} className="space-y-3">
            <div className="space-y-1">
              <label className="ui-label">
                PIN Lama Saat Ini:
              </label>
              <input
                type="password"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="PIN Lama (cth: 1234)"
                className="ui-input w-full font-mono"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="ui-label">
                PIN Baru (4-6 Angka):
              </label>
              <input
                type="password"
                maxLength={6}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                placeholder="PIN Baru"
                className="ui-input w-full font-mono"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="ui-label">
                Ulangi PIN Baru:
              </label>
              <input
                type="password"
                maxLength={6}
                value={confirmNewPin}
                onChange={(e) => setConfirmNewPin(e.target.value)}
                placeholder="Konfirmasi PIN Baru"
                className="ui-input w-full font-mono"
                required
              />
            </div>

            {errorMessage && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold text-center">
                {errorMessage}
              </div>
            )}

            {successMessage && (
              <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold text-center flex items-center justify-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-600" />
                <span>{successMessage}</span>
              </div>
            )}

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsChangingPin(false);
                  setErrorMessage('');
                }}
                className="flex-1 h-10 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium rounded-lg transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSavingPin}
                className="flex-1 h-10 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium text-xs rounded-lg shadow-sm transition-colors cursor-pointer"
              >
                {isSavingPin ? 'Menyimpan...' : 'Simpan PIN'}
              </button>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
