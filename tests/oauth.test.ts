import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Faux magasin de cookies partagé entre next/headers et les tests.
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    has: (name: string) => jar.has(name),
    set: (...args: unknown[]) => {
      const c = typeof args[0] === "string"
        ? { name: args[0] as string, value: args[1] as string, ...(args[2] as object) }
        : (args[0] as { name: string; value: string; maxAge?: number });
      if (c.value === "" || (c as { maxAge?: number }).maxAge === 0) jar.delete(c.name);
      else jar.set(c.name, c.value);
    },
    delete: (name: string) => jar.delete(name),
  }),
}));

process.env.HEVY_CLIENT_ID = "client";
process.env.HEVY_CLIENT_SECRET = "secret";
process.env.SESSION_SECRET = "a".repeat(40);
process.env.APP_URL = "https://comeback.test";

const { GET: callback } = await import("@/app/api/auth/callback/route");
const { getSession } = await import("@/lib/session");
const { getValidAccessToken, ReconnectRequired } = await import("@/lib/hevy/auth");
const { NextRequest } = await import("next/server");

const req = (qs: string, state?: string) => {
  const r = new NextRequest(`https://comeback.test/api/auth/callback?${qs}`);
  if (state) r.cookies.set("comeback_oauth_state", state);
  return r;
};

async function seedSession(expiresInMs: number) {
  const s = await getSession();
  s.accessToken = "old-access";
  s.refreshToken = "old-refresh";
  s.expiresAt = Date.now() + expiresInMs;
  await s.save();
}

beforeEach(() => jar.clear());
afterEach(() => vi.unstubAllGlobals());

describe("OAuth callback", () => {
  it("handles access_denied without calling Hevy", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const res = await callback(req("error=access_denied"));
    expect(res.headers.get("location")).toBe("https://comeback.test/?error=access_denied");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("rejects an invalid state", async () => {
    const res = await callback(req("code=abc&state=attacker", "expected-state"));
    expect(res.headers.get("location")).toBe("https://comeback.test/?error=invalid_state");
  });

  it("rejects a missing state cookie", async () => {
    const res = await callback(req("code=abc&state=whatever"));
    expect(res.headers.get("location")).toContain("invalid_state");
  });

  it("exchanges the code server-side and stores tokens in the encrypted session", async () => {
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify({
      access_token: "A", refresh_token: "R", expires_in: 3600, user_id: 7, username: "lifter",
    })));
    vi.stubGlobal("fetch", fetchSpy);
    const res = await callback(req("code=abc&state=s1", "s1"));
    expect(res.headers.get("location")).toBe("https://comeback.test/");
    const body = String((fetchSpy.mock.calls[0] as unknown as [string, RequestInit])[1].body);
    expect(body).toContain("grant_type=authorization_code");
    expect(body).toContain("client_secret=secret");
    const s = await getSession();
    expect(s.accessToken).toBe("A");
    expect(s.username).toBe("lifter");
    // Le cookie est chiffré : le token n'y apparaît pas en clair.
    expect([...jar.values()].join("")).not.toContain("\"A\"");
  });
});

describe("token refresh", () => {
  it("uses the current token while it is valid", async () => {
    await seedSession(30 * 60_000);
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    expect(await getValidAccessToken()).toBe("old-access");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("refreshes an expired token once and keeps the old refresh token if none is returned", async () => {
    await seedSession(-1000);
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify({ access_token: "new-access", expires_in: 3600 })));
    vi.stubGlobal("fetch", fetchSpy);
    expect(await getValidAccessToken()).toBe("new-access");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const s = await getSession();
    expect(s.refreshToken).toBe("old-refresh");
  });

  it("an expired/revoked refresh token clears the session and asks to reconnect", async () => {
    await seedSession(-1000);
    const s0 = await getSession();
    s0.refreshToken = "revoked";
    await s0.save();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 400 })));
    await expect(getValidAccessToken()).rejects.toBeInstanceOf(ReconnectRequired);
    expect((await getSession()).accessToken).toBeUndefined();
  });
});
