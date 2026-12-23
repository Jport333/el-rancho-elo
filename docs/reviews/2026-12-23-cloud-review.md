# Page weight review, 2026-12-23

**`history.html` is the only heavy page, and it can open about six times faster on a slow connection with nothing on it changed.**
It sends all 16 seasons of data before showing anything. The lighter copy sends the front page first and fetches the rest when a view needs it.
The cost: on that slow connection, the first tap into a new view takes 0.6 to 1.6 seconds, and it needs a connection.

`index.html` and `luck-history.html` were already small. Their text now appears about a second sooner, but their charts arrive at almost the same time as before.

The three originals are untouched. The copies are in [`prototype/`](prototype/). They were built from the 2026-12-23 14:00 UTC pages.

## Before and after

Middle value of 5 fresh loads, nothing cached. The connection is Chrome's "Slow 4G" setting (1.44 Mbit/s, 562 ms delay per request).
The phone size also slows the processor to a quarter speed.

| Page | Size | Download | First paint | Ready to use | Page memory |
|---|---|---|---|---|---|
| `history.html` | Phone | 1,071 → **131 KB** | 6.7 → **1.1 s** | 6.7 → **1.1 s** | 85 → **23 MB** |
| | Desktop | 1,071 → **131 KB** | 6.4 → **1.0 s** | 6.4 → **1.0 s** | 85 → **24 MB** |
| `index.html` | Phone | 62 → 58 KB | 1.8 → **0.6 s** | 2.8 → 2.7 s | 32 → 31 MB |
| | Desktop | 62 → 58 KB | 1.6 → **0.6 s** | 1.6 → 1.5 s | 25 → 25 MB |
| `luck-history.html` | Phone | 64 → 60 KB | 1.9 → **0.7 s** | 2.8 → 2.8 s | 33 → 32 MB |
| | Desktop | 64 → 60 KB | 1.6 → **0.6 s** | 1.6 → 1.5 s | 26 → 26 MB |

- "Ready to use" means the view is drawn and the browser is free to answer a tap.
- "Page memory" is the page process's own memory after a cleanup. The script part of it on `history.html` fell from 18 MB to 1.4 MB.
- Downloads leave out ESPN's photos, which could not be fetched here. Both versions ask for the same number of them.

### Opening `history.html` from a link to one view (phone)

| View | Download | Ready to use |
|---|---|---|
| Managers | 1,071 → 182 KB | 6.6 → 2.0 s |
| 2015 season | 1,071 → 141 KB | 6.6 → 1.7 s |
| 2015 weekly rosters | 1,071 → 177 KB | 6.7 → 2.0 s |
| Scoring cloud | 1,071 → 336 KB | 6.7 → 3.1 s |
| TD distance | 1,071 → 323 KB | 6.6 → 2.9 s |

Here the first paint, at about 1 second, is only the word "Loading…".

### What gets slower: the first tap into a view (phone)

