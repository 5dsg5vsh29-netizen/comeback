import { DAY, type Session } from "./sessions";
import type { Prediction } from "./model";

/** Équipement déduit du titre Hevy (« Bench Press (Dumbbell) ») si le template manque. */
export function equipmentFromTitle(title: string): string | undefined {
  const m = /\(([^)]+)\)\s*$/.exec(title);
  const tag = m?.[1].toLowerCase();
  if (!tag) return undefined;
  if (tag.includes("dumbbell")) return "dumbbell";
  if (tag.includes("barbell") || tag.includes("smith")) return "barbell";
  if (tag.includes("kettlebell")) return "kettlebell";
  if (tag.includes("machine") || tag.includes("cable")) return "machine";
  return undefined;
}

export type PlanInput = {
  templateId: string;
  title: string;
  equipment: string | undefined;
  isCustom: boolean;
  lastWeightKg: number;
  lastReps: number;
  lastDay: number;
  sessions8w: number;
};

export type PlanRow = PlanInput & {
  restartKg: number;
  restartLowKg: number; // perte haute → charge basse
  restartHighKg: number;
};

/**
 * Les 5 exercices principaux des 8 semaines avant `refDay`.
 * Score = nombre de séances × e1RM de la série lourde : fait remonter les gros
 * mouvements réguliers (squat, développé…) plutôt que l'isolation légère.
 * Un exercice fait une seule fois passe après ceux faits au moins deux fois.
 */
export function planInputs(
  sessions: Session[],
  refDay: number,
  templates: Map<string, { equipment?: string; is_custom?: boolean }>,
  limit = 5,
): { inputs: PlanInput[]; notEstimated: string[] } {
  const window = sessions.filter((s) => s.day <= refDay && s.day > refDay - 56 * DAY);
  const freq = new Map<string, PlanInput>();
  const recentTops = new Map<string, { weightKg: number; reps: number; e1rm: number }[]>();
  const unest = new Map<string, { title: string; count: number }>();
  for (const s of window) {
    for (const [id, ex] of s.exercises) {
      const tpl = templates.get(id);
      const cur = freq.get(id);
      // Série lourde de référence : meilleur e1RM parmi les 3 dernières séances de l'exercice
      // (évite de partir d'une séance légère).
      const tops = [...(recentTops.get(id) ?? []), ex.top].slice(-3);
      recentTops.set(id, tops);
      const heavy = tops.reduce((a, b) => (b.e1rm >= a.e1rm ? b : a));
      freq.set(id, {
        templateId: id,
        title: ex.title,
        equipment: tpl?.equipment ?? equipmentFromTitle(ex.title),
        isCustom: tpl?.is_custom ?? false,
        lastWeightKg: heavy.weightKg,
        lastReps: heavy.reps,
        lastDay: s.day,
        sessions8w: (cur?.sessions8w ?? 0) + 1,
      });
    }
    for (const [id, title] of s.unestimated) {
      if (s.exercises.has(id)) continue;
      unest.set(id, { title, count: (unest.get(id)?.count ?? 0) + 1 });
    }
  }
  const score = (i: PlanInput) => i.sessions8w * i.lastWeightKg * (1 + i.lastReps / 30);
  const inputs = [...freq.values()]
    .sort((a, b) =>
      Number(b.sessions8w >= 2) - Number(a.sessions8w >= 2) ||
      score(b) - score(a) ||
      b.lastDay - a.lastDay)
    .slice(0, limit);
  const notEstimated = [...unest.entries()]
    .filter(([id]) => !freq.has(id))
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 3)
    .map(([, v]) => v.title);
  return { inputs, notEstimated };
}

export function buildPlan(inputs: PlanInput[], p: Prediction): PlanRow[] {
  return inputs.map((i) => ({
    ...i,
    restartKg: i.lastWeightKg * (1 - p.loss),
    restartLowKg: i.lastWeightKg * (1 - p.high),
    restartHighKg: i.lastWeightKg * (1 - p.low),
  }));
}
