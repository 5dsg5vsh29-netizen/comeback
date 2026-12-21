// Récupère toutes les données côté serveur, lance le moteur et ne renvoie que le résultat.
// Réponse en NDJSON pour la barre de progression :
//   {"type":"progress","loaded":140,"total":312}
//   {"type":"result","analysis":{...}}
//   {"type":"error","code":"reconnect"|"network"}
import { getValidAccessToken, ReconnectRequired } from "@/lib/hevy/auth";
import { createHevyClient, HevyApiError } from "@/lib/hevy/client";
import { analyze } from "@/lib/engine";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const THREE_YEARS = 3 * 365 * 86_400_000;

export async function GET() {
  let token: string;
  try {
    token = await getValidAccessToken(); // un seul refresh possible, avant le stream
  } catch (e) {
    console.error("token:", e instanceof Error ? e.message : "erreur");
    const code = e instanceof ReconnectRequired ? "reconnect" : "network";
    return new Response(JSON.stringify({ type: "error", code }) + "\n", {
      status: code === "reconnect" ? 401 : 502,
      headers: { "Content-Type": "application/x-ndjson" },
    });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
      try {
        const client = createHevyClient({ accessToken: token });
        const total = await client.getWorkoutCount();
        send({ type: "progress", loaded: 0, total });
        const now = new Date();
        // Séquentiel : jamais plus de 2 requêtes simultanées vers Hevy.
        const workouts = await client.getAllWorkouts({
          since: new Date(now.getTime() - THREE_YEARS),
          onProgress: (loaded) => send({ type: "progress", loaded: Math.min(loaded, total), total }),
        });
        // Les templates servent seulement à l'équipement et au type d'exercice :
        // s'ils sont refusés (scope manquant, etc.), on continue sans eux.
        let templates: Awaited<ReturnType<typeof client.getAllExerciseTemplates>> = [];
        try {
          templates = await client.getAllExerciseTemplates();
        } catch (e) {
          console.error("exercise_templates indisponibles :", e instanceof HevyApiError ? e.message : "erreur");
        }
        send({ type: "result", analysis: analyze(workouts, templates, now), totalOnAccount: total });
      } catch (e) {
        console.error("analysis failed:", e instanceof HevyApiError ? e.message : String(e).slice(0, 200));
        if (e instanceof HevyApiError && e.status === 401) {
          // Les en-têtes sont déjà partis : le navigateur appellera /api/auth/logout.
          send({ type: "error", code: "reconnect" });
        } else {
          send({ type: "error", code: "network", status: e instanceof HevyApiError ? e.status : null });
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" },
  });
}
