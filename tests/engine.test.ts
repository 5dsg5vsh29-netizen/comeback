import { describe, expect, it } from "vitest";
import { analyze, roundLoad, predict } from "@/lib/engine";
import { buildSessions, e1rm, isWorkingSet } from "@/lib/engine/sessions";
import { makeDemoWorkouts, DEMO_TEMPLATES } from "@/lib/demo/dataset";
import { NOW, regular, sets, workout } from "./helpers";

const SQUAT_TPL = [{ id: "squat", title: "Squat (Barbell)", type: "weight_reps", equipment: "barbell" }];

describe("e1RM and set filtering", () => {
  it("uses Epley, and the weight itself for singles", () => {
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(100, 5)).toBeCloseTo(116.67, 2);
  });
  it("keeps only normal/failure sets with weight > 0 and 1-12 reps", () => {
    expect(isWorkingSet({ type: "normal", weight_kg: 100, reps: 5 })).toBe(true);
    expect(isWorkingSet({ type: "failure", weight_kg: 100, reps: 12 })).toBe(true);
    expect(isWorkingSet({ type: "warmup", weight_kg: 100, reps: 5 })).toBe(false);
    expect(isWorkingSet({ type: "dropset", weight_kg: 100, reps: 5 })).toBe(false);
    expect(isWorkingSet({ type: "normal", weight_kg: null, reps: 5 })).toBe(false);
    expect(isWorkingSet({ type: "normal", weight_kg: 100, reps: null })).toBe(false);
    expect(isWorkingSet({ type: "normal", weight_kg: 0, reps: 5 })).toBe(false);
    expect(isWorkingSet({ type: "normal", weight_kg: 100, reps: 15 })).toBe(false);
  });
});

describe("analyze: account sizes", () => {
  it("0 workouts → empty state", () => {
    const a = analyze([], [], NOW);
    expect(a.status).toBe("empty");
    expect(a.dataQuality).toBe("generic");
    expect(a.current).toBeNull();
  });

  it("1 workout → generic estimate, paused if old", () => {
    const a = analyze([workout(20, [{ id: "squat", sets: sets(100, 5) }])], SQUAT_TPL, NOW);
    expect(a.status).toBe("paused");
    expect(a.dataQuality).toBe("generic");
    expect(a.current!.prediction.source).toBe("generic");
    expect(a.current!.prediction.loss).toBe(0.05);
    expect(a.current!.plan[0].lastWeightKg).toBe(100);
  });

  it("no break at all + trained yesterday → active, generic model", () => {
    const a = analyze(regular(90, 1, () => 100), SQUAT_TPL, NOW);
    expect(a.status).toBe("active");
    expect(a.breaks).toHaveLength(0);
    expect(a.dataQuality).toBe("generic");
  });

  it("only warm-up sets → exercise not estimated", () => {
    const w = [5, 3, 1].map((d) => workout(d, [{ id: "squat", sets: [{ type: "warmup", weight_kg: 60, reps: 5 }] }]));
    const a = analyze(w, SQUAT_TPL, NOW);
    expect(a.planInputs).toHaveLength(0);
    expect(a.notEstimated).toEqual(["Squat (Barbell)"]);
  });

  it("weight null / reps null / bodyweight / duration exercises are ignored without crashing", () => {
    const w = workout(2, [
      { id: "squat", sets: [{ type: "normal", weight_kg: null, reps: 5 }, { type: "normal", weight_kg: 100, reps: null }] },
      { id: "plank", sets: [{ type: "normal", duration_seconds: 60 }] },
      { id: "pullup", sets: [{ type: "normal", weight_kg: 10, reps: 8 }] },
    ]);
    const tpls = [...SQUAT_TPL, { id: "plank", title: "Plank", type: "duration" }, { id: "pullup", title: "Pull Up", type: "bodyweight_reps" }];
    const a = analyze([w], tpls, NOW);
    expect(a.planInputs).toHaveLength(0);
    expect(a.notEstimated.sort()).toEqual(["Plank", "Pull Up", "Squat (Barbell)"]);
  });

  it("two workouts on the same day are merged (no fake gap, best e1RM kept)", () => {
    const w = [
      workout(1, [{ id: "squat", sets: sets(100, 5) }]),
      workout(1, [{ id: "squat", sets: sets(110, 5) }]),
    ];
    expect(buildSessions(w)).toHaveLength(1);
    expect(analyze(w, SQUAT_TPL, NOW).planInputs[0].lastWeightKg).toBe(110);
  });
});

