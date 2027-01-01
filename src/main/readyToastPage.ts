/**
 * The short-lived, click-through "Ready to clip" card shown when a game or capture target is detected.
 * It lists the user's own hotkeys (read from settings) with keycap badges and, at the bottom, the
 * detected game's thumbnail and title. Strictly Bragbolt branding.
 */

export type ReadyToastOptions = {
  game?: string;
  thumbnail?: string;
  /** Windows executable icon (data URL) for the detected game, when its path was available. */
  icon?: string;
  bufferSeconds?: number;
  hotkeys: { record: string; replay: string };
  /** How long the card stays before it starts fading out, in milliseconds. */
  holdMs: number;
};

const escapeHtml = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, char => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] as string
  ));

// "ALT+F7" -> <kbd>ALT</kbd>+<kbd>F7</kbd>
const keycaps = (accelerator: string) => accelerator
  .split('+')
  .map(part => part.trim())
  .filter(Boolean)
  .map(part => `<kbd>${escapeHtml(part)}</kbd>`)
  .join('<span class="plus">+</span>');

// The Bragbolt B, filled in by scripts/generate-brand.cjs.
const MARK = `<svg viewBox="-0.2 -3.4 14.2 16.8" aria-hidden="true"><defs><linearGradient id="mark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#DDE5FF"/><stop offset=".48" stop-color="#7C95FF"/><stop offset=".52" stop-color="#3A55E6"/><stop offset="1" stop-color="#7A5CF0"/></linearGradient></defs><path d="M2.50 10.00L9.98 10.00L12.20 8.50L12.50 6.00L11.40 5.00L12.74 4.00L13.04 1.50L11.18 0.00L3.70 0.00ZM5.88 7.90L9.14 7.90L9.37 6.00L6.11 6.00ZM6.35 4.00L9.61 4.00L9.84 2.10L6.58 2.10Z" fill="url(#mark)" fill-rule="evenodd"/><g class="bb-bolt"><path class="bb-fill" d="M6.90 -2.70L1.10 5.80L3.70 5.80L1.70 12.70L7.30 4.10L4.90 4.10Z" fill="#fff" stroke="#0A1248" stroke-width="1.3" paint-order="stroke"/><path class="bb-run" d="M6.90 -2.70L1.10 5.80L3.70 5.80L1.70 12.70L7.30 4.10L4.90 4.10Z" fill="none" stroke="#8FA6FF" stroke-width=".34" pathLength="100"/></g></svg>`;

