/* AuscoRadiology — repetition quiz with spaced scheduling */
(function () {
  const A = window.AUSCO;
  const SESSION = 10;
  let bank = [], queue = [], idx = 0, answeredThisSession = 0, rightThisSession = 0;

  const rnd = (n) => Math.floor(Math.random() * n);
  const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((v) => v[1]);

  A.ready(async function () {
    A.chrome();
    const [knee, brain, xray, cases] = await Promise.all([
      A.loadCase('knee'), A.loadCase('brain'), A.loadJSON('data/xray.json'), A.loadJSON('data/cases.json'),
    ]);
    bank = buildBank(knee, brain, xray, cases);
    document.getElementById('bank-count').textContent = bank.length + ' questions';
    start();
  });

  function buildBank(knee, brain, xray, cases) {
    const qs = [];

    /* --- knee structures --- */
    const structs = knee.structures.filter((s) => (s.presence.axial || []).length >= 4);
    const names = structs.map((s) => s.name);
    structs.forEach((s) => {
      const pres = s.presence.axial;
      const others = shuffle(names.filter((n) => n !== s.name)).slice(0, 3);
      const opts = shuffle([s.name, ...others]);
      qs.push({
        id: 'knee:struct:' + s.id,
        type: 'structure',
        prompt: 'Which structure is highlighted on this axial knee MRI?',
        options: opts,
        answer: opts.indexOf(s.name),
        explain: `${s.name}. ${(A.NOTES && A.NOTES.describe(s.name)) || ''}`,
        render: { kind: 'knee', slice: pres[Math.floor(pres.length / 2)], structure: s.id },
        tag: 'Knee MRI · ' + s.name,
      });
    });

    /* --- brain sequences --- */
    brain.sequences.forEach((seq, i) => {
      const opts = brain.sequences.map((x) => x.label);
      qs.push({
        id: 'brain:seq:' + i,
        type: 'sequence',
        prompt: 'Which sequence is this axial slice?',
        options: opts,
        answer: i,
        explain: 'T1: fluid dark, grey matter darker than white matter. T1 + contrast: vessels and enhancing tissue bright. T2: fluid bright. FLAIR: fluid dark but oedema bright.',
        render: { kind: 'brain', seq: i, slice: 56 },
        tag: 'Brain MRI · ' + seq.label,
      });
    });

    /* --- radiograph landmarks --- */
    xray.studies.forEach((s) => {
      s.pins.forEach((p, i) => {
        const others = shuffle(s.pins.filter((_, j) => j !== i).map((x) => x.label));
        const decoys = ['Costophrenic angle', 'Aortic knuckle', 'Hilum', 'Trachea', 'Gastric bubble', 'Vertebral body']
          .filter((d) => d !== p.label && !others.includes(d));
        const opts = shuffle([p.label, ...others.slice(0, 2), ...decoys.slice(0, 1)]).slice(0, 4);
        if (!opts.includes(p.label)) opts[0] = p.label;
        qs.push({
          id: 'xray:' + s.id + ':' + i,
          type: 'pin',
          prompt: 'What is marked with the red circle?',
          options: opts,
          answer: opts.indexOf(p.label),
          explain: p.text,
          render: { kind: 'xray', study: s, pin: i },
          tag: s.title,
        });
      });
    });

    /* --- case questions --- */
    cases.cases.forEach((c) => {
      c.questions.forEach((q, qi) => {
        qs.push({
          id: 'case:' + c.id + ':' + qi,
          type: 'text',
          prompt: q.q,
          options: q.options,
          answer: q.answer,
          explain: q.explain,
          render: { kind: 'image', src: c.image },
          tag: 'Case · ' + c.title,
        });
      });
    });

    return qs;
  }

  function start() {
    const ids = bank.map((q) => q.id);
    const due = new Set(A.due(ids));
    const dueQs = bank.filter((q) => due.has(q.id));
    const rest = shuffle(bank.filter((q) => !due.has(q.id)));
    queue = shuffle(dueQs).slice(0, SESSION);
    while (queue.length < Math.min(SESSION, bank.length)) {
      const next = rest.shift();
      if (!next) break;
      if (!queue.find((q) => q.id === next.id)) queue.push(next);
    }
    idx = 0; answeredThisSession = 0; rightThisSession = 0;
    paint();
  }

  /* ---------- rendering ---------- */
  const spriteCache = {};
  function img(src) {
    if (!spriteCache[src]) {
      spriteCache[src] = new Promise((res, rej) => {
        const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src;
      });
    }
    return spriteCache[src];
  }

  async function paint() {
    const card = document.getElementById('quiz-card');
    if (idx >= queue.length) return finish();
    const q = queue[idx];
    document.getElementById('q-progress').textContent = `${idx + 1} / ${queue.length}`;
    document.getElementById('q-tag').textContent = q.tag || '';
    document.getElementById('q-prompt').textContent = q.prompt;
    const opts = document.getElementById('q-options');
    opts.innerHTML = q.options.map((o, i) => `<button class="q-opt" data-i="${i}"><span class="k">${String.fromCharCode(65 + i)}</span><span>${A.esc(o)}</span></button>`).join('');
    document.getElementById('q-explain').className = 'q-explain';
    document.getElementById('q-explain').innerHTML = '';
    document.getElementById('q-next').style.display = 'none';
    const sched = A.store().answered[q.id];
    document.getElementById('q-sched').innerHTML = A.INTERVALS.map((d, i) => {
      const active = sched && sched.interval === d;
      return `<span class="${active ? 'now' : ''}">${d}d</span>`;
    }).join('');

    const canvas = document.getElementById('q-canvas');
    canvas.style.display = 'block';
    drawQuestion(canvas, q);

    opts.querySelectorAll('.q-opt').forEach((b) => {
      b.onclick = () => answer(q, +b.dataset.i);
    });
  }

  async function drawQuestion(canvas, q) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const box = canvas.parentElement.getBoundingClientRect();
    canvas.width = Math.round(box.width * dpr);
    canvas.height = Math.round(box.height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const r = q.render;

    if (r.kind === 'knee') {
      const m = await A.loadCase('knee');
      const p = m.planes.axial;
      const [im, lab] = await Promise.all([img(p.image), img(p.labels)]);
      const t = p.tile;
      const sx = (r.slice % p.cols) * t, sy = Math.floor(r.slice / p.cols) * t;
      const s = Math.min(canvas.width / t, canvas.height / t) * 0.95;
      const dw = t * s, dh = t * s, dx = (canvas.width - dw) / 2, dy = (canvas.height - dh) / 2;
      ctx.drawImage(im, sx, sy, t, t, dx, dy, dw, dh);
      const off = document.createElement('canvas'); off.width = t; off.height = t;
      const oc = off.getContext('2d', { willReadFrequently: true });
      oc.drawImage(lab, sx, sy, t, t, 0, 0, t, t);
      const d = oc.getImageData(0, 0, t, t);
      const out = oc.createImageData(t, t);
      const col = (m.structures.find((x) => x.id === r.structure) || { color: '#e0453a' }).color;
      const rgb = [parseInt(col.slice(1, 3), 16), parseInt(col.slice(3, 5), 16), parseInt(col.slice(5, 7), 16)];
      for (let i = 0, j = 0; i < d.data.length; i += 4, j += 4) {
        if (d.data[i] !== r.structure) continue;
        out.data[j] = rgb[0]; out.data[j + 1] = rgb[1]; out.data[j + 2] = rgb[2]; out.data[j + 3] = 235;
      }
      oc.putImageData(out, 0, 0);
      ctx.drawImage(off, 0, 0, t, t, dx, dy, dw, dh);
    } else if (r.kind === 'brain') {
      const m = await A.loadCase('brain');
      const p = m.sequences[r.seq];
      const im = await img(p.image);
      const t = p.tile;
      const sl = Math.min(r.slice, p.count - 1);
      const sx = (sl % p.cols) * t, sy = Math.floor(sl / p.cols) * t;
      const s = Math.min(canvas.width / t, canvas.height / t) * 0.95;
      const dw = t * s, dh = t * s, dx = (canvas.width - dw) / 2, dy = (canvas.height - dh) / 2;
      ctx.drawImage(im, sx, sy, t, t, dx, dy, dw, dh);
    } else if (r.kind === 'xray') {
      const im = await img(r.study.file);
      const s = Math.min(canvas.width / im.width, canvas.height / im.height) * 0.98;
      const dw = im.width * s, dh = im.height * s, dx = (canvas.width - dw) / 2, dy = (canvas.height - dh) / 2;
      ctx.drawImage(im, dx, dy, dw, dh);
      const pin = r.study.pins[r.pin];
      const cx = dx + pin.x * dw, cy = dy + pin.y * dh;
      ctx.beginPath();
      ctx.arc(cx, cy, 26 * dpr, 0, Math.PI * 2);
      ctx.strokeStyle = '#e0453a';
      ctx.lineWidth = 3 * dpr;
      ctx.stroke();
    } else if (r.kind === 'image') {
      const im = await img(r.src);
      const s = Math.min(canvas.width / im.width, canvas.height / im.height) * 0.98;
      const dw = im.width * s, dh = im.height * s;
      ctx.drawImage(im, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
    }
  }

  function answer(q, i) {
    const wrap = document.getElementById('q-options');
    if (wrap.dataset.done) return;
    wrap.dataset.done = '1';
    const ok = i === q.answer;
    wrap.querySelectorAll('.q-opt').forEach((b, j) => {
      if (j === q.answer) b.classList.add('right');
      else if (j === i) b.classList.add('wrong');
    });
    const exp = document.getElementById('q-explain');
    exp.innerHTML = `<b style="color:${ok ? '#7fc79f' : 'var(--accent-2)'}">${ok ? 'Correct' : 'Not quite'}</b> · ${A.esc(q.explain)}`;
    exp.classList.add('show');
    const rec = A.record(q.id, ok);
    A.addXP(ok ? 10 : 3);
    answeredThisSession++;
    if (ok) rightThisSession++;
    document.getElementById('q-sched').innerHTML = A.INTERVALS.map((d) => `<span class="${rec.interval === d ? 'now' : ''}">${d}d</span>`).join('');
    document.getElementById('q-next').style.display = '';
    document.getElementById('q-next').onclick = () => { idx++; paint(); };
  }

  function finish() {
    const pct = answeredThisSession ? Math.round((rightThisSession / answeredThisSession) * 100) : 0;
    document.getElementById('quiz-card').innerHTML = `
      <div class="quiz-body" style="text-align:center;padding:46px 22px">
        <div class="eyebrow" style="margin-bottom:12px">Session complete</div>
        <h2 style="font-size:28px;margin-bottom:8px">${rightThisSession} of ${answeredThisSession} correct</h2>
        <p style="color:var(--muted)">${pct >= 80 ? 'Strong session. The questions you got right move to a longer interval.' : 'The questions you missed come back tomorrow. That is the point.'}</p>
        <div style="display:flex;gap:10px;justify-content:center;margin-top:18px;flex-wrap:wrap">
          <button class="btn primary" id="again">Another session</button>
          <a class="btn ghost" href="progress.html">See progress</a>
        </div>
      </div>`;
    document.getElementById('again').onclick = () => location.reload();
  }
})();
