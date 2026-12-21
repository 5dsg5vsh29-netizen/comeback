import { DAY, type Session } from "./sessions";
import { median } from "./stats";

export type EngineOptions = {
  minBreakDays: number; // écart qui définit une pause
  preWindowDays: number; // fenêtre avant pause pour qualifier un exercice
  minPreSessions: number;
  postSessions: number; // l'exercice doit réapparaître dans ces N séances
  recoveryThreshold: number; // 97 % de la référence
  recoveryWindowDays: number; // au-delà : « non revenu »
};

export const DEFAULT_OPTIONS: EngineOptions = {
  minBreakDays: 10,
  preWindowDays: 42,
  minPreSessions: 2,
  postSessions: 3,
  recoveryThreshold: 0.97,
  recoveryWindowDays: 56,
};

export type Break = { startDay: number; endDay: number; days: number; startIndex: number };

export type RecoveryStatus = "recovered" | "not_recovered" | "unknown";

export type BreakPoint = {
  templateId: string;
  title: string;
  referenceE1rm: number;
  returnE1rm: number;
  loss: number; // 1 − retour / référence (peut être négatif)
  recovery: RecoveryStatus;
  recoveryDays?: number;
  recoverySessions?: number;
  /** Meilleur e1RM depuis le retour / référence (suivi d'une reprise en cours). */
  bestSincePct: number;
  sessionsSinceReturn: number;
};

/** Pourquoi une pause n'a pas servi au modèle (transparence). */
export type ExclusionReason = "no_regular_lifts" | "lifts_not_resumed" | null;

export type BreakSummary = {
  startDay: number;
  endDay: number;
  days: number;
  points: BreakPoint[];
  loss: number | null; // médiane des pertes des exercices retenus
  recoveryDays: number | null; // médiane des exercices revenus
  excluded: ExclusionReason;
};

/** Pauses terminées (entre deux sessions). */
export function findBreaks(sessions: Session[], opts = DEFAULT_OPTIONS): Break[] {
  const out: Break[] = [];
  for (let i = 1; i < sessions.length; i++) {
    const days = Math.round((sessions[i].day - sessions[i - 1].day) / DAY);
    if (days >= opts.minBreakDays) {
      out.push({ startDay: sessions[i - 1].day, endDay: sessions[i].day, days, startIndex: i - 1 });
    }
  }
  return out;
}

export function analyzeBreak(sessions: Session[], br: Break, opts = DEFAULT_OPTIONS): BreakSummary {
  const pre = sessions
    .slice(0, br.startIndex + 1)
    .filter((s) => s.day > br.startDay - opts.preWindowDays * DAY);
  const post = sessions.slice(br.startIndex + 1, br.startIndex + 1 + opts.postSessions);
  const after = sessions.slice(br.startIndex + 1);
  const lastDataDay = sessions[sessions.length - 1].day;

  const candidates = new Map<string, number[]>();
  for (const s of pre) {
    for (const [id, ex] of s.exercises) {
      const list = candidates.get(id) ?? [];
      list.push(ex.e1rm);
      candidates.set(id, list);
    }
  }

  const points: BreakPoint[] = [];
  let regular = 0;
  for (const [id, preValues] of candidates) {
    if (preValues.length >= opts.minPreSessions) regular++;
    if (preValues.length < opts.minPreSessions) continue;
    const firstBack = post.find((s) => s.exercises.has(id));
    if (!firstBack) continue; // exercice abandonné après la pause
    const ref = median(preValues.slice(-3));
    const ret = firstBack.exercises.get(id)!;
    const point: BreakPoint = {
      templateId: id,
      title: ret.title,
      referenceE1rm: ref,
      returnE1rm: ret.e1rm,
      loss: 1 - ret.e1rm / ref,
      recovery: "unknown",
      bestSincePct: 0,
      sessionsSinceReturn: 0,
    };
    let best = 0;
    for (const s of after) {
      const ex = s.exercises.get(id);
      if (ex) { best = Math.max(best, ex.e1rm); point.sessionsSinceReturn++; }
    }
    point.bestSincePct = best / ref;
    const limit = br.endDay + opts.recoveryWindowDays * DAY;
    let count = 0;
    for (const s of after) {
      if (s.day > limit) break;
      count++;
      const ex = s.exercises.get(id);
      if (ex && ex.e1rm >= opts.recoveryThreshold * ref) {
        point.recovery = "recovered";
        point.recoveryDays = Math.round((s.day - br.endDay) / DAY);
        point.recoverySessions = count;
        break;
      }
    }
    if (point.recovery !== "recovered" && lastDataDay >= limit) point.recovery = "not_recovered";
    points.push(point);
  }

  const recovered = points.filter((p) => p.recovery === "recovered").map((p) => p.recoveryDays!);
  return {
    startDay: br.startDay,
    endDay: br.endDay,
    days: br.days,
    points,
    loss: points.length ? median(points.map((p) => p.loss)) : null,
    recoveryDays: recovered.length ? median(recovered) : null,
    excluded: points.length ? null : regular === 0 ? "no_regular_lifts" : "lifts_not_resumed",
  };
}
