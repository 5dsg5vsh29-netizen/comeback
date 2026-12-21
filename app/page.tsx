"use client";

import { useCallback, useEffect, useState } from "react";

type Status =
  | { state: "loading" }
  | { state: "anonymous"; reconnect?: boolean }
  | { state: "connected"; username: string | null; workoutCount: number }
  | { state: "error" };

const ERRORS: Record<string, string> = {
  access_denied: "You declined access on Hevy. Nothing was shared.",
  invalid_state: "The sign-in link expired or was tampered with. Please try again.",
  token_exchange_failed: "Hevy did not accept the sign-in. Please try again.",
  oauth_error: "Something went wrong during sign-in. Please try again.",
};

export default function Home() {
  const [status, setStatus] = useState<Status>({ state: "loading" });
  const [oauthError, setOauthError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setStatus({ state: "loading" });
    try {
      const res = await fetch("/api/status", { cache: "no-store" });
      const data = await res.json();
      if (data.connected && typeof data.workoutCount === "number") {
        setStatus({ state: "connected", username: data.username, workoutCount: data.workoutCount });
      } else if (data.error) {
        setStatus({ state: "error" });
      } else {
        setStatus({ state: "anonymous", reconnect: data.reconnect });
      }
    } catch {
      setStatus({ state: "error" });
    }
  }, []);

  useEffect(() => {
    const err = new URLSearchParams(window.location.search).get("error");
    if (err) {
      setOauthError(ERRORS[err] ?? ERRORS.oauth_error);
      window.history.replaceState(null, "", "/");
    }
    load();
  }, [load]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setStatus({ state: "anonymous" });
  }

  return (
    <main>
      <h1>Comeback</h1>
      <p>How much strength did your break cost you, and what weights should you restart with?</p>

      {oauthError && <p className="error" role="alert">{oauthError}</p>}

      <div className="card" aria-live="polite">
        {status.state === "loading" && <p>Loading…</p>}

        {status.state === "anonymous" && (
          <>
            {status.reconnect && <p className="error">Please reconnect your Hevy account.</p>}
            <a className="btn btn-primary" href="/api/auth/login">Connect with Hevy</a>
            <p style={{ fontSize: ".85rem" }}>Read-only access. Comeback never writes to your account.</p>
          </>
        )}

        {status.state === "connected" && (
          <>
            <p>Connected{status.username ? ` as ${status.username}` : ""}.</p>
            <p className="big">{status.workoutCount}</p>
            <p>workouts found on your account</p>
            <button className="btn btn-ghost" onClick={logout}>Disconnect</button>
          </>
        )}

        {status.state === "error" && (
          <>
            <p className="error">Could not reach Hevy.</p>
            <button className="btn btn-primary" onClick={load}>Retry</button>
          </>
        )}
      </div>
    </main>
  );
}
