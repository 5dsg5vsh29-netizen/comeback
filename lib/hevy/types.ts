// Types de l'API Hevy publique (vérifiés le 18/12/2026 sur le schéma OpenAPI généré
// par le client open source hevy-mcp). Presque tout est optionnel ou nullable : le moteur
// doit tolérer les champs manquants.
export type SetType = "normal" | "warmup" | "dropset" | "failure";

export type HevySet = {
  index?: number;
  type?: SetType | string;
  weight_kg?: number | null;
  reps?: number | null;
  distance_meters?: number | null;
  duration_seconds?: number | null;
  rpe?: number | null;
  custom_metric?: number | null;
};

export type HevyWorkoutExercise = {
  index?: number;
  title?: string;
  notes?: string | null;
  exercise_template_id?: string;
  superset_id?: number | null;
  sets?: HevySet[];
};

export type HevyWorkout = {
  id?: string;
  title?: string;
  routine_id?: string | null;
  description?: string | null;
  start_time?: string;
  end_time?: string;
  updated_at?: string;
  created_at?: string;
  exercises?: HevyWorkoutExercise[];
};

export type Equipment =
  | "none" | "barbell" | "dumbbell" | "kettlebell" | "machine"
  | "plate" | "resistance_band" | "suspension" | "other";

export type ExerciseType =
  | "weight_reps" | "reps_only" | "bodyweight_reps" | "bodyweight_assisted_reps"
  | "duration" | "weight_duration" | "distance_duration" | "short_distance_weight";

export type HevyExerciseTemplate = {
  id?: string;
  title?: string;
  type?: ExerciseType | string;
  primary_muscle_group?: string;
  secondary_muscle_groups?: string[];
  equipment?: Equipment | string;
  is_custom?: boolean;
};

export type Paged<K extends string, T> = { page?: number; page_count?: number } & { [key in K]?: T[] };
