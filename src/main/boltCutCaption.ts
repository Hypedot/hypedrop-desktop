// Burned-in captions for 9:16 exports (pure, so it can be tested without Electron).

const FONT_SIZE = 72;
const LINE_HEIGHT = 88;
const MAX_WIDTH = 980;

/** ffmpeg reads a filter twice: first the whole graph, then the value of each option. Each pass removes one layer. */
export function escapeDrawtext(value: string) {
  const option = value.replace(/[\\':]/g, '\\$&');
  return option.replace(/[\\'[\],;]/g, '\\$&');
}

/** A generous estimate for Arial, so a line never runs off the picture. */
const widthOf = (text: string) => [...text].reduce((sum, char) =>
  sum + FONT_SIZE * (/[MW@%]/.test(char) ? 0.95 : /[A-Z0-9]/.test(char) ? 0.74 : /[ .,:;'!|iljft]/.test(char) ? 0.34 : 0.6), 0);

export function captionLines(caption: string): string[] {
  const lines: string[] = [];
  let line = '';
  for (let word of caption.replace(/\s+/g, ' ').trim().split(' ')) {
    if (line && widthOf(`${line} ${word}`) <= MAX_WIDTH) { line += ` ${word}`; continue; }
    if (line) lines.push(line);
    // One word can be wider than the picture.
    while (widthOf(word) > MAX_WIDTH) {
      let length = word.length;
      while (length > 1 && widthOf(word.slice(0, length)) > MAX_WIDTH) length--;
      lines.push(word.slice(0, length));
      word = word.slice(length);
    }
    line = word;
  }
  if (line) lines.push(line);
  return lines;
}

/** Filters for a caption at the bottom of a 1080x1920 picture, one per line so each is centered. Empty without text. */
export function captionFilter(caption: string, fontFile = 'C:/Windows/Fonts/arial.ttf') {
  const lines = captionLines(caption);
  return lines.map((line, index) =>
    `drawtext=fontfile=${escapeDrawtext(fontFile)}:expansion=none:text=${escapeDrawtext(line)}` +
    `:fontsize=${FONT_SIZE}:fontcolor=white:borderw=4:bordercolor=black@0.65:x=(w-text_w)/2:y=h-${180 + (lines.length - 1 - index) * LINE_HEIGHT}`
  ).join(',');
}
