/* ==========================================================================
   ETEZ SHALE — scene.js (шаг 4)
   Фон на Canvas: звёзды, падающая звезда, дымка, восход солнца.
   Читает прогресс скролла сам (0..1), с остальными файлами не связан.
   Отладка качества: ?q=0 (минимум), ?q=1 (лайт), ?q=2 (полное).
   ========================================================================== */
(() => {
  'use strict';

  const canvas = document.getElementById('scene');
  const ctx = canvas && canvas.getContext && canvas.getContext('2d');
  if (!ctx) return;

  const root = document.documentElement;
  const reduceMq = matchMedia('(prefers-reduced-motion: reduce)');
  const fineMq = matchMedia('(hover: hover) and (pointer: fine)');
  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---------- Уровни качества ---------- */
  const TIERS = [
    { stars: 60,  clouds: 2, dpr: 1,    shoot: false }, // 0: минимум
    { stars: 110, clouds: 3, dpr: 1.25, shoot: false }, // 1: лайт (телефоны)
    { stars: 190, clouds: 5, dpr: 1.75, shoot: true  }, // 2: полный
  ];
  const conn = navigator.connection || {};
  let level = (conn.saveData
    || (navigator.hardwareConcurrency || 8) <= 4
    || (navigator.deviceMemory || 8) <= 4
    || innerWidth < 700) ? 1 : 2;
  const forced = new URLSearchParams(location.search).get('q');
  if (forced !== null && /^[012]$/.test(forced)) level = +forced;

  /* ---------- Спрайты (рисуем один раз, потом drawImage) ---------- */
  const sprite = (size, stops) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const r = size / 2;
    const grad = g.createRadialGradient(r, r, 0, r, r, r);
    stops.forEach(([o, col]) => grad.addColorStop(o, col));
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  };
  const SUN = sprite(256, [[0, 'rgba(255,240,200,1)'], [.1, 'rgba(255,205,120,.95)'], [.35, 'rgba(255,154,60,.28)'], [1, 'rgba(255,154,60,0)']]);
  const CLOUD = sprite(256, [[0, 'rgba(150,175,215,.5)'], [.5, 'rgba(120,145,190,.17)'], [1, 'rgba(100,125,170,0)']]);

  /* ---------- Состояние ---------- */
  let W = 0, H = 0, dpr = 1;
  let stars = [], clouds = [];
  let p = 0, sy = 0;
  let px = 0, py = 0, tx = 0, ty = 0;
  let shot = null, shootIn = rand(5, 9);

  function build() {
    const t = TIERS[level];
    stars = Array.from({ length: t.stars }, () => ({
      x: Math.random(), y: Math.random(),
      r: rand(0.35, 1.3), a: rand(0.35, 0.95),
      d: rand(0.2, 1), f: rand(0.6, 2.2), ph: rand(0, TAU),
    }));
    clouds = Array.from({ length: t.clouds }, (_, i) => ({
      x: rand(0, W), y: H * rand(0.36, 0.7),
      s: rand(W * 0.55, W * 1.0), v: rand(5, 12) * (i % 2 ? 1 : -1),
      a: rand(0.06, 0.12),
    }));
  }

  function measure() {
    sy = scrollY;
    p = clamp(sy / Math.max(1, root.scrollHeight - innerHeight), 0, 1);
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, TIERS[level].dpr);
    W = innerWidth; H = innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    build();
    measure();
  }

  /* ---------- Отрисовка ---------- */
  function draw(t, dt, animated) {
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';

    // рассвет: солнце поднимается из-за гор по мере подъёма
    const sunK = clamp((p - 0.3) / 0.7, 0, 1);
    if (sunK > 0.01) {
      const size = Math.min(W * 1.2, H * 1.7) * (0.5 + 0.9 * sunK);
      const cx = W * 0.62 + px * 14;
      const cy = H * (0.9 - 0.38 * sunK);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = sunK * 0.95;
      ctx.drawImage(SUN, cx - size / 2, cy - size / 2, size, size);
      ctx.globalCompositeOperation = 'source-over';
    }

    // звёзды гаснут к рассвету
    const vis = 1 - p * 0.88;
    const skyH = H * 0.74;
    ctx.fillStyle = '#eef2f8';
    for (const s of stars) {
      const yy = (((s.y * skyH - sy * s.d * 0.05) % skyH) + skyH) % skyH;
      const xx = s.x * W + px * s.d * 12;
      const a = s.a * (animated ? 0.6 + 0.4 * Math.sin(t * s.f + s.ph) : 1) * vis * (1 - (yy / skyH) * 0.55);
      if (a < 0.02) continue;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(xx, yy + py * s.d * 8, s.r, 0, TAU);
      ctx.fill();
    }

    // падающая звезда (только в начале пути)
    if (animated && TIERS[level].shoot && p < 0.45) {
      shootIn -= dt;
      if (!shot && shootIn <= 0) {
        shot = { x: rand(W * 0.3, W * 0.95), y: rand(0, H * 0.28), vx: -rand(450, 700), vy: rand(180, 320), life: 0, max: 0.9 };
        shootIn = rand(9, 18);
      }
    }
    if (shot) {
      shot.life += dt; shot.x += shot.vx * dt; shot.y += shot.vy * dt;
      const k = shot.life / shot.max;
      if (k >= 1) shot = null;
      else {
        const tailX = shot.x - shot.vx * 0.12, tailY = shot.y - shot.vy * 0.12;
        const g = ctx.createLinearGradient(shot.x, shot.y, tailX, tailY);
        g.addColorStop(0, 'rgba(255,240,215,1)');
        g.addColorStop(1, 'rgba(255,240,215,0)');
        ctx.globalAlpha = Math.sin(k * Math.PI) * 0.9 * vis;
        ctx.strokeStyle = g; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(shot.x, shot.y); ctx.lineTo(tailX, tailY); ctx.stroke();
      }
    }

    // дымка между горами и небом
    for (const m of clouds) {
      if (animated) {
        m.x += m.v * dt;
        if (m.x > W + m.s * 0.5) m.x = -m.s * 0.5;
        else if (m.x < -m.s * 0.5) m.x = W + m.s * 0.5;
      }
      ctx.globalAlpha = m.a * (0.8 + 0.5 * p);
      ctx.drawImage(CLOUD, m.x - m.s / 2, m.y - m.s * 0.3, m.s, m.s * 0.6);
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- Цикл ---------- */
  let raf = 0, running = false, last = 0, t = 0, ema = 16, frames = 0, faded = false;

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dtr = (now - last) / 1000;
    last = now;
    const dt = Math.min(dtr, 0.05);
    t += dt;
    px += (tx - px) * 0.05;
    py += (ty - py) * 0.05;

    draw(t, dt, true);

    if (!faded) { faded = true; canvas.style.opacity = '1'; }

    // авто-понижение качества, если сцена тормозит
    ema += (dtr * 1000 - ema) * 0.05;
    if (++frames % 120 === 0 && t > 3 && ema > 30 && level > 0) { level--; resize(); }
  }

  function start() { if (running) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
  function stop() { running = false; cancelAnimationFrame(raf); }

  let staticQueued = false;
  function renderStatic() {
    if (staticQueued) return;
    staticQueued = true;
    requestAnimationFrame(() => { staticQueued = false; draw(0, 0, false); canvas.style.opacity = '1'; });
  }
  const applyMotionPref = () => { if (reduceMq.matches) { stop(); renderStatic(); } else start(); };

  /* ---------- События ---------- */
  addEventListener('scroll', () => { measure(); if (reduceMq.matches) renderStatic(); }, { passive: true });

  if (fineMq.matches) {
    addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      tx = (e.clientX / W - 0.5) * 2;
      ty = (e.clientY / H - 0.5) * 2;
    }, { passive: true });
  }

  let rt = 0, lastW = innerWidth, lastH = innerHeight;
  addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      const dw = Math.abs(innerWidth - lastW), dh = Math.abs(innerHeight - lastH);
      lastW = innerWidth; lastH = innerHeight;
      if (dw === 0 && dh < 120) { measure(); return; } // адресная строка на телефоне
      resize();
      if (reduceMq.matches) renderStatic();
    }, 150);
  });
  addEventListener('load', () => { measure(); if (reduceMq.matches) renderStatic(); });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop(); else if (!reduceMq.matches) start();
  });
  reduceMq.addEventListener && reduceMq.addEventListener('change', applyMotionPref);

  /* ---------- Старт ---------- */
  canvas.style.opacity = '0';
  canvas.style.transition = 'opacity 2s ease';
  resize();
  applyMotionPref();
})();