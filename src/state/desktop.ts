// The desktop game (desktop/, an Electron window around this same site): its window speaks to
// the game through this bridge, made by desktop/preload.cjs. On the website it isn't there.

export interface DesktopBridge {
  /** The desktop window's own version (it rarely changes: the game inside updates itself). */
  version: string;
  full(): boolean;
  setFull(on: boolean): void;
  onFull(f: (on: boolean) => void): () => void;
  startFull(): boolean;
  setStartFull(on: boolean): void;
  quit(): void;
}

export const desktop = (): DesktopBridge | null =>
  (typeof window !== "undefined" && (window as { mmamDesktop?: DesktopBridge }).mmamDesktop) || null;
