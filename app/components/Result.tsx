"use client";

import { useMemo, useState } from "react";
import {
  buildPlan, formatLoad, predict, roundLoad,
  type Analysis, type Backtest, type PlanRow, type Prediction, type Unit,
} from "@/lib/engine";
import { personalWeight } from "@/lib/engine/model";
import { ShareButton } from "./ShareButton";
import { Scatter } from "./Scatter";

const DAY = 86_400_000;
const pct = (x: number) => `${Math.round(x * 100)}%`;
const fmtDate = (ms: number) => {
  const d = new Date(ms);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) });
};

function Plan({ rows, unit }: { rows: PlanRow[]; unit: Unit }) {
  if (rows.length === 0) {
    return <p className="muted">No weighted exercises in the 8 weeks before your break, so there is nothing to scale.</p>;
  }
  return (
    <table className="plan">
      <thead>
        <tr><th scope="col">Exercise</th><th scope="col">Last set</th><th scope="col">Restart with</th></tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const restart = roundLoad(r.restartKg, r.lastWeightKg, r.equipment, unit);
          return (
            <tr key={r.templateId}>
              <th scope="row">{r.title}{r.isCustom && <span className="tag">custom</span>}</th>
              <td className="nowrap">{formatLoad(r.lastWeightKg, unit)} {unit} × {r.lastReps}</td>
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
  const w = Math.round(personalWeight(m.breaksUsed) * 100);
  return (
    <div className="confidence">
      <p>
        Based on {m.breaksUsed} of your breaks ({m.minDays}–{m.maxDays} days), weighted {w}% vs. {100 - w}% for the generic rule.
        Likely range: −{pct(p.low)} to −{pct(p.high)}.
        {p.extrapolated && ` This break is much longer than any you've had, so we use the more cautious of your data and the generic rule.`}
      </p>
      {a.backtest && <BacktestLine b={a.backtest} />}
    </div>
  );
}

function BacktestLine({ b }: { b: Backtest }) {
  const mine = (b.mae * 100).toFixed(1), gen = (b.genericMae * 100).toFixed(1);
  const better = b.mae < b.genericMae;
  return (
    <p className="backtest">
      <strong>Tested on your history:</strong> predicting each of your {b.n} past breaks from the others,
      we were off by {mine} points on average ({better ? "vs." : "but the generic rule did"} {gen}{better ? " for the generic rule" : ""}).
      {!better && " Your breaks are hard to predict, so treat this as a rough guide."}
    </p>
  );
}

const EXCLUDED: Record<string, string> = {
  no_regular_lifts: "not used: no lift done at least twice in the 6 weeks before",
  lifts_not_resumed: "not used: none of your regular lifts in your first 3 sessions back",
};

function Evidence({ a, highlight }: { a: Analysis; highlight?: number }) {
  const usable = a.breaks.filter((b) => b.loss !== null);
  const skipped = a.breaks.filter((b) => b.excluded);
  return (
    <details className="card">
      <summary>Evidence: your past breaks ({usable.length} used{skipped.length ? `, ${skipped.length} skipped` : ""})</summary>
      {skipped.length > 0 && (
        <ul className="breaks skipped">
          {skipped.map((b) => (
            <li key={b.startDay}>{fmtDate(b.startDay + DAY)} → {fmtDate(b.endDay)}, {b.days} days off: {EXCLUDED[b.excluded!]}.</li>
          ))}
        </ul>
      )}
      {usable.length === 0 ? (
        <p className="muted">{a.breaks.length === 0 ? "No break of 10+ days in your history yet." : "None of your breaks had the same lifts before and after."} Keep logging: your next comeback will teach the model.</p>
      ) : (
        <>
          <Scatter breaks={a.breaks} model={a.model} highlight={highlight} />
          <ul className="breaks">
            {usable.map((b) => (
              <li key={b.startDay}>
                <strong>{fmtDate(b.startDay + DAY)} → {fmtDate(b.endDay)}</strong>, {b.days} days off:
                {" "}first session back −{pct(Math.max(0, b.loss!))}
                {b.recoveryDays === null ? ", not back to 97% within 8 weeks" : b.recoveryDays < 1 ? ", back to 97% right away" : `, back to 97% in ${Math.round(b.recoveryDays)} days`}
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
        <li>Few breaks means little evidence, so your data is blended with the generic rule (weight n / (n + 2): 1 break counts for 33%, 3 breaks for 60%). With 3+ breaks we also test the model on your own history: each break is predicted from the others, and we show how far off we were.</li>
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
          {plan[0] && (
            <ShareButton
              text={`${a.daysSinceLast} days off cost me about −${pct(p.loss)}. Restart: ${roundLoad(plan[0].restartKg, plan[0].lastWeightKg, plan[0].equipment, unit)} ${unit} on ${plan[0].title}.`}
              params={{ kind: "paused", days: a.daysSinceLast ?? 0, loss: Math.round(p.loss * 100), lift: plan[0].title, w: roundLoad(plan[0].restartKg, plan[0].lastWeightKg, plan[0].equipment, unit), u: unit }}
            />
          )}
        </section>
        <Evidence a={a} highlight={a.daysSinceLast ?? undefined} />
        <Method />
      </>
    );
  }

  if (a.status === "comeback" && a.comeback) {
    const c = a.comeback;
    const p = Math.round(c.progress * 100);
    const backCount = c.lifts.filter((l) => l.back).length;
    const overdue = c.expectedBackDay <= Date.now();
    return (
      <>
        {genericBanner}
        <section className="card hero">
          <p className="eyebrow">Day {c.daysSinceReturn} after a {c.breakDays}-day break</p>
          <p className="big">{Math.min(p, 100)}%</p>
          <p className="muted">of your pre-break strength</p>
          <div className="meter" role="img" aria-label={`${p}% recovered`}><span style={{ width: `${Math.min(100, p)}%` }} /></div>
          <div className="confidence">
            <p>
              Your first session back: <strong>−{pct(c.actualLoss)}</strong>. We expected −{pct(c.expected.loss)}
              {c.expected.source === "generic" ? " (generic rule)" : " from your previous breaks"}.
              {" "}{c.actualLoss <= c.expected.loss ? "You held up better than expected." : "A bit more than expected: no rush."}
            </p>
            <p>
              {c.allBack
                ? `You're fully back: every lift reached 97% of its old level${c.backAfterDays !== null ? ` within ${c.backAfterDays} days` : ""}.`
                : `${backCount} of ${c.lifts.length} lifts are back to 97%. ` +
                  (overdue ? "The rest should follow within a few sessions." : `Full comeback expected around ${fmtDate(c.expectedBackDay)}.`)}
            </p>
          </div>
        </section>
        <section className="card">
          <h2>Lift by lift</h2>
          <table className="plan">
            <thead><tr><th scope="col">Exercise</th><th scope="col">Before (e1RM)</th><th scope="col">Best since</th></tr></thead>
            <tbody>
              {c.lifts.map((l) => (
                <tr key={l.templateId}>
                  <th scope="row">{l.title}</th>
                  <td className="nowrap">{formatLoad(l.referenceE1rm, unit)} {unit}</td>
                  <td className="restart-none">
                    {Math.round(l.bestSincePct * 100)}% {l.back ? <span className="ok">✓ {l.backDays ? `back in ${l.backDays} d` : "back right away"}</span> : <span className="pending">in progress</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ShareButton
            text={`My ${c.breakDays}-day break cost me −${pct(c.actualLoss)}. ${c.allBack ? `Back to 100% in ${c.backAfterDays ?? c.daysSinceReturn} days.` : `${Math.min(p, 100)}% back after ${c.daysSinceReturn} days.`}`}
            params={{ kind: "comeback", days: c.breakDays, loss: Math.round(c.actualLoss * 100), progress: Math.min(p, 100), since: c.daysSinceReturn }}
          />
        </section>
        <Evidence a={a} highlight={c.breakDays} />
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
