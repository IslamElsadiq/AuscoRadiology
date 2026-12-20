/* AuscoRadiology — annotated radiograph viewer */
(function () {
  const A = window.AUSCO;
  const P = new URLSearchParams(location.search);
  const ID = P.get('id') || 'xr-chest-pa';
  const state = { zoom: 1, x: 0, y: 0, study: null, active: null };

  A.ready(async function () {
    A.chrome();
    const data = await A.loadJSON('data/xray.json');
    const s = data.studies.find((x) => x.id === ID) || data.studies[0];
    state.study = s;
    document.title = `${s.title} · AuscoRadiology`;
    document.getElementById('x-title').textContent = s.title;
    document.getElementById('x-sub').textContent = s.subtitle;
    document.getElementById('x-caption').textContent = s.caption;
    document.getElementById('x-badges').innerHTML =
      `<span class="tag">${s.modality}</span><span class="tag">${s.pins.length} landmarks</span><span class="tag red">Free · no account</span>`;
    document.getElementById('x-licence').innerHTML =
      `Source: ${A.esc(s.source)} · Licence: <a href="${s.licenseUrl}" target="_blank" rel="noreferrer" style="color:var(--accent-2)">${A.esc(s.license)}</a>`;

    const img = document.getElementById('x-img');
    img.src = s.file;
    img.alt = s.title;

    const pins = document.getElementById('x-pins');
    pins.innerHTML = '';
    s.pins.forEach((p, i) => {
      const b = document.createElement('button');
      b.className = 'pin';
      b.style.left = (p.x * 100) + '%';
      b.style.top = (p.y * 100) + '%';
      b.innerHTML = `<span class="pin-dot">${i + 1}</span><span class="pin-lab">${A.esc(p.label)}</span>`;
      b.onclick = (e) => { e.stopPropagation(); setActive(i); };
      pins.appendChild(b);
    });

    const list = document.getElementById('x-list');
    list.innerHTML = '';
    s.pins.forEach((p, i) => {
      const row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = `<span class="cnt" style="margin:0">${i + 1}</span><span class="nm">${A.esc(p.label)}</span>`;
      row.onclick = () => setActive(i);
      list.appendChild(row);
    });

    function setActive(i) {
      state.active = i;
      document.querySelectorAll('#x-pins .pin').forEach((el, j) => el.classList.toggle('on', j === i));
      document.querySelectorAll('#x-list .row').forEach((el, j) => el.classList.toggle('on', j === i));
      const p = s.pins[i];
      const box = document.getElementById('x-note');
      box.innerHTML = `<h3>${A.esc(p.label)}</h3><p>${A.esc(p.text)}</p>`;
      box.style.display = 'block';
    }
    if (s.pins.length) setActive(0);

    wire();
    A.touch('xray-' + s.id);
  });

  function apply() {
    const wrap = document.getElementById('x-transform');
    wrap.style.transform = `translate(${state.x}px, ${state.y}px) scale(${state.zoom})`;
  }

  function wire() {
    const stage = document.getElementById('x-stage');
    document.getElementById('x-zin').onclick = () => { state.zoom = Math.min(5, state.zoom * 1.3); apply(); };
    document.getElementById('x-zout').onclick = () => { state.zoom = Math.max(1, state.zoom / 1.3); if (state.zoom === 1) { state.x = 0; state.y = 0; } apply(); };
    document.getElementById('x-reset').onclick = () => { state.zoom = 1; state.x = 0; state.y = 0; apply(); };
    document.getElementById('x-labels').onchange = (e) => {
      document.getElementById('x-pins').classList.toggle('hide-labels', !e.target.checked);
    };
    let drag = null;
    stage.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, ox: state.x, oy: state.y }; stage.setPointerCapture(e.pointerId); });
    stage.addEventListener('pointermove', (e) => {
      if (!drag) return;
      state.x = drag.ox + (e.clientX - drag.x);
      state.y = drag.oy + (e.clientY - drag.y);
      apply();
    });
    stage.addEventListener('pointerup', () => { drag = null; });
    stage.addEventListener('wheel', (e) => {
      if (!e.ctrlKey && Math.abs(e.deltaY) < 8) return;
      e.preventDefault();
      state.zoom = Math.max(1, Math.min(5, state.zoom * (e.deltaY > 0 ? 0.92 : 1.08)));
      if (state.zoom === 1) { state.x = 0; state.y = 0; }
      apply();
    }, { passive: false });
  }
})();
