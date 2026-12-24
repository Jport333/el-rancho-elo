#!/usr/bin/env python3
"""Independent check of the rivalry numbers.

Works out every record and every pair's statistics from the raw pages history.html and
index.html, following rivalries/DEFINITIONS.md and nothing else in this folder.

    python rivalries/check/independent.py [--out PATH]

Scores are held as whole hundredths, ratings as whole tenths and shares as fractions,
so ties are exact.
"""
import argparse
import json
import re
import sys
from collections import defaultdict
from fractions import Fraction
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
START = 15000  # ratings are in tenths
RES_ORDER = ["Champion", "Runner-up", "Semifinal", "Quarterfinal", "Missed"]
TOLERANCE = 0.51
HALF = Fraction(1, 2)


def read(name):
    return (ROOT / name).read_text(encoding="utf-8")


def cents(x):
    return round(x * 100)


def points(c):
    return round(c / 100, 2)


def tenths(x):
    return round(x * 10)


def rating(t):
    return round(t / 10, 1)


def whole(t):
    """floor(x + 0.5) of a rating held in tenths"""
    return (t + 5) // 10


def share(w, l, t):
    return (w + t * HALF) / (w + l + t)


class Game:
    __slots__ = ("year", "week", "a", "b", "sa", "sb", "kind", "ra", "rb", "decided_for")

    def __init__(self, year, week, a, sa, b, sb, kind, decided_for=None):
        if a > b:
            a, sa, b, sb = b, sb, a, sa
        self.year, self.week, self.kind = year, week, kind
        self.a, self.sa, self.b, self.sb = a, sa, b, sb
        self.ra = self.rb = None
        self.decided_for = decided_for  # who won a level playoff game, by the bracket

    @property
    def when(self):
        return (self.year, self.week)

    @property
    def period(self):
        return "%d-W%d" % self.when

    @property
    def winner(self):
        if self.sa == self.sb:
            return self.decided_for
        return self.a if self.sa > self.sb else self.b

    @property
    def loser(self):
        if self.winner is None:
            return None
        return self.b if self.winner == self.a else self.a

    @property
    def margin(self):
        return abs(self.sa - self.sb)

    @property
    def favourite(self):
        return None if self.ra == self.rb else self.a if self.ra > self.rb else self.b

    @property
    def upset_gap(self):
        """Rating gap overcome by the winner, or None when this was no upset."""
        if self.winner is None or self.favourite in (None, self.winner):
            return None
        return abs(self.ra - self.rb)

    def result(self, m):
        return "T" if self.winner is None else "W" if self.winner == m else "L"

    def label(self):
        if self.winner is None:
            return "%s:%d=%d" % (self.period, self.a, self.b)
        return "%s:%d>%d" % (self.period, self.winner, self.loser)


def load_data():
    m = re.search(r'<script id="data" type="application/json">(.*?)</script>', read("history.html"), re.S)
    if not m:
        raise SystemExit("history.html: data block not found")
    return json.loads(m.group(1))


def js_const(page, name):
    # raw_decode stops at the end of the array, whatever follows it
    start = re.search(r"const %s = " % name, page).end()
    return json.JSONDecoder().raw_decode(page, start)[0]


def load_index():
    """({label: {year: season-end rating}}, running season, {label: {week: rating}})"""
    page = read("index.html")
    years = js_const(page, "SEASONS")
    ends = {d["label"]: {y: v for y, v in zip(years, d["data"]) if v is not None}
            for d in js_const(page, "DATASETS")}
    weeks = [re.match(r"Wk (\d+)$", x) for x in js_const(page, "WK_LABELS")]
    weekly = {d["label"]: {int(w.group(1)): v for w, v in zip(weeks, d["data"]) if w and v is not None}
              for d in js_const(page, "WK_DATASETS")}
    return ends, years[-1], weekly


def load_series(D):
    """{(manager, year): [{week: rating}, ...]}: every series history.html holds, in its order"""
    out = {}
    for key, rows in D["lg"]["elo"].items():
        for year, week, value in rows:
            runs = out.setdefault((int(key), year), [])
            if not runs or week <= max(runs[-1]):
                runs.append({})
            runs[-1][week] = value
    return out


def ends_on(run, goal):
    return abs(run[max(run)] - goal) <= TOLERANCE


