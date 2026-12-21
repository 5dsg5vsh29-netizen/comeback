import type { BreakSummary, LossModel } from "@/lib/engine";

/** Nuage de points perte / durée des pauses passées, avec la droite du modèle personnel. */
export function Scatter({ breaks, model, highlight }: { breaks: BreakSummary[]; model: LossModel; highlight?: number }) {
  const pts = breaks.filter((b) => b.loss !== null);
  const W = 320, H = 190, P = 34, R = 18;
  const maxX = Math.max(60, ...pts.map((b) => b.days), highlight ?? 0);
  const maxY = Math.max(0.12, ...pts.map((b) => b.loss!)) * 1.15;
  const x = (d: number) => P + (d / maxX) * (W - P - R);
  const y = (l: number) => H - P - (Math.max(0, l) / maxY) * (H - P - 8);
  const ticksY = [0, maxY / 2, maxY].map((v) => Math.round(v * 100));
  const line = model.kind === "regression"
    ? [0, maxX].map((d) => [x(d), y(model.intercept! + model.slope! * d)])
    : null;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Strength lost versus break length for your past breaks" className="scatter">
      {ticksY.map((t) => (
        <g key={t}>
          <line x1={P} x2={W - R} y1={y(t / 100)} y2={y(t / 100)} className="grid" />
          <text x={P - 6} y={y(t / 100) + 4} textAnchor="end" className="axis">{t === 0 ? "0%" : `−${t}%`}</text>
        </g>
      ))}
      {[0, Math.round(maxX / 2), maxX].map((d) => (
        <text key={d} x={x(d)} y={H - P + 16} textAnchor={d === maxX ? "end" : "middle"} className="axis">{d === maxX ? `${d} days off` : `${d}`}</text>
      ))}
      {line && <line x1={line[0][0]} y1={line[0][1]} x2={line[1][0]} y2={line[1][1]} className="fit" />}
      {pts.map((b, i) => (
        <circle key={i} cx={x(b.days)} cy={y(b.loss!)} r={5} className="dot">
          <title>{`${b.days}-day break: −${Math.round(b.loss! * 100)}%`}</title>
        </circle>
      ))}
      {highlight !== undefined && (
        <line x1={x(highlight)} x2={x(highlight)} y1={8} y2={H - P} className="now" />
      )}
    </svg>
  );
}
