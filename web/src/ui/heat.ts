// Draw a smoothed single-hue heat map of grid counts onto a canvas.

const blurCache = new Map<number, HTMLCanvasElement>();

function blob(radius: number): HTMLCanvasElement {
  let c = blurCache.get(radius);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = radius * 2;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(radius, radius, 0, radius, radius, radius);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, radius * 2, radius * 2);
  blurCache.set(radius, c);
  return c;
}

/** Paint `values` (grid x grid, row-major, row = v) onto `canvas` in the given RGB colour. */
export function paintHeat(
  canvas: HTMLCanvasElement,
  values: Float32Array,
  grid: number,
  rgb: [number, number, number],
  opts: { radiusScale?: number; maxAlpha?: number } = {},
): number {
  const size = canvas.width;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.clearRect(0, 0, size, size);
  let max = 0;
  for (const v of values) if (v > max) max = v;
  if (max <= 0) return 0;
  const cell = size / grid;
  const radius = Math.max(4, Math.round(cell * (opts.radiusScale ?? 1.6)));
  const b = blob(radius);
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v <= 0) continue;
    const row = Math.floor(i / grid);
    const col = i % grid;
    // square-root scaling keeps rare spots visible next to the busiest one
    ctx.globalAlpha = Math.min(1, Math.sqrt(v / max)) * 0.55;
    ctx.drawImage(b, (col + 0.5) * cell - radius, (row + 0.5) * cell - radius);
  }
  ctx.globalAlpha = 1;
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  const maxAlpha = opts.maxAlpha ?? 0.85;
  for (let p = 0; p < d.length; p += 4) {
    const a = d[p + 3] / 255;
    if (a === 0) continue;
    const t = Math.min(1, a * 1.25);
    d[p] = rgb[0];
    d[p + 1] = rgb[1];
    d[p + 2] = rgb[2];
    d[p + 3] = Math.round(255 * maxAlpha * t);
  }
  ctx.putImageData(img, 0, 0);
  return max;
}
