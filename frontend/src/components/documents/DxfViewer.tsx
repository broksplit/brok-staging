import { useCallback, useMemo, useState } from 'react';
import DxfParser from 'dxf-parser';

type Pt = { x: number; y: number };

function collectSegments(dxf: ReturnType<DxfParser['parseSync']> | null): [Pt, Pt][] {
  const segments: [Pt, Pt][] = [];
  if (!dxf) return segments;

  const entities = (dxf.entities || []) as unknown[];
  for (const ent of entities) {
    const e = ent as Record<string, unknown>;
    const type = String(e.type || '').toUpperCase();
    if (type === 'LINE') {
      const v = e.vertices as { x: number; y: number }[] | undefined;
      if (v && v.length >= 2) {
        segments.push([{ x: v[0].x, y: v[0].y }, { x: v[1].x, y: v[1].y }]);
      }
    } else if (type === 'CIRCLE') {
      const c = e.center as { x: number; y: number } | undefined;
      const r = Number(e.radius);
      if (c && r > 0) {
        const steps = 48;
        let prev: Pt = { x: c.x + r, y: c.y };
        for (let i = 1; i <= steps; i++) {
          const ang = (i / steps) * Math.PI * 2;
          const cur = { x: c.x + r * Math.cos(ang), y: c.y + r * Math.sin(ang) };
          segments.push([prev, cur]);
          prev = cur;
        }
      }
    } else if (type === 'LWPOLYLINE' || type === 'POLYLINE') {
      const verts = (e.vertices as { x: number; y: number }[]) || [];
      for (let i = 0; i < verts.length - 1; i++) {
        segments.push([{ x: verts[i].x, y: verts[i].y }, { x: verts[i + 1].x, y: verts[i + 1].y }]);
      }
      const closed = Boolean(e.shape) || type === 'LWPOLYLINE';
      if (closed && verts.length > 2) {
        const last = verts[verts.length - 1];
        segments.push([{ x: last.x, y: last.y }, { x: verts[0].x, y: verts[0].y }]);
      }
    }
  }
  return segments;
}

export default function DxfViewer({ dxfText }: { dxfText: string }) {
  const parser = useMemo(() => new DxfParser(), []);
  const [scale, setScale] = useState(1);

  const layout = useMemo(() => {
    let dxf: ReturnType<DxfParser['parseSync']> | null;
    try {
      dxf = parser.parseSync(dxfText);
    } catch {
      return { segments: [] as [Pt, Pt][], w: 100, h: 100, minX: 0, minY: 0, maxX: 100, maxY: 100 };
    }
    const segments = collectSegments(dxf);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [a, b] of segments) {
      for (const p of [a, b]) {
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
      }
    }
    if (!Number.isFinite(minX)) {
      return { segments: [], w: 100, h: 100, minX: 0, minY: 0, maxX: 100, maxY: 100 };
    }
    const pad = Math.max(maxX - minX, maxY - minY) * 0.05 || 10;
    const w = maxX - minX + pad * 2;
    const h = maxY - minY + pad * 2;
    return { segments, w, h, minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
  }, [dxfText, parser]);

  const toSvg = useCallback(
    (p: Pt) => ({
      x: p.x - layout.minX,
      y: layout.maxY - p.y,
    }),
    [layout.minX, layout.maxY]
  );

  const fit = useCallback(() => setScale(1), []);

  const onWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.9 : 1.1;
    setScale((s) => Math.min(8, Math.max(0.25, s * factor)));
  };

  return (
    <div className="flex flex-col gap-2 w-full">
      <div className="flex gap-2 items-center">
        <button
          type="button"
          onClick={fit}
          className="text-xs px-2 py-1 rounded border border-white/20 text-brok-muted hover:text-brok-inverse"
        >
          Adatta allo schermo
        </button>
        <span className="text-xs text-brok-muted">Rotellina: zoom</span>
      </div>
      <div
        className="rounded-lg border border-white/10 bg-black/40 overflow-auto max-h-[min(70vh,600px)]"
        onWheel={onWheel}
      >
        <svg
          width={layout.w * scale}
          height={layout.h * scale}
          viewBox={`0 0 ${layout.w} ${layout.h}`}
          className="min-w-full"
        >
          {layout.segments.map(([a, b], i) => {
            const A = toSvg(a);
            const B = toSvg(b);
            return (
              <line
                key={i}
                x1={A.x}
                y1={A.y}
                x2={B.x}
                y2={B.y}
                stroke="currentColor"
                strokeWidth={1 / scale}
                className="text-brok"
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
}
