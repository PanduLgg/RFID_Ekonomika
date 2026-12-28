import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useToast, ToastItem, ToastType } from '../../context/ToastContext';
import { pushOverlay, popOverlay, isTopOverlay } from '../../lib/overlayStack';

interface TypeConfig {
  border: string;
  ringBg: string;
  iconBg: string;
  button: string;
  progressBar: string;
  stroke: string;
}

const TYPE_CONFIGS: Record<ToastType, TypeConfig> = {
  success: {
    border: 'border-emerald-200 dark:border-emerald-500/35',
    ringBg: 'bg-emerald-500/20',
    iconBg: 'bg-emerald-500/12 dark:bg-emerald-500/15',
    button:
      'bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white focus:ring-emerald-500/40',
    progressBar: 'bg-emerald-500',
    stroke: '#10b981',
  },
  error: {
    border: 'border-rose-200 dark:border-rose-500/35',
    ringBg: 'bg-rose-500/20',
    iconBg: 'bg-rose-500/12 dark:bg-rose-500/15',
    button:
      'bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500 text-white focus:ring-rose-500/40',
    progressBar: 'bg-rose-500',
    stroke: '#f43f5e',
  },
  warning: {
    border: 'border-amber-200 dark:border-amber-500/35',
    ringBg: 'bg-amber-500/20',
    iconBg: 'bg-amber-500/12 dark:bg-amber-500/15',
    button:
      'bg-amber-500 hover:bg-amber-600 dark:bg-amber-500 dark:hover:bg-amber-400 text-slate-950 focus:ring-amber-500/40',
    progressBar: 'bg-amber-500',
    stroke: '#f59e0b',
  },
  info: {
    border: 'border-blue-200 dark:border-blue-500/35',
    ringBg: 'bg-blue-500/20',
    iconBg: 'bg-blue-500/12 dark:bg-blue-500/15',
    button:
      'bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white focus:ring-blue-500/40',
    progressBar: 'bg-blue-500',
    stroke: '#3b82f6',
  },
};

const AnimatedStatusIcon: React.FC<{ type: ToastType; config: TypeConfig }> = ({
  type,
  config,
}) => {
  const wrapperAnim =
    type === 'error'
      ? 'animate-notif-error-shake'
      : type === 'warning'
        ? 'animate-notif-warning-pop'
        : '';

  return (
    <div
      className={`relative w-16 h-16 flex items-center justify-center ${wrapperAnim}`}
      aria-hidden="true"
    >
      <span
        className={`animate-notif-ring absolute inset-0 rounded-full ${config.ringBg}`}
      />
      <div
        className={`relative w-16 h-16 rounded-full flex items-center justify-center ${config.iconBg}`}
      >
        <svg className="w-14 h-14" viewBox="0 0 56 56" fill="none">
          <circle
            className="animate-notif-circle"
            cx="28"
            cy="28"
            r="24"
            stroke={config.stroke}
            strokeWidth="3.2"
            strokeLinecap="round"
            transform="rotate(-90 28 28)"
          />
          {type === 'success' && (
            <path
              className="animate-notif-check"
              d="M17.5 28.5L24.5 35.5L39 21"
              stroke={config.stroke}
              strokeWidth="3.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {type === 'error' && (
            <>
              <path
                className="animate-notif-cross-1"
                d="M20 20L36 36"
                stroke={config.stroke}
                strokeWidth="3.6"
                strokeLinecap="round"
              />
              <path
                className="animate-notif-cross-2"
                d="M36 20L20 36"
                stroke={config.stroke}
                strokeWidth="3.6"
                strokeLinecap="round"
              />
            </>
          )}
          {type === 'warning' && (
            <g className="animate-notif-excl-bounce">
              <path
                d="M28 17V31"
                stroke={config.stroke}
                strokeWidth="3.8"
                strokeLinecap="round"
              />
              <circle cx="28" cy="38.5" r="2.3" fill={config.stroke} />
            </g>
          )}
          {type === 'info' && (
            <g className="animate-notif-info-pop">
              <circle cx="28" cy="18.5" r="2.3" fill={config.stroke} />
              <path
                d="M28 25V39"
                stroke={config.stroke}
                strokeWidth="3.8"
                strokeLinecap="round"
              />
            </g>
          )}
        </svg>
      </div>
    </div>
  );
};

const NotificationModalCard: React.FC<{
  item: ToastItem;
  onDismiss: (id: string) => void;
}> = ({ item, onDismiss }) => {
  const config = TYPE_CONFIGS[item.type] || TYPE_CONFIGS.info;
  const duration = item.duration ?? 3500;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="crud-notif-title"
      aria-describedby={item.message ? 'crud-notif-message' : undefined}
      className={`relative w-full max-w-[360px] overflow-hidden rounded-2xl border shadow-2xl animate-notif-modal bg-white dark:bg-[#151F32] shadow-slate-900/15 dark:shadow-black/50 ${config.border}`}
    >
      {/* Close Button */}
      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label="Tutup notifikasi"
        className="absolute top-3 right-3 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 p-1.5 rounded-lg transition-colors cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>

      {/* Modal Body */}
      <div className="px-6 pt-7 pb-5 flex flex-col items-center text-center">
        <AnimatedStatusIcon type={item.type} config={config} />

        <h3
          id="crud-notif-title"
          className="mt-4 text-base font-bold text-slate-900 dark:text-white leading-snug break-words"
        >
          {item.title}
        </h3>

        {item.message && (
          <p
            id="crud-notif-message"
            className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed break-words"
          >
            {item.message}
          </p>
        )}

        <button
          type="button"
          onClick={() => onDismiss(item.id)}
          className={`mt-5 w-full h-10 px-4 rounded-lg text-sm font-semibold transition-colors cursor-pointer focus:outline-none focus:ring-2 ${config.button}`}
        >
          Mengerti
        </button>
      </div>

      {/* Auto-Dismiss Progress Indicator Bar */}
      {duration > 0 && (
        <div className="w-full h-1 bg-slate-100 dark:bg-slate-800/80 overflow-hidden">
          <div
            className={`h-full ${config.progressBar} animate-toast-progress`}
            style={{ animationDuration: `${duration}ms` }}
          />
        </div>
      )}
    </div>
  );
};

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useToast();
  const activeToast = toasts && toasts.length > 0 ? toasts[toasts.length - 1] : null;

  // Allow Escape key to dismiss active notification modal (highest priority in overlay stack)
  useEffect(() => {
    if (!activeToast) return;
    const overlayId = `toast-${activeToast.id}`;
    pushOverlay(overlayId);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTopOverlay(overlayId)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        dismissToast(activeToast.id);
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      popOverlay(overlayId);
    };
  }, [activeToast, dismissToast]);

  if (!activeToast) {
    return null;
  }

  const toastContent = (
    <div
      aria-label="Notifikasi Sistem"
      className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-900/45 dark:bg-slate-950/70 backdrop-blur-[2px] animate-notif-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          dismissToast(activeToast.id);
        }
      }}
    >
      <NotificationModalCard
        key={activeToast.id}
        item={activeToast}
        onDismiss={dismissToast}
      />
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(toastContent, document.body);
  }
  return toastContent;
};
