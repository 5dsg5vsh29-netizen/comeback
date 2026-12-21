import type { BreakSummary } from "./breaks";
import { clamp, linearFit, median } from "./stats";

export type ModelKind = "regression" | "median" | "generic";

/** Modèle sérialisable (envoyé au navigateur pour le simulateur). */
export type LossModel = {
  kind: ModelKind;
  breaksUsed: number;
  minDays: number | null;
  maxDays: number | null;
  losses: number[]; // pertes observées (une par pause comparable)
  intercept?: number;
  slope?: number;
  rse?: number;
  recoveryRatios: number[]; // jours de retour / jours de pause, pauses revenues
};

export type Prediction = {
  days: number;
  loss: number;
  low: number;
  high: number;
  recoveryDays: number;
  recoveryLow: number;
  recoveryHigh: number;
  source: ModelKind; // "generic" si l'estimation générique a été utilisée
  extrapolated: boolean; // pause bien plus longue que tout ce qu'on a observé
};

const MAX_LOSS = 0.5;

/**
 * Estimation générique : règle prudente de coach, pas une mesure.
 * Bosquet et al. 2013 : force max peu affectée jusqu'à ~28 jours.
 */
export function genericLoss(days: number): number {
  if (days <= 28) return 0.05;
  if (days <= 56) return 0.1;
  return 0.2;
}

export function buildModel(breaks: BreakSummary[]): LossModel {
  const usable = breaks.filter((b) => b.loss !== null);
  const losses = usable.map((b) => b.loss!);
  const days = usable.map((b) => b.days);
  const recoveryRatios = usable
    .filter((b) => b.recoveryDays !== null)
    .map((b) => b.recoveryDays! / b.days);
  const base = {
    breaksUsed: usable.length,
    minDays: days.length ? Math.min(...days) : null,
    maxDays: days.length ? Math.max(...days) : null,
    losses,
    recoveryRatios,
  };
  if (usable.length === 0) return { kind: "generic", ...base };
  if (usable.length >= 3) {
    const fit = linearFit(days, losses);
    // Une pente négative (plus de pause = moins de perte) n'a pas de sens physiologique :
    // c'est du bruit, on retombe sur la médiane.
    if (fit.slope >= 0 && new Set(days).size > 1) {
      return { kind: "regression", ...base, intercept: fit.intercept, slope: fit.slope, rse: fit.rse };
    }
  }
  return { kind: "median", ...base };
}

function genericPrediction(days: number): Prediction {
  const loss = genericLoss(days);
  return {
    days,
    loss,
    low: loss * 0.5,
    high: loss * 1.5,
    recoveryDays: Math.round(days / 2),
    recoveryLow: Math.round(days / 3),
    recoveryHigh: Math.round((2 * days) / 3),
    source: "generic",
    extrapolated: false,
  };
}

export function predict(model: LossModel, days: number): Prediction {
  if (model.kind === "generic") return genericPrediction(days);

  let loss: number, low: number, high: number;
  if (model.kind === "regression") {
    const center = model.intercept! + model.slope! * days;
    const band = Math.max(model.rse ?? 0, 0.02);
    loss = center;
    low = center - band;
    high = center + band;
  } else {
    loss = median(model.losses);
    low = Math.min(...model.losses, loss - 0.02);
    high = Math.max(...model.losses, loss + 0.02);
  }

  // Au-delà de 1,5 × la plus longue pause observée, on ne fait pas confiance à l'extrapolation :
  // on garde la plus prudente des deux estimations.
  const maxDays = model.maxDays ?? 0;
  const extrapolated = days > maxDays * 1.5 && days - maxDays > 14;
  if (extrapolated) {
    const g = genericLoss(days);
    if (g > loss) {
      loss = g;
      high = Math.max(high, g * 1.5);
    }
  }

  loss = clamp(loss, 0, MAX_LOSS);
  low = clamp(low, 0, loss);
  high = clamp(high, loss, MAX_LOSS);

  let recoveryDays: number, recoveryLow: number, recoveryHigh: number;
  if (model.recoveryRatios.length && !extrapolated) {
    const r = median(model.recoveryRatios);
    recoveryDays = Math.round(r * days);
    // La médiane peut coïncider avec un bord : on élargit d'au moins 30 % de chaque côté.
    recoveryLow = Math.round(Math.min(...model.recoveryRatios) * days);
    recoveryHigh = Math.round(Math.max(...model.recoveryRatios) * days);
    recoveryLow = Math.min(recoveryLow, Math.floor(recoveryDays * 0.7));
    recoveryHigh = Math.max(recoveryHigh, Math.ceil(recoveryDays * 1.3));
  } else {
    const g = genericPrediction(days);
    ({ recoveryDays, recoveryLow, recoveryHigh } = g);
  }
  if (loss < 0.01) recoveryDays = recoveryLow = recoveryHigh = 0;

  return { days, loss, low, high, recoveryDays, recoveryLow, recoveryHigh, source: model.kind, extrapolated };
}
