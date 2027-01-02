/** Names Chromium gives when the processor does the drawing. */
const SOFTWARE = /swiftshader|basic render|llvmpipe|softpipe|software/i;

type Canvas = Pick<HTMLCanvasElement, 'getContext'>;

/** Without a working graphics card the processor draws every frame, so things that never stop moving keep it busy. */
export function hasGraphicsCard(canvas: Canvas = document.createElement('canvas')) {
  try {
    const gl = canvas.getContext('webgl', { failIfMajorPerformanceCaveat: true }) as WebGLRenderingContext | null;
    if (!gl) return false;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return !SOFTWARE.test(name);
  } catch {
    return false;
  }
}

/** Set once, before the first screen is drawn. */
export const STILL_NAME = 'still-name';
