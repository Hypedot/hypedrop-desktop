/**
 * The short-lived, click-through "Ready to clip" card shown when a game or capture target is detected.
 * It lists the user's own hotkeys (read from settings) with keycap badges and, at the bottom, the
 * detected game's thumbnail and title. Strictly HypeDrop Studio branding.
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

// The HypeDrop Studio mark (a cyan ring with an emerald core), used in the header and as the
// thumbnail fallback. It is defined in-repo, so no third-party artwork is involved.
const MARK = "data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect rx='14' width='64' height='64' fill='%2306121b'/%3E%3Ccircle cx='32' cy='32' r='20' fill='none' stroke='%2306b6d4' stroke-width='7'/%3E%3Ccircle cx='32' cy='32' r='7' fill='%2310b981'/%3E%3C/svg%3E";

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
  const initial = (game && game !== 'Desktop' ? game : 'H').trim().charAt(0).toUpperCase() || 'H';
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
    border-radius: 18px;
    background: linear-gradient(160deg, rgba(15, 19, 32, .97), rgba(9, 12, 20, .97));
    border: 1px solid rgba(120, 146, 245, .22);
    box-shadow: 0 18px 50px rgba(2, 6, 20, .6);
    animation: cardIn .38s cubic-bezier(.2, .8, .3, 1) both;
  }
  .card.out { animation: cardOut .55s ease forwards; }
  @keyframes cardIn { from { opacity: 0; transform: translateY(-10px) scale(.97); } to { opacity: 1; transform: none; } }
  @keyframes cardOut { to { opacity: 0; transform: translateY(-8px) scale(.98); } }
  .head { display: flex; align-items: center; gap: 10px; }
  .mark { display: block; width: 30px; height: 30px; border-radius: 9px; }
  .brand { margin: 0; font-size: 13px; font-weight: 700; letter-spacing: .01em; }
  .brand span { color: #06B6D4; }
  .title { margin: 12px 0 0; font-size: 18px; font-weight: 700; letter-spacing: -.01em; }
  .sub { margin: 2px 0 0; font-size: 11px; color: #93A4CC; }
  .rows { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
  .row { display: flex; align-items: center; gap: 10px; padding: 7px 10px; border-radius: 10px; background: rgba(255, 255, 255, .04); border: 1px solid rgba(255, 255, 255, .06); }
  .keys { display: flex; align-items: center; gap: 4px; flex: none; }
  kbd {
    display: inline-flex; align-items: center; justify-content: center; min-width: 24px; height: 22px; padding: 0 7px;
    border-radius: 6px; font: 700 11px 'Segoe UI', system-ui, sans-serif; color: #EAF0FF;
    background: linear-gradient(180deg, #2A3350, #1B2138);
    border: 1px solid rgba(140, 165, 255, .35);
    box-shadow: 0 1px 0 rgba(0, 0, 0, .45), inset 0 1px 0 rgba(255, 255, 255, .12);
  }
  .plus { color: #6B7AA8; font-size: 11px; font-weight: 700; }
  .rlabel { font-size: 12px; color: #C7D2EA; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .gamebar { margin-top: auto; display: flex; align-items: center; gap: 10px; padding-top: 12px; }
  .thumb { display: block; width: 38px; height: 38px; border-radius: 10px; object-fit: cover; border: 1px solid rgba(255, 255, 255, .12); background: rgba(255, 255, 255, .05); }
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
    <img class="mark" src="${MARK}" alt="" />
    <p class="brand">HypeDrop <span>Studio</span></p>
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
