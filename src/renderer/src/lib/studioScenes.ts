// Bragbolt LIVE Studio - scene & source layout model.
// All layer rectangles are normalized (0..1) relative to the canvas, and every
// scene stores independent 16:9 (landscape) and 9:16 (vertical / HypeReel)
// compositions so a creator's broadcast and vertical layouts persist separately.

export type StudioAspect = 'landscape' | 'vertical';
export type StudioCanvasMode = StudioAspect | 'dual';
export type StudioLayerKind = 'screen' | 'webcam' | 'image' | 'text';

export interface StudioRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface StudioLayer {
  id: string;
  kind: StudioLayerKind;
  name: string;
  visible: boolean;
  locked: boolean;
  landscape: StudioRect;
  vertical: StudioRect;
  text?: string;
  color?: string;
  src?: string;
  mirror?: boolean;
}

export interface StudioScene {
  id: string;
  name: string;
  preset: boolean;
  layers: StudioLayer[];
}

export interface StudioLayout {
  version: 1;
  canvasMode: StudioCanvasMode;
  activeSceneId: string;
  scenes: StudioScene[];
}

export const STUDIO_LAYOUT_KEY = 'hd_studio_layout_v1';

const FULL: StudioRect = { x: 0, y: 0, w: 1, h: 1 };
const WIDE_TEXT: StudioRect = { x: 0.1, y: 0.38, w: 0.8, h: 0.24 };
const TALL_TEXT: StudioRect = { x: 0.08, y: 0.4, w: 0.84, h: 0.2 };
const WEBCAM_LANDSCAPE: StudioRect = { x: 0.72, y: 0.68, w: 0.24, h: 0.32 };
const WEBCAM_VERTICAL: StudioRect = { x: 0.6, y: 0.72, w: 0.36, h: 0.28 };

