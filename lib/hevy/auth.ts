import "server-only";
import { getSession } from "../session";
import { OAuthError, refreshTokens } from "./oauth";

export class ReconnectRequired extends Error {}

/**
 * Renvoie un access token valide. Rafraîchit au plus une fois par requête
 * (refresh tokens à usage unique). Si le refresh échoue, la session est effacée.
 */
export async function getValidAccessToken(): Promise<string> {
  const session = await getSession();
  if (!session.accessToken || !session.refreshToken) throw new ReconnectRequired();

  const margin = 60_000;
  if (Number.isFinite(session.expiresAt) && Date.now() < session.expiresAt! - margin) {
    return session.accessToken;
  }
  try {
    const t = await refreshTokens(session.refreshToken);
    session.accessToken = t.access_token;
    session.refreshToken = t.refresh_token || session.refreshToken;
    session.expiresAt = Date.now() + (Number(t.expires_in) > 0 ? Number(t.expires_in) : 3600) * 1000;
    await session.save();
    return t.access_token;
  } catch (e) {
    if (e instanceof OAuthError && e.status >= 400 && e.status < 500) {
      session.destroy();
      throw new ReconnectRequired();
    }
    throw e;
  }
}
