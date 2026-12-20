/* hero scanner: cycles real knee MRI slices with a faint structure overlay */
(function () {
  const A = window.AUSCO;
  A.ready(async function () {
    A.chrome();
    const canvas = document.getElementById('hero-canvas');
    if (!canvas) return;
    try {
      const m = await A.loadCase('knee');
      const p = m.planes.axial;
      const load = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
      const img = await load(p.image);
      let lab = null;
      try { lab = await load(p.labels); } catch (e) {}
      const pal = new Map();
      (m.structures || []).forEach((s) => pal.set(s.id, [parseInt(s.color.slice(1, 3), 16), parseInt(s.color.slice(3, 5), 16), parseInt(s.color.slice(5, 7), 16)]));
      const t = p.tile;
      const off = document.createElement('canvas');
      off.width = t; off.height = t;
      const offc = off.getContext('2d', { willReadFrequently: true });
      const ctx = canvas.getContext('2d');
      let slice = 52, dir = 1, raf = null;

      function paint() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const box = canvas.parentElement.getBoundingClientRect();
        if (canvas.width !== Math.round(box.width * dpr)) {
          canvas.width = Math.round(box.width * dpr);
          canvas.height = Math.round(box.height * dpr);
        }
        const w = canvas.width, h = canvas.height;
        const s = Math.min(w, h) / t;
        const dw = t * s, dh = t * s;
        const dx = (w - dw) / 2, dy = (h - dh) / 2;
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, h);
        const sx = (slice % p.cols) * t, sy = Math.floor(slice / p.cols) * t;
        ctx.drawImage(img, sx, sy, t, t, dx, dy, dw, dh);
        if (lab) {
          offc.clearRect(0, 0, t, t);
          offc.drawImage(lab, sx, sy, t, t, 0, 0, t, t);
          const d = offc.getImageData(0, 0, t, t);
          const out = offc.createImageData(t, t);
          for (let i = 0, j = 0; i < d.data.length; i += 4, j += 4) {
            const id = d.data[i];
            if (!id) continue;
            const c = pal.get(id) || [200, 200, 200];
            out.data[j] = c[0]; out.data[j + 1] = c[1]; out.data[j + 2] = c[2]; out.data[j + 3] = 30;
          }
          offc.putImageData(out, 0, 0);
          ctx.globalAlpha = 1;
          ctx.drawImage(off, 0, 0, t, t, dx, dy, dw, dh);
        }
        const label = document.getElementById('hero-slice');
        if (label) label.textContent = `AXIAL ${String(slice + 1).padStart(3, '0')} / ${p.count}`;
      }

      function tick() {
        slice += dir;
        if (slice > 92) { dir = -1; }
        if (slice < 40) { dir = 1; }
        paint();
        setTimeout(() => { raf = requestAnimationFrame(tick); }, 90);
      }
      paint();
      tick();
      window.addEventListener('resize', paint);
    } catch (e) {
      const veil = document.getElementById('hero-veil');
      if (veil) veil.style.display = 'none';
    }
  });
})();