describe("analyze: breaks", () => {
  // 3 mois réguliers à 100 kg, pause de 20 jours, retour à 92 kg, remontée à 100 kg.
  function oneBreak(returnWeights = [92, 95, 97, 100, 100]) {
    const before = regular(150, 60, () => 100);
    const after = returnWeights.map((wt, i) => workout(40 - i * 3, [{ id: "squat", sets: sets(wt, 5) }]));
    const tail = regular(25, 1, () => 100);
    return [...before, ...after, ...tail];
  }

  it("measures loss and recovery of a past break", () => {
    const a = analyze(oneBreak(), SQUAT_TPL, NOW);
    expect(a.breaks).toHaveLength(1);
    const b = a.breaks[0];
    expect(b.days).toBe(20);
    expect(b.loss).toBeCloseTo(0.08, 5);
    expect(b.points[0].recovery).toBe("recovered");
    expect(b.points[0].recoveryDays).toBe(6); // 97 kg ≥ 97 %
    expect(a.model.kind).toBe("median");
    expect(a.dataQuality).toBe("personal");
  });

  it("marks 'not recovered' after 8 weeks without reaching 97 %", () => {
    const before = regular(200, 120, () => 100);
    const after = regular(100, 1, () => 90);
    const a = analyze([...before, ...after], SQUAT_TPL, NOW);
    expect(a.breaks[0].points[0].recovery).toBe("not_recovered");
  });

  it("ignores an exercise dropped after the break", () => {
    const before = regular(150, 60, () => 100);
    const after = regular(40, 1, () => 60, "bench");
    const a = analyze([...before, ...after], [...SQUAT_TPL, { id: "bench", title: "Bench", type: "weight_reps", equipment: "barbell" }], NOW);
    expect(a.breaks[0].points).toHaveLength(0);
    expect(a.dataQuality).toBe("generic");
  });

  it("ongoing break → paused with a plan", () => {
    const a = analyze(regular(119, 14, () => 100), SQUAT_TPL, NOW);
    expect(a.status).toBe("paused");
    expect(a.daysSinceLast).toBe(14);
    expect(a.current!.plan[0].restartKg).toBeCloseTo(95, 5);
  });

  it("break longer than 6 months → generic 80 % restart, not an extrapolated personal guess", () => {
    const history = [...oneBreak().filter((w) => Date.parse(w.start_time!) < NOW.getTime() - 25 * 86400000)];
    // décale tout de 200 jours dans le passé, pause actuelle ≈ 200 jours
    const shifted = history.map((w) => ({ ...w, start_time: new Date(Date.parse(w.start_time!) - 200 * 86400000).toISOString() }));
    const a = analyze(shifted, SQUAT_TPL, NOW);
    expect(a.status).toBe("paused");
    expect(a.current!.prediction.extrapolated).toBe(true);
    expect(a.current!.prediction.loss).toBeGreaterThanOrEqual(0.2);
  });

  it("custom exercises are grouped by template id, not by name", () => {
    const w = [
      ...regular(30, 1, () => 50, "custom-1"),
      ...regular(30, 1, () => 70, "custom-2"),
    ].map((x) => ({ ...x, exercises: x.exercises!.map((e) => ({ ...e, title: "My Press" })) }));
    const a = analyze(w, [{ id: "custom-1", is_custom: true }, { id: "custom-2", is_custom: true }], NOW);
    expect(a.planInputs).toHaveLength(2);
    expect(a.planInputs.every((p) => p.isCustom)).toBe(true);
  });
});

describe("model", () => {
  it("never recommends more than before, never more than 50 % loss", () => {
    const p = predict({ kind: "regression", breaksUsed: 3, minDays: 10, maxDays: 40, losses: [], intercept: -0.2, slope: 0, rse: 0, recoveryRatios: [] }, 20);
    expect(p.loss).toBe(0);
    const q = predict({ kind: "regression", breaksUsed: 3, minDays: 10, maxDays: 40, losses: [], intercept: 0.9, slope: 0, rse: 0, recoveryRatios: [] }, 20);
    expect(q.loss).toBe(0.5);
  });
  it("generic table: ≤28 d → 95 %, 29–56 d → 90 %, > 56 d → 80 %", () => {
    const g = { kind: "generic" as const, breaksUsed: 0, minDays: null, maxDays: null, losses: [], recoveryRatios: [] };
    expect(predict(g, 28).loss).toBe(0.05);
    expect(predict(g, 29).loss).toBe(0.1);
    expect(predict(g, 57).loss).toBe(0.2);
    expect(predict(g, 30).recoveryDays).toBe(15);
  });
});

