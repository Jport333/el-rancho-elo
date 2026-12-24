# What every number on the rivalry page means

Source: only `history.html`, `index.html` and `luck-history.html` in this repository.
`history.html` holds its data as JSON in `<script id="data" type="application/json">` (called `D` here).

## Games
- **Regular**: `D.seasons[].games` rows with type `regular`: `[week, a, scoreA, b, scoreB, type]`.
- **Playoff**: the championship bracket only, `D.lg.br[year]`: `[round, week, a, b, scoreA, scoreB, winner, chanceA]`, rounds QF, SF, F.
  The tags `playoff_qf` / `playoff_sf` in `D.seasons[].games` are NOT used for this: in some seasons they also mark games between teams already out.
- **Placement**: every other postseason game in `D.seasons[].games`. Listed for a pair, never counted in a record or a statistic.
- **Counted games** = regular + playoff. Scores are compared exactly, in hundredths of a point.
- Order in time: season, then week. A tie is neither a win nor a loss.

## Rating (Elo) and favourite
- `D.lg.elo[manager]` = `[year, week, rating after that week]`, whole numbers; regular season only.
- If a manager's year appears in more than one series there, the right series is the one that ends on that season's value in
  `index.html` (`DATASETS`, tolerance 0.51; its label is the full name, and the one label that has no match belongs to the one current
  manager without a label).
- Rating before a regular game of week w = rating after week w-1 of that season; before week 1 everybody has 1500.
  Before a playoff game = rating after the last regular week (playoff games do not move it).
- **Favourite** = the higher rating before the game. Equal ratings: no favourite. **Upset** = a counted game won by the lower-rated side; its size is the rating gap.

## Seasons
- A season counts for season records when all its regular weeks (`reg`) have been played (2026 does, its playoffs are not over).
- Win share = (wins + ties/2) / games, regular season.
- Scoring against the league = manager's regular-season points / mean of all managers' points that season.
- Luck = (wins + ties/2) - expected wins. Expected wins: each regular week, the share of the other teams that this score beats (an equal score counts half).
- `D.lg.lines[manager]` holds `rank` (final place, null if not decided) and `res`. Playoff trip = `res` is neither `Missed` nor `In progress`. Titles: `res` = `Champion`. Lost finals: `Runner-up`.

## Output for the comparison (JSON)
`{"records": {key: {"value": number, "holders": [string, ...sorted]}}, "pairs": {"a-b" (a<b as numbers): {...}}}`

All holders of a tie are listed. Ties are decided on unrounded values (tolerance 1e-9); only the printed value is rounded.
`m`, `a`, `b` are manager ids; `P` is `2014-W3`. Game holder: `P:winner>loser` (a tied game: `P:a=b`, smaller id first).

| key | value | holder |
|---|---|---|
| season_best_record / season_worst_record | win share, 4 decimals | `m@year` |
| season_best_scoring / season_worst_scoring | ratio, 4 decimals | `m@year` |
| season_best_rating / season_worst_rating | rating after the last regular week | `m@year` |
| season_luckiest / season_unluckiest | luck, 2 decimals | `m@year` |
| champion_worst_record | lowest win share of a champion, 4 decimals | `m@year` |
| missed_best_record | highest win share with `res` = `Missed`, 4 decimals | `m@year` |
| streak_win / streak_loss | games in a row, regular season, running on across seasons (the manager's own next game, also after a year away) | `m:P..P` (first and last game) |
| streak_win_season / streak_loss_season | same, within one regular season | `m:P..P` |
| streak_pair | longest run of wins over one opponent, counted games | `winner>loser:P..P` |
| upset_regular / upset_playoff | biggest rating gap overcome | game |
| rating_peak / rating_low | highest / lowest rating after any week, counted seasons and the running one | `m@P` |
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
 "higher":[A,B]}                                   seasons with a final rank for both: who finished higher
```
