import { useEffect, useRef } from 'preact/hooks';
import { ownInk } from '../core/index.ts';

const sheets = new Map<string, Promise<HTMLImageElement>>();
function sheet(src: string): Promise<HTMLImageElement> {
  const known = sheets.get(src);
  if (known) return known;
  const img = new Image();
  img.src = src;
  const ready = img.decode().then(() => img);
  sheets.set(src, ready);
  ready.catch(() => sheets.delete(src));
  return ready;
}

interface Props {
  /** A scan whose alpha channel is the ink. */
  src: string;
  /** Width of the scan in the units of `box`. */
  sheetWidth: number;
  box: { x: number; y: number; width: number; height: number };
  /** Boxes of the other words of the line, to settle strokes that lie in two boxes. */
  neighbours?: readonly { x: number; y: number; width: number; height: number }[];
  /** Screen pixels for one unit of `box`. */
  scale: number;
  /** How much of the surroundings to show, in units of `box`. */
  pad: number;
}

/** One word of a scan. Ink that belongs to neighbouring words is drawn pale, so the eye can tell whose stroke is whose. */
export function InkWord({ src, sheetWidth, box, neighbours = [], scale, pad }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { x, y, width, height } = box;

  useEffect(() => {
    let current = true;
    const draw = async () => {
      const img = await sheet(src);
      const canvas = ref.current;
      if (!current || !canvas) return;
      const k = img.naturalWidth / sheetWidth;
      // Look further than we show, so that a neighbour's stroke is judged by its whole length.
      const reach = Math.max(pad, height * 0.9);
      const left = Math.round((x - reach) * k);
      const top = Math.round((y - reach) * k);
      const w = Math.round((width + 2 * reach) * k);
      const h = Math.round((height + 2 * reach) * k);
      const work = document.createElement('canvas');
      work.width = w;
      work.height = h;
      const wctx = work.getContext('2d', { willReadFrequently: true });
      const ctx = canvas.getContext('2d');
      if (!wctx || !ctx) return;
      wctx.drawImage(img, -left, -top);
      const pixels = wctx.getImageData(0, 0, w, h);
      const ink = new Uint8Array(w * h);
      for (let i = 0; i < ink.length; i++) ink[i] = (pixels.data[i * 4 + 3] as number) > 40 ? 1 : 0;
      const whose = ownInk(
        { width: w, height: h, data: ink },
        { x: reach * k, y: reach * k, width: width * k, height: height * k },
        neighbours
          .filter((n) => n.x !== x || n.y !== y)
          .map((n) => ({
            x: (n.x - x + reach) * k,
            y: (n.y - y + reach) * k,
            width: n.width * k,
            height: n.height * k,
          })),
      );
      const style = getComputedStyle(canvas);
      const own = rgb(ctx, style.color);
      const other = rgb(ctx, style.getPropertyValue('--ghost'));
      for (let i = 0; i < ink.length; i++) pixels.data.set(whose[i] === 1 ? own : other, i * 4);
      wctx.putImageData(pixels, 0, 0);
      const cut = Math.round((reach - pad) * k);
      canvas.width = Math.max(1, w - 2 * cut);
      canvas.height = Math.max(1, h - 2 * cut);
      ctx.drawImage(work, -cut, -cut);
    };
    const redraw = () => void draw().catch(() => {});
    redraw();
    const theme = window.matchMedia('(prefers-color-scheme: dark)');
    theme.addEventListener('change', redraw);
    return () => {
      current = false;
      theme.removeEventListener('change', redraw);
    };
  }, [src, sheetWidth, x, y, width, height, pad]);

  return (
    // biome-ignore lint/a11y/noAriaHiddenOnFocusable: a canvas without tabindex takes no focus, and the word is written beside it
    <canvas
      ref={ref}
      aria-hidden="true"
      style={{
        display: 'block',
        color: 'var(--ink)',
        maxWidth: '100%',
        width: `${(width + 2 * pad) * scale}px`,
        aspectRatio: `${width + 2 * pad} / ${height + 2 * pad}`,
      }}
    />
  );
}

/** The canvas itself turns any CSS colour into numbers. */
function rgb(ctx: CanvasRenderingContext2D, colour: string): number[] {
  ctx.fillStyle = colour.trim();
  const hex = String(ctx.fillStyle);
  return [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
}
