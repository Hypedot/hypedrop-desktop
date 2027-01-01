/**
 * The Bragbolt name as plain coordinates. Every outline was drawn for Bragbolt: no font, no stock art.
 * The 3D name, the flat logo, the app icon and the startup window are all made from these.
 * After a change, run: npx electron scripts/generate-brand.cjs
 */
export type Point = [number, number];
export type Letter = { w: number; kern?: number; o: Point[]; h: Point[][] };

const B: Letter = { w: 7, o: [[0,0],[5.5,0],[7,1.5],[7,4],[6.1,5],[7,6],[7,8.5],[5.5,10],[0,10]], h: [[[2.3,2.1],[4.7,2.1],[4.7,4],[2.3,4]], [[2.3,6],[4.7,6],[4.7,7.9],[2.3,7.9]]] };
export const letters: Letter[] = [
  B,
  { w: 7.3, o: [[0,0],[2.3,0],[2.3,3.3],[3.2,3.3],[4.8,0],[7.5,0],[5.6,3.8],[7,5.2],[7,8.5],[5.5,10],[0,10]], h: [[[2.3,5.4],[4.7,5.4],[4.7,7.9],[2.3,7.9]]] },
  { w: 8.4, o: [[0,0],[2.5,0],[3.1,2.1],[5.3,2.1],[5.9,0],[8.4,0],[5.6,10],[2.8,10]], h: [[[3.6,4.1],[4.8,4.1],[4.2,6.7]]] },
  { w: 7, o: [[1.5,0],[5.5,0],[7,1.5],[7,5.5],[3.7,5.5],[3.7,3.6],[4.7,3.6],[4.7,2.1],[2.3,2.1],[2.3,7.9],[7,7.9],[6.2,10],[1.5,10],[0,8.5],[0,1.5]], h: [] },
  B,
  { w: 9.4, o: [[1.8,0],[7.6,0],[9.4,1.8],[9.4,8.2],[7.6,10],[1.8,10],[0,8.2],[0,1.8]], h: [[[2.6,1.8],[6.8,1.8],[7.6,2.6],[7.6,7.4],[6.8,8.2],[2.6,8.2],[1.8,7.4],[1.8,2.6]]] },
  { w: 6.3, kern: -2.1, o: [[0,0],[6.4,0],[5.5,2.2],[2.3,2.2],[2.3,10],[0,10]], h: [] },
  { w: 7.8, o: [[2.7,-0.9],[5.1,1.4],[5.1,7.8],[7.8,7.8],[7.8,10],[0,10],[0.9,7.8],[2.7,7.8]], h: [] }
];
/** The bolt that strikes through the O, in the coordinates of the O. */
export const bolt: Point[] = [[6.9,13.4],[2.5,4.5],[4.5,4.5],[2.5,-3.6],[7.0,5.9],[5.0,5.9]];
export const GAP = 1.15;
export const SLANT = 0.16;
/** Which letter the bolt strikes. */
export const O = 5;

const point = ([px, py]: Point, shift: number, slant: number) => `${(px + shift + (py - 5) * slant).toFixed(2)} ${(10 - py).toFixed(2)}`;
const path = (points: Point[], shift: number, slant: number) => `M${points.map(item => point(item, shift, slant)).join('L')}Z`;
const gradient = (id: string) => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#DDE5FF"/><stop offset=".48" stop-color="#7C95FF"/><stop offset=".52" stop-color="#3A55E6"/><stop offset="1" stop-color="#7A5CF0"/></linearGradient></defs>`;
const boltArt = (d: string, outline: number) =>
  `<g class="bb-bolt"><path class="bb-fill" d="${d}" fill="#fff" stroke="#0A1248" stroke-width="${outline}" paint-order="stroke"/><path class="bb-run" d="${d}" fill="none" stroke="#8FA6FF" stroke-width=".34" pathLength="100"/></g>`;

/** The whole name, flat. The classes are animated by brand.css. */
export function wordmarkSvg(id: string) {
  let x = 1.2, art = '', boltAt = 0;
  letters.forEach((letter, index) => {
    const d = [letter.o, ...letter.h].map(points => path(points, x, SLANT)).join('');
    art += `<path class="bb-letter" style="animation-delay:${(-index * 0.5).toFixed(1)}s" d="${d}" fill="url(#${id})" fill-rule="evenodd"/>`;
    if (index === O) boltAt = x;
    x += letter.w + GAP + (letter.kern || 0);
  });
  return `<svg viewBox="0 -4.2 ${(x + 0.6).toFixed(1)} 18.6" aria-hidden="true">${gradient(id)}${art}${boltArt(path(bolt, boltAt, 0.06), 0.8)}</svg>`;
}

/** The B alone, for icons. The bolt is its spine, so both bowls stay clear and it reads at any size. */
export function markSvg(id: string) {
  const B = letters[0];
  const d = [B.o, ...B.h].map(points => path(points.map(([px, py]): Point => [px * 1.36, py]), 3.1, 0.12)).join('');
  const spine: Point[] = [[6.9, 12.7], [1.1, 4.2], [3.7, 4.2], [1.7, -2.7], [7.3, 5.9], [4.9, 5.9]];
  return `<svg viewBox="-0.2 -3.4 14.2 16.8" aria-hidden="true">${gradient(id)}<path d="${d}" fill="url(#${id})" fill-rule="evenodd"/>${boltArt(path(spine, 0, 0), 1.3)}</svg>`;
}
