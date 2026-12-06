import { useState } from "react";
import { EmptyState } from "../../components/ui";
import type { CountBy } from "../../types/api";

/** Daily check-in volume as an accessible SVG line chart. Uses the theme's --chart-1 token. */
export function TrendChart({ data }: { data: { date: string; count: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 720, H = 220, P = { t: 12, r: 12, b: 26, l: 32 };
  const max = Math.max(1, ...data.map((d) => d.count));
  const niceMax = max <= 4 ? max : Math.ceil(max / 4) * 4;
  const iw = W - P.l - P.r, ih = H - P.t - P.b;
  const fmt = (s: string) => new Date(s + "T00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const total = data.reduce((a, d) => a + d.count, 0);
  if (total === 0) return <EmptyState title="No check-ins in this period" text="Try a wider date range." />;
  const step = Math.ceil(data.length / 7);
  const x = (i: number) => P.l + (data.length === 1 ? iw / 2 : (i / (data.length - 1)) * iw);
  const y = (n: number) => P.t + ih - (n / niceMax) * ih;
  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.count).toFixed(1)}`).join(" ");
  const area = `${line} L${x(data.length - 1).toFixed(1)},${P.t + ih} L${x(0).toFixed(1)},${P.t + ih} Z`;
  const h = hover != null ? data[hover] : null;

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const vx = ((e.clientX - r.left) / r.width) * W;
    setHover(Math.min(data.length - 1, Math.max(0, Math.round(((vx - P.l) / iw) * (data.length - 1)))));
  };

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Daily check-ins, ${total} in total over ${data.length} days`} className="h-auto w-full touch-pan-y"
        onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}><line x1={P.l} x2={W - P.r} y1={y(f * niceMax)} y2={y(f * niceMax)} stroke="var(--border)" strokeDasharray={f ? "3 4" : undefined} />
            <text x={P.l - 6} y={y(f * niceMax) + 4} textAnchor="end" fontSize="10" fill="var(--muted-foreground)">{Math.round(f * niceMax)}</text></g>
        ))}
        {data.map((d, i) => i % step === 0 && (
          <text key={d.date} x={x(i)} y={H - 8} textAnchor="middle" fontSize="10" fill="var(--muted-foreground)">{fmt(d.date)}</text>
        ))}
        <path d={area} fill="var(--chart-1)" opacity={0.12} />
        <path d={line} fill="none" stroke="var(--chart-1)" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        {data.length <= 31 && data.map((d, i) => <circle key={d.date} cx={x(i)} cy={y(d.count)} r={2.5} fill="var(--card)" stroke="var(--chart-1)" strokeWidth={1.5} />)}
        {hover != null && h && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={P.t + ih} stroke="var(--muted-foreground)" strokeDasharray="3 3" opacity={0.6} />
            <circle cx={x(hover)} cy={y(h.count)} r={5} fill="var(--chart-1)" stroke="var(--card)" strokeWidth={2} />
          </g>
        )}
      </svg>
      {h && (
        <div className="pointer-events-none absolute right-2 top-0 rounded-lg border bg-popover px-3 py-1.5 text-xs shadow-md">
          <span className="text-muted-foreground">{fmt(h.date)}</span> · <b className="tabular-nums">{h.count}</b> {h.count === 1 ? "check-in" : "check-ins"}
        </div>
      )}
    </div>
  );
}

/** Ranked horizontal bars: one hue, length carries the value. */
export function RankedBars({ rows, empty = "No data for this period" }: { rows: CountBy[]; empty?: string }) {
  if (rows.length === 0) return <p className="px-5 py-10 text-center text-sm text-muted-foreground">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.count));
  const total = rows.reduce((a, r) => a + r.count, 0);
  return (
    <ul className="space-y-4 p-5">
      {rows.map((r) => (
        <li key={r.id}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-medium">{r.name}{r.group && <span className="ml-1.5 font-normal text-muted-foreground">{r.group}</span>}</span>
            <span className="shrink-0 tabular-nums text-muted-foreground"><b className="text-foreground">{r.count}</b> · {Math.round((r.count / total) * 100)}%</span>
          </div>
          <div className="h-2 rounded-full bg-muted" role="presentation">
            <div className="h-2 rounded-full bg-chart-1 transition-[width] duration-500" style={{ width: `${(r.count / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