describe("plate rounding", () => {
  it("kg barbell → 2.5 kg, dumbbell → 2 kg, never above the pre-break load", () => {
    expect(roundLoad(92.4, 100, "barbell", "kg")).toBe(92.5);
    expect(roundLoad(99.6, 100, "barbell", "kg")).toBe(97.5);
    expect(roundLoad(21.1, 22, "dumbbell", "kg")).toBe(20);
  });
  it("lbs user → 5 lb steps", () => {
    // 100 kg = 220.46 lb ; −5 % = 209.4 lb → 210 lb
    expect(roundLoad(95, 100, "barbell", "lb")).toBe(210);
    expect(roundLoad(95, 100, "machine", "lb") % 5).toBe(0);
  });
});

describe("demo dataset", () => {
  it("tells the intended story: 3 past breaks (10, 16, 35 d), current break 14 d, personal model", () => {
    const a = analyze(makeDemoWorkouts(NOW), DEMO_TEMPLATES, NOW);
    expect(a.status).toBe("paused");
    expect(a.daysSinceLast).toBe(14);
    expect(a.breaks.map((b) => b.days)).toEqual([10, 16, 35]);
    expect(a.model.kind).toBe("regression");
    expect(a.current!.plan).toHaveLength(5);
    const loss = a.current!.prediction.loss;
    expect(loss).toBeGreaterThan(0.01);
    expect(loss).toBeLessThan(0.08);
    expect(a.notEstimated).toEqual(expect.arrayContaining(["Pull Up", "Plank"]));
  });
});

describe("equipment fallback", () => {
  it("reads equipment from the Hevy title when templates are missing", async () => {
    const { equipmentFromTitle } = await import("@/lib/engine/plan");
    expect(equipmentFromTitle("Incline Bench Press (Dumbbell)")).toBe("dumbbell");
    expect(equipmentFromTitle("Squat (Barbell)")).toBe("barbell");
    expect(equipmentFromTitle("Triceps Rope Pushdown")).toBeUndefined();
    const a = analyze([workout(1, [{ id: "x", title: "Incline Bench Press (Dumbbell)", sets: sets(30, 8) }])], [], NOW);
    expect(a.planInputs[0].equipment).toBe("dumbbell");
  });
});

describe("main lifts ranking", () => {
  it("ranks a heavy regular lift above a more frequent light isolation move", () => {
    const w = [];
    for (let d = 40; d >= 1; d -= 3) {
      const ex = [{ id: "raise", title: "Lateral Raise (Cable)", sets: sets(10, 12) }];
      if (d % 6 === 1) ex.push({ id: "squat", title: "Squat (Barbell)", sets: sets(120, 5) });
      w.push(workout(d, ex));
    }
    const a = analyze(w, [], NOW);
    expect(a.planInputs[0].templateId).toBe("squat");
  });
});

describe("comeback and backtest", () => {
  it("demo 'comeback' scenario → comeback state with progress and expectation", () => {
    const a = analyze(makeDemoWorkouts(NOW, "comeback"), DEMO_TEMPLATES, NOW);
    expect(a.status).toBe("comeback");
    expect(a.comeback!.breakDays).toBe(14);
    expect(a.comeback!.daysSinceReturn).toBe(6);
    expect(a.comeback!.progress).toBeGreaterThan(0.9);
    expect(a.comeback!.lifts.length).toBeGreaterThan(0);
  });

  it("backtest needs 3 usable breaks, and the demo model beats the generic rule", () => {
    const a = analyze(makeDemoWorkouts(NOW), DEMO_TEMPLATES, NOW);
    expect(a.backtest!.n).toBe(3);
    expect(a.backtest!.mae).toBeLessThan(a.backtest!.genericMae);
    expect(analyze(regular(119, 14, () => 100), SQUAT_TPL, NOW).backtest).toBeNull();
  });

  it("explains why a break was skipped", () => {
    const before = regular(150, 60, () => 100);
    const after = regular(40, 1, () => 60, "bench");
    const a = analyze([...before, ...after], [...SQUAT_TPL, { id: "bench", title: "Bench", type: "weight_reps" }], NOW);
    expect(a.breaks[0].excluded).toBe("lifts_not_resumed");
  });

  it("an old comeback (> 28 days) is just 'active'", () => {
    const before = regular(150, 70, () => 100);
    const after = regular(50, 1, () => 100);
    expect(analyze([...before, ...after], SQUAT_TPL, NOW).status).toBe("active");
  });

  it("shrinks a single-break model toward the generic rule", () => {
    const m = { kind: "median" as const, breaksUsed: 1, minDays: 20, maxDays: 20, losses: [0.2], recoveryRatios: [] };
    // 1/3 × 20 % + 2/3 × 5 % = 10 %
    expect(predict(m, 20).loss).toBeCloseTo(0.1, 5);
  });
});