export const readyToastPage = ({ game, thumbnail, icon, bufferSeconds, hotkeys, holdMs }: ReadyToastOptions) => {
  const seconds = bufferSeconds && bufferSeconds > 0 ? Math.round(bufferSeconds) : 30;

  const rows: { keys: string; label: string }[] = [];
  if (hotkeys.replay) rows.push({ keys: hotkeys.replay, label: `Clip the last ${seconds} seconds` });
  if (hotkeys.record) rows.push({ keys: hotkeys.record, label: 'Start / stop recording' });

  const rowMarkup = rows
    .map(row => `<div class="row"><div class="keys">${keycaps(row.keys)}</div><span class="rlabel">${escapeHtml(row.label)}</span></div>`)
    .join('');

  const title = escapeHtml(game && game !== 'Desktop' ? game : 'Your game');
  // The game square prefers the executable icon, then the window thumbnail, and finally a styled
  // initial badge so it can never render blank.
  const art = icon || thumbnail || '';
  const initial = (game && game !== 'Desktop' ? game : 'B').trim().charAt(0).toUpperCase() || 'B';
  const thumbMarkup = art
    ? `<img class="thumb" src="${escapeHtml(art)}" alt="" />`
    : `<div class="thumb badge" aria-hidden="true">${escapeHtml(initial)}</div>`;

  return `<!doctype html>
<style>
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: transparent; }
  body { font: 400 13px 'Segoe UI Variable Display', 'Segoe UI', system-ui, sans-serif; color: #F1F5F9; user-select: none; }
  .card {
    box-sizing: border-box; height: 100vh; width: 100%;
    display: flex; flex-direction: column; padding: 16px 18px;
    clip-path: polygon(0 0, calc(100% - 24px) 0, 100% 24px, 100% 100%, 24px 100%, 0 calc(100% - 24px));
    background: linear-gradient(160deg, rgba(16, 28, 88, .98), rgba(5, 10, 40, .98));
    animation: cardIn .38s cubic-bezier(.2, .8, .3, 1) both;
  }
  .card.out { animation: cardOut .55s ease forwards; }
  @keyframes cardIn { from { opacity: 0; transform: translateY(-10px) scale(.97); } to { opacity: 1; transform: none; } }
  @keyframes cardOut { to { opacity: 0; transform: translateY(-8px) scale(.98); } }
  .head { display: flex; align-items: center; gap: 10px; }
  .mark { display: block; width: 28px; height: 33px; }
  .mark svg { display: block; width: 100%; height: 100%; overflow: visible; }
  .brand { margin: 0; font-size: 13px; font-weight: 700; letter-spacing: .01em; }
  .title { margin: 12px 0 0; font-size: 18px; font-weight: 700; letter-spacing: -.01em; }
  .sub { margin: 2px 0 0; font-size: 11px; color: #93A4CC; }
  .rows { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
  .row { display: flex; align-items: center; gap: 10px; padding: 7px 10px; border-radius: 2px; background: rgba(255, 255, 255, .04); border: 1px solid rgba(255, 255, 255, .06); }
  .keys { display: flex; align-items: center; gap: 4px; flex: none; }
  kbd {
    display: inline-flex; align-items: center; justify-content: center; min-width: 24px; height: 22px; padding: 0 7px;
    border-radius: 2px; font: 700 11px 'Segoe UI', system-ui, sans-serif; color: #EAF0FF;
    background: linear-gradient(180deg, #2A3350, #1B2138);
    border: 1px solid rgba(140, 165, 255, .35);
    box-shadow: 0 1px 0 rgba(0, 0, 0, .45), inset 0 1px 0 rgba(255, 255, 255, .12);
  }
  .plus { color: #6B7AA8; font-size: 11px; font-weight: 700; }
  .rlabel { font-size: 12px; color: #C7D2EA; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .gamebar { margin-top: auto; display: flex; align-items: center; gap: 10px; padding-top: 12px; }
  .thumb { display: block; width: 38px; height: 38px; border-radius: 2px; object-fit: cover; border: 1px solid rgba(255, 255, 255, .12); background: rgba(255, 255, 255, .05); }
  .thumb.badge {
    display: flex; align-items: center; justify-content: center;
    font: 800 18px 'Segoe UI', system-ui, sans-serif; color: #EAF0FF;
    background: linear-gradient(150deg, #1E2A52, #0E1631 70%);
    border-color: rgba(120, 146, 245, .35);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, .1);
  }
  .gname { margin: 0; font-size: 12px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .gsub { margin: 1px 0 0; font-size: 10px; color: #8FA0C4; }
</style>
<div class="card">
  <div class="head">
    <span class="mark">${MARK}</span>
    <p class="brand">Bragbolt</p>
  </div>
  <p class="title">Ready to clip</p>
  <p class="sub">${title} is detected — your hotkeys are armed.</p>
  <div class="rows">${rowMarkup}</div>
  <div class="gamebar">
    ${thumbMarkup}
    <div>
      <p class="gname">${title}</p>
      <p class="gsub">Capture target detected</p>
    </div>
  </div>
</div>
<script>
  setTimeout(() => { const card = document.querySelector('.card'); if (card) card.classList.add('out'); }, ${Math.max(0, Math.round(holdMs))});
</script>`;
};
