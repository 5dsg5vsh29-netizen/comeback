"use client";

import { useState } from "react";

/** Partage une carte image générée par /api/card. Aucune donnée n'est stockée : tout est dans l'URL. */
export function ShareButton({ text, params }: { text: string; params: Record<string, string | number> }) {
  const [state, setState] = useState<"idle" | "busy" | "copied">("idle");
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  const url = `/api/card?${qs}`;

  async function share() {
    setState("busy");
    try {
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], "comeback.png", { type: "image/png" });
      const site = location.origin;
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: `${text} ${site}` });
      } else {
        window.open(url, "_blank");
        await navigator.clipboard?.writeText(`${text} ${site}`);
        setState("copied");
        return;
      }
    } catch { /* partage annulé */ }
    setState("idle");
  }

  return (
    <button className="btn btn-ghost share" onClick={share} disabled={state === "busy"}>
      {state === "copied" ? "Image opened, text copied" : state === "busy" ? "Preparing…" : "Share my result"}
    </button>
  );
}
