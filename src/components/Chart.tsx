import { useEffect, useRef, useState } from "react";

export type Day = { date: Date; received: number; replied: number };

const SERIES = [
  { key: "received", label: "Comments received" },
  { key: "replied", label: "Replies posted" },
] as const;

function niceMax(v: number) {
  for (const s of [4, 6, 8, 10, 12, 16, 20, 30, 40, 60, 80, 100, 150, 200, 300, 500, 1000]) if (v <= s) return s;
  return Math.ceil(v / 1000) * 1000;
}

const fmt = (d: Date) => d.toLocaleDateString(undefined, { month: "short", day: "numeric" });

/** Two-line daily chart: comments received vs. replies posted. One shared count axis. */
export default function Chart({ days }: { days: Day[] }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const H = 260;
  const m = { l: 30, r: 16, t: 14, b: 26 };
  const max = niceMax(Math.max(1, ...days.map((d) => Math.max(d.received, d.replied))));
  const x = (i: number) => m.l + (i * (w - m.l - m.r)) / Math.max(1, days.length - 1);
  const y = (v: number) => m.t + (H - m.t - m.b) * (1 - v / max);
  const path = (k: "received" | "replied") => days.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d[k]).toFixed(1)}`).join("");
  const every = w < 480 ? 3 : 2;

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - box.left - m.l) / (w - m.l - m.r)) * (days.length - 1));
    setHover(Math.min(days.length - 1, Math.max(0, i)));
  };

  const h = hover == null ? null : days[hover];

  return (
    <div className="chart" ref={wrap}>
      <div className="legend" aria-hidden="true">
        {SERIES.map((s) => (
          <span key={s.key}>
            <i className={"sw " + s.key} />
            {s.label}
          </span>
        ))}
      </div>
      <svg width={w} height={H} role="img" aria-label="Comments received and replies posted per day, last 14 days" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        {[0, max / 2, max].map((t) => (
          <g key={t}>
            <line x1={m.l} x2={w - m.r} y1={y(t)} y2={y(t)} className="grid" />
            <text x={m.l - 8} y={y(t) + 4} textAnchor="end" className="tick">
              {t}
            </text>
          </g>
        ))}
        {days.map((d, i) =>
          (days.length - 1 - i) % every === 0 ? (
            <text key={i} x={x(i)} y={H - 6} textAnchor={i === days.length - 1 ? "end" : "middle"} className="tick">
              {i === days.length - 1 ? "Today" : fmt(d.date)}
            </text>
          ) : null,
        )}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={m.t} y2={H - m.b} className="cross" />}
        <defs>
          <linearGradient id="area-received" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#5a4fb0" stopOpacity="0.22" />
            <stop offset="1" stopColor="#5a4fb0" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${path("received")}L${x(days.length - 1).toFixed(1)},${y(0).toFixed(1)}L${x(0).toFixed(1)},${y(0).toFixed(1)}Z`} className="area" />
        <path d={path("received")} className="line received" />
        <path d={path("replied")} className="line replied" />
        {hover != null &&
          SERIES.map((s) => <circle key={s.key} cx={x(hover)} cy={y(days[hover][s.key])} r={5.5} className={"dot " + s.key} />)}
      </svg>
      {h && hover != null && (
        <div className="tip" style={x(hover) > w / 2 ? { right: w - x(hover) + 12 } : { left: x(hover) + 12 }}>
          <strong>{h.date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</strong>
          {SERIES.map((s) => (
            <span key={s.key}>
              <i className={"sw " + s.key} />
              {s.label}
              <b>{h[s.key]}</b>
            </span>
          ))}
        </div>
      )}
      <table className="sr-only">
        <caption>Comments received and replies posted per day</caption>
        <thead>
          <tr>
            <th>Day</th>
            <th>Received</th>
            <th>Replied</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => (
            <tr key={d.date.toISOString()}>
              <td>{fmt(d.date)}</td>
              <td>{d.received}</td>
              <td>{d.replied}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
