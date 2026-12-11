// Shared helpers and page effects used by every calculator page.
const money = n => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(n));
const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Wire a calculator form: shows the button loader, posts to the API and hands the result to render().
function setupCalculator({ endpoint, required = [], render }) {
  const form = $('form');
  const errorEl = $('error');
  const resultEl = $('result');
  const btn = $('calcBtn');
  const label = btn.querySelector('.label');
  const showError = msg => { errorEl.textContent = msg; errorEl.hidden = false; };

  form.addEventListener('submit', async e => {
    e.preventDefault();
    errorEl.hidden = true;
    resultEl.hidden = true;
    const data = Object.fromEntries(new FormData(form));
    if (required.some(k => data[k] === '')) return showError('Please fill all required fields.');
    btn.disabled = true;
    btn.classList.add('loading');
    label.textContent = 'Calculating...';
    try {
      const [res] = await Promise.all([fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
      }), sleep(900)]);
      const out = await res.json();
      if (!res.ok) throw new Error(out.error);
      render(out);
      resultEl.hidden = false;
      resultEl.classList.remove('reveal'); void resultEl.offsetWidth; resultEl.classList.add('reveal');
    } catch (err) {
      showError(err.message);
    } finally {
      btn.disabled = false;
      btn.classList.remove('loading');
      label.textContent = 'Calculate';
    }
  });
}

// Render expandable calculation steps into #steps.
function renderSteps(steps) {
  $('steps').replaceChildren(...steps.map((s, idx) => {
    const d = document.createElement('details');
    d.className = 'step';
    const sum = document.createElement('summary');
    sum.textContent = (idx + 1) + '. ' + s.title;
    const p = document.createElement('p'); p.className = 'step-summary'; p.textContent = s.summary || '';
    d.append(sum, p);
    if (s.description) {
      const w = document.createElement('p'); w.className = 'step-desc';
      const lead = document.createElement('strong'); lead.textContent = 'How it works: ';
      w.append(lead, s.description);
      d.append(w);
    }
    return d;
  }));
}

// Fill #schedule's table body; each row is an array of cell values.
function renderTable(rows) {
  $('schedule').querySelector('tbody').replaceChildren(...rows.map(cells => {
    const tr = document.createElement('tr');
    cells.forEach(v => { const td = document.createElement('td'); td.textContent = v; tr.append(td); });
    return tr;
  }));
}

// Hide the splash screen once the page has loaded (shown for at least 1.6s).
(() => {
  const loader = $('loader');
  if (!loader) return;
  const started = performance.now();
  const hide = () => setTimeout(() => {
    loader.classList.add('done');
    document.body.classList.add('ready');
    setTimeout(() => loader.remove(), 700);
  }, Math.max(0, 1600 - (performance.now() - started)));
  if (document.readyState === 'complete') hide(); else window.addEventListener('load', hide);
})();

// 3D background: floating cubes and spinning coins, tilting with the mouse.
(() => {
  const scene = $('scene3d');
  if (!scene) return;
  const world = document.createElement('div');
  world.className = 'world';
  scene.append(world);
  const rand = (min, max) => min + Math.random() * (max - min);
  const place = (el, i, total) => {
    const col = i % 4, row = Math.floor(i / 4);
    el.style.left = (col * 25 + rand(0, 18)) + '%';
    el.style.top = (row * (100 / Math.ceil(total / 4)) + rand(0, 12)) + '%';
    el.style.setProperty('--z', rand(-300, 150) + 'px');
    el.style.setProperty('--dur', rand(12, 24) + 's');
    el.style.setProperty('--delay', '-' + rand(0, 20) + 's');
  };
  const cubes = 7, coins = 5;
  for (let i = 0; i < cubes; i++) {
    const wrap = document.createElement('div');
    wrap.className = 'float';
    place(wrap, i, cubes + coins);
    const cube = document.createElement('div');
    cube.className = 'cube';
    cube.style.setProperty('--s', rand(50, 110) + 'px');
    cube.style.setProperty('--spin', rand(10, 22) + 's');
    cube.style.setProperty('--hue', Math.round(rand(200, 280)));
    ['front', 'back', 'right', 'left', 'top', 'bottom'].forEach(f => {
      const face = document.createElement('i');
      face.className = f;
      cube.append(face);
    });
    wrap.append(cube);
    world.append(wrap);
  }
  for (let i = 0; i < coins; i++) {
    const wrap = document.createElement('div');
    wrap.className = 'float';
    place(wrap, i + cubes, cubes + coins);
    const coin = document.createElement('div');
    coin.className = 'coin';
    coin.style.setProperty('--s', rand(46, 80) + 'px');
    coin.style.setProperty('--spin', rand(4, 8) + 's');
    coin.innerHTML = '<b>\u20B9</b>';
    wrap.append(coin);
    world.append(wrap);
  }
  window.addEventListener('mousemove', e => {
    const x = (e.clientX / window.innerWidth - .5) * 2;
    const y = (e.clientY / window.innerHeight - .5) * 2;
    world.style.transform = 'rotateY(' + (x * 12) + 'deg) rotateX(' + (-y * 10) + 'deg)';
  });
})();
