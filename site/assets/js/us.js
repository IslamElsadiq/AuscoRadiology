/* AuscoRadiology — ultrasound section with probe trainer */
(function () {
  const A = window.AUSCO;

  const REGIONS = [
    {
      id: 'thyroid', label: 'Thyroid', x: 100, y: 20,
      window: 'Transverse, anterior neck, probe at 90°',
      note: 'The thyroid sits superficial to the trachea. Look for a homogeneous gland with a hyperechoic capsule; the trachea is the curved bright line with posterior shadowing.',
      images: ['us-thyroid-1', 'us-thyroid-2'],
    },
    {
      id: 'rlung', label: 'Right lung base', x: 58, y: 88,
      window: 'Intercostal, mid-axillary line',
      note: 'In a normal lung the pleural line slides with breathing and A lines repeat below it. B lines mean interstitial fluid; their absence with lung point means pneumothorax.',
      images: ['us-lung-seashore', 'us-lung-blines'],
    },
    {
      id: 'llung', label: 'Left lung base', x: 142, y: 88,
      window: 'Intercostal, posterior axillary line',
      note: 'The left base sits above the spleen and stomach. Compare with the right: the same B-line pattern on both sides points to a systemic cause rather than a local one.',
      images: ['us-lung-seashore', 'us-lung-blines'],
    },
    {
      id: 'liver', label: 'Liver · RUQ', x: 66, y: 116,
      window: 'Right subcostal, angled cranially',
      note: 'Sweep the right lobe in sagittal then transverse. The liver-kidney interface (Morison pouch) is the first place to look for free fluid.',
      images: ['us-liver-kidney', 'us-liver'],
    },
    {
      id: 'gb', label: 'Gallbladder · epigastrium', x: 100, y: 106,
      window: 'Right subcostal oblique',
      note: 'A fasting gallbladder is a fluid-filled sac with a thin wall. Measure the wall, look for stones with shadowing, and check for a thickened wall or pericholecystic fluid.',
      images: ['us-gb-cbd', 'us-gb'],
    },
    {
      id: 'heart', label: 'Heart · apical', x: 124, y: 124,
      window: 'Apical four chamber',
      note: 'Apex at the top of the sector, atria at the bottom. Compare chamber sizes and look at the septum; colour Doppler is what actually shows a shunt.',
      images: ['us-echo-4ch', 'us-vsd'],
    },
  ];

  const CAPTIONS = {
    'us-thyroid-1': { title: 'Thyroid, transverse', text: 'Homogeneous gland either side of the trachea. Measure each lobe in transverse and sagittal.' },
    'us-thyroid-2': { title: 'Thyroid, second view', text: 'Compare both lobes for symmetry. A solitary nodule needs its margins, echogenicity and any calcification described.' },
    'us-lung-seashore': { title: 'Lung · sea shore sign', text: 'The sliding pleural line above repeating horizontal A lines: the normal pattern, named for its resemblance to waves on a shore.' },
    'us-lung-blines': { title: 'Lung · B lines', text: 'Vertical lines that erase the A lines and move with breathing. Three or more per intercostal space is abnormal and suggests interstitial fluid.' },
    'us-liver-kidney': { title: 'Liver and right kidney', text: 'The liver-kidney interface. Fluid collecting here is the earliest sign of free intraperitoneal fluid on a right upper quadrant view.' },
    'us-liver': { title: 'Liver parenchyma', text: 'Uniform echotexture with portal vein walls visible. Compare the echogenicity with the right kidney cortex.' },
    'us-gb-cbd': { title: 'Gallbladder and common bile duct', text: 'The gallbladder neck and the duct in one view. The duct is measured where it runs anterior to the portal vein.' },
    'us-gb': { title: 'Gallbladder', text: 'Anechoic bile with a thin wall. Look for stones, sludge, wall thickening and a positive sonographic Murphy sign.' },
    'us-echo-4ch': { title: 'Heart · apical four chamber', text: 'All four chambers in one sector. The apex is at the top; left and right are mirrored on screen.' },
    'us-vsd': { title: 'Heart · ventricular septal defect', text: 'A defect in the interventricular septum. Colour Doppler, not greyscale, confirms the shunt and its direction.' },
  };

  let media = {};
  let current = null;

  A.ready(async function () {
    A.chrome();
    const list = await A.loadJSON('data/media.json');
    list.forEach((m) => { media[m.slug] = m; });

    const map = document.getElementById('body-map');
    map.innerHTML = REGIONS.map((r) => `
      <g class="hot" data-id="${r.id}" tabindex="0" role="button" aria-label="${r.label}">
        <circle cx="${r.x}" cy="${r.y}" r="9"></circle>
        <circle cx="${r.x}" cy="${r.y}" r="2.4" fill="#e0453a" stroke="none"></circle>
      </g>`).join('');
    map.querySelectorAll('.hot').forEach((g) => {
      g.onclick = () => select(g.dataset.id);
      g.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') select(g.dataset.id); };
    });

    const regionList = document.getElementById('region-list');
    regionList.innerHTML = REGIONS.map((r) => `<div class="row" data-id="${r.id}"><span class="dot" style="background:#e0453a"></span><span class="nm">${r.label}</span></div>`).join('');
    regionList.querySelectorAll('.row').forEach((row) => { row.onclick = () => select(row.dataset.id); });

    select('liver');
    A.touch('ultrasound');
  });

  function select(id) {
    const r = REGIONS.find((x) => x.id === id);
    current = r;
    document.querySelectorAll('#body-map .hot').forEach((g) => g.classList.toggle('on', g.dataset.id === id));
    document.querySelectorAll('#region-list .row').forEach((g) => g.classList.toggle('on', g.dataset.id === id));
    document.getElementById('us-window').textContent = r.window;
    document.getElementById('us-note').textContent = r.note;
    const thumbs = document.getElementById('us-thumbs');
    thumbs.innerHTML = r.images.map((slug, i) => `<button data-slug="${slug}" class="${i === 0 ? 'on' : ''}"><img src="img/${slug}.jpg" alt="${A.esc((CAPTIONS[slug] || {}).title || slug)}" loading="lazy"></button>`).join('');
    thumbs.querySelectorAll('button').forEach((b) => {
      b.onclick = () => {
        thumbs.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
        b.classList.add('on');
        showImage(b.dataset.slug);
      };
    });
    showImage(r.images[0]);
  }

  function showImage(slug) {
    const cap = CAPTIONS[slug] || { title: slug, text: '' };
    const m = media[slug] || {};
    document.getElementById('us-img').src = 'img/' + slug + '.jpg';
    document.getElementById('us-img').alt = cap.title;
    document.getElementById('us-title').textContent = cap.title;
    document.getElementById('us-caption').textContent = cap.text;
    document.getElementById('us-licence').innerHTML =
      `${A.esc(m.source || m.artist || 'Wikimedia Commons')} · ${A.esc(m.license || '')}` +
      (m.page ? ` · <a href="${m.page}" target="_blank" rel="noreferrer" style="color:var(--accent-2)">source</a>` : '');
  }
})();
