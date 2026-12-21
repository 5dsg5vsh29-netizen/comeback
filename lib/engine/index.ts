// Moteur d'analyse pur : aucune I/O, entièrement testable.
import type { HevyExerciseTemplate, HevyWorkout } from "../hevy/types";
import { analyzeBreak, DEFAULT_OPTIONS, findBreaks, type BreakSummary, type EngineOptions } from "./breaks";
import { buildModel, predict, type LossModel, type Prediction } from "./model";
import { buildPlan, planInputs, type PlanInput, type PlanRow } from "./plan";
import { buildSessions, DAY, dayOf } from "./sessions";

export * from "./units";
export { predict, buildPlan, genericLoss } from "./model-exports";
export type { LossModel, Prediction, PlanInput, PlanRow, BreakSummary };

export type AnalysisStatus = "empty" | "paused" | "active";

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
      notEstimated: [], current: null,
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

  return {
    status: paused ? "paused" : "active",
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
  };
}