def match_labels(D, series, ends):
    """{manager: label in index.html}, by full name, else by the season-end ratings"""
    years = defaultdict(set)
    for m, year in series:
        years[m].add(year)
    out, left = {}, []
    for label in ends:
        named = [m for m in years if D["mg"][str(m)]["f"] == label]
        if len(named) == 1:
            out[named[0]] = label
        else:
            left.append(label)
    for label in left:
        fits = [m for m in years if m not in out and years[m] == set(ends[label])
                and all(any(ends_on(run, v) for run in series[m, y]) for y, v in ends[label].items())]
        if len(fits) != 1:
            raise SystemExit("index.html label %r fits managers %s" % (label, fits))
        out[fits[0]] = label
    return out


def load_ratings(D, index):
    """{(manager, year): {week: rating in tenths}}"""
    ends, running, weekly = index
    series = load_series(D)
    labels = match_labels(D, series, ends)
    chosen, position = {}, defaultdict(set)
    for (m, year), runs in series.items():
        goal = ends[labels[m]].get(year) if m in labels else None
        if len(runs) > 1 and goal is not None:
            fits = [i for i, run in enumerate(runs) if ends_on(run, goal)]
            if len(fits) != 1:
                raise SystemExit("manager %d, %d: %d series end on %s" % (m, year, len(fits), goal))
            chosen[m, year] = fits[0]
            position[year].add(fits[0])
    out = {}
    for (m, year), runs in series.items():
        pick = chosen.get((m, year), 0)
        if len(runs) > 1 and (m, year) not in chosen:
            if len(position[year]) != 1:
                raise SystemExit("manager %d, %d: no telling which series is right" % (m, year))
            pick = min(position[year])
        run = {w: tenths(v) for w, v in runs[pick].items()}
        if m in labels:
            if year in ends[labels[m]]:
                run[max(run)] = tenths(ends[labels[m]][year])
            if year == running:
                run.update((w, tenths(v)) for w, v in weekly.get(labels[m], {}).items())
        out[m, year] = run
    return out


def load_games(D, ratings):
    games = []
    for s in D["seasons"]:
        year = s["y"]
        bracket = set()
        for _round, week, a, b, sa, sb, winner, _chance in D["lg"]["br"].get(str(year), []):
            g = Game(year, week, a, cents(sa), b, cents(sb), "playoff", winner)
            if winner is not None and g.winner != winner:
                raise SystemExit("bracket winner does not fit its score: " + g.label())
            bracket.add((week, g.a, g.b))
            games.append(g)
        for week, a, sa, b, sb, kind in s["games"]:
            g = Game(year, week, a, cents(sa), b, cents(sb), "regular" if kind == "regular" else "placement")
            if g.kind == "regular" or (week, g.a, g.b) not in bracket:
                games.append(g)
        for g in games:
            if g.year == year and g.kind != "placement":
                g.ra, g.rb = (rating_before(ratings, m, g, s["reg"]) for m in (g.a, g.b))
    games.sort(key=lambda g: (g.year, g.week, g.a, g.b))
    return games


def rating_before(ratings, m, g, last_regular):
    week = g.week - 1 if g.kind == "regular" else last_regular
    return START if week == 0 else ratings[m, g.year][week]


def longest_runs(sequence, wanted):
    """Longest run of `wanted` in [(result, game)]: (length, [(first game, last game)])."""
    best, spans, run = 0, [], []
    for result, game in sequence:
        run = run + [game] if result == wanted else []
        if run and len(run) > best:
            best, spans = len(run), []
        if run and len(run) == best:
            spans.append((run[0], run[-1]))
    return best, spans


def span(first, last):
    return "%s..%s" % (first.period, last.period)


def record(candidates, pick, show):
    """candidates: [(exact value, holder)]"""
    candidates = list(candidates)
    best = pick(v for v, _ in candidates)
    return {"value": show(best), "holders": sorted({h for v, h in candidates if v == best})}


def dec(n):
    return lambda v: round(float(v), n)


def season_table(D, games):
    """{(manager, year): {...}} for every season whose regular weeks have all been played."""
    out = {}
    for s in D["seasons"]:
        year = s["y"]
        regular = [g for g in games if g.year == year and g.kind == "regular"]
        managers = sorted({m for g in regular for m in (g.a, g.b)})
        weeks = defaultdict(dict)
        for g in regular:
            weeks[g.week][g.a] = g.sa
            weeks[g.week][g.b] = g.sb
        if any(set(weeks[w]) != set(managers) for w in range(1, s["reg"] + 1)):
            continue
        total = sum(sum(w.values()) for w in weeks.values())
        for m in managers:
            results = [g.result(m) for g in regular if m in (g.a, g.b)]
            w, l, t = (results.count(x) for x in "WLT")
            expected = Fraction(0)
            for scores in weeks.values():
                others = [v for k, v in scores.items() if k != m]
                beaten = sum((v < scores[m]) + HALF * (v == scores[m]) for v in others)
                expected += Fraction(beaten) / len(others)
            pf = sum(scores[m] for scores in weeks.values())
            out[m, year] = {"wlt": (w, l, t), "share": share(w, l, t), "pf": pf, "expected": expected,
                            "ratio": Fraction(pf * len(managers), total), "luck": w + t * HALF - expected,
                            "last": s["reg"]}
    return out


