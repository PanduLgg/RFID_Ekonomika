import React, { createContext, useContext, useState, useRef, useCallback, useEffect, useMemo } from 'react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
  duration?: number;
}

export type ToastOptions = Omit<ToastItem, 'id'>;

export interface ToastHelpers {
  success: (title: string, message?: string, duration?: number) => string;
  error: (title: string, message?: string, duration?: number) => string;
  warning: (title: string, message?: string, duration?: number) => string;
  info: (title: string, message?: string, duration?: number) => string;
}

export interface ToastContextType {
  toasts: ToastItem[];
  showToast: (options: ToastOptions | string, message?: string) => string;
  toast: ToastHelpers;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

const MAX_TOASTS = 3;
const DEFAULT_DURATION = 3500;

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, NodeJS.Timeout>>(new Map());

  // Safe dismiss helper with timer cleanup
  const dismissToast = useCallback((id: string) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Clear all timers on unmount to prevent leaks
  useEffect(() => {
    return () => {
      timersRef.current.forEach((timer) => clearTimeout(timer));
      timersRef.current.clear();
    };
  }, []);

  // Base showToast implementation supporting both object and string parameters
  const showToast = useCallback(
    (options: ToastOptions | string, message?: string): string => {
      const id = 'toast_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);

      let item: ToastItem;
      if (typeof options === 'string') {
        item = {
          id,
          type: 'success',
          title: options,
          message: message || undefined,
          duration: DEFAULT_DURATION,
        };
      } else {
        item = {
          id,
          type: options.type || 'info',
          title: options.title,
          message: options.message || message,
          duration: options.duration ?? DEFAULT_DURATION,
        };
      }

      setToasts((prev) => {
        // Enforce max 3 toasts: remove oldest ones if limit reached
        if (prev.length >= MAX_TOASTS) {
          const excess = prev.slice(0, prev.length - MAX_TOASTS + 1);
          excess.forEach((t) => {
            const timer = timersRef.current.get(t.id);
            if (timer) {
              clearTimeout(timer);
              timersRef.current.delete(t.id);
            }
          });
          const remaining = prev.slice(prev.length - MAX_TOASTS + 1);
          return [...remaining, item];
        }
        return [...prev, item];
      });

      // Schedule auto-dismiss
      const duration = item.duration ?? DEFAULT_DURATION;
      if (duration > 0) {
        const timer = setTimeout(() => {
          dismissToast(id);
        }, duration);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    [dismissToast]
  );

  // Ergonomic shortcut helpers
  const toastHelpers = useMemo<ToastHelpers>(
    () => ({
      success: (title: string, message?: string, duration?: number) =>
        showToast({ type: 'success', title, message, duration }),
      error: (title: string, message?: string, duration?: number) =>
        showToast({ type: 'error', title, message, duration }),
      warning: (title: string, message?: string, duration?: number) =>
        showToast({ type: 'warning', title, message, duration }),
      info: (title: string, message?: string, duration?: number) =>
        showToast({ type: 'info', title, message, duration }),
    }),
    [showToast]
  );

  const contextValue = useMemo<ToastContextType>(
    () => ({
      toasts,
      showToast,
      toast: toastHelpers,
      dismissToast,
    }),
    [toasts, showToast, toastHelpers, dismissToast]
  );

  return <ToastContext.Provider value={contextValue}>{children}</ToastContext.Provider>;
};

export const useToast = (): ToastContextType => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};
