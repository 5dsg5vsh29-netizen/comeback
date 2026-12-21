import type { HevyExerciseTemplate, HevySet, HevyWorkout } from "../hevy/types";

export const DAY = 86_400_000;

export type TopSet = { weightKg: number; reps: number; e1rm: number };

export type ExerciseSession = {
  templateId: string;
  title: string;
  e1rm: number;
  top: TopSet; // série de travail au meilleur e1RM de la séance
};

export type Session = {
  day: number; // début du jour UTC, en ms
  exercises: Map<string, ExerciseSession>;
  /** Exercices présents mais non estimables (poids du corps, durée, pas de série valide). */
  unestimated: Map<string, string>;
};

const WORKING_TYPES = new Set(["normal", "failure"]);
// Types où weight_kg n'est pas une charge externe exploitable pour un e1RM.
const EXCLUDED_TEMPLATE_TYPES = new Set([
  "reps_only", "bodyweight_reps", "bodyweight_assisted_reps",
  "duration", "weight_duration", "distance_duration", "short_distance_weight",
]);

export function e1rm(weightKg: number, reps: number): number {
  return reps === 1 ? weightKg : weightKg * (1 + reps / 30);
}

export function isWorkingSet(s: HevySet): s is HevySet & { weight_kg: number; reps: number } {
  const type = s.type ?? "normal";
  return (
    WORKING_TYPES.has(type) &&
    typeof s.weight_kg === "number" && s.weight_kg > 0 &&
    typeof s.reps === "number" && Number.isInteger(s.reps) && s.reps >= 1 && s.reps <= 12
  );
}

export const dayOf = (ms: number) => Math.floor(ms / DAY) * DAY;

/**
 * Transforme les séances brutes en sessions journalières triées.
 * Deux séances le même jour (UTC) sont fusionnées : on garde le meilleur e1RM.
 */
export function buildSessions(
  workouts: HevyWorkout[],
  templates: Map<string, HevyExerciseTemplate> = new Map(),
): Session[] {
  const byDay = new Map<number, Session>();
  for (const w of workouts) {
    const t = w.start_time ? Date.parse(w.start_time) : NaN;
    if (!Number.isFinite(t)) continue;
    const day = dayOf(t);
    let s = byDay.get(day);
    if (!s) {
      s = { day, exercises: new Map(), unestimated: new Map() };
      byDay.set(day, s);
    }
    for (const ex of w.exercises ?? []) {
      const id = ex.exercise_template_id;
      if (!id) continue;
      const tpl = templates.get(id);
      const title = tpl?.title ?? ex.title ?? "Unknown exercise";
      if (tpl?.type && EXCLUDED_TEMPLATE_TYPES.has(tpl.type)) {
        s.unestimated.set(id, title);
        continue;
      }
      let best: TopSet | null = null;
      for (const set of ex.sets ?? []) {
        if (!isWorkingSet(set)) continue;
        const v = e1rm(set.weight_kg, set.reps);
        if (!best || v > best.e1rm) best = { weightKg: set.weight_kg, reps: set.reps, e1rm: v };
      }
      if (!best) {
        if (!s.exercises.has(id)) s.unestimated.set(id, title);
        continue;
      }
      s.unestimated.delete(id);
      const prev = s.exercises.get(id);
      if (!prev || best.e1rm > prev.e1rm) {
        s.exercises.set(id, { templateId: id, title, e1rm: best.e1rm, top: best });
      }
    }
  }
  return [...byDay.values()].sort((a, b) => a.day - b.day);
}