def build_records(D, games, ratings, seasons, pairs):
    rec = {}
    lines = {(int(m), l["y"]): l for m, ls in D["lg"]["lines"].items() for l in ls}
    at = "{0[0]}@{0[1]}".format

    def by_season(field, keep=lambda k: True):
        return [(v[field], at(k)) for k, v in seasons.items() if keep(k)]

    rec["season_best_record"] = record(by_season("share"), max, dec(4))
    rec["season_worst_record"] = record(by_season("share"), min, dec(4))
    rec["season_best_scoring"] = record(by_season("ratio"), max, dec(4))
    rec["season_worst_scoring"] = record(by_season("ratio"), min, dec(4))
    final = [(ratings[k][v["last"]], at(k)) for k, v in seasons.items()]
    rec["season_best_rating"] = record(final, max, rating)
    rec["season_worst_rating"] = record(final, min, rating)
    rec["season_luckiest"] = record(by_season("luck"), max, dec(2))
    rec["season_unluckiest"] = record(by_season("luck"), min, dec(2))
    rec["champion_worst_record"] = record(by_season("share", lambda k: lines[k]["res"] == "Champion"), min, dec(4))
    rec["missed_best_record"] = record(by_season("share", lambda k: lines[k]["res"] == "Missed"), max, dec(4))

    own = defaultdict(list)
    for g in games:
        if g.kind == "regular":
            for m in (g.a, g.b):
                own[m].append((g.result(m), g))
    for key, wanted in (("streak_win", "W"), ("streak_loss", "L")):
        career, within = [], []
        for m, seq in own.items():
            n, spans = longest_runs(seq, wanted)
            career += [(n, "%d:%s" % (m, span(*s))) for s in spans]
            for year in {g.year for _, g in seq}:
                n, spans = longest_runs([x for x in seq if x[1].year == year], wanted)
                within += [(n, "%d:%s" % (m, span(*s))) for s in spans]
        rec[key] = record(career, max, int)
        rec[key + "_season"] = record(within, max, int)

    against = []
    for (a, b), met in pairs.items():
        for m, o in ((a, b), (b, a)):
            n, spans = longest_runs([(g.result(m), g) for g in met if g.kind != "placement"], "W")
            against += [(n, "%d>%d:%s" % (m, o, span(*s))) for s in spans]
    rec["streak_pair"] = record(against, max, int)

    counted = [g for g in games if g.kind != "placement"]
    for kind in ("regular", "playoff"):
        rec["upset_" + kind] = record([(g.upset_gap, g.label()) for g in counted
                                       if g.kind == kind and g.upset_gap is not None], max, rating)
    weekly = [(whole(r), "%d@%d-W%d" % (m, y, w)) for (m, y), run in ratings.items() for w, r in run.items()]
    rec["rating_peak"] = record(weekly, max, int)
    rec["rating_low"] = record(weekly, min, int)

    sides = [x for g in counted for x in ((g.sa, "%s:%d/%d" % (g.period, g.a, g.b)),
                                          (g.sb, "%s:%d/%d" % (g.period, g.b, g.a)))]
    rec["game_high"] = record(sides, max, points)
    rec["game_low"] = record(sides, min, points)
    decided = [g for g in counted if g.winner is not None]
    apart = [g for g in decided if g.margin > 0]
    rec["game_blowout"] = record([(g.margin, g.label()) for g in apart], max, points)
    rec["game_closest_win"] = record([(g.margin, g.label()) for g in apart], min, points)
    rec["game_high_loss"] = record([(min(g.sa, g.sb), g.label()) for g in decided], max, points)
    rec["game_low_win"] = record([(max(g.sa, g.sb), g.label()) for g in decided], min, points)
    rec["game_high_total"] = record([(g.sa + g.sb, g.label()) for g in counted], max, points)

    def tally(keep):
        n = defaultdict(int)
        for (m, _), l in lines.items():
            n[m] += keep(l["res"])
        return record([(v, str(m)) for m, v in n.items()], max, int)

    rec["titles_most"] = tally(lambda r: r == "Champion")
    rec["runnerup_most"] = tally(lambda r: r == "Runner-up")
    rec["playoff_trips_most"] = tally(lambda r: r not in ("Missed", "In progress"))

    meetings, playoff, lopsided, even = [], [], [], []
    for (a, b), met in pairs.items():
        key = "%d-%d" % (a, b)
        results = [g.result(a) for g in met if g.kind != "placement"]
        meetings.append((len(results), key))
        playoff.append((sum(g.kind == "playoff" for g in met), key))
        w, l, t = (results.count(x) for x in "WLT")
        if len(results) >= 8:
            lopsided += [(share(w, l, t), "%d>%d" % (a, b)), (share(l, w, t), "%d>%d" % (b, a))]
        if len(results) >= 12:
            even.append((abs(share(w, l, t) - HALF), key))
    rec["pair_most_meetings"] = record(meetings, max, int)
    rec["pair_most_playoff"] = record(playoff, max, int)
    rec["pair_lopsided"] = record(lopsided, max, dec(4))
    rec["pair_even"] = record(even, min, dec(4))
    return rec


