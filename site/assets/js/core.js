/* AuscoRadiology — shared core: chrome, storage, data loading */
(function () {
  const A = window.AUSCO = window.AUSCO || {};

  /* ---------- storage ---------- */
  const KEY = 'ausco.v1';
  const blank = () => ({ xp: 0, answered: {}, cases: {}, visited: {}, streak: { days: [], last: null }, created: new Date().toISOString() });
  A.store = function () {
    try { return Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || '{}')); }
    catch (e) { return blank(); }
  };
  A.save = function (s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} };
  A.reset = function () { try { localStorage.removeItem(KEY); } catch (e) {} };

  A.today = function () { return new Date().toISOString().slice(0, 10); };
  A.addXP = function (n) {
    const s = A.store();
    s.xp = (s.xp || 0) + n;
    const t = A.today();
    if (!s.streak.days.includes(t)) s.streak.days.push(t);
    s.streak.days = s.streak.days.slice(-400);
    s.streak.last = t;
    A.save(s);
    return s.xp;
  };
  A.touch = function (id) {
    const s = A.store();
    s.visited[id] = new Date().toISOString();
    A.save(s);
  };
  A.streakLen = function () {
    const s = A.store();
    const days = new Set(s.streak.days || []);
    let n = 0, d = new Date();
    for (let i = 0; i < 400; i++) {
      const k = d.toISOString().slice(0, 10);
      if (days.has(k)) { n++; d.setDate(d.getDate() - 1); }
      else if (i === 0) { d.setDate(d.getDate() - 1); }
      else break;
    }
    return n;
  };

  /* spaced repetition: 1 / 3 / 7 / 14 / 30 days */
  A.INTERVALS = [1, 3, 7, 14, 30];
  A.record = function (qid, correct) {
    const s = A.store();
    const r = s.answered[qid] || { right: 0, wrong: 0, step: 0 };
    if (correct) { r.right++; r.step = Math.min((r.step || 0) + 1, A.INTERVALS.length - 1); }
    else { r.wrong++; r.step = 0; }
    r.last = new Date().toISOString();
    const days = A.INTERVALS[r.step];
    const due = new Date(); due.setDate(due.getDate() + days);
    r.due = due.toISOString();
    r.interval = days;
    s.answered[qid] = r;
    A.save(s);
    return r;
  };
  A.due = function (ids) {
    const s = A.store();
    const now = Date.now();
    return ids.filter((id) => {
      const r = s.answered[id];
      if (!r) return true;
      return new Date(r.due).getTime() <= now;
    });
  };
  A.caseDone = function (id, score) {
    const s = A.store();
    const c = s.cases[id] || { tries: 0, best: 0 };
    c.tries++;
    c.best = Math.max(c.best, score);
    c.last = new Date().toISOString();
    s.cases[id] = c;
    A.save(s);
  };

  /* ---------- data ---------- */
  const cache = {};
  A.loadCase = function (id) {
    if (!cache[id]) {
      cache[id] = fetch(`data/${id}/manifest.json`).then((r) => {
        if (!r.ok) throw new Error('manifest ' + id);
        return r.json();
      });
    }
    return cache[id];
  };
  A.loadJSON = function (path) {
    if (!cache[path]) cache[path] = fetch(path).then((r) => r.json());
    return cache[path];
  };

  /* ---------- chrome ---------- */
  const NAV = [
    ['atlas.html', 'Atlas'],
    ['cases.html', 'Cases'],
    ['ultrasound.html', 'Ultrasound'],
    ['repetition.html', 'Repetition'],
    ['progress.html', 'Progress'],
  ];

  A.chrome = function () {
    if (!document.querySelector('link[rel="icon"]')) {
      const l = document.createElement('link');
      l.rel = 'icon';
      l.type = 'image/svg+xml';
      l.href = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" fill="#070809"/><circle cx="12" cy="12" r="8" fill="none" stroke="#e0453a" stroke-width="1.6"/><circle cx="12" cy="12" r="3" fill="#e0453a"/></svg>');
      document.head.appendChild(l);
    }
    const here = (location.pathname.split('/').pop() || 'index.html');
    const top = document.getElementById('chrome-top');
    if (top) {
      top.innerHTML = `
      <header class="top">
        <div class="top-in">
          <a class="brand" href="index.html" aria-label="AuscoRadiology home">
            <svg class="mark" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="9.2" stroke="currentColor" stroke-width="1.2"/>
              <circle cx="12" cy="12" r="3.4" stroke="currentColor" stroke-width="1.2"/>
              <path d="M12 1.4v5M12 17.6v5M1.4 12h5M17.6 12h5" stroke="currentColor" stroke-width="1.2"/>
            </svg>
            <span style="display:block"><b>AUSCO</b><span>RADIOLOGY</span></span>
          </a>
          <nav class="main" id="mainnav">
            ${NAV.map(([h, t]) => `<a href="${h}" class="${here === h ? 'on' : ''}">${t}</a>`).join('')}
          </nav>
          <div class="top-right">
            <a class="btn small ghost" href="sources.html">Sources</a>
            <button class="menu-btn" id="menubtn" aria-label="Menu">MENU</button>
          </div>
        </div>
      </header>`;
      const mb = document.getElementById('menubtn');
      if (mb) mb.onclick = () => document.getElementById('mainnav').classList.toggle('open');
    }
    const foot = document.getElementById('chrome-bottom');
    if (foot) {
      foot.innerHTML = `
      <footer class="site">
        <div class="wrap">
          <div class="foot-grid">
            <div>
              <a class="brand" href="index.html" style="margin-bottom:12px">
                <svg class="mark" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="12" cy="12" r="9.2" stroke="currentColor" stroke-width="1.2"/>
                  <circle cx="12" cy="12" r="3.4" stroke="currentColor" stroke-width="1.2"/>
                  <path d="M12 1.4v5M12 17.6v5M1.4 12h5M17.6 12h5" stroke="currentColor" stroke-width="1.2"/>
                </svg>
                <span style="display:block"><b>AUSCO</b><span>RADIOLOGY</span></span>
              </a>
              <p style="font-size:13px;color:var(--muted);max-width:30ch">A free teaching atlas of real radiology, built for new graduates. No account, no paywall, nothing locked.</p>
            </div>
            <div>
              <h4>Learn</h4>
              <a href="atlas.html">Atlas</a>
              <a href="cases.html">Clinical cases</a>
              <a href="ultrasound.html">Ultrasound</a>
              <a href="repetition.html">Repetition</a>
            </div>
            <div>
              <h4>Project</h4>
              <a href="experts.html">Experts &amp; credits</a>
              <a href="sources.html">Sources and licences</a>
              <a href="progress.html">Your progress</a>
            </div>
            <div>
              <h4>Legal</h4>
              <a href="privacy.html">Privacy</a>
              <a href="legal.html">Legal notice</a>
            </div>
          </div>
          <div class="foot-bottom">
            <span>Free · No account · Teaching use only</span>
            <span>Medical review pending</span>
          </div>
        </div>
      </footer>`;
    }
  };

  /* small helpers */
  A.el = (sel, root) => (root || document).querySelector(sel);
  A.fmt = (n) => (n || 0).toLocaleString('en-US');
  A.esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  A.ready = (fn) => (document.readyState !== 'loading' ? fn() : document.addEventListener('DOMContentLoaded', fn));
})();
