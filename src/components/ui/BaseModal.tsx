import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { pushOverlay, popOverlay, isTopOverlay, getOverlayIndex } from '../../lib/overlayStack';

export type BaseModalSize = 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl' | '6xl';

export interface BaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  size?: BaseModalSize;
  footer?: React.ReactNode;
  headerExtra?: React.ReactNode;
  closeOnBackdrop?: boolean;
  bodyClassName?: string;
  children: React.ReactNode;
}

const SIZE_CLASSES: Record<BaseModalSize, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
  '3xl': 'max-w-3xl',
  '4xl': 'max-w-4xl',
  '5xl': 'max-w-5xl',
  '6xl': 'max-w-6xl'
};

export const BaseModal: React.FC<BaseModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  size = 'lg',
  footer,
  headerExtra,
  closeOnBackdrop = true,
  bodyClassName,
  children
}) => {
  const reactId = useId();
  const overlayId = `base-modal-${reactId}`;
  const titleId = `base-modal-title-${reactId}`;
  const bodyRef = useRef<HTMLDivElement>(null);
  const [stackDepth, setStackDepth] = useState(0);

  // Register in overlayStack (manages Escape key & global scroll lock safely for nested modals)
  useEffect(() => {
    if (!isOpen) return;
    pushOverlay(overlayId);
    setStackDepth(Math.max(0, getOverlayIndex(overlayId)));

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTopOverlay(overlayId)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      popOverlay(overlayId);
    };
  }, [isOpen, onClose, overlayId]);

  // Reset modal internal scroll to top whenever opened (background page scroll stays untouched)
  useEffect(() => {
    if (isOpen && bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const computedZIndex = 100 + stackDepth * 10;

  const modalContent = (
    <div
      style={{ zIndex: computedZIndex }}
      className="fixed inset-0 flex items-center justify-center p-3 sm:p-4 bg-slate-900/55 dark:bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={(e) => {
        if (closeOnBackdrop && e.target === e.currentTarget) {
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className={`w-full ${SIZE_CLASSES[size] || 'max-w-lg'} bg-white dark:bg-[#151F32] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-150`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0 pr-2">
            {icon && (
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200/60 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                {icon}
              </div>
            )}
            <div className="min-w-0">
              <h3 id={titleId} className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight truncate">
                {title}
              </h3>
              {subtitle && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {headerExtra}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
              title="Tutup (Esc)"
              aria-label="Tutup modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div
          ref={bodyRef}
          className={
            bodyClassName ??
            'px-5 sm:px-6 py-5 overflow-y-auto space-y-4 text-slate-700 dark:text-slate-300 custom-scrollbar flex-1'
          }
        >
          {children}
        </div>

        {/* Sticky Footer */}
        {footer && (
          <div className="px-5 sm:px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 flex items-center justify-end gap-3 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
