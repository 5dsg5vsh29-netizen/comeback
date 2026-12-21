// Étape 0/1 : vérifie la connexion et renvoie le nombre de séances.
// Sera remplacé par /api/analysis à l'étape 2.
import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getValidAccessToken, ReconnectRequired } from "@/lib/hevy/auth";
import { createHevyClient, HevyApiError } from "@/lib/hevy/client";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session.accessToken) return NextResponse.json({ connected: false });

  try {
    const token = await getValidAccessToken();
    const client = createHevyClient({ accessToken: token });
    const workoutCount = await client.getWorkoutCount();
    return NextResponse.json({
      connected: true,
      username: session.username ?? null,
      workoutCount,
    });
  } catch (e) {
    if (e instanceof ReconnectRequired || (e instanceof HevyApiError && e.status === 401)) {
      (await getSession()).destroy();
      return NextResponse.json({ connected: false, reconnect: true }, { status: 401 });
    }
    return NextResponse.json({ connected: true, error: "network" }, { status: 502 });
  }
}
