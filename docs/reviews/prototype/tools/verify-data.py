#!/usr/bin/env python3
"""Put the split data back together and compare it with the original, value by value and key order included.
   Shares no code with build.py."""
import json, pathlib, re, sys
P = pathlib.Path(__file__).resolve().parents[1]; R = P.parents[2]


SMALL = 0


def full(s):                                # a resized thumbnail address counts as the photo it is made from
    global SMALL
    s, n = re.subn(r'combiner/i\?img=/(i/headshots/nfl/players/full/(?:\d+|\$\{q\.pid\})\.png)&amp;w=(?:200|360)', r'\1', s)
    SMALL += n
    return s


def blob(path):
    h = path.read_bytes().decode()
    return json.loads(full(re.search(r'<script id="data" type="application/json">(.*?)</script>', h, re.S).group(1))), h


def leaves(o):
    return sum(map(leaves, o.values())) if isinstance(o, dict) else sum(map(leaves, o)) if isinstance(o, list) else 1


A, ha = blob(R / 'history.html'); B, hb = blob(P / 'history.html')
seen = set()
for f in sorted((P / 'history-data').glob('*.js')):
    m = re.fullmatch(r"__part\('(\w+)','(\w+)','(.*)'\)\n", f.read_bytes().decode(), re.S)
    name, ver, body = m.groups()
    assert name == f.stem and f'"{name}":"{ver}"' in hb, f
    o = json.loads(full(re.sub(r"\\(['\\])", r'\1', body)))
    tgt = next(s for s in B['seasons'] if str(s['y']) == name[1:]) if re.fullmatch(r'[sr]\d{4}', name) else B['lg']
    for k in o:
        assert (name, k) == ('league', 'live') or k not in tgt, (name, k, 'given twice')
    tgt.update(o); seen.add(name)
bad = []


def cmp(a, b, path):
    if isinstance(a, dict) and isinstance(b, dict):
        top = re.fullmatch(r'/(lg|seasons/\d+)', path)         # parts land in another order only at these two levels
        if (set(a) != set(b)) if top else (list(a) != list(b)): bad.append((path, 'keys')); return
        for k in a: cmp(a[k], b[k], f'{path}/{k}')
    elif isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b): bad.append((path, 'length')); return
        for i, (x, y) in enumerate(zip(a, b)): cmp(x, y, f'{path}/{i}')
    elif type(a) is not type(b) or a != b: bad.append((path, a, b))


cmp(A, B, '')
print(f'{SMALL} thumbnail addresses point at the resized copy of the same photo')
print(f'history.html: {leaves(A):,} values in the original, {leaves(B):,} put back from the page and {len(seen)} files, {len(bad)} differ', bad[:5])
code = lambda h: h.replace('\r\n', '\n').split('</script><script>')[1]
a, b = code(ha), full(code(hb))
cut = b.index('const D_VER = '), b.index('function draw(keep) {')
print('history.html: view code outside the loader is the same text:', a == b[:cut[0]] + b[cut[1]:].replace('function draw(', 'function render(', 1))
ok = not bad
for f in ('index.html', 'luck-history.html'):
    x, y = (R / f).read_bytes().decode(), (P / f).read_bytes().decode()
    # the two intended changes: a fixed-height box round each chart, and the option that makes the chart fill it
    y = re.sub(r'<div class="plot" style="height:(\d+)px">(<canvas id="c2?" height="\1"></canvas>)</div>', r'\2', y).replace('maintainAspectRatio: false, ', '')
    names = re.findall(r'^const ([A-Z_]+) = (\[.*\]);$', x, re.M)
    same = all(f'const {n} = {v};' in y for n, v in names)
    strip = lambda h: re.sub(r'<script.*?</script>|<style.*?</style>|\s+', '', h, flags=re.S)
    lines = lambda h: sorted(l for l in h.split('\n') if l and not l.startswith(('<script', '</script', '<body', '</html')))
    extra = [l for l in lines(y) if l not in lines(x)]; gone = [l for l in lines(x) if l not in lines(y)]
    print(f'{f}: {len(names)} data arrays, same text: {same}; page body the same: {strip(x) == strip(y)}; lines only before {len(gone)}, only after {len(extra)}')
    ok &= same and strip(x) == strip(y)
sys.exit(not ok)
