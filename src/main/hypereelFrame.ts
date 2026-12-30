// HypeTrim 9:16 reframing helpers (pure - no electron imports, unit-testable).
//
// The saved LIVE Studio composition gives a normalized 0..1 focus point per
// axis. Horizontal focus alone cannot reproduce every vertical composition:
// a webcam parked at the bottom of the 9:16 scene, or content stacked high on
// the frame, needs the crop/overlay biased vertically too. These helpers turn
// the focus points into ffmpeg crop/overlay expressions; values within a small
// dead zone of center keep the classic centered framing.

const DEAD_ZONE = 0.03;

function posExpr(value: unknown, outer: string, inner: string, centered: string): string {
  const v = Number(value);
  if (!Number.isFinite(v) || Math.abs(v - 0.5) <= DEAD_ZONE) return centered;
  return `clip(${outer}*${v.toFixed(3)}-${inner}/2\\,0\\,${outer}-${inner})`;
}

export interface HypereelFrameExpressions {
  /** x offset for `crop=1080:1920:x:y` in 'center' (Action Center Zoom) mode. */
  cropX: string;
  /** y offset for `crop=1080:1920:x:y`; only matters when the source is taller than 9:16. */
  cropY: string;
  /** x position for the foreground `overlay=` in 'blur' (Blurred Backdrop) mode. */
  overlayX: string;
  /** y position for the foreground `overlay=` in 'blur' mode. */
  overlayY: string;
}

export function hypereelFrameExpressions(focusX?: number, focusY?: number): HypereelFrameExpressions {
  return {
    cropX: posExpr(focusX, 'in_w', '1080', '(in_w-1080)/2'),
    cropY: posExpr(focusY, 'in_h', '1920', '(in_h-1920)/2'),
    overlayX: posExpr(focusX, 'W', 'w', '(W-w)/2'),
    overlayY: posExpr(focusY, 'H', 'h', '(H-h)/2')
  };
}