let counter = 0;
export function studioId(prefix: string): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}_${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clampRect(rect: StudioRect): StudioRect {
  const w = clamp(rect.w, 0.02, 1);
  const h = clamp(rect.h, 0.02, 1);
  return {
    w,
    h,
    x: clamp(rect.x, 0, 1 - w),
    y: clamp(rect.y, 0, 1 - h)
  };
}

function layer(
  kind: StudioLayerKind,
  name: string,
  landscape: StudioRect,
  vertical: StudioRect,
  extra: Partial<StudioLayer> = {}
): StudioLayer {
  return {
    id: studioId(kind),
    kind,
    name,
    visible: true,
    locked: false,
    landscape: clampRect(landscape),
    vertical: clampRect(vertical),
    ...extra
  };
}

function scene(id: string, name: string, layers: StudioLayer[]): StudioScene {
  return { id, name, preset: true, layers };
}

export function defaultStudioLayout(): StudioLayout {
  return {
    version: 1,
    canvasMode: 'landscape',
    activeSceneId: 'scene_gameplay',
    scenes: [
      scene('scene_gameplay', 'Gameplay', [
        layer('screen', 'Screen / Game Capture', FULL, FULL)
      ]),
      scene('scene_starting', 'Starting Soon', [
        layer('screen', 'Screen / Game Capture', FULL, FULL, { visible: false }),
        layer('text', 'Custom Text', WIDE_TEXT, TALL_TEXT, { text: 'STARTING SOON', color: '#22d3ee' })
      ]),
      scene('scene_brb', 'BRB', [
        layer('screen', 'Screen / Game Capture', FULL, FULL, { visible: false }),
        layer('text', 'Custom Text', WIDE_TEXT, TALL_TEXT, { text: 'BRB', color: '#a78bfa' })
      ]),
      scene('scene_chatting', 'Just Chatting', [
        layer('screen', 'Screen / Game Capture', FULL, FULL),
        layer('webcam', 'Webcam', WEBCAM_LANDSCAPE, WEBCAM_VERTICAL),
        layer('text', 'Custom Text', { x: 0.08, y: 0.08, w: 0.4, h: 0.12 }, { x: 0.08, y: 0.06, w: 0.6, h: 0.1 }, { text: 'JUST CHATTING', color: '#34d399' })
      ]),
      scene('scene_ending', 'Ending', [
        layer('screen', 'Screen / Game Capture', FULL, FULL, { visible: false }),
        layer('text', 'Custom Text', WIDE_TEXT, TALL_TEXT, { text: 'THANKS FOR WATCHING', color: '#f472b6' })
      ])
    ]
  };
}

function sanitizeRect(value: any): StudioRect {
  const rect = {
    x: Number(value?.x) || 0,
    y: Number(value?.y) || 0,
    w: Number(value?.w) || 1,
    h: Number(value?.h) || 1
  };
  return clampRect(rect);
}

function sanitizeLayer(value: any): StudioLayer | null {
  if (!value || typeof value !== 'object') return null;
  const kind: StudioLayerKind = ['screen', 'webcam', 'image', 'text'].includes(value.kind) ? value.kind : 'text';
  return {
    id: typeof value.id === 'string' && value.id ? value.id : studioId(kind),
    kind,
    name: typeof value.name === 'string' && value.name ? value.name : kind,
    visible: value.visible !== false,
    locked: value.locked === true,
    landscape: sanitizeRect(value.landscape),
    vertical: sanitizeRect(value.vertical ?? value.landscape),
    text: typeof value.text === 'string' ? value.text : undefined,
    color: typeof value.color === 'string' ? value.color : undefined,
    src: typeof value.src === 'string' ? value.src : undefined,
    mirror: value.mirror === true
  };
}

export function sanitizeStudioLayout(value: any): StudioLayout {
  const fallback = defaultStudioLayout();
  if (!value || typeof value !== 'object') return fallback;
  const scenes = Array.isArray(value.scenes)
    ? value.scenes
        .map((entry: any) => {
          if (!entry || typeof entry !== 'object') return null;
          const layers = (Array.isArray(entry.layers) ? entry.layers : [])
            .map(sanitizeLayer)
            .filter(Boolean) as StudioLayer[];
          if (!layers.length) return null;
          return {
            id: typeof entry.id === 'string' && entry.id ? entry.id : studioId('scene'),
            name: typeof entry.name === 'string' && entry.name ? entry.name : 'Scene',
            preset: entry.preset === true,
            layers
          } as StudioScene;
        })
        .filter(Boolean) as StudioScene[]
    : [];
  const usable = scenes.length ? scenes : fallback.scenes;
  const activeSceneId = usable.some(s => s.id === value.activeSceneId)
    ? value.activeSceneId
    : usable[0].id;
  const canvasMode: StudioCanvasMode = ['landscape', 'vertical', 'dual'].includes(value.canvasMode)
    ? value.canvasMode
    : 'landscape';
  return { version: 1, canvasMode, activeSceneId, scenes: usable };
}

// Cached snapshot so the compositor can read the active scene every frame
// without re-parsing localStorage 60 times a second. saveStudioLayout and
// resetStudioLayout keep it fresh; external storage writes are picked up on
// the next loadStudioLayout call.
let layoutSnapshot: StudioLayout | null = null;

export function getStudioLayoutSnapshot(): StudioLayout {
  if (!layoutSnapshot) layoutSnapshot = loadStudioLayout();
  return layoutSnapshot;
}

export function loadStudioLayout(storage: Pick<Storage, 'getItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): StudioLayout {
  if (!storage) return defaultStudioLayout();
  try {
    const raw = storage.getItem(STUDIO_LAYOUT_KEY);
    const layout = raw ? sanitizeStudioLayout(JSON.parse(raw)) : defaultStudioLayout();
    if (storage === (typeof localStorage === 'undefined' ? null : localStorage)) layoutSnapshot = layout;
    return layout;
  } catch {
    return defaultStudioLayout();
  }
}

export function saveStudioLayout(layout: StudioLayout, storage: Pick<Storage, 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): void {
  const clean = sanitizeStudioLayout(layout);
  if (storage === (typeof localStorage === 'undefined' ? null : localStorage)) layoutSnapshot = clean;
  if (!storage) return;
  try {
    storage.setItem(STUDIO_LAYOUT_KEY, JSON.stringify(clean));
  } catch {
    // Storage may be unavailable (private mode / quota); layout stays in memory.
  }
}

export function resetStudioLayout(storage?: Pick<Storage, 'setItem' | 'removeItem'> | null): StudioLayout {
  const fresh = defaultStudioLayout();
  try {
    (storage ?? (typeof localStorage === 'undefined' ? null : localStorage))?.removeItem?.(STUDIO_LAYOUT_KEY);
  } catch {
    // ignore
  }
  saveStudioLayout(fresh, storage ?? undefined);
  return fresh;
}

export function getActiveScene(layout: StudioLayout): StudioScene {
  return layout.scenes.find(s => s.id === layout.activeSceneId) ?? layout.scenes[0];
}

export function getLayerRect(layer: StudioLayer, aspect: StudioAspect): StudioRect {
  return aspect === 'vertical' ? layer.vertical : layer.landscape;
}

function mapScene(layout: StudioLayout, sceneId: string, fn: (scene: StudioScene) => StudioScene): StudioLayout {
  return { ...layout, scenes: layout.scenes.map(s => (s.id === sceneId ? fn(s) : s)) };
}

function mapLayer(scene: StudioScene, layerId: string, fn: (layer: StudioLayer) => StudioLayer): StudioScene {
  return { ...scene, layers: scene.layers.map(l => (l.id === layerId ? fn(l) : l)) };
}

export function setCanvasMode(layout: StudioLayout, mode: StudioCanvasMode): StudioLayout {
  return { ...layout, canvasMode: mode };
}

export function setActiveScene(layout: StudioLayout, sceneId: string): StudioLayout {
  return layout.scenes.some(s => s.id === sceneId) ? { ...layout, activeSceneId: sceneId } : layout;
}

export function addScene(layout: StudioLayout, name = 'Custom Scene'): StudioLayout {
  const id = studioId('scene');
  const scenes = [
    ...layout.scenes,
    {
      id,
      name,
      preset: false,
      layers: [layer('screen', 'Screen / Game Capture', FULL, FULL)]
    }
  ];
  return { ...layout, scenes, activeSceneId: id };
}

export function renameScene(layout: StudioLayout, sceneId: string, name: string): StudioLayout {
  const trimmed = name.trim();
  if (!trimmed) return layout;
  return mapScene(layout, sceneId, s => ({ ...s, name: trimmed }));
}

export function addLayer(layout: StudioLayout, sceneId: string, kind: StudioLayerKind): StudioLayout {
  const names: Record<StudioLayerKind, string> = {
    screen: 'Screen / Game Capture',
    webcam: 'Webcam',
    image: 'Image / Overlay',
    text: 'Custom Text'
  };
  const defaults: Record<StudioLayerKind, [StudioRect, StudioRect]> = {
    screen: [FULL, FULL],
    webcam: [WEBCAM_LANDSCAPE, WEBCAM_VERTICAL],
    image: [{ x: 0.3, y: 0.25, w: 0.4, h: 0.5 }, { x: 0.15, y: 0.3, w: 0.7, h: 0.4 }],
    text: [WIDE_TEXT, TALL_TEXT]
  };
  const [landscape, vertical] = defaults[kind];
  const extra: Partial<StudioLayer> = kind === 'text' ? { text: 'Your text', color: '#22d3ee' } : {};
  return mapScene(layout, sceneId, s => ({
    ...s,
    layers: [...s.layers, layer(kind, names[kind], landscape, vertical, extra)]
  }));
}

export function removeLayer(layout: StudioLayout, sceneId: string, layerId: string): StudioLayout {
  return mapScene(layout, sceneId, s => ({ ...s, layers: s.layers.filter(l => l.id !== layerId) }));
}

export function toggleLayerVisible(layout: StudioLayout, sceneId: string, layerId: string): StudioLayout {
  return mapScene(layout, sceneId, s => mapLayer(s, layerId, l => ({ ...l, visible: !l.visible })));
}

export function toggleLayerLocked(layout: StudioLayout, sceneId: string, layerId: string): StudioLayout {
  return mapScene(layout, sceneId, s => mapLayer(s, layerId, l => ({ ...l, locked: !l.locked })));
}

/** 'up' brings the layer closer to the top of the stack (rendered last). */
export function moveLayer(layout: StudioLayout, sceneId: string, layerId: string, direction: 'up' | 'down'): StudioLayout {
  return mapScene(layout, sceneId, s => {
    const index = s.layers.findIndex(l => l.id === layerId);
    const target = direction === 'up' ? index + 1 : index - 1;
    if (index < 0 || target < 0 || target >= s.layers.length) return s;
    const layers = [...s.layers];
    [layers[index], layers[target]] = [layers[target], layers[index]];
    return { ...s, layers };
  });
}

export function updateLayerRect(layout: StudioLayout, sceneId: string, layerId: string, aspect: StudioAspect, rect: StudioRect): StudioLayout {
  return mapScene(layout, sceneId, s =>
    mapLayer(s, layerId, l => ({ ...l, [aspect]: clampRect(rect) }))
  );
}

export function updateLayerText(layout: StudioLayout, sceneId: string, layerId: string, text: string): StudioLayout {
  return mapScene(layout, sceneId, s => mapLayer(s, layerId, l => ({ ...l, text })));
}

export function updateLayerImage(layout: StudioLayout, sceneId: string, layerId: string, src: string): StudioLayout {
  return mapScene(layout, sceneId, s => mapLayer(s, layerId, l => ({ ...l, src })));
}

export function updateLayerMirror(layout: StudioLayout, sceneId: string, layerId: string, mirror: boolean): StudioLayout {
  return mapScene(layout, sceneId, s => mapLayer(s, layerId, l => ({ ...l, mirror })));
}

/**
 * Camera device ids ('': the default camera) needed by webcam layers across
 * the given scenes. While broadcasting every saved scene can go live
 * instantly, so callers pass all scenes; off-air only the active scene's
 * preview needs its cameras.
 */
export function webcamDevicesForScenes(scenes: readonly StudioScene[]): string[] {
  const ids = new Set<string>();
  for (const entry of scenes) {
    for (const l of entry.layers) {
      if (l.kind === 'webcam') ids.add(l.src || '');
    }
  }
  return [...ids].sort();
}

/**
 * Preset scenes that exist to take the screen off-air (text-only breaks).
 * New layouts ship with their screen layer hidden; layouts saved before that
 * change can still have it visible, which silently exposes gameplay during
 * Starting Soon / BRB / Ending. Custom scenes are never touched - only these
 * stable preset ids are privacy-checked.
 */
export const PRIVACY_SCENE_IDS: readonly string[] = ['scene_starting', 'scene_brb', 'scene_ending'];

/** Privacy-break scenes that still have a visible screen-capture layer. */
export function privacyScenesExposingScreen(layout: StudioLayout): StudioScene[] {
  return layout.scenes.filter(s =>
    PRIVACY_SCENE_IDS.includes(s.id) &&
    s.layers.some(l => l.kind === 'screen' && l.visible)
  );
}

/**
 * Returns a new layout with the screen layer hidden in every privacy-break
 * scene. Only the `visible` flag changes - positions, text and custom scenes
 * are preserved exactly, so the user can re-enable the screen per scene.
 */
export function hideScreenCaptureInPrivacyScenes(layout: StudioLayout): StudioLayout {
  return {
    ...layout,
    scenes: layout.scenes.map(s =>
      PRIVACY_SCENE_IDS.includes(s.id)
        ? { ...s, layers: s.layers.map(l => (l.kind === 'screen' ? { ...l, visible: false } : l)) }
        : s
    )
  };
}

/**
 * The saved 9:16 composition for a scene - what HypeTrim / HypeReel clip
 * export uses when building vertical highlights from the live layout.
 */
export function verticalComposition(scene: StudioScene): { layerId: string; kind: StudioLayerKind; name: string; rect: StudioRect; visible: boolean }[] {
  return scene.layers.map(l => ({
    layerId: l.id,
    kind: l.kind,
    name: l.name,
    rect: l.vertical,
    visible: l.visible
  }));
}

/**
 * Normalized 0..1 vertical focus point for HypeTrim: the weighted center of
 * the visible layers' vertical composition, so the 9:16 crop favors where the
 * creator actually placed their content.
 */
export function verticalFocusY(composition: { rect: StudioRect; visible: boolean; kind: StudioLayerKind }[]): number {
  let weighted = 0;
  let weight = 0;
  for (const entry of composition) {
    if (!entry.visible) continue;
    const area = Math.max(0.01, entry.rect.w * entry.rect.h);
    weighted += (entry.rect.y + entry.rect.h / 2) * area;
    weight += area;
  }
  return weight ? weighted / weight : 0.5;
}

/**
 * Normalized 0..1 horizontal focus for the HypeTrim 9:16 crop: the weighted
 * center of the saved composition's layer positions, so the vertical export
 * keeps the content the creator actually placed on screen.
 */
export function horizontalFocusX(composition: { rect: StudioRect; visible: boolean; kind: StudioLayerKind }[]): number {
  let weighted = 0;
  let weight = 0;
  for (const entry of composition) {
    if (!entry.visible) continue;
    const area = Math.max(0.01, entry.rect.w * entry.rect.h);
    weighted += (entry.rect.x + entry.rect.w / 2) * area;
    weight += area;
  }
  return weight ? weighted / weight : 0.5;
}
