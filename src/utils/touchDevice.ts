/**
 * Pure touch-device detection & reduced-motion utilities.
 *
 * Strictly activates ONLY on touch-primary devices (smartphones & tablets)
 * that have no fine pointer (mouse/trackpad) available:
 *   `(hover: none) and (pointer: coarse)` AND NOT `(any-pointer: fine)`
 *
 * Touchscreen laptops report `(any-pointer: fine)` = true (trackpad/mouse),
 * so they remain exclusively on mouse-driven interactive behavior.
 */

export const TOUCH_COARSE_NO_HOVER_QUERY = '(hover: none) and (pointer: coarse)';
export const ANY_FINE_POINTER_QUERY = '(any-pointer: fine)';
export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export interface MediaQueryLike {
  matches: boolean;
  addEventListener?: (type: 'change', listener: () => void) => void;
  removeEventListener?: (type: 'change', listener: () => void) => void;
  addListener?: (listener: () => void) => void;
  removeListener?: (listener: () => void) => void;
}

export type MatchMediaFn = (query: string) => MediaQueryLike;

function resolveMatchMedia(customFn?: MatchMediaFn): MatchMediaFn | null {
  if (customFn) return customFn;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia.bind(window);
  }
  return null;
}

/**
 * Returns true ONLY for pure touch devices (phones & tablets).
 * Strictly returns false for desktops, laptops, and touchscreen laptops.
 */
export function isPureTouchDevice(matchMediaFn?: MatchMediaFn): boolean {
  const mm = resolveMatchMedia(matchMediaFn);
  if (!mm) return false;

  const isCoarseNoHover = Boolean(mm(TOUCH_COARSE_NO_HOVER_QUERY)?.matches);
  const hasAnyFinePointer = Boolean(mm(ANY_FINE_POINTER_QUERY)?.matches);

  return isCoarseNoHover && !hasAnyFinePointer;
}

/**
 * Returns true when the user or OS has requested reduced motion.
 */
export function prefersReducedMotion(matchMediaFn?: MatchMediaFn): boolean {
  const mm = resolveMatchMedia(matchMediaFn);
  if (!mm) return false;
  return Boolean(mm(REDUCED_MOTION_QUERY)?.matches);
}

function addMediaChangeListener(
  mql: MediaQueryLike,
  handler: () => void
): () => void {
  if (typeof mql.addEventListener === 'function') {
    mql.addEventListener('change', handler);
    return () => {
      mql.removeEventListener?.('change', handler);
    };
  }
  if (typeof mql.addListener === 'function') {
    mql.addListener(handler);
    return () => {
      mql.removeListener?.(handler);
    };
  }
  return () => {};
}

/**
 * Subscribes to dynamic pointer/hover capability changes (e.g., attaching/detaching
 * a Bluetooth mouse or keyboard trackpad on a tablet).
 */
export function subscribePureTouchDevice(
  onChange: (isPureTouch: boolean) => void,
  matchMediaFn?: MatchMediaFn
): () => void {
  const mm = resolveMatchMedia(matchMediaFn);
  if (!mm) return () => {};

  const coarseQuery = mm(TOUCH_COARSE_NO_HOVER_QUERY);
  const fineQuery = mm(ANY_FINE_POINTER_QUERY);

  const handleUpdate = () => {
    onChange(Boolean(coarseQuery?.matches && !fineQuery?.matches));
  };

  const cleanupCoarse = addMediaChangeListener(coarseQuery, handleUpdate);
  const cleanupFine = addMediaChangeListener(fineQuery, handleUpdate);

  return () => {
    cleanupCoarse();
    cleanupFine();
  };
}

/**
 * Subscribes to `(prefers-reduced-motion: reduce)` changes.
 */
export function subscribeReducedMotion(
  onChange: (reduced: boolean) => void,
  matchMediaFn?: MatchMediaFn
): () => void {
  const mm = resolveMatchMedia(matchMediaFn);
  if (!mm) return () => {};

  const motionQuery = mm(REDUCED_MOTION_QUERY);
  const handleUpdate = () => {
    onChange(Boolean(motionQuery?.matches));
  };

  return addMediaChangeListener(motionQuery, handleUpdate);
}
