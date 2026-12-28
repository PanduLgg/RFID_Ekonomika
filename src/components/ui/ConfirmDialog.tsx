import React, { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Trash2, Info, X } from 'lucide-react';
import { useConfirmInternal, ConfirmVariant } from '../../context/ConfirmContext';
import { pushOverlay, popOverlay, isTopOverlay } from '../../lib/overlayStack';

interface VariantStyle {
  iconWrap: string;
  confirmBtn: string;
  icon: React.ReactNode;
}

const VARIANT_STYLES: Record<ConfirmVariant, VariantStyle> = {
  danger: {
    iconWrap:
      'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/40',
    confirmBtn:
      'bg-rose-600 hover:bg-rose-700 text-white focus:ring-rose-500/40',
    icon: <Trash2 className="w-5 h-5" />,
  },
  warning: {
    iconWrap:
      'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800/40',
    confirmBtn:
      'bg-amber-500 hover:bg-amber-600 text-slate-950 focus:ring-amber-500/40',
    icon: <AlertTriangle className="w-5 h-5" />,
  },
  info: {
    iconWrap:
      'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800/40',
    confirmBtn:
      'bg-blue-600 hover:bg-blue-700 text-white focus:ring-blue-500/40',
    icon: <Info className="w-5 h-5" />,
  },
};

export const ConfirmDialog: React.FC = () => {
  const { activeConfirm, resolveConfirm } = useConfirmInternal();
  const [typedText, setTypedText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTypedText('');
    if (activeConfirm?.requireTypedText) {
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [activeConfirm?.id, activeConfirm?.requireTypedText]);

  useEffect(() => {
    if (!activeConfirm) return;
    const overlayId = `confirm-dialog-${activeConfirm.id}`;
    pushOverlay(overlayId);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTopOverlay(overlayId)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        resolveConfirm(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      popOverlay(overlayId);
    };
  }, [activeConfirm, resolveConfirm]);

  if (!activeConfirm) return null;

  const variant: ConfirmVariant = activeConfirm.variant || 'danger';
  const style = VARIANT_STYLES[variant];
  const requiredPhrase = activeConfirm.requireTypedText?.trim();
  const isConfirmDisabled = Boolean(
    requiredPhrase && typedText.trim().toUpperCase() !== requiredPhrase.toUpperCase()
  );

  const dialogContent = (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="app-confirm-title"
      aria-describedby="app-confirm-message"
      className="fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-notif-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          resolveConfirm(false);
        }
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#151F32] text-slate-900 dark:text-slate-100 p-6 flex flex-col gap-4 animate-notif-modal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${style.iconWrap}`}>
              {style.icon}
            </div>
            <h3
              id="app-confirm-title"
              className="text-base sm:text-lg font-bold tracking-tight leading-snug text-slate-900 dark:text-white break-words"
            >
              {activeConfirm.title}
            </h3>
          </div>

          <button
            type="button"
            onClick={() => resolveConfirm(false)}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            title="Batal"
            aria-label="Tutup dialog konfirmasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Message */}
        <div id="app-confirm-message" className="space-y-2">
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line break-words">
            {activeConfirm.message}
          </p>
          {activeConfirm.description && (
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl p-3">
              {activeConfirm.description}
            </p>
          )}
        </div>

        {/* Optional Typed Confirmation Input for High-Risk Destructive Actions */}
        {requiredPhrase && (
          <div className="space-y-1.5 pt-1">
            <label
              htmlFor="app-confirm-typed-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Ketik <span className="font-mono font-bold text-rose-600 dark:text-rose-400">{requiredPhrase}</span> untuk melanjutkan:
            </label>
            <input
              id="app-confirm-typed-input"
              ref={inputRef}
              type="text"
              value={typedText}
              onChange={(e) => setTypedText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !isConfirmDisabled) {
                  e.preventDefault();
                  resolveConfirm(true);
                }
              }}
              placeholder={requiredPhrase}
              className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 text-sm font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/40 focus:border-rose-500"
              autoComplete="off"
            />
          </div>
        )}

        {/* Action Footer */}
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => resolveConfirm(false)}
            className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium transition-colors cursor-pointer"
          >
            {activeConfirm.cancelLabel || 'Batal'}
          </button>
          <button
            type="button"
            disabled={isConfirmDisabled}
            onClick={() => resolveConfirm(true)}
            className={`h-10 px-4 rounded-lg text-sm font-semibold shadow-sm transition-colors cursor-pointer focus:outline-none focus:ring-2 disabled:opacity-45 disabled:cursor-not-allowed ${style.confirmBtn}`}
          >
            {activeConfirm.confirmLabel || 'Ya, Lanjutkan'}
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(dialogContent, document.body);
  }
  return dialogContent;
};
