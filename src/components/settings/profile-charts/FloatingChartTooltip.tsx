import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChartPalette } from '../../../hooks/useChartTheme';

export interface TooltipState {
  visible: boolean;
  content: React.ReactNode;
}

/**
 * Hook untuk floating tooltip beranimasi halus (lerped pointer tracking + smart viewport flip).
 */
export function useFloatingTooltip() {
  const [tooltip, setTooltip] = useState<TooltipState>({ visible: false, content: null });
  const elRef = useRef<HTMLDivElement | null>(null);
  const posRef = useRef({ active: false, tx: 0, ty: 0, cx: 0, cy: 0, rafId: 0 });

  const computeTarget = useCallback((clientX: number, clientY: number) => {
    const rect = elRef.current?.getBoundingClientRect();
    const w = rect?.width || 210;
    const h = rect?.height || 96;
    const margin = 12;

    const tx = Math.max(margin, Math.min(window.innerWidth - w - margin, clientX - w / 2));
    let ty = clientY - h - 14;
    if (ty < margin) {
      ty = clientY + 18;
    }
    return { tx, ty };
  }, []);

  const tick = useCallback(() => {
    const p = posRef.current;
    p.cx += (p.tx - p.cx) * 0.24;
    p.cy += (p.ty - p.cy) * 0.24;

    if (elRef.current) {
      elRef.current.style.transform = `translate3d(${p.cx.toFixed(1)}px, ${p.cy.toFixed(1)}px, 0)`;
    }

    if (p.active || Math.abs(p.tx - p.cx) > 0.35 || Math.abs(p.ty - p.cy) > 0.35) {
      p.rafId = requestAnimationFrame(tick);
    } else {
      p.rafId = 0;
    }
  }, []);

  const show = useCallback(
    (e: React.MouseEvent, content: React.ReactNode) => {
      const p = posRef.current;
      const { tx, ty } = computeTarget(e.clientX, e.clientY);
      if (!p.active) {
        p.cx = tx;
        p.cy = ty + 6;
      }
      p.tx = tx;
      p.ty = ty;
      p.active = true;
      setTooltip({ visible: true, content });
      if (!p.rafId) {
        p.rafId = requestAnimationFrame(tick);
      }
    },
    [computeTarget, tick]
  );

  const move = useCallback(
    (e: React.MouseEvent) => {
      const p = posRef.current;
      if (!p.active) return;
      const { tx, ty } = computeTarget(e.clientX, e.clientY);
      p.tx = tx;
      p.ty = ty;
      if (!p.rafId) {
        p.rafId = requestAnimationFrame(tick);
      }
    },
    [computeTarget, tick]
  );

  const hide = useCallback(() => {
    posRef.current.active = false;
    setTooltip((prev) => (prev.visible ? { ...prev, visible: false } : prev));
  }, []);

  useEffect(() => {
    return () => {
      if (posRef.current.rafId) {
        cancelAnimationFrame(posRef.current.rafId);
      }
    };
  }, []);

  return { tooltip, elRef, show, move, hide };
}

interface FloatingChartTooltipProps {
  tooltip: TooltipState;
  elRef: React.RefObject<HTMLDivElement | null>;
  palette: ChartPalette;
}

export const FloatingChartTooltip: React.FC<FloatingChartTooltipProps> = ({
  tooltip,
  elRef,
  palette
}) => {
  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={elRef}
      role="tooltip"
      className="fixed top-0 left-0 pointer-events-none z-[120] rounded-xl p-3 text-xs min-w-[185px] max-w-[270px] backdrop-blur-md transition-opacity duration-200"
      style={{
        opacity: tooltip.visible ? 1 : 0,
        backgroundColor: palette.tooltipBg,
        border: `1px solid ${palette.tooltipBorder}`,
        color: palette.text,
        boxShadow:
          palette.mode === 'dark'
            ? '0 16px 36px -10px rgba(0, 0, 0, 0.55)'
            : '0 14px 30px -8px rgba(15, 23, 42, 0.16)',
        willChange: 'transform, opacity'
      }}
    >
      {tooltip.content}
    </div>,
    document.body
  );
};
