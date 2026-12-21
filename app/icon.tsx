import { ImageResponse } from "next/og";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

// Icône : une courbe qui plonge (la pause) puis remonte (la reprise).
export default function Icon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center",
        background: "#0b0d10", borderRadius: 14 }}>
        <svg width="48" height="48" viewBox="0 0 48 48">
          <path d="M4 14 L16 14 L22 32 L30 32 L44 10" stroke="#2f8cff" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    ),
    size,
  );
}
