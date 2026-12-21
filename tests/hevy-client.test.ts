import { describe, expect, it } from "vitest";
import { createHevyClient, HevyApiError } from "@/lib/hevy/client";

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers });
}

function fakeAccount(total: number, opts: { fail429Once?: number[] } = {}) {
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const failed = new Set<number>();
  const calls: string[] = [];
  const fetchImpl = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    calls.push(url.pathname + url.search);
    if (url.pathname === "/v1/workouts/count") return json({ workout_count: total });
    const page = Number(url.searchParams.get("page"));
    if (opts.fail429Once?.includes(page) && !failed.has(page)) {
      failed.add(page);
      return json({ error: "rate" }, 429);
    }
    const start = (page - 1) * pageSize;
    const workouts = Array.from({ length: Math.max(0, Math.min(pageSize, total - start)) }, (_, i) => ({
      id: `w${start + i}`,
      start_time: new Date(Date.UTC(2026, 11, 1) - (start + i) * 86400000).toISOString(),
    }));
    return json({ page, page_count: pageCount, workouts });
  }) as typeof fetch;
  return { fetchImpl, calls };
}

const noSleep = async () => {};

describe("Hevy client", () => {
  it("handles an empty account", async () => {
    const { fetchImpl } = fakeAccount(0);
    const c = createHevyClient({ accessToken: "t", fetchImpl, sleep: noSleep });
    expect(await c.getWorkoutCount()).toBe(0);
    expect(await c.getAllWorkouts()).toEqual([]);
  });

  it("paginates a 523-workout account and survives 429s", async () => {
    const { fetchImpl } = fakeAccount(523, { fail429Once: [3, 17, 53] });
    const c = createHevyClient({ accessToken: "t", fetchImpl, sleep: noSleep });
    const progress: number[] = [];
    const all = await c.getAllWorkouts({ onProgress: (n) => progress.push(n) });
    expect(all).toHaveLength(523);
    expect(new Set(all.map((w) => w.id)).size).toBe(523);
    expect(progress.at(-1)).toBe(523);
  });

  it("stops at the 3-year cutoff", async () => {
    const { fetchImpl } = fakeAccount(2000);
    const c = createHevyClient({ accessToken: "t", fetchImpl, sleep: noSleep });
    const since = new Date(Date.UTC(2026, 11, 1) - 1095 * 86400000);
    const all = await c.getAllWorkouts({ since });
    expect(all.length).toBeLessThanOrEqual(1096);
    expect(all.every((w) => Date.parse(w.start_time!) >= since.getTime())).toBe(true);
  });

  it("throws on 401 without retrying", async () => {
    let n = 0;
    const fetchImpl = (async () => { n++; return json({}, 401); }) as typeof fetch;
    const c = createHevyClient({ accessToken: "t", fetchImpl, sleep: noSleep });
    await expect(c.getWorkoutCount()).rejects.toBeInstanceOf(HevyApiError);
    expect(n).toBe(1);
  });
});
