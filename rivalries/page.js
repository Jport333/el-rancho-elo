// Draws rivalries.html. The numbers come from core.js, the data from data.js.
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const say = t => { $('msg').textContent = t; $('msg').hidden = !t; };
  if (!window.RIVALRY_DATA || !window.RivalryCore) { say('The league data did not load. Reload the page to try again.'); return; }
  const C = window.RivalryCore, D = window.RIVALRY_DATA, L = C.load(D);

  // ---- words and numbers
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const same = {}, nm = m => esc(D.managers[m][same[D.managers[m][0]] > 1 ? 1 : 0]), full = m => esc(D.managers[m][1]), here = m => D.managers[m][2];
  for (const m of L.ids) same[D.managers[m][0]] = (same[D.managers[m][0]] || 0) + 1;   // a short name two people share: use the full one
  const pts = x => (x / 100).toFixed(2), wlt = (w, l, t) => `${w}–${l}${t ? '–' + t : ''}`, pl = (n, s) => `${n} ${s}${n === 1 ? '' : 's'}`;
  const pct = x => (x * 100).toFixed(1) + '%', signed = (x, d) => { const t = Math.abs(x).toFixed(d); return (+t === 0 ? '' : x > 0 ? '+' : '−') + t; };
  const KIND = {R: 'Regular season', Q: 'Quarterfinal', S: 'Semifinal', F: 'Final', 3: 'Third-place game', P: 'Placement game'};
  const at = g => `${g.y} week ${g.w}`, big = g => g.k === 'R' ? '' : KIND[g.k];
  const years = ys => { const o = []; for (const y of ys) { const r = o[o.length - 1]; if (r && y === r[1] + 1) r[1] = y; else o.push([y, y]); } return o.map(([p, q]) => p === q ? p : `${p}–${q}`).join(', '); };
  const seasonsOf = m => Object.keys(L.line[m]).map(Number);
  const RES = {Champion: 'won the title', 'Runner-up': 'lost the final', Semifinal: 'out in the semifinal', Quarterfinal: 'out in the quarterfinal', Missed: 'missed the playoffs', Playoffs: 'still in the playoffs', 'In progress': 'season in progress'};
  const and = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];

  // the number is an Edge (a sign and one decimal, 0.0 = average) or an Elo rating, as data.js says
  const EDGE = L.edge, RT = EDGE ? 'Edge' : 'rating';
  const edg = x => { const t = Math.abs(x).toFixed(1); return t === '0.0' ? t : (x > 0 ? '+' : '\u2212') + t; };
  const rt = x => EDGE && x != null ? edg(x) : x, gapText = x => EDGE ? x.toFixed(1) : x;
  if (EDGE) for (const a of document.querySelectorAll('nav a[href="index.html"]')) a.textContent = 'Power Ratings';

  // ---- addresses: #jerry-vs-gindi and #records
  const slug = C.slugs(D), bySlug = Object.create(null);
  for (const m of L.ids) bySlug[slug[m]] = m;
  const link = (a, b) => `#${slug[a]}-vs-${slug[b]}`;
  const vs = (a, b, text) => `<a href="${link(a, b)}">${text || nm(a) + ' vs ' + nm(b)}</a>`;
  const R = C.records(L), start = R.pair_most_playoff.holders.concat(R.pair_most_meetings.holders).find(p => here(p.a) && here(p.b)) || {a: L.ids[0], b: L.ids[1]};
  let now = {a: start.a, b: start.b}, season = 0;

  // ---- a chart whose marks can be walked by finger, mouse or arrow keys; the line under it reads the mark out
  function walk(box, n, xs, text, first) {
    const svg = box.querySelector('svg'), read = box.querySelector('.read'), cur = svg.querySelector('.cur');
    let i = first;
    const show = k => {
      i = Math.max(0, Math.min(n - 1, k));
      cur.setAttribute('x1', xs[i]); cur.setAttribute('x2', xs[i]);
      read.innerHTML = text(i); svg.setAttribute('aria-valuenow', i + 1); svg.setAttribute('aria-valuetext', read.textContent);
    };
    const near = e => {
      const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * svg.viewBox.baseVal.width;
      let k = 0; xs.forEach((v, j) => { if (Math.abs(v - x) < Math.abs(xs[k] - x)) k = j; }); show(k);
    };
    svg.addEventListener('pointermove', near); svg.addEventListener('pointerdown', near);
    svg.addEventListener('keydown', e => {
      const k = {ArrowLeft: i - 1, ArrowDown: i - 1, ArrowRight: i + 1, ArrowUp: i + 1, Home: 0, End: n - 1}[e.key];
      if (k !== undefined) { e.preventDefault(); show(k); }
    });
    show(i);
  }
  const slider = (label, n, W, H, inner) => `<svg viewBox="0 0 ${W} ${H}" role="slider" tabindex="0" aria-label="${label}" aria-valuemin="1" aria-valuemax="${n}" aria-valuenow="${n}">` +
    `<line class="cur" y1="0" y2="${H - 20}" stroke="var(--edge)" stroke-dasharray="3 3"/>${inner}</svg><div class="read"></div>`;
  const width = () => Math.max(260, Math.min(888, document.documentElement.clientWidth - 32) - 26);

  const score = (g, a, b) => `${nm(a)} ${pts(C.score(g, a))}, ${nm(b)} ${pts(C.score(g, b))}`;
  function favText(g) {
    if (!g.counted) return '';
    if (!g.fav) return g.k === 'R' && g.w === 1 ? `No favourite: every${EDGE ? 'body starts at 0.0' : ' rating starts at 1500'}` : `No favourite: ${EDGE ? 'Edges' : 'ratings'} level`;
    return `${nm(g.fav)} favoured${EDGE ? ', Edge gap ' : ' by '}${gapText(g.gap)}${g.upset ? ', upset' : ''}`;
  }

  // a score the commissioner changed by hand; says so when the change decided the game
  function adjText(g) {
    return (D.adjusted || []).filter(x => x[0] === g.y && x[1] === g.w && (x[2] === g.a || x[2] === g.b)).map(([, , m, plus]) => {
      const before = C.score(g, m) - plus, his = C.score(g, C.other(g, m)), was = Math.sign(before - his), is = Math.sign(before + plus - his);
      return `${nm(m)}'s score includes ${signed(plus / 100, 2)} from the commissioner${was !== is ? ', which decided the game' : ''}`;
    }).join('. ');
  }

  // ---- head to head
  function drawMargins(p) {
    const box = $('margins'), c = p.counted, W = width(), H = 190, mid = (H - 20) / 2, top = Math.max(...c.map(g => g.margin), 1);
    const step = Math.min(44, W / c.length), x0 = (W - step * c.length) / 2, bw = Math.max(3, Math.min(24, step - 2)), xs = c.map((g, i) => x0 + step * (i + 0.5));
    let s = '', lastX = -99;
    c.forEach((g, i) => {
      const h = Math.max(3, g.margin / top * (mid - 14)), up = g.win === p.a, x = xs[i] - bw / 2, r = Math.min(4, bw / 2, h);
      if (!g.win) s += `<circle cx="${xs[i]}" cy="${mid}" r="5" fill="var(--none)"/>`;
      else s += up ? `<path d="M${x} ${mid - 1}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}v${h - r}z" fill="var(--a)"/>`
        : `<path d="M${x} ${mid + 1}v${h - r}q0 ${r} ${r} ${r}h${bw - 2 * r}q${r} 0 ${r} ${-r}v${-(h - r)}z" fill="var(--b)"/>`;
      if (g.k !== 'R') s += `<text x="${xs[i]}" y="${up ? mid - h - 5 : mid + h + 14}" text-anchor="middle" style="fill:var(--ink);font-weight:700">P</text>`;
      if ((!i || c[i - 1].y !== g.y) && xs[i] - lastX >= 34 && xs[i] < W - 14) { s += `<text x="${Math.max(14, xs[i])}" y="${H - 4}" text-anchor="middle">${g.y}</text>`; lastX = Math.max(14, xs[i]); }
    });
    box.innerHTML = `<div class="key"><span><i style="background:var(--a)"></i>${nm(p.a)} won (up)</span><span><i style="background:var(--b)"></i>${nm(p.b)} won (down)</span>${p.po[0] + p.po[1] ? '<span><b>P</b> playoff game</span>' : ''}</div>` +
      slider(`Every meeting of ${full(p.a)} and ${full(p.b)}, oldest first`, c.length, W, H, `<line x1="0" x2="${W}" y1="${mid}" y2="${mid}" stroke="var(--edge)"/>${s}`);
    walk(box, c.length, xs, i => { const g = c[i]; return `<b>${at(g)}${big(g) ? ', ' + big(g).toLowerCase() : ''}:</b> ${score(g, p.a, p.b)}. ${!g.win ? 'Tied' : g.margin ? `${nm(g.win)} by ${pts(g.margin)}` : `Level scores, ${nm(g.win)} went through`}.`; }, c.length - 1);
  }

  function drawRatings(p) {
    const box = $('ratings'), W = width(), H = 220, l = 40, r = 10, t = 12, b = 26, E = D.elo, ms = [p.a, p.b];
    let xsLab, get, name;
    if (season) {
      const n = Math.max(...ms.map(m => (E[m][season] || []).length));
      xsLab = [...Array(n + 1).keys()]; get = (m, w) => !E[m][season] ? null : w === 0 ? L.start : E[m][season][w - 1]; name = w => w ? `After ${season} week ${w}` : `Start of ${season}`;
    } else {
      const ys = ms.flatMap(m => Object.keys(E[m]).map(Number));
      if (!ys.length) { box.innerHTML = `<p>No ${RT}s yet.</p>`; return; }
      const lo = Math.min(...ys), hi = Math.max(...ys);
      xsLab = []; for (let y = lo; y <= hi; y++) xsLab.push(y);
      get = (m, y) => E[m][y] && E[m][y].length ? E[m][y][E[m][y].length - 1] : null; name = y => L.season[y] && L.season[y].done ? `End of the ${y} regular season` : `${y} so far`;
    }
    const vals = ms.flatMap(m => xsLab.map(x => get(m, x))).filter(v => v != null).concat(L.start), u = EDGE ? 5 : 25;      // u: the grid's step
    const lo = Math.floor(Math.min(...vals) / u) * u, hi = Math.max(lo + 2 * u, Math.ceil(Math.max(...vals) / u) * u), n = xsLab.length;
    const X = i => n === 1 ? (l + W - r) / 2 : l + 6 + i / (n - 1) * (W - l - r - 12), Y = v => t + (hi - v) / (hi - lo) * (H - t - b);
    let s = ''; const gs = hi - lo > 6 * u ? 2 * u : u;
    for (let v = Math.ceil(lo / gs) * gs; v <= hi; v += gs) s += `<line x1="${l}" x2="${W - r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(${v === L.start ? '--edge' : '--rule'})"/><text x="${l - 6}" y="${Y(v) + 4}" text-anchor="end">${EDGE ? edg(v).replace('.0', '') : v}</text>`;
    const every = Math.ceil(n * (season ? 22 : 36) / (W - l - r));
    xsLab.forEach((x, i) => { if (i % every === 0) s += `<text x="${X(i)}" y="${H - 6}" text-anchor="middle">${season && !x ? '0' : x}</text>`; });
    if (season) for (const g of p.counted) if (g.y === season && g.k === 'R') s += `<text x="${X(g.w)}" y="${t - 2}" text-anchor="middle" style="fill:var(--ink)">▼</text>`;
    ms.forEach((m, k) => {
      let path = '', pen = false, dots = '';
      xsLab.forEach((x, i) => { const v = get(m, x); if (v == null) { pen = false; return; } path += `${pen ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`; pen = true;
        dots += k ? `<rect x="${X(i) - 4}" y="${Y(v) - 4}" width="8" height="8" rx="1"/>` : `<circle cx="${X(i)}" cy="${Y(v)}" r="4.5"/>`; });
      const col = k ? 'var(--b)' : 'var(--a)';
      s += `<path d="${path}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round"/><g fill="${col}" stroke="var(--card)" stroke-width="1.5">${dots}</g>`;
    });
    box.innerHTML = `<div class="key"><span><i style="background:var(--a);border-radius:50%"></i>${nm(p.a)}</span><span><i style="background:var(--b)"></i>${nm(p.b)}</span>${season ? '<span>▼ they met</span>' : ''}</div>` +
      slider(`${EDGE ? 'Edge' : 'Ratings'} of ${full(p.a)} and ${full(p.b)}, ${season ? season + ' by week' : 'end of each season'}`, n, W, H, s);
    walk(box, n, xsLab.map((x, i) => X(i)), i => { const v = ms.map(m => get(m, xsLab[i])); return `<b>${name(xsLab[i])}:</b> ${ms.map((m, k) => `${nm(m)} ${v[k] != null ? rt(v[k]) : L.line[m][season || xsLab[i]] ? `no ${RT} yet` : 'not in the league'}`).join(', ')}.`; }, n - 1);
  }

  function gameRows(list, p, tie) {
    return `<table><thead><tr><th>When</th><th class="r">${nm(p.a)}</th><th class="r">${nm(p.b)}</th><th class="r">${tie}</th></tr></thead><tbody>` + list.map(({g, v}) =>
      `<tr><td>${g.y} wk ${g.w}<span class="tag">${big(g)}</span></td><td class="r ${g.win === p.a ? 'wa' : ''}">${pts(C.score(g, p.a))}</td><td class="r ${g.win === p.b ? 'wb' : ''}">${pts(C.score(g, p.b))}</td><td class="r">${v}</td></tr>`).join('') + '</tbody></table>';
  }
  const topOf = e => e.holders.map(g => ({g, v: e.value})).concat(e.next.map(n => ({g: n.item, v: n.value})));

  function drawPair() {
    const {a, b} = now, p = C.pair(L, a, b), n = p.counted.length, A = nm(a), B = nm(b), [wa, wb, tt] = p.total;
    document.title = `${D.managers[a][0]} vs ${D.managers[b][0]} · El Rancho Rivalries`;
    const lead = wa === wb ? 0 : wa > wb ? a : b;
    let verdict, h = '';
    if (!n) {
      verdict = p.together.length ? `They shared the league in ${years(p.together)} but never met in a game that counts.` : `Never in the league together. ${A} played ${years(seasonsOf(a))}; ${B} played ${years(seasonsOf(b))}.`;
    } else {
      const c = p.current, last = c.n === 1 ? 'won the last one' : `has won the last ${c.n}`;
      if (n === 1) verdict = lead ? `${nm(lead)} won their only meeting.` : 'Their only meeting was a tie.';
      else {
        verdict = lead ? `${nm(lead)} leads the series by ${Math.abs(wa - wb)}` : 'Dead even';
        verdict += !c.who ? '. The last one was a tie.' : c.who === lead ? ` and ${last}.` : `${lead ? ', but' : '.'} ${nm(c.who)} ${last}.`;
      }
    }
    h += `<div class="board" id="board" tabindex="-1" role="group" aria-label="${full(a)} ${wa}, ${full(b)} ${wb}${tt ? ', ' + pl(tt, 'tie') : ''}"><div class="nm">${full(a)}</div><span></span><div class="nm">${full(b)}</div>` +
      `<div class="n">${n ? wa : '–'}</div><div class="dash">${n ? '–' : 'v'}</div><div class="n">${n ? wb : '–'}</div></div>` +
      `<p class="verdict">${verdict}</p>${n ? `<p class="sub c">${pl(n, 'meeting')}${tt ? `, ${pl(tt, 'tie')}` : ''}, regular season and playoffs, ${years([...new Set(p.counted.map(g => g.y))])}</p>` : ''}` +
      `<div class="share"><button type="button" id="copy">Copy link to this rivalry</button><span id="copied" role="status" class="sub"></span></div>`;

    if (n) {
      const avg = i => (p.points[i] / 100 / n).toFixed(1), row = (x, l, y) => `<tr><td>${x}</td><td>${l}</td><td>${y}</td></tr>`;
      const ups = m => p.upsets.filter(g => g.win === m).length;
      h += `<section><h2>Every meeting</h2><p class="sub">Taller bar, bigger win. Tap a bar, or use the arrow keys.</p><div class="card" id="margins"></div></section>`;
      h += `<section><h2>The numbers</h2><div class="card"><table class="cmp"><thead><tr><th>${A}</th><th></th><th>${B}</th></tr></thead><tbody>` +
        row(wlt(...p.reg), 'Regular season', wlt(p.reg[1], p.reg[0], p.reg[2])) +
        row(p.po[0] + p.po[1] ? wlt(...p.po) : 'none', 'Playoffs', p.po[0] + p.po[1] ? wlt(p.po[1], p.po[0]) : 'none') +
        row(avg(0), 'Points per meeting', avg(1)) + row(p.streakA.n, 'Longest win streak', p.streakB.n) +
        row(p.favA[0] + p.favA[1] + p.favA[2] ? wlt(...p.favA) : 'never', 'Record as the favourite', p.favB[0] + p.favB[1] + p.favB[2] ? wlt(...p.favB) : 'never') +
        row(ups(a), 'Upset wins', ups(b)) + (p.higher[0] + p.higher[1] ? row(p.higher[0], 'Seasons finished higher', p.higher[1]) : '') + '</tbody></table>' +
        `<p class="sub">Favourite: the higher ${EDGE ? 'Edge' : 'Elo rating'} before the game.${p.noFav ? ` ${pl(p.noFav, 'meeting')} had none, because the ${EDGE ? 'Edges' : 'ratings'} were level.` : ''}${p.unordered.filter(y => y !== D.through[0]).length ? ` Finished higher leaves out ${years(p.unordered.filter(y => y !== D.through[0]))}: no final place is recorded and both went equally far.` : ''}</p></div></section>`;
      const st = [[a, p.streakA], [b, p.streakB]].filter(x => x[1].n > 1);
      if (st.length) h += `<section><h2>Streaks</h2><ul class="card list">` + st.map(([m, s]) => `<li><b>${nm(m)}: ${s.n} in a row</b>${s.runs.map(r => `<span class="tag">${at(r.from)} to ${at(r.to)}</span>`).join('')}</li>`).join('') + '</ul></section>';
    }
    const po = p.counted.filter(g => g.k !== 'R').reverse();
    if (n) h += `<section><h2>Playoff meetings</h2>` + (po.length ? `<ul class="card list">` + po.map(g => `<li><b>${g.y} ${KIND[g.k].toLowerCase()}:</b> ${g.win ? score(g, g.win, g.lose) : score(g, a, b)}${g.margin ? '' : g.win ? `. Level scores, ${nm(g.win)} went through` : '. Tied'}<span class="tag">${favText(g)}.${adjText(g) ? ' ' + adjText(g) + '.' : ''}</span></li>`).join('') + '</ul>' : '<p class="sub">None. They have never met in the championship bracket.</p>') + '</section>';
    if (n > 1) h += `<div class="two"><section><h2>Closest</h2><div class="card">${gameRows(topOf(p.closest).map(x => ({g: x.g, v: pts(x.v)})), p, 'Margin')}</div></section>` +
      (p.biggest.holders.length ? `<section><h2>Most one-sided</h2><div class="card">${gameRows(topOf(p.biggest).map(x => ({g: x.g, v: pts(x.v)})), p, 'Margin')}</div></section>` : '') + '</div>';
    if (n) h += `<section><h2>Favourites who lost</h2>` + (p.upsets.length ? `<p class="sub">Biggest ${RT} gap first.</p><div class="card">${gameRows(p.upsets.slice().sort((x, y) => y.gap - x.gap).map(g => ({g, v: gapText(g.gap)})), p, EDGE ? 'Edge gap' : 'Rating gap')}</div>` : `<p class="sub">None. The ${EDGE ? 'side with the lower Edge' : 'lower-rated side'} has never won.</p>`) + '</section>';

    const ys = [...new Set(seasonsOf(a).concat(seasonsOf(b)))].sort((x, y) => y - x);
    if (season && !ys.includes(season)) season = 0;
    h += `<section><h2>How the ${EDGE ? 'Power Ratings' : 'ratings'} moved</h2><p class="sub">${EDGE ? 'Edge: how far above 50% the chance against an average team in one week would be; +11.2 means about 61%. Everyone restarts at 0.0 each season; playoff games do not count.' : 'Elo rating. Everyone restarts at 1500 each season; playoff games do not move it.'}</p><div class="ctl"><label for="yr">Show</label><select id="yr"><option value="0">All seasons</option>${ys.map(y => `<option value="${y}"${y === season ? ' selected' : ''}>${y}, week by week</option>`).join('')}</select></div><div class="card" id="ratings"></div></section>`;
    const cell = (m, y) => { const s = L.rows.find(s => s.m === m && s.y === y); if (!s && L.line[m][y]) return '<span class="tag">not started</span>'; return s ? `${wlt(s.w, s.l, s.t)}<span class="tag">${s.rank ? 'finished ' + s.rank : RES[s.res] || esc(s.res)}${s.elo == null ? '' : `<br>${RT} ${rt(s.elo)}`}<br>luck ${signed(s.luck, 1)}</span>` : '<span class="tag">not in the league</span>'; };
    h += `<section><h2>Season by season</h2><p class="sub">Regular-season record, final place, ${EDGE ? 'Edge at the end' : 'end rating'}, and luck: wins above what the scores deserved.</p><div class="card"><table><thead><tr><th>Season</th><th>${A}</th><th>${B}</th></tr></thead><tbody>${ys.map(y => `<tr><td>${y}</td><td>${cell(a, y)}</td><td>${cell(b, y)}</td></tr>`).join('')}</tbody></table></div></section>`;
    if (p.all.length) h += `<section><h2>All games</h2>${p.all.length > n ? '<p class="sub">Third-place and placement games are listed but count in nothing above.</p>' : ''}<div class="card"><table><thead><tr><th>When</th><th class="r">${A}</th><th class="r">${B}</th></tr></thead><tbody>${p.all.slice().reverse().map(g =>
      `<tr><td>${g.y} wk ${g.w}<span class="tag">${[big(g), favText(g), adjText(g)].filter(Boolean).join('. ')}</span></td><td class="r ${g.win === a ? 'wa' : ''}">${pts(C.score(g, a))}</td><td class="r ${g.win === b ? 'wb' : ''}">${pts(C.score(g, b))}</td></tr>`).join('')}</tbody></table></div></section>`;
    $('out').innerHTML = h;
    if (n) drawMargins(p);
    drawRatings(p);
    $('yr').onchange = e => { season = +e.target.value; drawRatings(p); };
    $('copy').onclick = async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(location.href); ok = true; } catch (e) { /* not allowed here: the address bar still has it */ }
      $('copied').textContent = ok ? 'Copied' : 'Copy the address from the address bar';
    };
    $('sa').value = a; $('sb').value = b;
    for (const [id, other] of [['sa', b], ['sb', a]]) for (const o of $(id).options) o.disabled = +o.value === other;
  }

  // ---- record book
  const beat = (s, won) => { const c = {}; s.games.filter(g => won ? g.win === s.m : g.lose === s.m).forEach(g => { const o = C.other(g, s.m); c[o] = (c[o] || 0) + 1; }); return and(Object.keys(c).map(o => nm(o) + (c[o] > 1 ? (c[o] === 2 ? ' twice' : ` ${c[o]} times`) : ''))); };
  const seasonLine = s => { const won = s.w <= s.l, list = beat(s, won); return `${wlt(s.w, s.l, s.t)}, ${RES[s.res] || esc(s.res)}. ${list ? (won ? 'Beat ' : 'Lost to ') + list + '.' : won ? 'Beat nobody.' : 'Lost to nobody.'}`; };
  const foes = r => { const c = []; for (const g of r.games) { const o = C.other(g, r.m); if (!c.includes(o)) c.push(o); } return and(c.map(nm)); };
  const gameWho = g => g.win ? vs(g.win, g.lose, `${nm(g.win)} beat ${nm(g.lose)}`) : vs(g.a, g.b, `${nm(g.a)} tied ${nm(g.b)}`);
  const gameLine = g => `${at(g)}${big(g) ? ', ' + big(g).toLowerCase() : ''}: ${g.win ? pts(C.score(g, g.win)) + ' to ' + pts(C.score(g, g.lose)) : pts(g.sa) + ' each'}`;
  const SHOW = {
    season: s => [`${full(s.m)}, ${s.y}`, seasonLine(s)],
    game: g => [gameWho(g), gameLine(g) + (g.upset ? `. ${nm(g.lose)} ${EDGE ? 'had an Edge of' : 'was rated'} ${rt(C.rating(g, g.lose))}, ${nm(g.win)} ${rt(C.rating(g, g.win))}` : '') + (adjText(g) ? '. ' + adjText(g) : '')],
    side: x => [vs(x.m, C.other(x.g, x.m), `${nm(x.m)} against ${nm(C.other(x.g, x.m))}`), gameLine(x.g) + (x.g.win === x.m ? ', won' : x.g.win ? ', lost' : '')],
    streak: r => [full(r.m), `${at(r.from)} to ${at(r.to)}. Against ${foes(r)}.`],
    streakpair: r => [vs(r.m, r.o, `${nm(r.m)} over ${nm(r.o)}`), `${at(r.from)} to ${at(r.to)}`],
    week: x => [full(x.m), `after ${at(x)}${(g => g ? `, ${g.win === x.m ? 'a win over' : g.win ? 'a loss to' : 'a tie with'} ${nm(C.other(g, x.m))}` : '')(L.regular.find(g => g.y === x.y && g.w === x.w && (g.a === x.m || g.b === x.m)))}`],
    count: (x, k) => [full(x.m), k === 'playoff_trips_most' ? years(x.years) : x.years.map(y => { const f = L.counted.find(g => g.y === y && g.k === 'F'); return `${y}${f ? ` (${k === 'titles_most' ? 'beat' : 'lost to'} ${nm(C.other(f, x.m))})` : ''}`; }).join(', ')],
    pair: (p, k) => { const po = p.games.filter(g => g.k !== 'R'); return [vs(p.a, p.b), k === 'pair_most_playoff' ? po.map(g => `${g.y} ${KIND[g.k].toLowerCase()} (${g.win ? nm(g.win) : 'tie'})`).join(', ')
      : `${wlt(p.w, p.l, p.t)} from ${at(p.games[0])} to ${at(p.games[p.games.length - 1])}${po.length ? `, ${pl(po.length, 'playoff game')} among them` : ''}`]; }
  };
  const p1 = x => pts(x) + ' pts', rel = x => signed((x - 1) * 100, 1) + '%', inRow = x => `${x} in a row`;
  const scoring = () => { const o = []; for (const [y, , , f] of D.seasons) { const r = o[o.length - 1]; if (r && r[0] === f) r[1].push(y); else o.push([f, [y]]); } return o.map(([f, ys]) => `${esc(f)} ${years(ys)}`).join(', '); };
  const BOOK = [
    ['Seasons', 'seasons', 'Regular season only. A season counts once all its regular weeks are played.', [
      ['season_best_record', 'Best record', pct], ['season_worst_record', 'Worst record', pct],
      ['season_best_scoring', 'Best scoring, against that year’s league average', rel], ['season_worst_scoring', 'Worst scoring, against that year’s league average', rel],
      ['season_best_rating', `Best ${RT} at the end`, x => String(rt(x))], ['season_worst_rating', `Worst ${RT} at the end`, x => String(rt(x))],
      ['season_luckiest', 'Luckiest season', x => signed(x, 2) + ' wins'], ['season_unluckiest', 'Unluckiest season', x => signed(x, 2) + ' wins'],
      ['champion_worst_record', 'Worst record by a champion', pct], ['missed_best_record', 'Best record that missed the playoffs', pct]]],
    ['Streaks', 'streaks', 'Regular season, except the one over a single opponent, which includes playoff games. A tie ends a streak.', [
      ['streak_win', 'Longest winning streak', inRow], ['streak_loss', 'Longest losing streak', inRow],
      ['streak_win_season', 'Longest winning streak inside one season', inRow], ['streak_loss_season', 'Longest losing streak inside one season', inRow], ['streak_pair', 'Longest winning streak over one opponent', inRow]]],
    [EDGE ? 'Upsets and Power Ratings' : 'Upsets and ratings', 'upsets', EDGE ? 'An upset is a win by the side with the lower Edge before the game.' : 'An upset is a win by the side with the lower Elo rating before the game. Highest and lowest ratings are compared as whole numbers, because most weeks are published that way.', [
      ['upset_regular', 'Biggest regular-season upset', x => gapText(x) + (EDGE ? ' Edge gap' : ' rating points')], ['upset_playoff', 'Biggest playoff upset', x => gapText(x) + (EDGE ? ' Edge gap' : ' rating points')],
      ['rating_peak', `Highest ${RT} after any week`, x => String(rt(x))], ['rating_low', `Lowest ${RT} after any week`, x => String(rt(x))]]],
    ['Single games', 'games', 'Regular season and playoffs. Scoring rules changed over the years (' + scoring() + '), so scores from different years are not measured the same way.', [
      ['game_high', 'Highest score', p1], ['game_low', 'Lowest score', p1], ['game_blowout', 'Biggest win', p1], ['game_closest_win', 'Narrowest win', p1],
      ['game_high_loss', 'Most points in a loss', p1], ['game_low_win', 'Fewest points in a win', p1], ['game_high_total', 'Most points by both sides', p1]]],
    ['Trophies', 'trophies', '', [['titles_most', 'Most titles', String], ['runnerup_most', 'Most finals lost', String], ['playoff_trips_most', 'Most playoff trips', String]]],
    ['Rivalries', 'pairs', 'Regular season and playoffs together.', [
      ['pair_most_meetings', 'Most meetings', String], ['pair_most_playoff', 'Most playoff meetings', String],
      ['pair_lopsided', 'Most one-sided (8 meetings or more)', x => pct(x) + ' won'], ['pair_even', 'Most even (12 meetings or more)', x => x < 1e-9 ? 'Dead even' : `${(x * 100).toFixed(1)} points from even`]]]
  ];
  function drawBook() {
    document.title = 'Record book · El Rancho Rivalries';
    if ($('book').innerHTML) return;
    const card = ([k, label, f]) => {
      const e = R[k], show = SHOW[e.kind];
      if (!e.holders.length) return `<div class="rec"><h3>${label}</h3><p class="sub">Nobody yet.</p></div>`;
      return `<div class="rec" id="rec-${k}"><h3>${label}</h3><div class="v">${f(e.value)}</div>${e.holders.length > 1 ? `<p class="tie">Shared by ${e.holders.length}</p>` : ''}` +
        e.holders.map(x => { const [w, t] = show(x, k); return `<div class="h"><strong>${w}</strong><span class="sub">${t}</span></div>`; }).join('') +
        (e.next.length ? `<details><summary>Next in line</summary>${e.next.map(n => { const [w, t] = show(n.item, k); return `<p class="sub"><b>${f(n.value)}</b> ${w}. ${t}</p>`; }).join('')}</details>` : '') + '</div>';
    };
    $('book').innerHTML = `<nav class="jump" aria-label="Parts of the record book">${BOOK.map(([t, id]) => `<a href="#records-${id}">${t}</a>`).join('')}</nav>` +
      BOOK.map(([t, id, note, list]) => `<section id="records-${id}" tabindex="-1"><h2>${t}</h2><p class="sub">${note}</p><div class="recs">${list.map(card).join('')}</div></section>`).join('');
  }

  // ---- choosing
  function options() {
    const by = (x, y) => D.managers[x][1].localeCompare(D.managers[y][1]), opt = m => `<option value="${m}">${full(m)}</option>`;
    const cur = L.ids.filter(here).sort(by), old = L.ids.filter(m => !here(m)).sort(by);
    const h = `<optgroup label="In the league now">${cur.map(opt).join('')}</optgroup>${old.length ? `<optgroup label="Former managers">${old.map(opt).join('')}</optgroup>` : ''}`;
    $('sa').innerHTML = h; $('sb').innerHTML = h;
  }
  let view = '';
  function show(v) {
    $('pair').hidden = v !== 'pair'; $('book').hidden = v !== 'book';
    $('tab-pair').href = link(now.a, now.b);
    for (const [id, x] of [['tab-pair', 'pair'], ['tab-book', 'book']]) if (x === v) $(id).setAttribute('aria-current', 'page'); else $(id).removeAttribute('aria-current');
    const changed = view && view !== v; view = v;
    if (v === 'pair') drawPair(); else drawBook();
    return changed;
  }
  function route() {
    let h = location.hash.slice(1); try { h = decodeURIComponent(h); } catch (e) { /* keep the raw text */ }
    h = h.toLowerCase().trim(); say('');
    const inBook = $('book').contains(document.activeElement);
    const r = h.match(/^records(-[a-z]+)?(?![a-z0-9])/);
    if (r) {
      h = r[0];
      const changed = show('book'), s = h.length > 7 && document.getElementById(h);
      if (s) { s.scrollIntoView(); s.focus({preventScroll: true}); } else if (changed) scrollTo(0, 0);
      return;
    }
    const m = h.match(/^([a-z0-9]+)-vs-([a-z0-9]+)(?![a-z0-9])/)   /* chat apps add full stops and ?utm= */, a = m && bySlug[m[1]], b = m && bySlug[m[2]];
    if (a && b && a !== b) { now = {a, b}; if (location.hash !== link(a, b)) history.replaceState(null, '', link(a, b)); }
    else { if (h) say('That link does not name two managers of this league. Pick a pair below.'); history.replaceState(null, '', link(now.a, now.b)); }
    if (show('pair')) { scrollTo(0, 0); if (inBook) $('board').focus({preventScroll: true}); }
  }
  // quick changes in a row (arrow keys on a list) make one step for the Back button, not one each
  let last = 0;
  const go = (a, b) => { const t = Date.now(), quick = t - last < 1500; last = t; if (quick) { history.replaceState(null, '', link(a, b)); route(); } else location.hash = link(a, b); };
  $('sa').onchange = e => { const m = +e.target.value; go(m, now.b); };
  $('sb').onchange = e => { const m = +e.target.value; go(now.a, m); };
  $('swap').onclick = () => go(now.b, now.a);
  let lastW = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== lastW) { lastW = innerWidth; if (view === 'pair') { const p = C.pair(L, now.a, now.b); if (p.counted.length) drawMargins(p); drawRatings(p); } } });
  addEventListener('hashchange', route);
  const s0 = D.seasons[0][0], [ty, tw] = D.through;
  $('foot').innerHTML = `<p>Every game from ${s0} to ${ty} week ${tw}, taken from the league <a href="history.html">history page</a>. Playoff means the championship bracket; third-place and placement games never count in a record.</p><p>${EDGE ? 'The Edge comes from the league’s <a href="history.html#v=elo">Power Ratings page</a>. Below 0 means weaker than average. A favourite by less than 1 is a coin flip.' : 'Ratings come from the league pages: with a decimal for season ends and the running season, as whole numbers for other weeks. A favourite by 1 or 2 points is close to a coin flip.'} Luck is wins minus the wins that week's scores would earn against the whole league.</p>`;
  options(); route();
})();
