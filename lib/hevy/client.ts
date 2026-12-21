import type { HevyExerciseTemplate, HevyWorkout, Paged } from "./types";

export const API_BASE = "https://api.hevyapp.com";
export const WORKOUTS_PAGE_SIZE = 10; // maximum documenté pour /v1/workouts
export const TEMPLATES_PAGE_SIZE = 100;

export class HevyApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

type FetchLike = typeof fetch;

export type ClientOptions = {
  accessToken: string;
  fetchImpl?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
  maxRetries?: number;
};

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function createHevyClient(opts: ClientOptions) {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const sleep = opts.sleep ?? defaultSleep;
  const maxRetries = opts.maxRetries ?? 5;

  async function get<T>(path: string): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      const res = await fetchImpl(`${API_BASE}${path}`, {
        headers: { Authorization: `Bearer ${opts.accessToken}`, Accept: "application/json" },
        cache: "no-store",
      });
      if (res.ok) return (await res.json()) as T;

      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt >= maxRetries) {
        throw new HevyApiError(`GET ${path.split("?")[0]} → ${res.status}`, res.status);
      }
      // Backoff exponentiel (0,5 s, 1 s, 2 s…), ou Retry-After s'il est fourni.
      const retryAfter = Number(res.headers.get("retry-after"));
      const delay = Number.isFinite(retryAfter) && retryAfter > 0
        ? retryAfter * 1000
        : Math.min(8000, 500 * 2 ** attempt);
      await sleep(delay);
    }
  }

  async function getWorkoutCount(): Promise<number> {
    const data = await get<{ workout_count?: number }>("/v1/workouts/count");
    return data.workout_count ?? 0;
  }

  /**
   * Récupère toutes les séances (pagination complète, concurrence 2 max).
   * `since` : on ignore les séances plus anciennes (historique limité à 3 ans).
   */
  async function getAllWorkouts(params: {
    since?: Date;
    concurrency?: number;
    onProgress?: (loaded: number, total: number) => void;
  } = {}): Promise<HevyWorkout[]> {
    const concurrency = Math.max(1, Math.min(2, params.concurrency ?? 2));
    const first = await get<Paged<"workouts", HevyWorkout>>(
      `/v1/workouts?page=1&pageSize=${WORKOUTS_PAGE_SIZE}`,
    );
    const pageCount = first.page_count ?? 1;
    const pages: HevyWorkout[][] = [first.workouts ?? []];
    let loaded = pages[0].length;
    const totalEstimate = pageCount * WORKOUTS_PAGE_SIZE;
    params.onProgress?.(loaded, totalEstimate);

    let next = 2;
    const sinceMs = params.since?.getTime();
    let stop = false;

    async function worker() {
      while (!stop && next <= pageCount) {
        const page = next++;
        const data = await get<Paged<"workouts", HevyWorkout>>(
          `/v1/workouts?page=${page}&pageSize=${WORKOUTS_PAGE_SIZE}`,
        );
        const list = data.workouts ?? [];
        pages[page - 1] = list;
        loaded += list.length;
        params.onProgress?.(loaded, totalEstimate);
        // Hypothèse (à confirmer sur un vrai compte) : séances triées de la plus récente
        // à la plus ancienne. Si une page entière est antérieure à `since`, on arrête.
        if (sinceMs !== undefined && list.length > 0 &&
            list.every((w) => w.start_time && Date.parse(w.start_time) < sinceMs)) {
          stop = true;
        }
      }
    }
    await Promise.all(Array.from({ length: concurrency }, worker));

    const all = pages.flat().filter(Boolean);
    const seen = new Set<string>();
    return all.filter((w) => {
      if (sinceMs !== undefined && w.start_time && Date.parse(w.start_time) < sinceMs) return false;
      if (!w.id) return true;
      if (seen.has(w.id)) return false;
      seen.add(w.id);
      return true;
    });
  }

  async function getAllExerciseTemplates(): Promise<HevyExerciseTemplate[]> {
    const out: HevyExerciseTemplate[] = [];
    for (let page = 1; ; page++) {
      const data = await get<Paged<"exercise_templates", HevyExerciseTemplate>>(
        `/v1/exercise_templates?page=${page}&pageSize=${TEMPLATES_PAGE_SIZE}`,
      );
      out.push(...(data.exercise_templates ?? []));
      if (!data.page_count || page >= data.page_count) break;
    }
    return out;
  }

  return { get, getWorkoutCount, getAllWorkouts, getAllExerciseTemplates };
}
