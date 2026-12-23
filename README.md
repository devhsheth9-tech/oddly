# ODDLY

A free odd-one-out game. No accounts, no trackers, no paid services.

## How it fits together

| Part | Where | What it does |
|---|---|---|
| Game | `public/` | Plain HTML, CSS and JavaScript. No build step. |
| Rules | `public/engine.js` | Makes every puzzle and score. Used by both the browser and the server. |
| Word sets | `public/words.js` | The Misfit words. Safe to add to. |
| Server | `src/worker.js` | Signs games, checks scores, serves the leaderboard. |
| Coordinator | `src/hub.js` | One Durable Object. Stops two scores overwriting each other, keeps totals, publishes the leaderboard to Workers KV. |
| Live rooms | `src/room.js` | One Durable Object per room. Deletes itself. |
| PLUS | `src/plus.js` | Cosmetic upgrades. Off. |
| Owner page | `/owner` | Totals only. Needs the `OWNER_KEY` secret. |

Workers KV can't run live rooms or safely add two scores at the same moment, so Durable Objects do that.
They are part of the Workers Free plan. D1, Supabase and Firebase are not used.

## Updating

Pushing to `main` deploys, once the repository is connected in Cloudflare (Workers & Pages > oddly > Settings > Builds).

## Free limits (per day, reset at 00:00 UTC)

| Limit | Free amount | If it runs out |
|---|---|---|
| Server requests | 100,000 | Games still load and play, without leaderboard or rooms |
| KV writes | 1,000 | ODDLY uses at most 720 |
| Durable Object requests | 100,000 | Same as server requests |
| Scores accepted | 15,000 (our own cap) | Leaderboard pauses until tomorrow |

On the Workers Free plan Cloudflare refuses extra requests; it does not bill for them. Static files are free and unlimited.

## Anti-cheat, honestly

Scores are recalculated on the server from each tap, games are signed and single use, and impossible speeds are refused.
A patient person with a well-written bot could still post a score. That is true of any browser game.

## Tests

    npm test                                       # rules, puzzles, cheating
    npm run dev                                    # then, in another window:
    node test/live.mjs http://127.0.0.1:8787       # server and rooms
    python3 test/play.py http://127.0.0.1:8787     # real browsers

## Turning on PLUS later

An adult account owner must first set up a payment provider. The steps are at the top of `src/plus.js`.
The payment webhook is deliberately not written yet because it depends on the provider.
