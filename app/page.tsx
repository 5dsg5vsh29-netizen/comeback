"use client";

import { useCallback, useEffect, useState } from "react";
import { analyze, type Analysis, type Unit } from "@/lib/engine";
import { makeDemoWorkouts, DEMO_TEMPLATES, type DemoScenario } from "@/lib/demo/dataset";
import { FEEDBACK_URL } from "@/lib/config";
import { Result } from "./components/Result";

type View =
  | { kind: "boot" }
  | { kind: "landing" }
  | { kind: "loading"; loaded: number; total: number | null }
  | { kind: "result"; analysis: Analysis; demo: DemoScenario | null; username?: string | null }
  | { kind: "reconnect" }
  | { kind: "network" };

const OAUTH_ERRORS: Record<string, string> = {
  access_denied: "You declined access on Hevy. Nothing was shared.",
  invalid_state: "The sign-in link expired. Please try again.",
  token_exchange_failed: "Hevy did not accept the sign-in. Please try again.",
  oauth_error: "Something went wrong during sign-in. Please try again.",
};

function useUnit(): [Unit, (u: Unit) => void] {
  const [unit, setUnit] = useState<Unit>("kg");
  useEffect(() => {
    const saved = localStorage.getItem("comeback_unit");
    if (saved === "kg" || saved === "lb") setUnit(saved);
  }, []);
  return [unit, (u) => { setUnit(u); localStorage.setItem("comeback_unit", u); }];
}

export default function Home() {
  const [view, setView] = useState<View>({ kind: "boot" });
  const [oauthError, setOauthError] = useState<string | null>(null);
  const [unit, setUnit] = useUnit();

  const runDemo = useCallback((scenario: DemoScenario = "paused") => {
    const now = new Date();
    setView({ kind: "result", analysis: analyze(makeDemoWorkouts(now, scenario), DEMO_TEMPLATES, now), demo: scenario });
    history.replaceState(null, "", scenario === "comeback" ? "/?demo=comeback" : "/?demo=1");
    window.scrollTo(0, 0);
  }, []);

  const runReal = useCallback(async (username: string | null) => {
    setView({ kind: "loading", loaded: 0, total: null });
    try {
      const res = await fetch("/api/analysis", { cache: "no-store" });
      if (!res.body) throw new Error("no body");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let nl;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const msg = JSON.parse(buf.slice(0, nl));
          buf = buf.slice(nl + 1);
          if (msg.type === "progress") setView({ kind: "loading", loaded: msg.loaded, total: msg.total });
          else if (msg.type === "result") setView({ kind: "result", analysis: msg.analysis, demo: null, username });
          else if (msg.type === "error") {
            if (msg.code === "reconnect") {
              await fetch("/api/auth/logout", { method: "POST" });
              setView({ kind: "reconnect" });
            } else setView({ kind: "network" });
            return;
          }
        }
      }
    } catch {
      setView({ kind: "network" });
    }
  }, []);

  const start = useCallback(async () => {
    const params = new URLSearchParams(location.search);
    const err = params.get("error");
    if (err) {
      setOauthError(OAUTH_ERRORS[err] ?? OAUTH_ERRORS.oauth_error);
      history.replaceState(null, "", "/");
    }
    const demo = params.get("demo");
    if (demo) return runDemo(demo === "comeback" ? "comeback" : "paused");
    try {
      const s = await (await fetch("/api/status", { cache: "no-store" })).json();
      if (s.connected) return runReal(s.username);
    } catch { /* hors ligne : on montre l'accueil */ }
    setView({ kind: "landing" });
  }, [runDemo, runReal]);

  useEffect(() => { start(); }, [start]);

  async function disconnect() {
    await fetch("/api/auth/logout", { method: "POST" });
    history.replaceState(null, "", "/");
    setView({ kind: "landing" });
  }

  function exitDemo() {
    history.replaceState(null, "", "/");
    start();
  }

  return (
    <main>
      <header className="top">
        <a href="/" className="logo" onClick={(e) => { e.preventDefault(); exitDemo(); }}>Comeback</a>
        <div className="units" role="group" aria-label="Units">
          {(["kg", "lb"] as const).map((u) => (
            <button key={u} aria-pressed={unit === u} onClick={() => setUnit(u)}>{u}</button>
          ))}
        </div>
      </header>

      {oauthError && <p className="error" role="alert">{oauthError}</p>}

      {view.kind === "boot" && <p className="muted" aria-busy="true">Loading…</p>}

      {(view.kind === "landing" || view.kind === "reconnect") && (
        <section className="landing">
          <h1>How much strength did your break cost you?</h1>
          <p className="lead">Comeback learns from your past breaks in Hevy and tells you which weights to restart with, and how long until you're back.</p>
          {view.kind === "reconnect" && <p className="error" role="alert">Your Hevy session expired. Please reconnect your account.</p>}
          <a className="btn btn-primary" href="/api/auth/login">Connect with Hevy</a>
          <button className="btn btn-ghost" onClick={() => runDemo()}>Try the demo, no account needed</button>
          <ol className="steps">
            <li>Connect your Hevy account (read-only).</li>
            <li>We look at your workouts and find your past breaks.</li>
            <li>You get your restart weights on one screen.</li>
          </ol>
          <p className="muted small">Read-only access. We never write to your account and store nothing. <a href="/privacy">Privacy</a></p>
        </section>
      )}

      {view.kind === "loading" && (
        <section className="card center" aria-live="polite">
          <p>Reading your workouts…</p>
          <progress max={view.total ?? 1} value={view.total ? view.loaded : undefined} />
          {view.total !== null && <p className="muted">{view.loaded}/{view.total} workouts</p>}
        </section>
      )}

      {view.kind === "network" && (
        <section className="card center">
          <p className="error">We couldn't reach Hevy. Check your connection and try again.</p>
          <button className="btn btn-primary" onClick={start}>Retry</button>
        </section>
      )}

      {view.kind === "result" && (
        <>
          {view.demo ? (
            <div className="banner demo" role="note">
              <p>
                <strong>Demo data.</strong> A made-up lifter with 18 months of logs and 3 past breaks,{" "}
                {view.demo === "comeback" ? "back in the gym after a 14-day holiday break." : "now 14 days off for the holidays."}{" "}
                <a href="/api/auth/login">Use my Hevy data</a>
              </p>
              <div className="tabs" role="group" aria-label="Demo scenario">
                <button aria-pressed={view.demo === "paused"} onClick={() => runDemo("paused")}>Still on a break</button>
                <button aria-pressed={view.demo === "comeback"} onClick={() => runDemo("comeback")}>Just came back</button>
              </div>
            </div>
          ) : (
            <p className="muted small">
              {view.analysis.workoutsAnalyzed} workouts analyzed{view.username ? ` for ${view.username}` : ""}.
            </p>
          )}
          <Result a={view.analysis} unit={unit} />
          {!view.demo && <button className="btn btn-ghost" onClick={disconnect}>Disconnect</button>}
        </>
      )}

      <footer className="foot">
        <a href="/privacy">Privacy</a> · <a href={FEEDBACK_URL} target="_blank" rel="noreferrer">Feedback</a> · Not affiliated with Hevy. Built for Hevy Labs.
      </footer>
    </main>
  );
}
