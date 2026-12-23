// ---------- parts: the heavy data, fetched the first time a view needs it. View code is unchanged.
const _got = {};                            // part name -> promise
function __part(name, ver, json) {          // called by each history-data/*.js file
  if (ver !== PARTS[name]) return;          // a newer build than this page: loadPart() sees nothing landed and reloads
  const o = JSON.parse(json);
  Object.assign(/^[sr]\d{4}$/.test(name) ? S[name.slice(1)] : D.lg, o);
  _got[name].ok = true;
}
function loadPart(name) {
  if (_got[name]) return _got[name].promise;
  const g = _got[name] = {ok: false};
  return g.promise = new Promise((done, fail) => {
    const el = document.createElement('script');
    el.fetchPriority = 'high';
    el.src = `history-data/${name}.js?v=${PARTS[name]}`;
    const bad = why => { delete _got[name]; el.remove(); fail(new Error(why)); };
    el.onload = () => { if (g.ok) { el.remove(); done(); } else bad('stale'); };
    el.onerror = () => bad('network');
    document.head.appendChild(el);
  });
}
function partsFor(p) {                      // same choice of view as draw()
  if (p.v && VIEWS[p.v]) return ['league'].concat(['cloud', 'loyalty', 'tds'].filter(k => k === p.v));
  if (p.y && S[p.y]) return ['s' + p.y].concat(['rosters', 'scoring', 'depth'].includes(p.tab) ? 'r' + p.y : []);
  return [];
}
function holdPhotos(hold) {                 // the view being left stops downloading photos, so the next view's data goes first
  document.querySelectorAll('#app img').forEach(i => {
    if (hold && !i.complete) { i.dataset.held = i.getAttribute('src'); i.removeAttribute('src'); }
    if (!hold && i.dataset.held) { i.setAttribute('src', i.dataset.held); delete i.dataset.held; }
  });
}
let _turn = 0, _toTop = false;
function render(keep) {
  if (!keep) _toTop = true;                 // a resize while a page is loading must not lose the jump to the top
  const turn = ++_turn, need = partsFor(params()).filter(k => PARTS[k] && !(_got[k] && _got[k].ok));
  const box = document.getElementById('loading');
  const show = () => { box.hidden = true; const top = _toTop; _toTop = false; draw(!top); };
  if (!need.length) return show();
  box.textContent = 'Loading…'; box.hidden = false; holdPhotos(true);
  Promise.all(need.map(loadPart)).then(() => { if (turn === _turn) show(); }, err => {
    if (turn !== _turn) return;
    if (err.message === 'stale') {          // the site was rebuilt while this page was open: reload, once per build
      let again = true;
      try { again = sessionStorage.getItem('elr-reload') === D_VER; sessionStorage.setItem('elr-reload', D_VER); } catch (e) {}
      if (!again) return location.reload();
    }
    holdPhotos(false);                      // staying on the old view: give its photos back
    box.innerHTML = 'Couldn’t load this page. <button onclick="render()">Try again</button>';
  });
}
