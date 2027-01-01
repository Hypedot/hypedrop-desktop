// Capture source resolution.
//
// Picks which screen/window Bragbolt records or streams. The privacy rule:
// when the previously selected source has disappeared, silently widening the
// capture (e.g. a missing game window -> the entire screen) must never happen
// without explicit user consent - the fallback could record windows the user
// never meant to share.

export interface CaptureSourceLike {
  id: string;
  name?: string;
}

export interface CaptureSourceHooks {
  getSources(): Promise<CaptureSourceLike[]>;
  /** Receives the refreshed source list (UI state). */
  onSources(sources: CaptureSourceLike[]): void;
  /** Persists a selection (refs, UI state and the main-process hint). */
  onSelect(source: CaptureSourceLike): void;
}

export interface CaptureSourceConsentRequest {
  /** Name (or id) of the source the user had selected. */
  selected: string;
  /** Name (or id) of the fallback Bragbolt wants to use instead. */
  fallback: string;
}

export interface ResolveCaptureSourceOptions {
  selectedSource: CaptureSourceLike | null;
  autoGameCapture: boolean;
  detectedGameKeywords?: string[];
  /** Must return true only after the user explicitly agrees to the wider capture. */
  confirmScreenFallback: (request: CaptureSourceConsentRequest) => boolean;
  /** Called when the user declines the fallback; the resolver returns null. */
  onFallbackDeclined?: () => void;
}

/** Programs that show other people's words in their title: "Rust - Wikipedia - Google Chrome". */
const NOT_A_GAME = /(?:^|[-–—|]\s*)(?:google chrome|chrome|chromium|mozilla firefox|firefox|microsoft.?\s*edge|edge|opera(?: gx)?|brave|vivaldi|discord|slack|telegram|whatsapp|steam|visual studio code|notepad(?:\+\+)?|file explorer)\s*$/i;

const clean = (value: string) => value.toLowerCase().replace(/[\u200b-\u200f\ufeff]/g, '').replace(/\s+/g, ' ').trim();

/** The title begins with the whole keyword: "rust" fits "Rust" but not "Trustpilot" or "Rusty Lake". */
function startsWithName(title: string, keyword: string) {
  if (!title.startsWith(keyword)) return false;
  const next = title.slice(keyword.length, keyword.length + 1);
  return !next || !/[\p{L}\p{N}]/u.test(next);
}

/**
 * The window of the detected game, or undefined. A wrong guess records something the player never chose to
 * share, so a title that only mentions the game somewhere is not enough.
 */
export function findGameWindow<T extends CaptureSourceLike>(sources: T[], keywords: string[]): T | undefined {
  // Process names never appear in window titles.
  const names = keywords.map(clean).filter(name => name && !name.endsWith('.exe'));
  const windows = sources.filter(source => source.id.startsWith('window:') && source.name);
  return windows.find(source => names.includes(clean(source.name!)))
    ?? windows.find(source => !NOT_A_GAME.test(source.name!) && names.some(name => startsWithName(clean(source.name!), name)));
}

function sourceLabel(source: CaptureSourceLike): string {
  return source.name || source.id;
}

/**
 * Resolves the capture source to use right now.
 * Returns the chosen source, or null when nothing is available or the user
 * declined the privacy-sensitive fallback.
 */
export async function resolveCaptureSource(
  hooks: CaptureSourceHooks,
  options: ResolveCaptureSourceOptions
): Promise<CaptureSourceLike | null> {
  const latestSources = await hooks.getSources();
  hooks.onSources(latestSources);
  const selected = options.selectedSource ?? null;
  const selectionMissing = !!selected && !latestSources.some(source => source.id === selected.id);

  // Any automatic pick that differs from the user's selection needs consent
  // when it could expose something else: a missing selection means whatever is
  // found next is not what was chosen (this includes the auto-game-capture
  // window match - a different window shows different content), and switching
  // from one display to another exposes a different screen.
  const needsConsent = (candidate: CaptureSourceLike): boolean => {
    if (!selected || candidate.id === selected.id) return false;
    if (selectionMissing) return true;
    return selected.id.startsWith('screen:') && candidate.id.startsWith('screen:');
  };
  const consent = (candidate: CaptureSourceLike): boolean => {
    if (!needsConsent(candidate)) return true;
    return options.confirmScreenFallback({
      selected: sourceLabel(selected!),
      fallback: sourceLabel(candidate)
    });
  };
  const declined = () => {
    options.onFallbackDeclined?.();
    return null;
  };

  const selectedWindow = selected?.id?.startsWith('window:')
    ? latestSources.find(source => source.id === selected.id)
    : null;
  if (selectedWindow) {
    hooks.onSelect(selectedWindow);
    return selectedWindow;
  }

  if (options.autoGameCapture && options.detectedGameKeywords?.length) {
    const gameWindow = findGameWindow(latestSources, options.detectedGameKeywords);
    if (gameWindow) {
      if (!consent(gameWindow)) return declined();
      hooks.onSelect(gameWindow);
      return gameWindow;
    }
  }

  if (!options.autoGameCapture && selected) {
    const current = latestSources.find(source => source.id === selected.id);
    if (current) {
      hooks.onSelect(current);
      return current;
    }
  }

  const fallback = latestSources.find(source => source.id.startsWith('screen:'))
    || latestSources[0]
    || null;
  if (!fallback) return null;
  if (!consent(fallback)) return declined();

  hooks.onSelect(fallback);
  return fallback;
}
