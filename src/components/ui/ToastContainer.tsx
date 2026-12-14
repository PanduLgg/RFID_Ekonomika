import React from 'react';
import { CheckCircle2, XCircle, AlertTriangle, Info, X } from 'lucide-react';
import { useToast, ToastItem, ToastType } from '../../context/ToastContext';

interface TypeConfig {
  border: string;
  strip: string;
  iconBg: string;
  iconColor: string;
  progressBar: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const TYPE_CONFIGS: Record<ToastType, TypeConfig> = {
  success: {
    border: 'border-emerald-200 dark:border-emerald-500/35',
    strip: 'bg-emerald-500',
    iconBg: 'bg-emerald-500/15',
    iconColor: 'text-emerald-600 dark:text-emerald-400',
    progressBar: 'bg-emerald-500',
    Icon: CheckCircle2,
  },
  error: {
    border: 'border-rose-200 dark:border-rose-500/35',
    strip: 'bg-rose-500',
    iconBg: 'bg-rose-500/15',
    iconColor: 'text-rose-600 dark:text-rose-400',
    progressBar: 'bg-rose-500',
    Icon: XCircle,
  },
  warning: {
    border: 'border-amber-200 dark:border-amber-500/35',
    strip: 'bg-amber-500',
    iconBg: 'bg-amber-500/15',
    iconColor: 'text-amber-600 dark:text-amber-400',
    progressBar: 'bg-amber-500',
    Icon: AlertTriangle,
  },
  info: {
    border: 'border-blue-200 dark:border-blue-500/35',
    strip: 'bg-blue-500',
    iconBg: 'bg-blue-500/15',
    iconColor: 'text-blue-600 dark:text-blue-400',
    progressBar: 'bg-blue-500',
    Icon: Info,
  },
};

const ToastCard: React.FC<{
  item: ToastItem;
  onDismiss: (id: string) => void;
}> = ({ item, onDismiss }) => {
  const config = TYPE_CONFIGS[item.type] || TYPE_CONFIGS.info;
  const { Icon } = config;
  const duration = item.duration ?? 3500;

  return (
    <div
      role="alert"
      aria-live="polite"
      className={`pointer-events-auto relative overflow-hidden rounded-xl shadow-2xl border backdrop-blur-md transition-all animate-toast-slide-in bg-white/95 dark:bg-[#151F32]/95 shadow-slate-900/10 dark:shadow-black/40 ${config.border}`}
    >
      {/* Semantic Left Accent Strip (3px) */}
      <div className={`absolute left-0 top-0 bottom-0 w-[3px] ${config.strip}`} />

      {/* Card Body */}
      <div className="pl-4 pr-3 py-3 flex items-start gap-3">
        {/* Soft Icon Container */}
        <div
          className={`shrink-0 w-8 h-8 rounded-lg flex items-center justify-center mt-0.5 ${config.iconBg} ${config.iconColor}`}
        >
          <Icon className="w-4 h-4" />
        </div>

        {/* Text Details */}
        <div className="flex-1 min-w-0 pr-1">
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug break-words">
            {item.title}
          </div>
          {item.message && (
            <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed break-words">
              {item.message}
            </div>
          )}
        </div>

        {/* Close Button */}
        <button
          type="button"
          onClick={() => onDismiss(item.id)}
          aria-label="Tutup notifikasi"
          className="shrink-0 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1 rounded-lg transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Auto-Dismiss Progress Indicator Bar (2.5px) */}
      {duration > 0 && (
        <div className="w-full h-[2.5px] bg-slate-100 dark:bg-slate-800/80 overflow-hidden">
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

  if (!toasts || toasts.length === 0) {
    return null;
  }

  return (
    <div
      aria-label="Notifikasi Sistem"
      className="fixed top-16 inset-x-4 sm:inset-x-auto sm:top-20 sm:right-6 sm:w-[360px] z-[60] flex flex-col gap-2.5 pointer-events-none"
    >
      {toasts.map((toast) => (
        <ToastCard key={toast.id} item={toast} onDismiss={dismissToast} />
      ))}
    </div>
  );
};
