import type { HevySet, HevyWorkout } from "@/lib/hevy/types";

export const DAY = 86_400_000;
export const NOW = new Date("2026-12-18T12:00:00Z");

export const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY + 3600_000 * 6).toISOString();

export function workout(dayAgo: number, exercises: { id: string; title?: string; sets: HevySet[] }[], id?: string): HevyWorkout {
  return {
    id: id ?? `w-${dayAgo}-${Math.random()}`,
    start_time: daysAgo(dayAgo),
    exercises: exercises.map((e, i) => ({ index: i, exercise_template_id: e.id, title: e.title ?? e.id, sets: e.sets })),
  };
}

export const sets = (weight: number, reps: number, n = 3): HevySet[] =>
  Array.from({ length: n }, (_, i) => ({ index: i, type: "normal", weight_kg: weight, reps }));

/** Historique régulier tous les 3 jours, de `from` jours à `to` jours dans le passé, sans trou. */
export function regular(from: number, to: number, weight: (d: number) => number, id = "squat", step = 3): HevyWorkout[] {
  const out: HevyWorkout[] = [];
  for (let d = from; d >= to; d -= step) out.push(workout(d, [{ id, sets: sets(weight(d), 5) }]));
  return out;
}
