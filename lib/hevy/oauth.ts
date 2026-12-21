import "server-only";
import { env, redirectUri } from "../env";

// Vérifié le 18/12/2026 : authorize = https://hevy.com/oauth/authorize (doc projet),
// échange = POST https://hevy.com/api/token en x-www-form-urlencoded (deux apps Hevy Labs
// open source l'utilisent ; la page officielle /authentication n'a pas pu être lue en direct).
// Les scopes sont choisis dans le portail développeur à la création de l'app.
export const AUTHORIZE_URL = "https://hevy.com/oauth/authorize";
export const TOKEN_URL = "https://hevy.com/api/token";

export type TokenResponse = {
  access_token: string;
  refresh_token: string;
  expires_in?: number; // secondes (1 h selon la doc)
  user_id?: string;
  username?: string; // seulement au premier échange
  profile_pic?: string | null; // seulement au premier échange
};

export class OAuthError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export function buildAuthorizeUrl(state: string): string {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set("client_id", env.clientId());
  url.searchParams.set("redirect_uri", redirectUri());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", state);
  return url.toString();
}

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      ...params,
      client_id: env.clientId(),
      client_secret: env.clientSecret(),
    }),
    cache: "no-store",
  });
  if (!res.ok) {
    // On ne journalise jamais le corps : il pourrait contenir un token.
    console.error(`token endpoint (${params.grant_type}) → ${res.status}`);
    throw new OAuthError(`Token endpoint a répondu ${res.status}`, res.status);
  }
  const data = (await res.json()) as TokenResponse;
  // Un refresh peut ne pas renvoyer de nouveau refresh_token : l'appelant garde alors l'ancien.
  if (!data.access_token || (!data.refresh_token && params.grant_type !== "refresh_token")) {
    throw new OAuthError("Réponse token incomplète", 502);
  }
  return data;
}

export function exchangeCode(code: string) {
  return tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri() });
}

// Les refresh tokens sont à usage unique et rotatifs : si deux requêtes du même
// utilisateur arrivent en même temps sur la même instance, on partage le même appel.
const inflight = new Map<string, Promise<TokenResponse>>();

export function refreshTokens(refreshToken: string) {
  const existing = inflight.get(refreshToken);
  if (existing) return existing;
  const p = tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken }).finally(() =>
    setTimeout(() => inflight.delete(refreshToken), 30_000),
  );
  inflight.set(refreshToken, p);
  return p;
}
