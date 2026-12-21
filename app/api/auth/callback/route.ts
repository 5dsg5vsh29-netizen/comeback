import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { exchangeCode } from "@/lib/hevy/oauth";
import { getSession, STATE_COOKIE } from "@/lib/session";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

function home(error?: string) {
  const url = new URL("/", env.appUrl());
  if (error) url.searchParams.set("error", error);
  const res = NextResponse.redirect(url);
  res.cookies.delete(STATE_COOKIE);
  return res;
}

function sameState(a: string | null | undefined, b: string | null | undefined) {
  if (!a || !b) return false;
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;

  if (params.get("error") === "access_denied") return home("access_denied");
  if (params.get("error")) return home("oauth_error");

  if (!sameState(params.get("state"), req.cookies.get(STATE_COOKIE)?.value)) {
    return home("invalid_state");
  }
  const code = params.get("code");
  if (!code) return home("oauth_error");

  try {
    const t = await exchangeCode(code);
    const session = await getSession();
    session.accessToken = t.access_token;
    session.refreshToken = t.refresh_token;
    session.expiresAt = Date.now() + (Number(t.expires_in) > 0 ? Number(t.expires_in) : 3600) * 1000;
    session.userId = t.user_id != null ? String(t.user_id) : undefined;
    session.username = t.username;
    session.profilePic = t.profile_pic ?? null;
    await session.save();
    return home();
  } catch {
    return home("token_exchange_failed");
  }
}
