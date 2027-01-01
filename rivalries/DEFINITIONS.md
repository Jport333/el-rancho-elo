# What every number on the rivalry page means

Source: only `history.html`, `index.html` and `luck-history.html` in this repository.
`history.html` holds its data as JSON in `<script id="data" type="application/json">` (called `D` here).

## Games
- **Regular**: `D.seasons[].games` rows with type `regular`: `[week, a, scoreA, b, scoreB, type]`.
- **Playoff**: the championship bracket only, `D.lg.br[year]`: `[round, week, a, b, scoreA, scoreB, winner, chanceA]`, rounds QF, SF, F.
  The tags `playoff_qf` / `playoff_sf` in `D.seasons[].games` are NOT used for this: in some seasons they also mark games between teams already out.
- **Placement**: every other postseason game in `D.seasons[].games`. Listed for a pair, never counted in a record or a statistic.
- **Counted games** = regular + playoff. Scores are compared exactly, in hundredths of a point.
- A playoff game with equal scores is won by the bracket's `winner` (margin 0); with no winner given it is a tie.
- Order in time: season, then week. A tie is neither a win nor a loss.

## Rating (Elo) and favourite
- `D.lg.elo[manager]` = `[year, week, rating after that week]`, whole numbers; regular season only.
- `index.html` gives one decimal, for the managers in the league now: `DATASETS` = rating at the end of each season in `SEASONS`;
  `WK_DATASETS` = the running season by week (`WK_LABELS`: Preseason, Wk 1, ...; the season is the last of `SEASONS`).
  Its labels are full names. A label without a match belongs to the manager whose season-end ratings in `history.html` all agree with it (tolerance 0.51).
- If a manager's year appears in more than one series in `history.html`, the right one ends on that season's value in `DATASETS` (tolerance 0.51).
  For a manager who is not in `index.html`: the series in the same position (first, second) as the right one of the others.
- **The rating used** is the one from `index.html` where it gives one for that manager and week, otherwise the whole number.
  Gaps are rounded to one decimal.
- Rating before a regular game of week w = rating after week w-1 of that season; before week 1 everybody has 1500.
  Before a playoff game = rating after the last regular week (playoff games do not move it).
  Before week 1 is exactly 1500 even if `WK_DATASETS` has a preseason value.
- **Favourite** = the higher rating before the game. Equal ratings: no favourite. **Upset** = a counted game won by the lower-rated side; its size is the rating gap.

- **When `data.js` says `scale: "edge"`** (`D.lg.level` stands in `history.html`), the same rows hold the Edge: 100 x (chance to beat
  an average team in one week - 50%). They are exact there, so `index.html` is not read for them. Everybody starts at 0 instead of 1500,
  the highest and lowest are compared exactly, and everything is shown with a sign and one decimal. `check/independent.py` knows only the old scale.

## Seasons
- A season counts for season records when all its regular weeks (`reg`) have been played (2026 does, its playoffs are not over).
- Win share = (wins + ties/2) / games, regular season.
- Scoring against the league = manager's regular-season points / mean of all managers' points that season.
- Luck = (wins + ties/2) - expected wins. Expected wins: each regular week, the share of the other teams that this score beats (an equal score counts half).
- `D.lg.lines[manager]` holds `rank` (final place, null if not decided) and `res`. Playoff trip = `res` is neither `Missed` nor `In progress`. Titles: `res` = `Champion`. Lost finals: `Runner-up`.
- Who finished higher in a season: only seasons with a `Champion`. The lower `rank` when both have one; otherwise the better `res`, in the order
  Champion, Runner-up, Semifinal, Quarterfinal, Missed. The same `res` without both ranks: not counted.

## Output for the comparison (JSON)
`{"records": {key: {"value": number, "holders": [string, ...sorted]}}, "pairs": {"a-b" (a<b as numbers): {...}}}`

All holders of a tie are listed. Ties are decided on unrounded values (tolerance 1e-9); only the printed value is rounded.
`m`, `a`, `b` are manager ids; `P` is `2014-W3`. Game holder: `P:winner>loser` (a tied game: `P:a=b`, smaller id first).

| key | value | holder |
|---|---|---|
| season_best_record / season_worst_record | win share, 4 decimals | `m@year` |
| season_best_scoring / season_worst_scoring | ratio, 4 decimals | `m@year` |
| season_best_rating / season_worst_rating | rating after the last regular week, 1 decimal | `m@year` |
| season_luckiest / season_unluckiest | luck, 2 decimals | `m@year` |
| champion_worst_record | lowest win share of a champion, 4 decimals | `m@year` |
| missed_best_record | highest win share with `res` = `Missed`, 4 decimals | `m@year` |
| streak_win / streak_loss | games in a row, regular season, running on across seasons (the manager's own next game, also after a year away) | `m:P..P` (first and last game) |
| streak_win_season / streak_loss_season | same, within one regular season | `m:P..P` |
| streak_pair | longest run of wins over one opponent, counted games | `winner>loser:P..P` |
| upset_regular / upset_playoff | biggest rating gap overcome, 1 decimal | game |
| rating_peak / rating_low | highest / lowest rating after any week of any season, compared and given as whole numbers (floor(x + 0.5)), because most weeks have no decimal | `m@P` |
| game_high / game_low | highest / lowest score by one side, counted games, points | `P:scorer/opponent` |
| game_blowout / game_closest_win | biggest / smallest margin above zero | game |
| game_high_loss / game_low_win | highest losing / lowest winning score | game |
| game_high_total | most points by both sides together (ties allowed) | game |
| titles_most / runnerup_most / playoff_trips_most | count | `m` |
| pair_most_meetings / pair_most_playoff | counted games / playoff games | `a-b` |
| pair_lopsided | highest win share over one opponent, at least 8 counted games, 4 decimals | `winner>loser` |
| pair_even | smallest distance of the win share from 0.5, at least 12 counted games, 4 decimals | `a-b` |

Pair object (points as numbers with 2 decimals; every list sorted by time):
```
{"reg":[winsA,winsB,ties], "po":[winsA,winsB], "placement":[winsA,winsB,ties],
 "points":[A,B],                                   counted games
 "closest":{"margin":x,"games":[P]} or null,       counted games, a tie is margin 0
 "biggest":{"margin":x,"games":["P:winner>loser"]} or null,   margin above 0
 "streakA":{"n":n,"spans":["P..P"]}, "streakB":…,  longest run of wins, counted games; n=0 has no spans; a tie ends a run
 "current":{"who":id or null,"n":n},               run at the latest counted game; a tie or no game: null, 0
 "fav":{"A":[won,lost,tied],"B":[won,lost,tied],"none":n},   when A (B) was the favourite: did the favourite win
 "upset":{"gap":n,"games":["P:winner>loser"]} or null,
 "higher":[A,B]}                                   seasons together in which A / B finished higher (see Seasons)
```
