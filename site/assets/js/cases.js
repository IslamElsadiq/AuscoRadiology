/* AuscoRadiology — clinical cases */
(function () {
  const A = window.AUSCO;

  A.ready(async function () {
    A.chrome();
    const data = await A.loadJSON('data/cases.json');
    const id = new URLSearchParams(location.search).get('id');
    if (id) renderCase(data.cases.find((c) => c.id === id) || data.cases[0]);
    else renderList(data.cases);
  });

  function renderList(cases) {
    const grid = document.getElementById('case-grid');
    const store = A.store();
    grid.innerHTML = cases.map((c) => {
      const done = store.cases[c.id];
      return `<a class="case-card" href="case.html?id=${c.id}">
        <div class="shot"><img src="${c.image}" alt="${A.esc(c.title)}" loading="lazy"></div>
        <div class="txt">
          <div style="display:flex;gap:8px;align-items:center">
            <span class="tag">${c.modality}</span>
            <span class="mono">${c.level} · ${c.minutes} min</span>
            ${done ? '<span class="tag green">done</span>' : ''}
          </div>
          <h3>${A.esc(c.title)}</h3>
          <p>${A.esc(c.subtitle)}</p>
          <div class="foot"><span class="arrow" style="font-family:var(--mono);font-size:10px;letter-spacing:.16em;color:var(--accent-2)">TAKE THE CASE ↗</span></div>
        </div>
      </a>`;
    }).join('');
  }

  function renderCase(c) {
    document.title = `${c.title} · AuscoRadiology`;
    const root = document.getElementById('case-root');
    root.innerHTML = `
      <div class="case-head">
        <div class="eyebrow" style="margin-bottom:10px">Clinical case · ${c.modality}</div>
        <h1>${A.esc(c.title)}</h1>
        <p style="color:var(--muted);font-size:15px">${A.esc(c.subtitle)}</p>
        <div class="meta">
          <span class="tag">${c.level}</span>
          <span class="tag">${c.minutes} min</span>
          <span class="tag red">Teaching only · medical review pending</span>
        </div>
      </div>

      <div class="step">
        <span class="num">01 · HISTORY</span>
        <h2>Before you look at the image</h2>
        <p>${A.esc(c.presentation)}</p>
        <p style="color:var(--muted);font-size:13.5px;margin-bottom:0">Say out loud what you expect to find, then open the image.</p>
      </div>

      <div class="step" id="imaging-step">
        <span class="num">02 · IMAGING</span>
        <h2>The study</h2>
        ${c.imaging.map((im, i) => `
          <figure class="case-figure">
            <img src="${im.src}" alt="${A.esc(im.caption)}" loading="lazy">
            <figcaption><span>${A.esc(im.caption)}</span>${im.note ? `<span>${A.esc(im.note)}</span>` : ''}</figcaption>
          </figure>`).join('')}
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px">
          <a class="btn small" href="${c.viewer}">Open the interactive study ↗</a>
        </div>
      </div>

      <div class="step">
        <span class="num">03 · DECIDE</span>
        <h2>Questions</h2>
        <div id="questions"></div>
      </div>

      <div class="step" id="teaching" style="display:none">
        <span class="num">04 · TEACHING POINTS</span>
        <h2>What to carry away</h2>
        <ul style="margin:0;padding-left:20px;color:var(--ink-2);font-size:14.5px;line-height:1.65">
          ${c.teaching.map((t) => `<li style="margin-bottom:8px">${A.esc(t)}</li>`).join('')}
        </ul>
        <div style="margin-top:18px;display:flex;gap:10px;flex-wrap:wrap">
          <a class="btn small primary" href="repetition.html">Practise this in repetition</a>
          <a class="btn small ghost" href="cases.html">Another case</a>
        </div>
      </div>`;

    const qbox = document.getElementById('questions');
    let answered = 0, right = 0;
    c.questions.forEach((q, qi) => {
      const wrap = document.createElement('div');
      wrap.style.marginBottom = '22px';
      wrap.innerHTML = `<p style="font-weight:600;font-size:15px;margin-bottom:10px">${qi + 1}. ${A.esc(q.q)}</p>
        <div class="q-options">${q.options.map((o, oi) => `<button class="q-opt" data-i="${oi}"><span class="k">${String.fromCharCode(65 + oi)}</span><span>${A.esc(o)}</span></button>`).join('')}</div>
        <div class="q-explain"></div>`;
      const opts = wrap.querySelectorAll('.q-opt');
      const exp = wrap.querySelector('.q-explain');
      opts.forEach((b) => {
        b.onclick = () => {
          if (wrap.dataset.done) return;
          wrap.dataset.done = '1';
          const i = +b.dataset.i;
          const ok = i === q.answer;
          opts[q.answer].classList.add('right');
          if (!ok) b.classList.add('wrong');
          exp.innerHTML = `<b style="color:${ok ? '#7fc79f' : 'var(--accent-2)'}">${ok ? 'Correct' : 'Not quite'}</b> · ${A.esc(q.explain)}`;
          exp.classList.add('show');
          A.record('case:' + c.id + ':' + qi, ok);
          A.addXP(ok ? 12 : 4);
          answered++; if (ok) right++;
          if (answered === c.questions.length) {
            const score = Math.round((right / c.questions.length) * 100);
            A.caseDone(c.id, score);
            A.addXP(score === 100 ? 40 : 20);
            document.getElementById('teaching').style.display = '';
            document.getElementById('teaching').scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        };
      });
      qbox.appendChild(wrap);
    });
  }
})();
