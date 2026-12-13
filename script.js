/* ==========================================================================
   ETEZ SHALE — script.js (шаг 3)
   Интерактив: загрузка, reveal, параллакс, шкала подъёма, курсор,
   магнитные кнопки, меню, калькулятор, WhatsApp, копирование, медиа.
   Контракт с animations.css описан в шапке того файла.
   ========================================================================== */
(() => {
  'use strict';

  /* ---------- Настройки (меняйте здесь) ---------- */
  const CONFIG = {
    whatsapp: '79386914447',
    brand: 'Etez Shale',
    price: {
      one: 12000,        // одни сутки, ₽
      fromTwo: 10000,    // каждые сутки при брони от двух суток, ₽
      prepay: 0.5,       // предоплата 50%
    },
    maxNights: 14,
  };

  /* ---------- Утилиты ---------- */
  const $  = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const root = document.documentElement;
  const body = document.body;
  const reduceMq = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const reduced = () => reduceMq.matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const safe = (name, fn) => {
    try { fn(); } catch (err) { console.error(`[etez-shale] ${name}:`, err); }
  };
  const fmt = new Intl.NumberFormat('ru-RU');
  const rub = (n) => `${fmt.format(n)}\u00a0₽`;
  const waLink = (text) => `https://wa.me/${CONFIG.whatsapp}${text ? '?text=' + encodeURIComponent(text) : ''}`;

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) { /* падаем в запасной вариант */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
      document.body.append(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (_) { return false; }
  }

  function onSwipe(el, cb, min = 50) {
    let sx = 0, sy = 0, st = 0;
    el.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      sx = t.clientX; sy = t.clientY; st = Date.now();
    }, { passive: true });
    el.addEventListener('touchend', (e) => {
      if (Date.now() - st > 700) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - sx, dy = t.clientY - sy;
      const ax = Math.abs(dx), ay = Math.abs(dy);
      if (ax > min && ax > ay * 1.6) cb(dx < 0 ? 'left' : 'right');
      else if (ay > min && ay > ax * 1.6) cb(dy < 0 ? 'up' : 'down');
    }, { passive: true });
  }

  /* ==========================================================================
     1. Заголовки [data-split] → слова
     ========================================================================== */
  function splitHeadings() {
    $$('[data-split]').forEach((h) => {
      h.setAttribute('aria-label', h.textContent.trim());
      let i = 0;
      const walk = (node) => {
        [...node.childNodes].forEach((n) => {
          if (n.nodeType === 3) {
            const frag = document.createDocumentFragment();
            n.textContent.split(/(\s+)/).forEach((part) => {
              if (!part) return;
              if (/^\s+$/.test(part)) { frag.append(document.createTextNode(' ')); return; }
              const w = document.createElement('span');
              const inner = document.createElement('span');
              w.className = 'w';
              inner.className = 'w__i';
              inner.style.setProperty('--i', i++);
              inner.textContent = part;
              w.append(inner);
              frag.append(w);
            });
            n.replaceWith(frag);
          } else if (n.nodeType === 1) {
            walk(n); // сохраняем <em>
          }
        });
      };
      walk(h);
    });
  }

  /* ==========================================================================
     2. Появление блоков при скролле (.is-in) и .is-seen у секций
     ========================================================================== */
  function reveals() {
    const targets = [...new Set($$('.reveal, [data-split], .stage__head'))];
    const stages = $$('.stage');

    if (!('IntersectionObserver' in window) || reduced()) {
      targets.forEach((el) => el.classList.add('is-in'));
      stages.forEach((s) => s.classList.add('is-seen'));
      return;
    }

    const make = (cls, margin) => new IntersectionObserver((entries, obs) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add(cls);
        obs.unobserve(e.target);
      });
    }, { threshold: 0, rootMargin: margin });

    const ioIn = make('is-in', '0px 0px -10% 0px');
    const ioSeen = make('is-seen', '0px 0px -5% 0px');
    targets.forEach((el) => ioIn.observe(el));
    stages.forEach((el) => ioSeen.observe(el));
  }

  /* ==========================================================================
     3. Скролл: --p, параллакс, активный раздел, шкала подъёма
     ========================================================================== */
  function scrollFx() {
    const climb = $('.climb');
    const climbbar = $('.climbbar');
    const stages = $$('.stage[data-n]');
    const links = [...$$('.climb__list a'), ...$$('.sheet__list a')];
    const percentEl = $('[data-climb]');
    const ghosts = $$('.ghost');
    const house = $('.hero__house');
    if (!stages.length) return;

    let ticking = false, lastP = -1, lastRp = -1, active = -1;
    let shown = +(percentEl ? percentEl.textContent : 0) || 0, raf = 0;

    const setPercent = (to) => {
      if (!percentEl) return;
      cancelAnimationFrame(raf);
      const from = shown, t0 = performance.now(), dur = reduced() ? 0 : 500;
      const tick = (now) => {
        const k = dur ? clamp((now - t0) / dur, 0, 1) : 1;
        shown = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
        percentEl.textContent = shown;
        if (k < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };

    const setActive = (i) => {
      const id = stages[i].id;
      links.forEach((a) => {
        const on = a.getAttribute('href') === '#' + id;
        a.classList.toggle('is-active', on);
        if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      });
    };

    const update = () => {
      ticking = false;
      const vh = innerHeight;
      const sy = scrollY;
      const max = Math.max(1, root.scrollHeight - vh);
      const p = clamp(sy / max, 0, 1);

      if (Math.abs(p - lastP) > 0.0005) {
        root.style.setProperty('--p', p.toFixed(4));
        lastP = p;
      }

      // активная секция и прогресс маркера по реальным позициям секций
      const probe = vh * 0.45;
      const tops = stages.map((s) => s.getBoundingClientRect().top);
      let idx = 0;
      tops.forEach((t, i) => { if (t <= probe) idx = i; });
      if (p > 0.995) idx = stages.length - 1;

      let rp;
      if (idx >= stages.length - 1) rp = 1;
      else rp = (idx + clamp((probe - tops[idx]) / (tops[idx + 1] - tops[idx]), 0, 1)) / (stages.length - 1);

      if (Math.abs(rp - lastRp) > 0.0005) {
        const v = rp.toFixed(4);
        if (climb) climb.style.setProperty('--p', v);
        if (climbbar) climbbar.style.setProperty('--p', v);
        setPercent(Math.round(rp * 100));
        lastRp = rp;
      }
      if (idx !== active) { active = idx; setActive(idx); }

      // параллакс
      if (!reduced()) {
        ghosts.forEach((g) => {
          const r = g.parentElement.getBoundingClientRect();
          if (r.bottom < -300 || r.top > vh + 300) return;
          g.style.setProperty('--gy', clamp(-r.top * 0.18, -160, 420).toFixed(1));
        });
        if (house && sy < vh * 1.3) house.style.setProperty('--hy', (sy * 0.22).toFixed(1));
      }
    };

    const request = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    addEventListener('scroll', request, { passive: true });
    addEventListener('resize', request);
    addEventListener('load', request);
    update();
  }

  /* ==========================================================================
     4. Меню, плавные переходы по якорям, свайп-закрытие
     ========================================================================== */
  function menuAndAnchors() {
    const burger = $('.burger');
    const sheet = $('#sheet');

    const setOpen = (open) => {
      if (!burger || !sheet) return;
      burger.setAttribute('aria-expanded', String(open));
      burger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
      sheet.classList.toggle('is-open', open);
      sheet.setAttribute('aria-hidden', String(!open));
      body.classList.toggle('menu-open', open);
    };
    const isOpen = () => !!sheet && sheet.classList.contains('is-open');

    if (burger && sheet) {
      burger.addEventListener('click', () => setOpen(!isOpen()));
      addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) { setOpen(false); burger.focus(); } });
      addEventListener('resize', () => { if (innerWidth > 900 && isOpen()) setOpen(false); });
      onSwipe(sheet, (dir) => { if (dir === 'up') setOpen(false); });
    }

    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute('href').slice(1);
      const target = id && document.getElementById(id);
      if (!target) return;
      e.preventDefault();
      const wasOpen = isOpen();
      if (wasOpen) setOpen(false);
      const go = () => {
        target.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
        history.replaceState(null, '', '#' + id);
        target.setAttribute('tabindex', '-1');
        target.focus({ preventScroll: true });
      };
      if (wasOpen) setTimeout(go, 60); else go();
    });
  }

  /* ==========================================================================
     5. Курсор (точка + кольцо)
     ========================================================================== */
  function cursor() {
    const c = $('.cursor');
    if (!c || !finePointer.matches) return;
    const dot = $('.cursor__dot', c);
    const ring = $('.cursor__ring', c);
    const HOVER = 'a, button, label, summary, [data-magnetic]';
    const FIELD = 'input:not([type="checkbox"]):not([type="radio"]), select, textarea';

    root.classList.add('has-cursor');
    c.style.opacity = '0';
    c.style.transition = 'opacity .25s';

    let x = -100, y = -100, rx = -100, ry = -100, seen = false, running = false;

    const render = () => {
      rx += (x - rx) * 0.2;
      ry += (y - ry) * 0.2;
      ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
      if (Math.abs(x - rx) > 0.1 || Math.abs(y - ry) > 0.1) requestAnimationFrame(render);
      else running = false;
    };
    const kick = () => { if (!running) { running = true; requestAnimationFrame(render); } };

    addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      x = e.clientX; y = e.clientY;
      dot.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      if (!seen) { seen = true; rx = x; ry = y; }
      const t = e.target instanceof Element ? e.target : null;
      c.style.opacity = t && t.closest(FIELD) ? '0' : '1';
      c.classList.toggle('is-hover', !!(t && t.closest(HOVER)));
      kick();
    }, { passive: true });

    addEventListener('pointerdown', () => c.classList.add('is-down'));
    addEventListener('pointerup', () => c.classList.remove('is-down'));
    root.addEventListener('mouseleave', () => { c.style.opacity = '0'; });
    root.addEventListener('mouseenter', () => { if (seen) c.style.opacity = '1'; });
  }

  /* ==========================================================================
     6. Кнопки: подсветка под курсором + магнитный эффект
     ========================================================================== */
  function buttons() {
    const canPull = finePointer.matches && !reduced();
    $$('.btn').forEach((btn) => {
      btn.addEventListener('pointermove', (e) => {
        const r = btn.getBoundingClientRect();
        btn.style.setProperty('--x', `${e.clientX - r.left}px`);
        btn.style.setProperty('--y', `${e.clientY - r.top}px`);
        if (canPull && btn.hasAttribute('data-magnetic')) {
          const curX = parseFloat(btn.style.getPropertyValue('--mx')) || 0;
          const curY = parseFloat(btn.style.getPropertyValue('--my')) || 0;
          const cx = r.left + r.width / 2 - curX;
          const cy = r.top + r.height / 2 - curY;
          btn.style.setProperty('--mx', `${((e.clientX - cx) * 0.25).toFixed(1)}px`);
          btn.style.setProperty('--my', `${((e.clientY - cy) * 0.35).toFixed(1)}px`);
        }
      });
      btn.addEventListener('pointerleave', () => {
        btn.style.setProperty('--mx', '0px');
        btn.style.setProperty('--my', '0px');
      });
    });
  }

  /* ==========================================================================
     7. Ссылки WhatsApp с готовым текстом ([data-wa="текст"])
     ========================================================================== */
  function whatsappLinks() {
    $$('a[data-wa]').forEach((a) => { a.href = waLink(a.dataset.wa); });
  }

  /* ==========================================================================
     8. Калькулятор стоимости
     ========================================================================== */
  function calculator() {
    const form = $('[data-calc]');
    if (!form) return;
    const totalEl = $('[data-total]', form);
    const rowsEl = $('[data-rows]', form);
    const rateEl = $('[data-rate]', form);
    const prepayEl = $('[data-prepay]', form);
    const input = form.elements.nights;
    const P = CONFIG.price;

    const nightsVal = () => {
      const n = parseInt(input.value, 10);
      return clamp(Number.isNaN(n) ? 1 : n, +input.min, +input.max);
    };

    const update = (initial = false) => {
      const nights = nightsVal();
      const rate = nights >= 2 ? P.fromTwo : P.one;
      const total = rate * nights;
      const saving = (P.one - rate) * nights;

      rateEl.textContent = rub(rate);
      prepayEl.textContent = rub(Math.round(total * P.prepay));

      const text = rub(total);
      if (totalEl.textContent !== text) {
        totalEl.textContent = text;
        if (!initial) {
          totalEl.classList.remove('is-bump');
          void totalEl.offsetWidth;
          totalEl.classList.add('is-bump');
        }
      }

      const rows = [[`Проживание · ${nights} × ${fmt.format(rate)}`, rub(total)]];
      if (saving > 0) rows.push(['Выгода от двух суток', `−${rub(saving)}`]);
      rowsEl.replaceChildren(...rows.map(([label, sum]) => {
        const li = document.createElement('li');
        const a = document.createElement('span');
        const b = document.createElement('span');
        a.textContent = label;
        b.textContent = sum;
        li.append(a, b);
        return li;
      }));

      const st = $('.stepper', form);
      const [minus, plus] = $$('button', st);
      minus.disabled = nights <= +input.min;
      plus.disabled = nights >= +input.max;
    };

    $('.stepper', form).addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-step]');
      if (!btn) return;
      input.value = clamp(nightsVal() + +btn.dataset.step, +input.min, +input.max);
      update();
    });
    form.addEventListener('input', () => update());
    form.addEventListener('change', () => { input.value = nightsVal(); update(); });
    form.addEventListener('submit', (e) => e.preventDefault());
    update(true);
  }

  /* ==========================================================================
     9. Заявка: собираем сообщение → копируем → открываем WhatsApp
     ========================================================================== */
  function requestForm() {
    const form = $('[data-request]');
    if (!form) return;
    const status = $('.request__status', form);
    const inEl = form.elements['in'];
    const outEl = form.elements['out'];
    const guestsEl = form.elements.guests;

    const iso = (d) => {
      const p = (n) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    };
    const today = iso(new Date());
    inEl.min = today;
    outEl.min = today;

    inEl.addEventListener('change', () => {
      if (!inEl.value) { outEl.min = today; return; }
      const d = new Date(inEl.value + 'T00:00');
      d.setDate(d.getDate() + 1);
      outEl.min = iso(d);
      if (outEl.value && outEl.value <= inEl.value) outEl.value = '';
    });

    const setStatus = (text, isError = false) => {
      status.textContent = text;
      status.style.color = isError ? 'var(--warn)' : '';
    };
    const fmtDate = (v) => (v ? v.split('-').reverse().join('.') : '');

    const buildMessage = () => {
      const name = form.elements.name.value.trim();
      const guests = clamp(parseInt(guestsEl.value, 10) || 1, +guestsEl.min, +guestsEl.max);
      const lines = [`Здравствуйте! Хочу забронировать шале ${CONFIG.brand}.`];
      if (name) lines.push(`Имя: ${name}`);
      if (inEl.value) lines.push(`Заезд: ${fmtDate(inEl.value)}`);
      if (outEl.value) lines.push(`Выезд: ${fmtDate(outEl.value)}`);
      lines.push(`Гостей: ${guests}`);
      lines.push('Подскажите, пожалуйста, свободны ли эти даты?');
      return lines.join('\n');
    };

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (inEl.value && outEl.value && outEl.value <= inEl.value) {
        setStatus('Дата выезда должна быть позже даты заезда.', true);
        outEl.focus();
        return;
      }
      const msg = buildMessage();
      // копирование и открытие вкладки запускаем синхронно, пока жив жест пользователя
      const copying = copyText(msg);
      window.open(waLink(msg), '_blank', 'noopener');
      const ok = await copying;
      setStatus(ok
        ? 'Сообщение скопировано, WhatsApp открыт. Если текст не подставился сам, вставьте его в чат и нажмите «Отправить».'
        : `Не удалось скопировать автоматически. Отправьте в WhatsApp вручную:\n${msg}`);
    });
  }

  /* ==========================================================================
     10. Кнопки «Копировать» ([data-copy="#selector"])
     ========================================================================== */
  function copyButtons() {
    $$('[data-copy]').forEach((btn) => {
      const original = btn.textContent;
      btn.addEventListener('click', async () => {
        const src = $(btn.dataset.copy);
        if (!src) return;
        const ok = await copyText(src.textContent.trim());
        btn.textContent = ok ? 'Скопировано' : 'Не удалось';
        clearTimeout(btn._t);
        btn._t = setTimeout(() => { btn.textContent = original; }, 1800);
      });
    });
  }

  /* ==========================================================================
     11. Медиа: плавное появление фото, видео играет только в зоне видимости
     ========================================================================== */
  function media() {
    const save = navigator.connection && navigator.connection.saveData;

    $$('.ph img').forEach((img) => {
      const ready = () => img.classList.add('is-ready');
      if (img.complete && img.naturalWidth) ready();
      else {
        img.addEventListener('load', ready, { once: true });
        img.addEventListener('error', ready, { once: true });
      }
    });

    const vids = $$('.ph video');
    if (!vids.length) return;

    const play = (v) => { const p = v.play(); if (p && p.catch) p.catch(() => {}); };
    const io = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        const v = e.target;
        if (e.isIntersecting && !reduced() && !save) {
          if (v.preload === 'none') v.preload = 'auto';
          v.classList.add('is-ready');
          play(v);
        } else v.pause();
      });
    }, { threshold: 0.25 }) : null;

    vids.forEach((v) => {
      v.muted = true; v.loop = true; v.playsInline = true;
      if (reduced() || save || !io) v.classList.add('is-ready'); // покажем постер
      if (io) io.observe(v);
    });
  }

  /* ==========================================================================
     12. Видео на главной (если есть .hero__video)
     ========================================================================== */
  function heroVideo() {
    const v = $('.hero__video');
    const stage = $('.stage--hero');
    if (!v || !stage) return;
    const save = navigator.connection && navigator.connection.saveData;

    if (reduced() || save) { v.removeAttribute('autoplay'); v.pause(); return; }

    v.muted = true;
    v.defaultMuted = true;
    v.setAttribute('playsinline', '');

    const tryPlay = () => { const p = v.play(); if (p && p.catch) p.catch(() => {}); };
    v.addEventListener('playing', () => stage.classList.add('has-video'));
    tryPlay();

    // если браузер заблокировал автозапуск (например, энергосбережение)
    const kick = () => {
      if (!v.paused) { cleanup(); return; }
      if (!document.hidden) tryPlay();
    };
    const evs = ['pointerdown', 'touchstart', 'keydown', 'scroll', 'mousemove'];
    const cleanup = () => evs.forEach((ev) => removeEventListener(ev, kick));
    evs.forEach((ev) => addEventListener(ev, kick, { passive: true }));

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => { if (e.isIntersecting) tryPlay(); else v.pause(); }, { threshold: 0.05 }).observe(stage);
    }
    document.addEventListener('visibilitychange', () => { if (document.hidden) v.pause(); else tryPlay(); });
  }

  /* ==========================================================================
     13. Старт: body.is-loaded запускает интро
     ========================================================================== */
  function boot() {
    const loaded = new Promise((res) => {
      if (document.readyState === 'complete') res();
      else addEventListener('load', res, { once: true });
    });
    const fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    const timeout = new Promise((res) => setTimeout(res, 2500));

    Promise.race([Promise.all([loaded, fonts]), timeout]).then(() => {
      requestAnimationFrame(() => requestAnimationFrame(() => body.classList.add('is-loaded')));
    });
    // предохранитель: даже при сбое сайт не останется скрытым
    setTimeout(() => body.classList.add('is-loaded'), 4000);
  }

  /* ---------- Запуск ---------- */
  boot(); // первым: что бы ни упало ниже, сайт всё равно покажется
  safe('split', splitHeadings);
  safe('reveals', reveals);
  safe('scroll', scrollFx);
  safe('menu', menuAndAnchors);
  safe('cursor', cursor);
  safe('buttons', buttons);
  safe('whatsapp', whatsappLinks);
  safe('calculator', calculator);
  safe('request', requestForm);
  safe('copy', copyButtons);
  safe('media', media);
  safe('hero-video', heroVideo);
})();