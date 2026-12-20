/* AuscoRadiology — slice viewer console */
(function () {
  const A = window.AUSCO;
  const P = new URLSearchParams(location.search);
  const ID = P.get('id') || 'knee';

  const state = {
    manifest: null,
    planes: [],       // [{key,label,image,labels,cols,rows,tile,count,file}]
    plane: 0,
    slice: 0,
    zoom: 1,
    panX: 0,
    panY: 0,
    bright: 100,
    contrast: 100,
    selected: null,   // structure id
    only: true,
    opacity: 0.42,
    sprites: {},      // url -> Image
    labelCache: {},
    overlayCanvas: document.createElement('canvas'),
    fit: 1,
  };

  const el = (id) => document.getElementById(id);
  const view = el('view'), overlay = el('overlay');

  function planeNow() { return state.planes[state.plane]; }
  function tileOf(p) { return p.tile || 288; }

  function sliceIndexFor(frac) {
    const p = planeNow();
    return Math.max(0, Math.min(p.count - 1, Math.round(frac * (p.count - 1))));
  }

  function sprite(url) {
    if (state.sprites[url]) return Promise.resolve(state.sprites[url]);
    return new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => { state.sprites[url] = im; res(im); };
      im.onerror = rej;
      im.src = url;
    });
  }

  function srcRect(p, i) {
    const t = tileOf(p);
    return { sx: (i % p.cols) * t, sy: Math.floor(i / p.cols) * t, s: t };
  }

  /* ---------------- rendering ---------------- */
  function layout() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const box = view.parentElement.getBoundingClientRect();
    view.width = Math.round(box.width * dpr);
    view.height = Math.round(box.height * dpr);
    overlay.width = view.width;
    overlay.height = view.height;
    const t = tileOf(planeNow());
    state.fit = Math.min(view.width / t, view.height / t) * 0.92;
    draw();
  }

  function draw() {
    const p = planeNow();
    if (!p) return;
    const ctx = view.getContext('2d');
    const t = tileOf(p);
    const scale = state.fit * state.zoom;
    const w = t * scale, h = t * scale;
    const cx = view.width / 2 + state.panX * (view.width / 800);
    const cy = view.height / 2 + state.panY * (view.height / 800);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, view.width, view.height);
    const im = state.sprites[p.image];
    if (!im) return;
    const r = srcRect(p, state.slice);
    ctx.save();
    ctx.filter = `brightness(${state.bright}%) contrast(${state.contrast}%)`;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(im, r.sx, r.sy, r.s, r.s, cx - w / 2, cy - h / 2, w, h);
    ctx.restore();

    if (p.labels) drawLabels(p, cx, cy, w, h);
    updateReadout();
  }

  function paletteMap() {
    const m = new Map();
    (state.manifest.structures || []).forEach((s) => {
      const c = s.color || '#888888';
      m.set(s.id, [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]);
    });
    return m;
  }
  let PAL = null;

  function labelTile(p, i) {
    const key = p.image + '#' + i;
    if (state.labelCache[key]) return state.labelCache[key];
    const t = tileOf(p);
    const im = state.sprites[p.labels];
    if (!im) return null;
    const c = state.overlayCanvas;
    c.width = t; c.height = t;
    const cx = c.getContext('2d', { willReadFrequently: true });
    const r = srcRect(p, i);
    cx.clearRect(0, 0, t, t);
    cx.drawImage(im, r.sx, r.sy, r.s, r.s, 0, 0, t, t);
    const d = cx.getImageData(0, 0, t, t).data;
    const ids = new Uint8Array(t * t);
    for (let k = 0, j = 0; k < d.length; k += 4, j++) ids[j] = d[k];
    state.labelCache[key] = ids;
    if (Object.keys(state.labelCache).length > 24) state.labelCache = {};
    return ids;
  }

  function drawLabels(p, cx, cy, w, h) {
    const o = overlay.getContext('2d');
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.clearRect(0, 0, overlay.width, overlay.height);
    const ids = labelTile(p, state.slice);
    if (!ids) return;
    if (!PAL) PAL = paletteMap();
    const t = tileOf(p);
    const c = document.createElement('canvas');
    c.width = t; c.height = t;
    const cctx = c.getContext('2d');
    const img = cctx.createImageData(t, t);
    const alpha = Math.round(state.opacity * 255);
    for (let i = 0, j = 0; i < ids.length; i++, j += 4) {
      const id = ids[i];
      if (!id) continue;
      if (state.only && state.selected != null && id !== state.selected) continue;
      const col = PAL.get(id) || [180, 180, 180];
      img.data[j] = col[0]; img.data[j + 1] = col[1]; img.data[j + 2] = col[2]; img.data[j + 3] = alpha;
    }
    cctx.putImageData(img, 0, 0);
    o.imageSmoothingEnabled = true;
    o.drawImage(c, cx - w / 2, cy - h / 2, w, h);
  }

  function updateReadout() {
    const p = planeNow();
    el('slice-count').textContent = `${String(state.slice + 1).padStart(3, '0')} / ${p.count}`;
    el('slice-range').value = state.slice;
    el('slice-range').max = p.count - 1;
    el('zoom-level').textContent = Math.round(state.zoom * 100) + '%';
    const meta = el('scan-meta');
    if (meta) {
      meta.innerHTML = `<b>${state.manifest.modality || ''} · ${state.manifest.title}</b><br>` +
        `${p.label ? p.label + ' · ' : ''}slice ${state.slice + 1} of ${p.count}` +
        (state.manifest.spacing ? `<br>${state.manifest.spacing}` : '');
    }
  }

  /* ---------------- structures ---------------- */
  const GROUPS = [
    ['bone', /femur|tibia|fibula|patella/i],
    ['ligament', /ligament|cruciate/i],
    ['meniscus', /meniscus/i],
    ['cartilage', /cartilage/i],
    ['tendon', /tendon|tract/i],
    ['muscle', /muscle/i],
    ['vessel', /artery|vein/i],
    ['nerve', /nerve/i],
    ['fat', /fat/i],
    ['organ', /liver/i],
    ['lesion', /tumour|tumor/i],
  ];
  function groupOf(name) {
    for (const [g, re] of GROUPS) if (re.test(name)) return g;
    return 'other';
  }

  function buildSide() {
    const m = state.manifest;
    const side = el('side-body');
    if (m.id === 'brain') {
      side.innerHTML = `
        <div class="side-head"><h2>Sequences</h2><span class="mono">${m.sequences.length}</span></div>
        <div class="list" id="seq-list"></div>
        <div class="detail">
          <h3>One grid, four contrasts</h3>
          <span class="lat">Same slice position in every sequence</span>
          <p>Scroll to move through the brain; switch sequences to compare how the same tissue behaves. Fluid is bright on T2 and dark on T1; FLAIR keeps fluid dark but leaves oedema bright.</p>
          <div class="meta"><span>${m.spacing || ''}</span></div>
        </div>`;
      const list = el('seq-list');
      m.sequences.forEach((s, i) => {
        const d = document.createElement('div');
        d.className = 'row' + (i === state.plane ? ' on' : '');
        d.innerHTML = `<span class="nm">${A.esc(s.label)}</span><span class="cnt">${s.count}</span>`;
        d.onclick = () => {
          const frac = state.slice / Math.max(1, planeNow().count - 1);
          state.plane = i; state.slice = Math.round(frac * (s.count - 1));
          [...list.children].forEach((c) => c.classList.remove('on'));
          d.classList.add('on');
          loadPlane().then(layout);
        };
        list.appendChild(d);
      });
      return;
    }

    const structs = m.structures || [];
    side.innerHTML = `
      <div class="side-head"><h2>${m.id === 'liver' ? 'Segments' : 'Structures'}</h2><span class="mono">${structs.length}</span></div>
      <div class="side-search">
        <input id="q" type="search" placeholder="Search structures" aria-label="Search structures">
        <select id="grp" aria-label="Filter by group"><option value="all">All groups</option></select>
      </div>
      <div class="list" id="rows"></div>
      <div class="detail" id="detail"></div>`;
    const groups = [...new Set(structs.map((s) => groupOf(s.name)))];
    const grp = el('grp');
    groups.forEach((g) => { const o = document.createElement('option'); o.value = g; o.textContent = g[0].toUpperCase() + g.slice(1); grp.appendChild(o); });
    const rows = el('rows');
    function paint() {
      const q = el('q').value.toLowerCase().trim();
      const g = grp.value;
      rows.innerHTML = '';
      structs.filter((s) => (!q || s.name.toLowerCase().includes(q)) && (g === 'all' || groupOf(s.name) === g))
        .forEach((s) => {
          const pres = (s.presence && s.presence[planeNow().key]) || [];
          const d = document.createElement('div');
          d.className = 'row' + (state.selected === s.id ? ' on' : '');
          d.innerHTML = `<span class="dot" style="background:${s.color}"></span>
            <span><span class="nm">${A.esc(s.name)}</span><br><span class="lt">${(A.NOTES && A.NOTES.latin && A.NOTES.latin[s.name]) || groupOf(s.name)}</span></span>
            <span class="cnt">${pres.length}</span>`;
          d.onclick = () => selectStructure(s, pres);
          rows.appendChild(d);
        });
      if (!rows.children.length) rows.innerHTML = '<div class="empty" style="margin:12px">No structure matches.</div>';
    }
    el('q').oninput = paint;
    grp.onchange = paint;
    paint();
    if (structs.length) {
      const first = structs[0];
      const pres = (first.presence && first.presence[planeNow().key]) || [];
      if (pres.length) state.slice = pres[Math.floor(pres.length / 2)];
      selectStructure(first, pres, true);
    }
  }

  function selectStructure(s, pres, silent) {
    state.selected = s.id;
    document.querySelectorAll('#rows .row').forEach((r) => r.classList.remove('on'));
    const idx = [...document.querySelectorAll('#rows .row')].findIndex((r) => r.textContent.includes(s.name));
    if (idx >= 0) document.querySelectorAll('#rows .row')[idx].classList.add('on');
    const note = (A.NOTES && A.NOTES.describe && A.NOTES.describe(s.name)) || '';
    const latin = (A.NOTES && A.NOTES.latin && A.NOTES.latin[s.name]) || '';
    const d = el('detail');
    d.innerHTML = `<h3>${A.esc(s.name)}</h3><span class="lat">${A.esc(latin)}</span>
      <p>${A.esc(note)}</p>
      <div class="meta"><span>${pres.length} slices</span><span>${groupOf(s.name)}</span>
      <span style="color:${s.color}">■</span></div>
      <button class="btn small" id="goto" style="margin-top:11px">Go to structure ↗</button>`;
    el('goto').onclick = () => {
      if (!pres.length) return;
      state.slice = pres[Math.floor(pres.length / 2)];
      draw();
    };
    if (!silent && pres.length) { state.slice = pres[Math.floor(pres.length / 2)]; }
    draw();
  }

  /* ---------------- planes ---------------- */
  function buildPlanes() {
    const m = state.manifest;
    if (m.id === 'brain') {
      state.planes = m.sequences.map((s) => Object.assign({ key: s.key || s.label, label: s.label }, s));
    } else {
      state.planes = Object.keys(m.planes).map((k) => Object.assign({ key: k, label: k[0].toUpperCase() + k.slice(1) }, m.planes[k]));
    }
    const seg = el('planes');
    if (state.planes.length > 1 && m.id !== 'brain') {
      seg.innerHTML = state.planes.map((p, i) => `<button data-i="${i}" class="${i === state.plane ? 'on' : ''}">${p.label}</button>`).join('');
      seg.querySelectorAll('button').forEach((b) => {
        b.onclick = () => {
          const frac = state.slice / Math.max(1, planeNow().count - 1);
          state.plane = +b.dataset.i;
          state.slice = Math.round(frac * (state.planes[state.plane].count - 1));
          seg.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
          b.classList.add('on');
          setOrients();
          loadPlane().then(() => { buildSide(); layout(); });
        };
      });
    } else {
      seg.style.display = 'none';
    }
  }

  function setOrients() {
    const p = planeNow();
    const sets = {
      axial: ['A', 'P', 'R', 'L'],
      coronal: ['S', 'I', 'R', 'L'],
      sagittal: ['S', 'I', 'A', 'P'],
    };
    const k = (p.key || 'axial').toLowerCase();
    const s = sets[k] || sets.axial;
    el('o-t').textContent = s[0]; el('o-b').textContent = s[1];
    el('o-l').textContent = s[2]; el('o-r').textContent = s[3];
  }

  async function loadPlane() {
    const p = planeNow();
    el('veil').classList.remove('hide');
    await sprite(p.image);
    if (p.labels) { try { await sprite(p.labels); } catch (e) {} }
    el('veil').classList.add('hide');
    draw();
  }

  /* ---------------- interaction ---------------- */
  function wire() {
    el('slice-range').oninput = (e) => { state.slice = +e.target.value; draw(); };
    el('prev').onclick = () => { state.slice = Math.max(0, state.slice - 1); draw(); };
    el('next').onclick = () => { state.slice = Math.min(planeNow().count - 1, state.slice + 1); draw(); };
    el('bright').oninput = (e) => { state.bright = +e.target.value; draw(); };
    el('contrast').oninput = (e) => { state.contrast = +e.target.value; draw(); };
    el('opacity').oninput = (e) => { state.opacity = +e.target.value / 100; draw(); };
    el('only').onchange = (e) => { state.only = e.target.checked; draw(); };
    el('zin').onclick = () => { state.zoom = Math.min(6, state.zoom * 1.25); draw(); };
    el('zout').onclick = () => { state.zoom = Math.max(0.6, state.zoom / 1.25); draw(); };
    el('zreset').onclick = () => { state.zoom = 1; state.panX = 0; state.panY = 0; draw(); };

    const box = view.parentElement;
    box.addEventListener('wheel', (e) => {
      e.preventDefault();
      const dir = e.deltaY > 0 ? 1 : -1;
      state.slice = Math.max(0, Math.min(planeNow().count - 1, state.slice + dir));
      draw();
    }, { passive: false });

    let drag = null;
    view.addEventListener('pointerdown', (e) => {
      drag = { x: e.clientX, y: e.clientY, px: state.panX, py: state.panY, moved: false };
      view.setPointerCapture(e.pointerId);
    });
    view.addEventListener('pointermove', (e) => {
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
        state.panX = drag.px + dx;
        state.panY = drag.py + dy;
        draw();
      } else {
        hover(e);
      }
    });
    view.addEventListener('pointerup', () => { drag = null; });
    view.addEventListener('pointerleave', () => { el('hover').style.display = 'none'; });

    // pinch zoom
    let pts = new Map();
    view.addEventListener('pointerdown', (e) => pts.set(e.pointerId, e));
    view.addEventListener('pointerup', (e) => pts.delete(e.pointerId));
    let lastDist = 0;
    view.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, e);
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        if (lastDist) { state.zoom = Math.max(0.6, Math.min(6, state.zoom * (d / lastDist))); draw(); }
        lastDist = d;
      } else { lastDist = 0; }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { state.slice = Math.min(planeNow().count - 1, state.slice + 1); draw(); e.preventDefault(); }
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { state.slice = Math.max(0, state.slice - 1); draw(); e.preventDefault(); }
    });
    window.addEventListener('resize', layout);
  }

  function hover(e) {
    const p = planeNow();
    if (!p.labels || state.selected == null && false) return;
    const ids = labelTile(p, state.slice);
    if (!ids) return;
    const t = tileOf(p);
    const rect = view.getBoundingClientRect();
    const dpr = view.width / rect.width;
    const px = (e.clientX - rect.left) * dpr;
    const py = (e.clientY - rect.top) * dpr;
    const scale = state.fit * state.zoom;
    const w = t * scale, h = t * scale;
    const cx = view.width / 2 + state.panX * (view.width / 800);
    const cy = view.height / 2 + state.panY * (view.height / 800);
    const u = Math.floor(((px - (cx - w / 2)) / w) * t);
    const v = Math.floor(((py - (cy - h / 2)) / h) * t);
    const tip = el('hover');
    if (u < 0 || v < 0 || u >= t || v >= t) { tip.style.display = 'none'; return; }
    const id = ids[v * t + u];
    if (!id) { tip.style.display = 'none'; return; }
    const s = (state.manifest.structures || []).find((x) => x.id === id);
    if (!s) { tip.style.display = 'none'; return; }
    tip.innerHTML = `<b>${A.esc(s.name)}</b><span>${A.esc((A.NOTES && A.NOTES.latin && A.NOTES.latin[s.name]) || '')}</span>`;
    tip.style.display = 'block';
    tip.style.left = (e.clientX - rect.left) + 'px';
    tip.style.top = (e.clientY - rect.top) + 'px';
  }

  /* ---------------- boot ---------------- */
  A.ready(async function () {
    A.chrome();
    try {
      const m = await A.loadCase(ID);
      state.manifest = m;
      document.title = `${m.title} · AuscoRadiology`;
      el('case-title').textContent = m.title;
      el('case-sub').textContent = m.subtitle || '';
      el('case-badges').innerHTML = [
        `<span class="tag">${m.modality}</span>`,
        m.structures && m.structures.length ? `<span class="tag">${m.structures.length} labelled structures</span>` : '',
        m.sequences ? `<span class="tag">${m.sequences.length} sequences</span>` : '',
        `<span class="tag red">Free · no account</span>`,
      ].join('');
      A.touch(ID);
      buildPlanes();
      setOrients();
      state.slice = Math.floor((planeNow().count - 1) / 2);
      if (!m.structures || !m.structures.length) {
        const lt = el('label-tools');
        if (lt) lt.style.display = 'none';
      }
      wire();
      await loadPlane();
      buildSide();
      layout();
      el('case-src').innerHTML = `Source and licence: <a href="sources.html" style="color:var(--accent-2)">${m.sourceShort || 'see sources'}</a>`;
    } catch (err) {
      el('veil').innerHTML = '<div style="text-align:center"><div class="pulse"></div>Could not load this study.</div>';
      console.error(err);
    }
  });
})();
