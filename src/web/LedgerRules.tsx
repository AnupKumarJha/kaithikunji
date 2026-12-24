import { useEffect, useRef, useState } from 'preact/hooks';

/**
 * Hand-drawn pairs of red vertical ledger rules on wide screens (> 900px), with ~1px deterministic wander.
 * Used only on pages that have a real column of ledger entries (sheet, bench, proof, testset).
 */
export function LedgerRules({ columnWidth = 270 }: { columnWidth?: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener('resize', update);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', update);
    };
  }, []);

  if (size.w < 900 || size.h < 20) {
    return <svg ref={ref} class="ledger-svg" aria-hidden="true" />;
  }

  const pad = Math.min(56, Math.max(16, size.w * 0.04));
  const xs = [
    size.w - pad - columnWidth - 14,
    size.w - pad - columnWidth - 8,
    size.w - pad + 12,
    size.w - pad + 18,
  ];
  const jitter = (k: number, i: number) => Math.sin(k * 12.9898 + i * 78.233) * 1.1;

  return (
    <svg ref={ref} class="ledger-svg" aria-hidden="true">
      {xs.map((x, i) => (
        <path
          key={i}
          d={`M${(x + jitter(1, i)).toFixed(1)} 0 C${(x + jitter(2, i)).toFixed(1)} ${(size.h * 0.33).toFixed(1)}, ${(x + jitter(3, i)).toFixed(1)} ${(size.h * 0.66).toFixed(1)}, ${(x + jitter(4, i)).toFixed(1)} ${size.h}`}
          fill="none"
          stroke="var(--rule)"
          stroke-width={i % 2 === 0 ? 1.5 : 1}
        />
      ))}
    </svg>
  );
}
