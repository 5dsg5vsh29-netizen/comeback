// Carte de partage 1080×1350 (format portrait Instagram/Stories) générée à la volée.
// Paramètres limités et validés : aucun contenu arbitraire long n'est rendu.
import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";

const clampInt = (v: string | null, lo: number, hi: number, d: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const clean = (v: string | null, max: number) => (v ?? "").replace(/[^\p{L}\p{N} ()\-.,'/]/gu, "").slice(0, max);

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const kind = q.get("kind") === "comeback" ? "comeback" : "paused";
  const days = clampInt(q.get("days"), 0, 999, 14);
  const loss = clampInt(q.get("loss"), 0, 50, 0);
  const progress = clampInt(q.get("progress"), 0, 100, 100);
  const since = clampInt(q.get("since"), 0, 99, 0);
  const lift = clean(q.get("lift"), 40);
  const w = clean(q.get("w"), 8);
  const u = q.get("u") === "lb" ? "lb" : "kg";

  const headline = kind === "comeback" ? `${progress}%` : `−${loss}%`;
  const sub = kind === "comeback"
    ? `back after ${since} days, following a ${days}-day break`
    : `strength lost after ${days} days off`;
  const foot = kind === "comeback"
    ? `First session back: −${loss}%`
    : lift && w ? `Restart: ${w} ${u} on ${lift}` : "";

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between",
        background: "linear-gradient(160deg, #0b0d10 0%, #10233d 100%)", color: "#f2f4f7", padding: 96, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", fontSize: 44, fontWeight: 800, letterSpacing: -1 }}>Comeback</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 260, fontWeight: 800, letterSpacing: -10, lineHeight: 1 }}>{headline}</div>
          <div style={{ display: "flex", fontSize: 52, color: "#9aa3ad", marginTop: 24 }}>{sub}</div>
          {foot && <div style={{ display: "flex", fontSize: 52, marginTop: 56, color: "#cfe3ff" }}>{foot}</div>}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 34, color: "#9aa3ad" }}>
          <span>Estimated from my Hevy workouts</span>
          <span>Built for Hevy Labs</span>
        </div>
      </div>
    ),
    { width: 1080, height: 1350 },
  );
}
