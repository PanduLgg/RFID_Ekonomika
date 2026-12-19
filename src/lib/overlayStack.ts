/**
 * Lightweight LIFO stack of open modals, dialogs, and interactive overlays.
 * Ensures that pressing `Escape` only closes the topmost overlay and allows
 * global keyboard listeners (like Kiosk/RFID scanners) to detect open overlays.
 */
const activeOverlayIds: string[] = [];

export function pushOverlay(id: string): void {
  const existingIdx = activeOverlayIds.indexOf(id);
  if (existingIdx !== -1) {
    activeOverlayIds.splice(existingIdx, 1);
  }
  activeOverlayIds.push(id);
}

export function popOverlay(id: string): void {
  const existingIdx = activeOverlayIds.indexOf(id);
  if (existingIdx !== -1) {
    activeOverlayIds.splice(existingIdx, 1);
  }
}

export function isTopOverlay(id: string): boolean {
  return activeOverlayIds.length > 0 && activeOverlayIds[activeOverlayIds.length - 1] === id;
}

export function hasOpenOverlays(): boolean {
  return activeOverlayIds.length > 0;
}
