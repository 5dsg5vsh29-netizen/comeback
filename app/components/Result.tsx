"use client";

import { useMemo, useState } from "react";
import {
  buildPlan, formatLoad, predict, roundLoad,
  type Analysis, type PlanRow, type Prediction, type Unit,
} from "@/lib/engine";
import { Scatter } from "./Scatter";

const DAY = 86_400_000;
const pct = (x: number) => `${Math.round(x * 100)}%`;
const fmtDate = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" });

function Plan({ rows, unit }: { rows: PlanRow[]; unit: Unit }) {
  if (rows.length === 0) {
    return <p className="muted">No weighted exercises in the 8 weeks before your break, so there is nothing to scale.</p>;
  }
  return (
    <table className="plan">
      <thead>
        <tr><th scope="col">Exercise</th><th scope="col">Last heavy set</th><th scope="col">Restart with</th></tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const restart = roundLoad(r.restartKg, r.lastWeightKg, r.equipment, unit);
          return (
            <tr key={r.templateId}>
              <th scope="row">{r.title}{r.isCustom && <span className="tag">custom</span>}</th>
              <td>{formatLoad(r.lastWeightKg, unit)} {unit} × {r.lastReps}</td>
              <td className="restart">{restart} {unit} × {r.lastReps}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function recoveryText(p: Prediction) {
  const lo = Math.min(p.recoveryLow, p.recoveryDays);
  const hi = Math.max(p.recoveryHigh, p.recoveryDays);
  return lo === hi ? `~${p.recoveryDays} days` : `~${p.recoveryDays} days (range ${lo}–${hi})`;
}

function Confidence({ a, p }: { a: Analysis; p: Prediction }) {
  const m = a.model;
  if (p.source === "generic" || a.dataQuality === "generic") {
    return <p className="confidence">Generic estimate, not your data.</p>;
  }
  return (
    <p className="confidence">
      Based on {m.breaksUsed} of your breaks ({m.minDays}–{m.maxDays} days).
      Likely range: −{pct(p.low)} to −{pct(p.high)}.
      {p.extrapolated && ` This break is much longer than any you've had, so we use the more cautious of your data and the generic rule.`}
    </p>
  );
}

function Evidence({ a, highlight }: { a: Analysis; highlight?: number }) {
  const usable = a.breaks.filter((b) => b.loss !== null);
  return (
    <details className="card">
      <summary>Evidence: your past breaks ({usable.length})</summary>
      {usable.length === 0 ? (
        <p className="muted">No past break of {10}+ days with enough lifts before and after it. Keep logging: your next comeback will teach the model.</p>
      ) : (
        <>
          <Scatter breaks={a.breaks} model={a.model} highlight={highlight} />
          <ul className="breaks">
            {usable.map((b) => (
              <li key={b.startDay}>
                <strong>{fmtDate(b.startDay + DAY)} → {fmtDate(b.endDay)}</strong>, {b.days} days off:
                {" "}first session back −{pct(Math.max(0, b.loss!))}
                {b.recoveryDays !== null ? `, back to 97% in ${b.recoveryDays} days` : ", not back to 97% within 8 weeks"}
                {" "}({b.points.length} lifts)
              </li>
            ))}
          </ul>
        </>
      )}
    </details>
  );
}

function Method() {
  return (
    <section className="card method">
      <h2>Method and limits</h2>
      <ul>
        <li>Strength = estimated 1-rep max (Epley) from your working sets of 1–12 reps. Warm-ups and drop sets are ignored.</li>
        <li>A break is 10+ days between two workouts. For each past break we compare your first session back with the median of your last 3 sessions before it.</li>
        <li>Your first session back shows what you lifted, not always your max: you may have gone easy. Real losses can be smaller.</li>
        <li>With 3+ comparable breaks we fit a line (loss vs. break length). With 1–2 we use their median. With none we use a cautious coach rule: restart at 95% up to 4 weeks off, 90% up to 8 weeks, 80% beyond. Research shows max strength barely moves for about 4 weeks (Bosquet et al., 2013) and usually comes back in about half the time off.</li>
        <li>Bodyweight and timed exercises are not estimated. Illness, injury or big life changes are not in your logs and can change everything.</li>
      </ul>
    </section>
  );
}

export function Result({ a, unit }: { a: Analysis; unit: Unit }) {
  const [simDays, setSimDays] = useState(21);
  const sim = useMemo(() => {
    const p = predict(a.model, simDays);
    return { p, plan: buildPlan(a.planInputs, p) };
  }, [a, simDays]);

  if (a.status === "empty") {
    return (
      <section className="card center">
        <h2>No workouts yet</h2>
        <p className="muted">Comeback learns from your own breaks. Log a few weeks of lifts in Hevy (squat, bench, rows…), and come back after your next break to see what it cost you.</p>
        <a className="btn btn-ghost" href="/?demo=1">See an example with demo data</a>
      </section>
    );
  }

  const genericBanner = a.dataQuality === "generic" && (
    <p className="banner" role="note">
      <strong>Generic estimate, not your data.</strong> We didn't find a past break of 10+ days with enough sessions before and after it, so we use a cautious coach rule instead.
    </p>
  );

  if (a.status === "paused" && a.current) {
    const { prediction: p, plan } = a.current;
    return (
      <>
        {genericBanner}
        <section className="card hero">
          <p className="eyebrow">{a.daysSinceLast} days since your last workout</p>
          <p className="big">{p.loss < 0.01 ? "≈ 0%" : `−${pct(p.loss)}`}</p>
          <p className="muted">estimated strength lost</p>
          <Confidence a={a} p={p} />
        </section>
        <section className="card">
          <h2>Restart with</h2>
          <Plan rows={plan} unit={unit} />
          <p className="return">
            {p.recoveryDays === 0
              ? "You should be back to your level right away."
              : `Back to your level: ${recoveryText(p)}, around ${fmtDate(Date.now() + p.recoveryDays * DAY)}.`}
          </p>
          {a.notEstimated.length > 0 && <p className="muted small">Not estimated: {a.notEstimated.join(", ")}.</p>}
        </section>
        <Evidence a={a} highlight={a.daysSinceLast ?? undefined} />
        <Method />
      </>
    );
  }

  // En activité : simulateur
  return (
    <>
      {genericBanner}
      <section className="card hero">
        <p className="eyebrow">You're training. Planning time off?</p>
        <label htmlFor="sim" className="sim-label">If you take <strong>{simDays} days</strong> off</label>
        <input id="sim" type="range" min={7} max={60} value={simDays} onChange={(e) => setSimDays(Number(e.target.value))} />
        <p className="big">{sim.p.loss < 0.01 ? "≈ 0%" : `−${pct(sim.p.loss)}`}</p>
        <p className="muted">expected strength lost</p>
        <Confidence a={a} p={sim.p} />
      </section>
      <section className="card">
        <h2>You'd restart with</h2>
        <Plan rows={sim.plan} unit={unit} />
        <p className="return">
          {sim.p.recoveryDays === 0 ? "You'd be back to your level right away." : `Back to your level in ${recoveryText(sim.p)}.`}
        </p>
      </section>
      <Evidence a={a} highlight={simDays} />
      <Method />
    </>
  );
}