| Tap, from the open front page | Before | After | Extra download |
|---|---|---|---|
| Managers (also brings Rivalries, Records, Luck, Elo, this season, Fun facts, Data check) | 0.06 s | 0.93 s | 51 KB |
| 2015 season | 0.03 s | 0.66 s | 10 KB |
| 2015 weekly rosters (also brings that year's Scoring and Depth) | 0.07 s | 0.86 s | 36 KB |
| Scoring cloud | 0.13 s | 1.59 s | 154 KB |
| TD distance | 0.04 s | 1.42 s | 141 KB |
| Managers, second time | 0.04 s | 0.04 s | 0 |

## What the weight is

`history.html` is 7.63 MB on disk and about 1 MB compressed. The front page needs very little of it.

| Part of `history.html` | On disk | Compressed on its own |
|---|---|---|
| Weekly rosters, 16 seasons | 5,180 KB | 395 KB |
| Adds and drops | 630 KB | 78 KB |
| Scoring cloud | 612 KB | 158 KB |
| Team loyalty | 274 KB | 64 KB |
| TD distance | 201 KB | 145 KB |
| League pages (Managers, Elo and the rest) | 230 KB | 52 KB |
| Other season data (drafts, rules, standings, notes) | about 355 KB | about 110 KB |
| Page code and styling | 144 KB | 45 KB |

It also waits for Google Fonts before drawing anything. The fonts add 66 KB in both versions.

On the two chart pages, 55 to 59 KB is the Chart.js library. Their own content is 3 to 5 KB.

## What each generator must change

The generators are not in this repository, so I name them from comments inside the pages.
[`prototype/tools/build.py`](prototype/tools/build.py) does every step below on the finished pages.
**The shortest route is to run it as a last step after the generators**, with its output folder pointed at the site root. The other route is to move the steps into the generators.

### `history.html` (`scripts/el_rancho_history_site.py`; league data from `el_rancho_league_pages.py`)

1. **Split the data.** Keep in the page: `mg`, `facesCov`, `lg.live.season`, and for each season `y, n, fmt, champ, champTeam, ru, final, email, teams, games, champMini`.
2. **Write the rest to `history-data/`**, 36 files today:
   - `rYYYY.js`: that season's `rost`
   - `sYYYY.js`: the season's other fields
   - `cloud.js`, `loyalty.js`, `tds.js`: one each from `lg`
   - `league.js`: everything else in `lg`
3. **Give each file a short code made from its content**, and list the codes in the page as `PARTS`. A page left open during a rebuild then notices the mismatch and reloads once, instead of mixing two weeks of numbers.
4. **Add [`loader.js`](prototype/tools/loader.js)** just before `render`, rename the existing `render(keep)` to `draw(keep)`, and add the `#loading` box and its style. No view code changes.
5. **Load the fonts without blocking:** replace the `@import` line with the `<link>` tags `build.py` writes.
6. **Publish the page and `history-data/` in the same commit.** If a new view reads a new field, that field must be in a file its view loads. If the front page reads it, add it to the list in step 1.

### `index.html` (generator not named in the page)

1. Remove the jsDelivr `<script>` from the head.
2. Put `<script src="chart-line-4.4.1.min.js"></script>` just before the chart script at the end of the page, and publish that file beside it. It is the same Chart.js 4.4.1 with only the line-chart parts.
3. Add `#c { display:block; height:520px; } #c2 { display:block; height:480px; }` so nothing moves when the charts appear.

### `luck-history.html` (generator not named in the page)

1. Make the same three changes.
2. Move the table data and table code into their own `<script>` above the chart library. The table then shows even if the library fails to load.

## How I checked that nothing changed

| Check | Amount | Differences |
|---|---|---|
| `history.html` data put back together and compared | 894,136 values | 0 |
| `history.html` view code compared as text | all of it | 0 |
| `history.html` views drawn in both and compared as HTML | 12,776 at each size | 0 |
| Views opened fresh from a link | 176 at each size | 0 |
| Full-page screenshots of `history.html`, every pixel | 61 at each size | 0 |
| Random walk of 160 taps, with Back and resizing | 1 at each size | 0 |
| Chart pages: pixels, tooltips, legend taps, table sorting, resizing | about 1,330 checks per page and size | 0 |

The views cover every season, tab, week and manager, the Scoring cloud's settings, and every season range by position and measure for Team loyalty.
Team loyalty has more combinations than that; I did not draw all of them.

As a control, I changed one player's score by 0.01 and one Elo value by 0.1. The checks caught both, and I put both back.

Two things went wrong on the way:
- My first chart copy made the page 50 pixels taller on desktop. The checks caught it and it is fixed.
- My first resize test failed, but it also failed when comparing the original with itself. I rewrote it, and the results above are from the new version.

### The sub-agent that tried to prove a difference

It wrote its own tests and was not told my results. **With a working connection and JavaScript on, it found no difference in what any page finally shows.** It did prove these:

| Difference | Who would notice |
|---|---|
| With the connection lost after opening, a view not yet opened says "Couldn't load this page. Try again". The original still shows it. | Someone on a dropped connection |
| `history.html` saved or emailed alone, without its folder, cannot open its views. | Someone sharing the file |
| If a data file stays out of step with the page, it reloads once and then shows the same message. | Nobody, if both are published together |
| The old view stays up under "Loading…" while data arrives. | People on slow connections |
| Text appears before the web fonts, then changes to them. | People on slow connections |
| With JavaScript off, the two chart pages leave more blank space. | Almost nobody |
| With jsDelivr blocked, the original luck table is empty and the copy's is complete. | An improvement |

It also saw the scroll position land 2 to 4 pixels off after a reload, once, and did not repeat it.

## A fault in the originals

**The charts on `index.html` and `luck-history.html` shrink when the window narrows and never grow back.** After a resize they stay about 257 pixels wide until the page is reloaded.
Turning a phone sideways and back may do the same. The copies behave the same way, because the task was to change nothing.

## What I did not cover

- **The live site.** This environment blocks `jport333.github.io`. A local server stood in for it, with similar compression.
- **ESPN's photos.** Blocked here, so a one-pixel image took their place. The front page asks for 20 on a phone and 38 on desktop, so real downloads are larger in both versions.
- **The exact jsDelivr file.** I used the same version from npm. Connection set-up to other sites is not slowed in this test, which probably flatters the originals a little.
- **Real phones, Safari and Firefox.** Everything ran in headless Chromium 159.
- **The generators.** I could not see or run them.
- **Next week's data.** `build.py` ran only on this week's pages. It stops with an error if the text it looks for has moved.
- **Repeat visits**, where the browser already has some files saved.

## Model

Claude Opus 5.6 (`claude-opus-5-6`), as reported by the session, for both the main work and the sub-agent, which was started with no other model chosen.
Raw timings: [`measurements-2026-12-23.json`](prototype/tools/measurements-2026-12-23.json). To run any of this again: [`tools/README.md`](prototype/tools/README.md).
