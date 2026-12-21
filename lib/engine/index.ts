// Moteur d'analyse pur : aucune I/O, entièrement testable.
import type { HevyExerciseTemplate, HevyWorkout } from "../hevy/types";
import { analyzeBreak, DEFAULT_OPTIONS, findBreaks, type BreakSummary, type EngineOptions } from "./breaks";
import { backtest, buildModel, predict, type Backtest, type LossModel, type Prediction } from "./model";
import { median } from "./stats";
import { buildPlan, planInputs, type PlanInput, type PlanRow } from "./plan";
import { buildSessions, DAY, dayOf } from "./sessions";

export * from "./units";
export { predict, buildPlan, genericLoss } from "./model-exports";
export type { LossModel, Prediction, PlanInput, PlanRow, BreakSummary, Backtest };

export type AnalysisStatus = "empty" | "paused" | "comeback" | "active";

/** Reprise en cours : la dernière pause s'est terminée il y a 28 jours ou moins. */
export type Comeback = {
  breakDays: number;
  returnDay: number;
  daysSinceReturn: number;
  /** Médiane, sur les exercices suivis, du meilleur e1RM depuis le retour / référence. */
  progress: number;
  actualLoss: number; // perte mesurée à la 1re séance (médiane)
  expected: Prediction; // ce que le modèle (sans cette pause) aurait prédit
  expectedBackDay: number;
  allBack: boolean;
  backAfterDays: number | null; // si tout est revenu : jours jusqu'au retour (médiane)
  lifts: { templateId: string; title: string; referenceE1rm: number; bestSincePct: number; back: boolean; backDays?: number }[];
};

const COMEBACK_WINDOW_DAYS = 28;

export type Analysis = {
  status: AnalysisStatus;
  workoutsAnalyzed: number;
  firstDay: number | null;
  lastDay: number | null;
  daysSinceLast: number | null;
  /** "generic" = pas assez de pauses passées comparables : bandeau obligatoire. */
  dataQuality: "personal" | "generic";
  model: LossModel;
  breaks: BreakSummary[];
  planInputs: PlanInput[];
  notEstimated: string[];
  /** Seulement si status = paused. */
  current: { prediction: Prediction; plan: PlanRow[]; returnDay: number } | null;
  /** Seulement si status = comeback. */
  comeback: Comeback | null;
  backtest: Backtest | null;
};

export function analyze(
  workouts: HevyWorkout[],
  templateList: HevyExerciseTemplate[],
  now: Date,
  options: Partial<EngineOptions> = {},
): Analysis {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const templates = new Map(templateList.filter((t) => t.id).map((t) => [t.id!, t]));
  const sessions = buildSessions(workouts, templates);
  const today = dayOf(now.getTime());

  if (sessions.length === 0) {
    const model = buildModel([]);
    return {
      status: "empty", workoutsAnalyzed: workouts.length, firstDay: null, lastDay: null,
      daysSinceLast: null, dataQuality: "generic", model, breaks: [], planInputs: [],
      notEstimated: [], current: null, comeback: null, backtest: null,
    };
  }

  const breaks = findBreaks(sessions, opts).map((b) => analyzeBreak(sessions, b, opts));
  const model = buildModel(breaks);
  const last = sessions[sessions.length - 1].day;
  const daysSinceLast = Math.max(0, Math.round((today - last) / DAY));
  const { inputs, notEstimated } = planInputs(sessions, last, templates);
  const paused = daysSinceLast >= opts.minBreakDays;

  let current: Analysis["current"] = null;
  if (paused) {
    const prediction = predict(model, daysSinceLast);
    current = {
      prediction,
      plan: buildPlan(inputs, prediction),
      returnDay: today + prediction.recoveryDays * DAY,
    };
  }

  let comeback: Comeback | null = null;
  const lastBreak = breaks[breaks.length - 1];
  if (!paused && lastBreak && lastBreak.points.length > 0) {
    const daysSinceReturn = Math.round((today - lastBreak.endDay) / DAY);
    if (daysSinceReturn <= COMEBACK_WINDOW_DAYS) {
      const pts = [...lastBreak.points].sort((a, b) => b.referenceE1rm - a.referenceE1rm).slice(0, 6);
      const expected = predict(buildModel(breaks.slice(0, -1)), lastBreak.days);
      const allBack = lastBreak.points.every((p) => p.recovery === "recovered");
      comeback = {
        breakDays: lastBreak.days,
        returnDay: lastBreak.endDay,
        daysSinceReturn,
        progress: Math.min(1.1, median(lastBreak.points.map((p) => p.bestSincePct))),
        actualLoss: Math.max(0, lastBreak.loss ?? 0),
        expected,
        expectedBackDay: lastBreak.endDay + expected.recoveryDays * DAY,
        allBack,
        backAfterDays: allBack ? lastBreak.recoveryDays : null,
        lifts: pts.map((p) => ({
          templateId: p.templateId, title: p.title, referenceE1rm: p.referenceE1rm,
          bestSincePct: p.bestSincePct, back: p.recovery === "recovered", backDays: p.recoveryDays,
        })),
      };
    }
  }

  return {
    status: paused ? "paused" : comeback ? "comeback" : "active",
    workoutsAnalyzed: workouts.length,
    firstDay: sessions[0].day,
    lastDay: last,
    daysSinceLast,
    dataQuality: model.kind === "generic" ? "generic" : "personal",
    model,
    breaks,
    planInputs: inputs,
    notEstimated,
    current,
    comeback,
    backtest: backtest(breaks),
  };
}