def who_finished_higher(x, y):
    """0 for x, 1 for y, None when it cannot be told. x and y are (rank, res)."""
    if x[0] is None or y[0] is None:
        x, y = (RES_ORDER.index(x[1]),), (RES_ORDER.index(y[1]),)
    return None if x[0] == y[0] else int(y[0] < x[0])


def build_pair(a, b, met, finishes):
    def score(kind):
        results = [g.result(a) for g in met if g.kind == kind]
        return [results.count("W"), results.count("L"), results.count("T")]

    counted = [g for g in met if g.kind != "placement"]
    decided = [g for g in counted if g.margin > 0]
    out = {"reg": score("regular"), "po": score("playoff")[:2], "placement": score("placement"),
           "points": [points(sum(g.sa for g in counted)), points(sum(g.sb for g in counted))],
           "closest": None, "biggest": None}
    if counted:
        low = min(g.margin for g in counted)
        out["closest"] = {"margin": points(low), "games": [g.period for g in counted if g.margin == low]}
    if decided:
        high = max(g.margin for g in decided)
        out["biggest"] = {"margin": points(high), "games": [g.label() for g in decided if g.margin == high]}
    for name, m in (("streakA", a), ("streakB", b)):
        n, spans = longest_runs([(g.result(m), g) for g in counted], "W")
        out[name] = {"n": n, "spans": [span(*s) for s in spans]}
    who, n = (counted[-1].winner if counted else None), 0
    if who is not None:
        for g in reversed(counted):
            if g.winner != who:
                break
            n += 1
    out["current"] = {"who": who, "n": n}
    fav = {"A": [0, 0, 0], "B": [0, 0, 0], "none": 0}
    for g in counted:
        if g.favourite is None:
            fav["none"] += 1
        else:
            fav["A" if g.favourite == a else "B"]["WLT".index(g.result(g.favourite))] += 1
    out["fav"] = fav
    upsets = [g for g in counted if g.upset_gap is not None]
    out["upset"] = None
    if upsets:
        gap = max(g.upset_gap for g in upsets)
        out["upset"] = {"gap": rating(gap), "games": [g.label() for g in upsets if g.upset_gap == gap]}
    out["higher"] = [0, 0]
    for year in finishes[a]:
        if year in finishes[b]:
            side = who_finished_higher(finishes[a][year], finishes[b][year])
            if side is not None:
                out["higher"][side] += 1
    return out


def compute():
    D = load_data()
    ratings = load_ratings(D, load_index())
    games = load_games(D, ratings)
    managers = sorted(int(m) for m in D["lg"]["lines"])
    pairs = {(a, b): [] for a in managers for b in managers if a < b}
    for g in games:
        pairs[g.a, g.b].append(g)
    seasons = season_table(D, games)
    lines = [(int(m), l) for m, ls in D["lg"]["lines"].items() for l in ls]
    over = {l["y"] for _, l in lines if l["res"] == "Champion"}
    finishes = {m: {} for m in managers}
    for m, l in lines:
        if l["y"] in over:
            finishes[m][l["y"]] = (l["rank"], l["res"])
    return {"records": build_records(D, games, ratings, seasons, pairs),
            "pairs": {"%d-%d" % k: build_pair(k[0], k[1], met, finishes) for k, met in pairs.items()}}


def main():
    ap = argparse.ArgumentParser(description="Rivalry numbers worked out from the raw pages")
    ap.add_argument("--out", help="write the JSON here instead of to stdout")
    args = ap.parse_args()
    text = json.dumps(compute(), indent=1, ensure_ascii=True) + "\n"
    if args.out:
        Path(args.out).write_text(text, encoding="utf-8")
    else:
        sys.stdout.write(text)


if __name__ == "__main__":
    main()
