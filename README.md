# Comeback for Hevy

**How much strength did your break cost you, and what weights should you restart with?**

Comeback reads your Hevy history, finds your past breaks (10+ days without training), and measures what each one actually cost you. It uses that to tell you how much you've likely lost now, which weights to restart with on your main lifts, and how long until you're back. If you've already started again, it tracks your comeback lift by lift.

- **Live:** https://comeback-delta-pearl.vercel.app
- **Demo, no account needed:** https://comeback-delta-pearl.vercel.app/?demo=1 (on a break) · [?demo=comeback](https://comeback-delta-pearl.vercel.app/?demo=comeback) (just came back)
- Built for [Hevy Labs](https://www.hevyapp.com/labs/), category *Best Insight*. Not affiliated with Hevy.

## One screen, four situations

| You are… | Comeback shows |
|---|---|
| On a break (10+ days since your last workout) | Estimated strength lost, restart weights for your 5 main lifts, date you should be back |
| Back from a break (≤ 28 days ago) | % of your pre-break strength, expected vs. actual loss, each lift's progress |
| Training normally | A "what if I take N days off?" simulator |
| New to Hevy, or no usable break yet | A clearly labelled generic estimate, and a link to the demo |

## How it works (and what it can't know)

1. **Strength** = estimated 1-rep max (Epley) from working sets of 1–12 reps. Warm-ups and drop sets are ignored. Exercises are grouped by template id, so custom exercises work.
2. **Past breaks**: for each lift done at least twice in the 6 weeks before a break and again in the first 3 sessions after it, loss = 1 − first session back / median of the last 3 sessions before.
3. **Your model**: 3+ breaks → a line (loss vs. break length); 1–2 → their median; none → a cautious coach rule (restart at 95% up to 4 weeks off, 90% up to 8, 80% beyond; based on Bosquet et al. 2013 and the [Stronger by Science review](https://www.strongerbyscience.com/detraining/)).
4. **Honesty built in**: your data is blended with the generic rule by weight n / (n + 2), so a single break can't dominate. With 3+ breaks the model is tested on your own history (leave-one-out) and the error is shown next to the generic rule's. Breaks that couldn't be used are listed with the reason.
5. **Limits**: your first session back shows what you lifted, not always your max. Sleep, illness or injury are not in your logs. Bodyweight and timed exercises are not estimated.

Restart weights are rounded to real plates: 2.5 kg (barbell, machine), 2 kg (dumbbells), or 5 lb.

## Privacy

- Read-only OAuth scopes: `read-workout`, `read-exercise`. Comeback never writes to your account.
- No database. Workouts are fetched on each visit, analysed on the server, and only the result reaches the browser.
- Tokens live in an encrypted, http-only cookie (30 days max). "Disconnect" deletes it.
- The client secret and tokens never reach the browser and are never logged.

Full text: [/privacy](https://comeback-delta-pearl.vercel.app/privacy)

## Run it locally

Requirements: Node 20+ and a Hevy OAuth app (https://developers.hevy.com) with the redirect URI `http://localhost:3000/api/auth/callback`.

```bash
git clone https://github.com/5dsg5vsh29-netizen/comeback && cd comeback
cp .env.example .env.local   # fill in HEVY_CLIENT_ID, HEVY_CLIENT_SECRET, SESSION_SECRET, APP_URL=http://localhost:3000
npm install
npm run dev                  # http://localhost:3000 (the demo works without any env var)
npm test                     # engine, API client and OAuth tests
```

## Code map

```
app/                 the single screen, privacy page, share card and API routes
  api/auth/*         OAuth login / callback / logout (server-side only)
  api/analysis       fetches everything, runs the engine, streams progress + result (NDJSON)
  api/card           share image (1080×1350)
lib/engine/          pure analysis engine, no I/O
lib/hevy/            API client (pagination, 429 backoff), OAuth, token refresh
lib/demo/            deterministic demo dataset in the Hevy API format
tests/               Vitest: edge cases (0/1 workout, nulls, lbs, custom exercises, 500+ workouts, 429, refresh, state…)
```

## Feedback

Open an [issue](https://github.com/5dsg5vsh29-netizen/comeback/issues).
