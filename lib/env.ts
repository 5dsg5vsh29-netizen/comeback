// Lecture des variables d'environnement côté serveur uniquement.
// Aucune de ces valeurs ne doit être préfixée NEXT_PUBLIC_ (sinon elle partirait dans le navigateur).
import "server-only";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Variable d'environnement manquante : ${name}`);
  return value;
}

export const env = {
  clientId: () => required("HEVY_CLIENT_ID"),
  clientSecret: () => required("HEVY_CLIENT_SECRET"),
  sessionSecret: () => required("SESSION_SECRET"),
  appUrl: () => required("APP_URL").replace(/\/$/, ""),
};

export const redirectUri = () => `${env.appUrl()}/api/auth/callback`;
