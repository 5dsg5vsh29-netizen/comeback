// Jeu de données fictif au format de l'API Hevy. Il raconte une histoire :
// 18 mois d'entraînement, 3 pauses passées (10, 16 et 35 jours), pause actuelle de 14 jours.
// Généré de façon déterministe par rapport à `now` pour que la démo reste toujours cohérente.
import type { HevyExerciseTemplate, HevySet, HevyWorkout } from "../hevy/types";

const DAY = 86_400_000;

export const DEMO_TEMPLATES: HevyExerciseTemplate[] = [
  { id: "demo-squat", title: "Squat (Barbell)", type: "weight_reps", equipment: "barbell", primary_muscle_group: "quadriceps", is_custom: false },
  { id: "demo-bench", title: "Bench Press (Barbell)", type: "weight_reps", equipment: "barbell", primary_muscle_group: "chest", is_custom: false },
  { id: "demo-deadlift", title: "Deadlift (Barbell)", type: "weight_reps", equipment: "barbell", primary_muscle_group: "hamstrings", is_custom: false },
  { id: "demo-ohp", title: "Overhead Press (Barbell)", type: "weight_reps", equipment: "barbell", primary_muscle_group: "shoulders", is_custom: false },
  { id: "demo-row", title: "Bent Over Row (Barbell)", type: "weight_reps", equipment: "barbell", primary_muscle_group: "upper_back", is_custom: false },
  { id: "demo-curl", title: "Bicep Curl (Dumbbell)", type: "weight_reps", equipment: "dumbbell", primary_muscle_group: "biceps", is_custom: false },
  { id: "demo-pullup", title: "Pull Up", type: "bodyweight_reps", equipment: "none", primary_muscle_group: "lats", is_custom: false },
  { id: "demo-plank", title: "Plank", type: "duration", equipment: "none", primary_muscle_group: "abdominals", is_custom: false },
];

type Lift = { id: string; title: string; start: number; end: number; reps: number[]; step: number };

const LIFTS: Record<string, Lift> = {
  squat: { id: "demo-squat", title: "Squat (Barbell)", start: 105, end: 140, reps: [5, 5, 3, 6], step: 2.5 },
  bench: { id: "demo-bench", title: "Bench Press (Barbell)", start: 80, end: 100, reps: [5, 6, 5, 8], step: 2.5 },
  deadlift: { id: "demo-deadlift", title: "Deadlift (Barbell)", start: 130, end: 170, reps: [5, 3, 5, 4], step: 2.5 },
  ohp: { id: "demo-ohp", title: "Overhead Press (Barbell)", start: 50, end: 62, reps: [5, 6, 8, 5], step: 2.5 },
  row: { id: "demo-row", title: "Bent Over Row (Barbell)", start: 70, end: 90, reps: [8, 8, 10, 6], step: 2.5 },
  curl: { id: "demo-curl", title: "Bicep Curl (Dumbbell)", start: 16, end: 20, reps: [10, 10, 12, 8], step: 2 },
};

// Pauses : début (jours depuis le début de l'historique), durée, perte au retour.
const PAST_BREAKS = [
  { at: 120, days: 10, loss: 0.015 },
  { at: 300, days: 16, loss: 0.03 },
  { at: 430, days: 35, loss: 0.065 },
];
const TOTAL_DAYS = 548; // ~18 mois
const CURRENT_BREAK = 14;

/**
 * "paused"   : 14 jours sans séance aujourd'hui (pause des fêtes en cours).
 * "comeback" : la même pause de 14 jours est finie, reprise depuis 6 jours.
 */
export type DemoScenario = "paused" | "comeback";

function prng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

