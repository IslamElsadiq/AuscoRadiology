/* AuscoRadiology — local progress */
(function () {
  const A = window.AUSCO;

  A.ready(async function () {
    A.chrome();
    const s = A.store();
    const answered = Object.keys(s.answered || {});
    const right = answered.reduce((n, k) => n + (s.answered[k].right || 0), 0);
    const wrong = answered.reduce((n, k) => n + (s.answered[k].wrong || 0), 0);
    const total = right + wrong;
    const acc = total ? Math.round((right / total) * 100) : 0;
    const now = Date.now();
    const dueNow = answered.filter((k) => new Date(s.answered[k].due).getTime() <= now).length;
    const casesDone = Object.keys(s.cases || {}).length;

    document.getElementById('st-xp').textContent = A.fmt(s.xp || 0);
    document.getElementById('st-streak').textContent = A.streakLen();
    document.getElementById('st-acc').textContent = total ? acc + '%' : '—';
    document.getElementById('st-due').textContent = dueNow;

    const mods = [
      { key: 'knee:struct:', label: 'Knee MRI · structures', total: 48, href: 'viewer.html?id=knee' },
      { key: 'brain:seq:', label: 'Brain MRI · sequences', total: 4, href: 'viewer.html?id=brain' },
      { key: 'xray:', label: 'Radiographs · landmarks', total: 26, href: 'atlas.html' },
      { key: 'case:', label: 'Clinical cases · questions', total: 12, href: 'cases.html' },
    ];
    document.getElementById('modules').innerHTML = mods.map((m) => {
      const done = answered.filter((k) => k.startsWith(m.key)).length;
      const pct = Math.min(100, Math.round((done / m.total) * 100));
      return `<div style="margin-bottom:18px">
        <div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px">
          <a href="${m.href}" style="font-size:14.5px">${m.label}</a>
          <span class="mono">${done} / ${m.total}</span>
        </div>
        <div class="bar"><i style="width:${pct}%"></i></div>
      </div>`;
    }).join('');

    const rows = answered
      .map((k) => ({ k, r: s.answered[k] }))
      .sort((a, b) => new Date(b.r.last) - new Date(a.r.last))
      .slice(0, 12);
    const table = document.getElementById('recent');
    if (!rows.length) {
      table.innerHTML = '<div class="empty">No answers yet. <a href="repetition.html" style="color:var(--accent-2)">Start a repetition session</a> and your reviews will appear here.</div>';
    } else {
      table.innerHTML = `<table class="data"><thead><tr><th>Question</th><th>Right</th><th>Wrong</th><th>Next review</th></tr></thead><tbody>
        ${rows.map(({ k, r }) => `<tr><td>${A.esc(k.replace(/^knee:struct:/, 'Knee · ').replace(/^brain:seq:/, 'Brain sequence ').replace(/^xray:/, 'Radiograph ').replace(/^case:/, 'Case '))}</td>
        <td>${r.right}</td><td>${r.wrong}</td><td>${new Date(r.due).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</td></tr>`).join('')}
      </tbody></table>`;
    }

    document.getElementById('case-done').textContent = casesDone;
    document.getElementById('reset').onclick = function () {
      if (confirm('Clear your progress on this device? This cannot be undone.')) {
        A.reset();
        location.reload();
      }
    };
  });
})();
