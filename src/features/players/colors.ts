/** Distinct, dark-mode friendly player colours. Beyond the palette: golden-angle hues. */
export const PLAYER_PALETTE = [
  '#e74c3c',
  '#3498db',
  '#2ecc71',
  '#f1c40f',
  '#9b59b6',
  '#e67e22',
  '#1abc9c',
  '#ec407a',
  '#8bc34a',
  '#5c6bc0',
  '#ff7043',
  '#26c6da',
  '#d4a017',
  '#ab47bc',
  '#66bb6a',
  '#ef5350',
  '#29b6f6',
  '#ffa726',
  '#7e57c2',
  '#9ccc65',
  '#f06292',
  '#26a69a',
  '#ffca28',
  '#78909c',
] as const;

/** First palette colour not used yet; otherwise a generated hue that keeps spreading out. */
export function nextColor(used: Iterable<string>): string {
  const taken = new Set(Array.from(used, (c) => c.toLowerCase()));
  for (const c of PLAYER_PALETTE) if (!taken.has(c)) return c;
  for (let i = 0; ; i++) {
    const hue = Math.round((i * 137.508) % 360);
    const c = `hsl(${hue} 65% 55%)`;
    if (!taken.has(c)) return c;
  }
}

/** Black or white text, whichever reads better on the colour. */
export function textOn(color: string): '#000' | '#fff' {
  const m = /^#([0-9a-f]{6})$/i.exec(color);
  if (!m) return '#000'; // generated hsl colours are mid-light
  const n = parseInt(m[1]!, 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#000' : '#fff';
}
