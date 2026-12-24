# Rivalry and record page: report

Started: Thu Dec 24 2026, about 00:50 UTC (first commit: 2026-12-24T00:50:09+00:00). Ended: Thu Dec 24 01:07:45 UTC 2026.
Branch: `claude/laughing-johnson-xnm4jn` (the name the app gave), started from `origin/main` 90d8563. No pull request, no change to an existing page.
Model: given in the session chat; this environment does not allow a model name in pushed files.

## What was made
- `rivalries.html`: pick two managers. Score of the series, every meeting as a bar, record as favourite, streaks, playoff meetings, closest and most one-sided games, favourites who lost, ratings by season or by week, season by season, all games. The second tab is the record book: 33 records, each with when and against whom, all holders of a tie, and the next in line.
- The address holds the pair: `rivalries.html#jerry-vs-kremer`; the book is `rivalries.html#records`.
- `rivalries/extract.js` (data out of the pages), `data.js` (its result), `core.js` (arithmetic), `page.js` (drawing), `dump.js` (all numbers as JSON), `DEFINITIONS.md` (what each number means), `check/` (the proofs).

## Run it
After each rebuild of `history.html` and `index.html`, one command (Node, no packages): `node rivalries/extract.js`

It gives the same bytes for the same input. On unexpected data it stops with the reason and keeps the old file. It is not wired into the weekly job, which is not in this repository.

Checks: `node rivalries/check/compare.js` (also needs Python 3), `node rivalries/check/future.js`, `node rivalries/check/browser.js` (needs Playwright).

## What the pages hold
| | |
|---|---|
| Seasons | 16, 2011 to 2026; 2026 through week 15 |
| Managers | 18 with games: 12 now, 6 former |
| Regular-season games with scores | 1,180 |
| Championship-bracket games | 77 |
| Placement games (15 of them for third place) | 167; listed, never counted |
| Ratings after each regular week | every manager and season; one decimal only for season ends and 2026 of the current managers |
| Final places | missing for many managers in 2017 and 2018 and for all in 2026 |

## Proof
- `independent.py` was written by a sub-agent that saw only the raw pages and DEFINITIONS.md. `compare.js 20261223`: 33 records (77 values), 30 random pairs (914 values), then all 153 pairs (4,595 values): **0 different**.
- Before that, the same sub-agent matched its reading with other places in the raw pages: 1,180 of 1,180 games in `lg.games`, 176 of 176 season lines, 242 of 242 head-to-head entries. Two differences were explained: two 2026 teams with a bye have no bracket game yet, and `lg.titleLuck` leaves out 2026.
- `browser.js`: PASS. 306 ordered pairs drawn at 375 with the right score and no sideways scroll; 375 and 1280, light and dark; keyboard; wrong addresses; text at 200%; no request to another host; under 300 KB in all (about 113 KB, not compressed).
- `future.js`: PASS. 13 simulated states: weeks 16 and 17, a level playoff game, a manager leaving, a name spelled two ways, preseason, week 1, half a week, late ratings, a late bracket table. The comparison also passes on the simulated week 17.
- Pictures looked at, four kept in `docs/reviews/builds/rivalries/`: longest name, a pair that never met, a pair with one game, a tied record.

## What the fresh sub-agent broke, and was corrected
Three week-14 games were called third-place games. Whole-number ratings gave two false ties for a record and one false "no favourite"; the decimals of `index.html` are now used. Playoff odds that no page shows were removed. 2017 and 2018 were left out of "finished higher" without a word. Rivalry records did not say when. A level playoff game crashed the page. The extractor stopped when a manager left or a name was spelled two ways. Links with a full stop at the end failed. Focus was lost after a record link, arrow keys on a list changed the opponent, and large text scrolled sideways.

## Found in the existing pages (not changed)
- `history.html` holds every current manager's 2026 ratings **twice, with different values** (Jerry after week 14: 1560 and 1586). The first series agrees with `index.html`; this page uses it. The Elo view of `history.html` reads both.
- The tags `playoff_qf` and `playoff_sf` also mark games between teams already out. Only the bracket table `lg.br` was used.
- The 2022 final (91.58 to 91.42) was decided by 1.20 points the commissioner added. The page says so.
- One manager has a different surname in `index.html` than in `history.html`. This page uses the name of `history.html`.

## Choices made without asking
- "Playoffs" means the championship bracket. A season counts for records once its regular weeks are played, so 2026 counts.
- Streaks run on across seasons, also over a year away; the records inside one season stand beside them.
- The favourite is the higher rating before the game; the bye adjustment of the rating model is not in it.
- No existing page links to the new one, because no existing page was to be changed.

## Not covered
- Run on Linux only. A copy with Windows line endings passed; no Windows machine was available.
- Only Chromium was used: no Safari or Firefox, no real phone, no screen reader.
- For most weeks before 2026 ratings are whole numbers, so a favourite by less than a point can be wrong there. The tie for the lowest weekly rating (1412) cannot be decided from the pages.
- Addresses use short names. If a short name changes, old links to it stop working.
