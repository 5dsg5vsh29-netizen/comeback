// Indique seulement si une session existe (aucun appel à Hevy).
import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  return NextResponse.json({
    connected: Boolean(session.accessToken),
    username: session.username ?? null,
  });
}
