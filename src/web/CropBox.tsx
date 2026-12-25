import { useRef } from 'preact/hooks';
import type { Lang } from './i18n.ts';
import type { Edges } from './photo.ts';

type Side = keyof Edges;
const CORNERS: { x: 'left' | 'right'; y: 'top' | 'bottom'; hi: string; en: string }[] = [
  { x: 'left', y: 'top', hi: 'ऊपर बायाँ कोना', en: 'Top left corner' },
  { x: 'right', y: 'top', hi: 'ऊपर दायाँ कोना', en: 'Top right corner' },
  { x: 'left', y: 'bottom', hi: 'नीचे बायाँ कोना', en: 'Bottom left corner' },
  { x: 'right', y: 'bottom', hi: 'नीचे दायाँ कोना', en: 'Bottom right corner' },
];
const OPPOSITE: Record<Side, Side> = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' };
/** The box never closes to less than this share of the picture. */
const SMALLEST = 8;

/** The straightened photo with a frame whose four corners can be dragged, or moved with the arrow keys. */
export function CropBox({
  src,
  edges,
  onChange,
  lang,
}: {
  src: string;
  edges: Edges;
  onChange: (edges: Edges) => void;
  lang: Lang;
}) {
  const box = useRef<HTMLDivElement>(null);
  const held = useRef(false);

  const moved = (from: Edges, side: Side, value: number): Edges => ({
    ...from,
    [side]: Math.round(Math.min(100 - SMALLEST - from[OPPOSITE[side]], Math.max(0, value)) * 10) / 10,
  });

  return (
    <div class="crop-box" ref={box}>
      <img src={src} alt={lang === 'hi' ? 'सीधी की हुई तस्वीर' : 'Straightened photo'} />
      <div class="crop-shade" aria-hidden="true">
        <div
          style={{
            left: `${edges.left}%`,
            right: `${edges.right}%`,
            top: `${edges.top}%`,
            bottom: `${edges.bottom}%`,
          }}
        />
      </div>
      {CORNERS.map((c) => (
        <button
          key={c.x + c.y}
          type="button"
          class={`crop-corner crop-${c.x} crop-${c.y}`}
          style={{ [c.x]: `${edges[c.x]}%`, [c.y]: `${edges[c.y]}%` }}
          aria-label={
            lang === 'hi' ? `${c.hi}। तीर की कुंजियों से खिसकाइए।` : `${c.en}. Move it with the arrow keys.`
          }
          onPointerDown={(e) => {
            held.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const r = box.current?.getBoundingClientRect();
            if (!held.current || !r) return;
            const x = ((e.clientX - r.left) / r.width) * 100;
            const y = ((e.clientY - r.top) / r.height) * 100;
            onChange(
              moved(moved(edges, c.x, c.x === 'left' ? x : 100 - x), c.y, c.y === 'top' ? y : 100 - y),
            );
          }}
          onPointerUp={() => {
            held.current = false;
          }}
          onPointerCancel={() => {
            held.current = false;
          }}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 5 : 1;
            const across = { ArrowLeft: -step, ArrowRight: step }[e.key];
            const down = { ArrowUp: -step, ArrowDown: step }[e.key];
            if (across === undefined && down === undefined) return;
            e.preventDefault();
            if (across) onChange(moved(edges, c.x, edges[c.x] + (c.x === 'left' ? across : -across)));
            if (down) onChange(moved(edges, c.y, edges[c.y] + (c.y === 'top' ? down : -down)));
          }}
        />
      ))}
    </div>
  );
}
