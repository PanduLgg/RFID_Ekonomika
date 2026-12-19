import React, { createContext, useContext, useState, useRef, useCallback, useMemo, useEffect } from 'react';

export type ConfirmVariant = 'danger' | 'warning' | 'info';

export interface ConfirmOptions {
  title: string;
  message: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ConfirmVariant;
  /** Optional typed-confirmation phrase for high-risk destructive actions (e.g. "KONFIRMASI") */
  requireTypedText?: string;
}

export interface ActiveConfirmRequest extends ConfirmOptions {
  id: string;
}

export interface ConfirmContextType {
  activeConfirm: ActiveConfirmRequest | null;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  resolveConfirm: (accepted: boolean) => void;
}

const ConfirmContext = createContext<ConfirmContextType | undefined>(undefined);

export const ConfirmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeConfirm, setActiveConfirm] = useState<ActiveConfirmRequest | null>(null);
  const resolverRef = useRef<((value: boolean) => void) | null>(null);

  const resolveConfirm = useCallback((accepted: boolean) => {
    const resolver = resolverRef.current;
    resolverRef.current = null;
    setActiveConfirm(null);
    if (resolver) {
      resolver(accepted);
    }
  }, []);

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    // If an older confirm dialog is somehow still open, cancel it cleanly first
    if (resolverRef.current) {
      resolverRef.current(false);
      resolverRef.current = null;
    }

    const id = `confirm_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    setActiveConfirm({
      id,
      variant: 'danger',
      confirmLabel: 'Ya, Lanjutkan',
      cancelLabel: 'Batal',
      ...options,
    });

    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
    });
  }, []);

  // Ensure pending promises settle cleanly on unmount
  useEffect(() => {
    return () => {
      if (resolverRef.current) {
        resolverRef.current(false);
        resolverRef.current = null;
      }
    };
  }, []);

  const value = useMemo<ConfirmContextType>(
    () => ({
      activeConfirm,
      confirm,
      resolveConfirm,
    }),
    [activeConfirm, confirm, resolveConfirm]
  );

  return <ConfirmContext.Provider value={value}>{children}</ConfirmContext.Provider>;
};

export const useConfirm = (): { confirm: (options: ConfirmOptions) => Promise<boolean> } => {
  const context = useContext(ConfirmContext);
  if (!context) {
    throw new Error('useConfirm must be used within a ConfirmProvider');
  }
  return { confirm: context.confirm };
};

export const useConfirmInternal = (): ConfirmContextType => {
  const context = useContext(ConfirmContext);
  if (!context) {
    throw new Error('useConfirmInternal must be used within a ConfirmProvider');
  }
  return context;
};
