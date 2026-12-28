import React, { Component, ReactNode, ErrorInfo } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  public override state: State = {
    hasError: false
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public override componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  public handleReset = () => {
    this.setState({ hasError: false, error: undefined });
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-screen bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-zinc-100 flex items-center justify-center p-4">
          <div className="max-w-xl w-full p-8 text-center space-y-4 bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-xl">
            <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {this.props.fallbackTitle || 'Gagal Memuat Komponen'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-md mx-auto">
                Terjadi kendala saat memproses data pada tampilan ini. Silakan coba segarkan kembali.
              </p>
              {this.state.error?.message && (
                <p className="text-[11px] font-mono text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 p-2.5 rounded-lg mt-3 border border-rose-200 dark:border-rose-900/50 break-words text-left">
                  {this.state.error.message}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={this.handleReset}
                className="h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-2 shadow-xs cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Coba Lagi / Segarkan</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const confirmed = window.confirm(
                    'PERINGATAN: Reset Cache akan menghapus seluruh cache lokal termasuk antrean presensi offline yang belum tersinkronisasi ke Cloud. Lanjutkan?'
                  );
                  if (!confirmed) return;
                  try {
                    localStorage.clear();
                  } catch {}
                  window.location.reload();
                }}
                className="h-10 px-4 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <span>Reset Cache & Muat Ulang</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
