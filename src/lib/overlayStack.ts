/**
 * Lightweight LIFO stack of open modals, dialogs, and interactive overlays.
 * Ensures that pressing `Escape` only closes the topmost overlay, coordinates
 * global scroll locking safely across nested modals, and allows global keyboard
 * listeners (like Kiosk/RFID scanners) to detect open overlays.
 */
const activeOverlayIds: string[] = [];

function syncScrollLock(): void {
  if (typeof document === 'undefined') return;
  if (activeOverlayIds.length > 0) {
    document.documentElement.setAttribute('data-modal-open', 'true');
    document.body.style.overflow = 'hidden';
  } else {
    document.documentElement.removeAttribute('data-modal-open');
    document.body.style.overflow = '';
  }
}

export function pushOverlay(id: string): void {
  const existingIdx = activeOverlayIds.indexOf(id);
  if (existingIdx !== -1) {
    activeOverlayIds.splice(existingIdx, 1);
  }
  activeOverlayIds.push(id);
  syncScrollLock();
}

export function popOverlay(id: string): void {
  const existingIdx = activeOverlayIds.indexOf(id);
  if (existingIdx !== -1) {
    activeOverlayIds.splice(existingIdx, 1);
  }
  syncScrollLock();
}

export function isTopOverlay(id: string): boolean {
  return activeOverlayIds.length > 0 && activeOverlayIds[activeOverlayIds.length - 1] === id;
}

export function getOverlayIndex(id: string): number {
  return activeOverlayIds.indexOf(id);
}

export function hasOpenOverlays(): boolean {
  return activeOverlayIds.length > 0;
}
