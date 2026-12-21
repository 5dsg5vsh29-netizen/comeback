export type Unit = "kg" | "lb";
export const KG_TO_LB = 2.20462;

export const toDisplay = (kg: number, unit: Unit) => (unit === "kg" ? kg : kg * KG_TO_LB);

/** Pas d'arrondi selon l'équipement (disques ou haltères disponibles en salle). */
export function plateStep(equipment: string | undefined, unit: Unit): number {
  if (unit === "lb") return 5;
  return equipment === "dumbbell" ? 2 : 2.5;
}

/**
 * Charge de reprise arrondie dans l'unité d'affichage.
 * Arrondi au pas le plus proche, mais jamais au-dessus de la charge d'avant pause
 * quand une perte est attendue (on reste prudent).
 */
export function roundLoad(kg: number, beforeKg: number, equipment: string | undefined, unit: Unit): number {
  const step = plateStep(equipment, unit);
  const value = toDisplay(kg, unit);
  const before = toDisplay(beforeKg, unit);
  let rounded = Math.round(value / step) * step;
  if (kg < beforeKg && rounded >= before) rounded = Math.floor((before - 1e-9) / step) * step;
  return Math.max(step, Number(rounded.toFixed(2)));
}

/** Arrondi d'affichage pour une charge déjà soulevée (pas de pas imposé). */
export function formatLoad(kg: number, unit: Unit): number {
  const v = toDisplay(kg, unit);
  return unit === "kg" ? Math.round(v * 4) / 4 : Math.round(v);
}
