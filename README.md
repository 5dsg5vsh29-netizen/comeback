# Comeback for Hevy

How much strength did your break cost you, and what weights should you restart with?

Built for Hevy Labs. Live: https://comeback-delta-pearl.vercel.app Read-only OAuth (`read-workout`, `read-exercise`).

## Run locally

```bash
cp .env.example .env.local   # fill in the values
npm install
npm run dev                  # http://localhost:3000
npm test
```

Register `http://localhost:3000/api/auth/callback` as a redirect URI in the Hevy developer portal if you want to sign in locally.

## Privacy

The OAuth exchange and every Hevy API call run on the server. Tokens live only in an encrypted httpOnly cookie. No database, nothing stored server-side.
