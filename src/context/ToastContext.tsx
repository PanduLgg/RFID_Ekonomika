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

const DEFAULT_DURATION = 3500;
const DUPLICATE_BURST_WINDOW_MS = 250;
const VALID_TOAST_TYPES: ReadonlySet<string> = new Set(['success', 'error', 'warning', 'info']);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, NodeJS.Timeout>>(new Map());
  const lastToastMetaRef = useRef<{
    id: string;
    timestamp: number;
    hasRichContent: boolean;
  } | null>(null);

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((timer) => clearTimeout(timer));
    timersRef.current.clear();
  }, []);

  // Safe dismiss helper with timer cleanup
  const dismissToast = useCallback(
    (id: string) => {
      const existingTimer = timersRef.current.get(id);
      if (existingTimer) {
        clearTimeout(existingTimer);
        timersRef.current.delete(id);
      }
      if (lastToastMetaRef.current?.id === id) {
        lastToastMetaRef.current = null;
      }
      setToasts((prev) => prev.filter((item) => item.id !== id));
    },
    []
  );

  // Clear all timers on unmount to prevent leaks
  useEffect(() => {
    return () => {
      clearAllTimers();
    };
  }, [clearAllTimers]);

  // Base showToast implementation: single active centered modal with burst deduplication
  const showToast = useCallback(
    (options: ToastOptions | string, message?: string): string => {
      const now = Date.now();
      const isPlainStringCall = typeof options === 'string';
      const isSecondArgType = isPlainStringCall && Boolean(message && VALID_TOAST_TYPES.has(message));

      // Guard against duplicate legacy string showToast() firing right after a structured toast.*()
      const lastMeta = lastToastMetaRef.current;
      if (
        isPlainStringCall &&
        lastMeta &&
        lastMeta.hasRichContent &&
        now - lastMeta.timestamp <= DUPLICATE_BURST_WINDOW_MS
      ) {
        return lastMeta.id;
      }

      const id = 'toast_' + now + '_' + Math.random().toString(36).substring(2, 7);

      let item: ToastItem;
      if (isPlainStringCall) {
        item = {
          id,
          type: isSecondArgType ? (message as ToastType) : 'success',
          title: options,
          message: isSecondArgType ? undefined : message || undefined,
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

      // Enforce single active notification: replace previous modal & clear old timers
      clearAllTimers();
      lastToastMetaRef.current = {
        id,
        timestamp: now,
        hasRichContent: !isPlainStringCall && Boolean(item.message),
      };
      setToasts([item]);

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
    [clearAllTimers, dismissToast]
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