export function makeDemoWorkouts(now: Date = new Date(), scenario: DemoScenario = "paused"): HevyWorkout[] {
  const rand = prng(42);
  const today = Math.floor(now.getTime() / DAY) * DAY;
  const BREAKS = scenario === "comeback"
    ? [...PAST_BREAKS, { at: TOTAL_DAYS, days: CURRENT_BREAK, loss: 0.03 }]
    : PAST_BREAKS;
  // Fin d'historique : il y a 14 jours (pause) ou hier (reprise de 6 jours : J0, J2, J4, J5).
  const end = scenario === "comeback" ? TOTAL_DAYS + CURRENT_BREAK + 5 : TOTAL_DAYS;
  const lastDay = scenario === "comeback" ? today - DAY : today - CURRENT_BREAK * DAY;
  const firstDay = lastDay - end * DAY;

  // Jours d'entraînement : +2, +2, +3 jours. Chaque pause commence pile à `at`
  // et la séance suivante tombe pile à `at + days`.
  const days: number[] = [];
  const pattern = [2, 2, 3];
  let d = 0, k = 0;
  while (d < end) {
    days.push(d);
    const br = BREAKS.find((b) => d === b.at);
    if (br) { d = br.at + br.days; continue; }
    let next = d + pattern[k++ % 3];
    const upcoming = BREAKS.find((b) => d < b.at && next >= b.at);
    if (upcoming) next = upcoming.at;
    d = next;
  }
  if (days[days.length - 1] !== end) days.push(end);

  // Désentraînement : perte au retour, résorbée linéairement en ~la moitié de la durée de pause.
  const detraining = (d: number) => {
    for (const b of BREAKS) {
      const back = b.at + b.days;
      const recovery = Math.round(b.days * 0.5);
      if (d >= back && d < back + recovery) return b.loss * (1 - (d - back) / recovery);
    }
    return 0;
  };

  const workouts: HevyWorkout[] = [];
  days.forEach((d, i) => {
    const isA = i % 2 === 0;
    const liftKeys = isA ? ["squat", "bench", "row", "curl"] : ["deadlift", "ohp", "bench", "squat"];
    const start = new Date(firstDay + d * DAY + 18 * 3600_000 + Math.floor(rand() * 3600_000));
    const exercises = liftKeys.map((key, idx) => {
      const lift = LIFTS[key];
      const progress = Math.min(d, TOTAL_DAYS) / TOTAL_DAYS;
      const level = lift.start + (lift.end - lift.start) * progress;
      const e1rm = level * (1 - detraining(d)) * (1 + (rand() - 0.5) * 0.02);
      const reps = lift.reps[i % lift.reps.length];
      const weight = Math.max(lift.step, Math.round(e1rm / (1 + reps / 30) / lift.step) * lift.step);
      const sets: HevySet[] = [
        { index: 0, type: "warmup", weight_kg: Math.round(weight * 0.5 / lift.step) * lift.step, reps: 8, rpe: null },
        { index: 1, type: "normal", weight_kg: weight, reps, rpe: 8 },
        { index: 2, type: "normal", weight_kg: weight, reps, rpe: 8.5 },
        { index: 3, type: i % 5 === 0 ? "failure" : "normal", weight_kg: weight, reps: Math.max(1, reps - 1), rpe: 9 },
      ];
      return { index: idx, title: lift.title, exercise_template_id: lift.id, superset_id: null, notes: null, sets };
    });
    exercises.push(
      isA
        ? { index: 4, title: "Plank", exercise_template_id: "demo-plank", superset_id: null, notes: null,
            sets: [{ index: 0, type: "normal", weight_kg: null, reps: null, duration_seconds: 60 }] }
        : { index: 4, title: "Pull Up", exercise_template_id: "demo-pullup", superset_id: null, notes: null,
            sets: [{ index: 0, type: "normal", weight_kg: null, reps: 8 }, { index: 1, type: "normal", weight_kg: null, reps: 7 }] },
    );
    workouts.push({
      id: `demo-w${i}`,
      title: isA ? "Full Body A" : "Full Body B",
      start_time: start.toISOString(),
      end_time: new Date(start.getTime() + 65 * 60_000).toISOString(),
      exercises,
    });
  });
  return workouts.reverse(); // l'API renvoie du plus récent au plus ancien
}
