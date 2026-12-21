import { ImageResponse } from "next/og";

export const alt = "Comeback for Hevy: how much strength did your break cost you?";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Aperçu affiché quand le lien est partagé (Reddit, Discord, iMessage…).
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between",
        background: "linear-gradient(160deg, #0b0d10 0%, #10233d 100%)", color: "#f2f4f7", padding: 72, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <svg width="56" height="56" viewBox="0 0 48 48">
            <path d="M4 14 L16 14 L22 32 L30 32 L44 10" stroke="#2f8cff" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div style={{ display: "flex", fontSize: 44 }}>Comeback</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 76, lineHeight: 1.1, letterSpacing: -2 }}>How much strength did your break cost you?</div>
          <div style={{ display: "flex", fontSize: 36, color: "#9aa3ad", marginTop: 24 }}>
            Your restart weights, learned from your own past breaks in Hevy.
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 28, color: "#9aa3ad" }}>Free · read-only · try the demo without an account</div>
      </div>
    ),
    size,
  );
}
