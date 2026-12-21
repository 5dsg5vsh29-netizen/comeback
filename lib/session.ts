import "server-only";
import { cookies } from "next/headers";
import { getIronSession, type SessionOptions } from "iron-session";
import { env } from "./env";

// Contenu du cookie chiffré (httpOnly). Jamais lisible par le navigateur.
export type SessionData = {
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number; // ms epoch
  userId?: string;
  username?: string;
  profilePic?: string | null;
};

export function sessionOptions(): SessionOptions {
  return {
    password: env.sessionSecret(),
    cookieName: "comeback_session",
    ttl: 60 * 60 * 24 * 30, // 30 jours
    cookieOptions: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    },
  };
}

export async function getSession() {
  return getIronSession<SessionData>(await cookies(), sessionOptions());
}

export const STATE_COOKIE = "comeback_oauth_state";
