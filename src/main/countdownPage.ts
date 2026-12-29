/** The page shown over the game before a recording. `started` keeps it in step with the sound. */
export const countdownPage = (started: number) => `<!doctype html>
<style>
  html, body { margin: 0; height: 100%; overflow: hidden; background: transparent; }
  body { display: grid; place-items: center; font: 700 118px 'Segoe UI Variable Display', 'Segoe UI', system-ui, sans-serif; letter-spacing: -.05em; color: #F6F8FF; user-select: none; }
  svg { position: absolute; inset: 14px; width: 232px; height: 232px; overflow: visible; }
  .plate { fill: rgba(4, 10, 38, .82); }
  .off { stroke: rgba(120, 146, 245, .35); } .on { stroke: #8EA3FF; }
  .go .on { stroke: #FF4D5E; } .go p { color: #FF4D5E; font-size: 58px; letter-spacing: -.02em; }
  p { position: relative; margin: 0; }
  .hit { animation: hit 1s cubic-bezier(.2,.8,.3,1) both; }
  @keyframes hit { 0% { transform: scale(2.2); opacity: 0; } 20% { transform: scale(.94); opacity: 1; } 34% { transform: scale(1); } 100% { transform: scale(.88); opacity: .35; } }
</style>
<svg viewBox="0 0 232 232" fill="none" stroke-width="6">
  <rect class="plate" x="10" y="10" width="212" height="212" rx="48" />
  <rect class="off" x="3" y="3" width="226" height="226" rx="55" pathLength="600" stroke-dasharray="7.6 2.4" />
  <rect class="on" x="3" y="3" width="226" height="226" rx="55" pathLength="600" />
</svg>
<p></p>
<script>
  const number = document.querySelector('p'), edge = document.querySelector('.on');
  let shown;
  function draw() {
    const passed = Math.max(0, (Date.now() - ${started}) / 1000);
    const lit = Math.min(60, Math.max(1, Math.round(passed / 3 * 60)));
    edge.setAttribute('stroke-dasharray', Array(lit).fill('7.6 2.4').join(' ') + ' 0 600');
    const value = passed >= 3 ? 'REC' : String(3 - Math.floor(passed));
    if (value !== shown) {
      shown = value;
      number.textContent = value;
      number.className = '';
      void number.offsetWidth;
      if (value === 'REC') document.body.className = 'go'; else number.className = 'hit';
    }
    requestAnimationFrame(draw);
  }
  draw();
</script>`;
