/* ==========================================================================
   Portfolio interactions (index.html)
   Plain JavaScript, no framework. Each feature is its own small function,
   called once at the bottom of the file. Read top to bottom:

     1. Smooth scrolling (Lenis)          7. Service tabs
     2. Loading screen: ink handwriting   8. Envelope of polaroids
     3. Hero video scrub                  9. Copy email + back to top
     4. Nav colour over the hero         10. Banker's lamp easter egg
     5. Nav "you are here" pill          11. Light / dark theme
     6. Mobile menu                      12. Scroll reveals + portrait tilt
   ========================================================================== */
(function () {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(pointer: fine)').matches;

  /* ---------------------------------------------------------------- 1 ---
     Smooth wheel scrolling. Skipped for reduced motion. */
  function setupLenis() {
    if (reducedMotion || !window.Lenis) return;
    const lenis = new window.Lenis({ duration: 1.1, smoothWheel: true, easing: (t) => 1 - Math.pow(1 - t, 3) });
    const raf = (time) => { lenis.raf(time); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
    // Anchor links (#pf-work etc.) scroll smoothly too
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const target = document.getElementById(a.getAttribute('href').slice(1));
      if (!target) return;
      e.preventDefault();
      lenis.scrollTo(target);
      history.replaceState(null, '', a.getAttribute('href'));
      if (target.id === 'pf-main' || target.tabIndex >= 0) target.focus({ preventScroll: true });
    });
    window.__lenis = lenis;
  }

  /* ---------------------------------------------------------------- 2 ---
     Loading screen. The wordmark is a drawn PNG, so it can't be "stroked".
     Instead: an invisible pen path (#pf-pen-word) is swept along the letters,
     and every ink pixel gets a timestamp for when the pen reaches it. The
     canvas then reveals pixels in that order, so the name appears to be
     written by hand while the letterforms stay exactly as drawn. */
  function setupLoader() {
    const loader = $('#pf-loader');
    const canvas = $('#pf-ink');
    const wordEl = $('#pf-pen-word');
    const dotEl = $('#pf-pen-dot');
    if (!loader || !canvas || !wordEl) return;

    const hide = () => {
      loader.classList.add('is-done');
      setTimeout(() => { loader.style.visibility = 'hidden'; }, 700);
    };

    const ctx = canvas.getContext('2d');
    const W = 945, H = 94, S = 2;               // artwork size, drawn at 2x
    const DUR = reducedMotion ? 0 : 2800;       // writing time in ms
    const DOT_AT = 0.9;                         // the i-dot is tapped in last
    const FEATHER = 0.015;                      // soft wet-ink edge

    // Cubic-bezier easing for the pen's speed (slow start, quick middle)
    const bezier = (x1, y1, x2, y2) => {
      const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
      const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
      const fx = (t) => ((ax * t + bx) * t + cx) * t;
      const dfx = (t) => (3 * ax * t + 2 * bx) * t + cx;
      return (x) => {
        let t = x;
        for (let k = 0; k < 6; k++) { const d = dfx(t); if (Math.abs(d) < 1e-6) break; t -= (fx(t) - x) / d; }
        t = clamp(t, 0, 1);
        return ((ay * t + by) * t + cy) * t;
      };
    };
    const easeWrite = bezier(0.32, 0.02, 0.18, 1);

    let artData = null, order = null;
    const art = new Image();

    // Build the per-pixel "when does the pen get here" map
    const build = () => {
      const src = document.createElement('canvas');
      src.width = W * S; src.height = H * S;
      const sctx = src.getContext('2d');
      sctx.drawImage(art, 0, 0, W * S, H * S);
      artData = sctx.getImageData(0, 0, W * S, H * S);

      const flat = document.createElement('canvas');
      flat.width = W; flat.height = H;
      const fctx = flat.getContext('2d');
      fctx.drawImage(art, 0, 0, W, H);
      const inkA = fctx.getImageData(0, 0, W, H).data;

      const N = W * H;
      const isInk = new Uint8Array(N);
      for (let k = 0; k < N; k++) isInk[k] = inkA[k * 4 + 3] > 60 ? 1 : 0;

      order = new Float32Array(N).fill(9);
      const scratch = document.createElement('canvas');
      scratch.width = W; scratch.height = H;
      const xc = scratch.getContext('2d');
      const wordPath = new Path2D(wordEl.getAttribute('d'));
      const dotPath = new Path2D(dotEl.getAttribute('d'));
      const WL = wordEl.getTotalLength(), DL = dotEl.getTotalLength();
      const STEPS = 210;
      xc.lineCap = 'round'; xc.lineJoin = 'round'; xc.strokeStyle = '#000';
      for (let s = 1; s <= STEPS; s++) {
        const p = s / STEPS;
        const wp = Math.min(1, p / DOT_AT), dp = Math.max(0, (p - DOT_AT) / (1 - DOT_AT));
        xc.clearRect(0, 0, W, H);
        xc.lineWidth = 15; xc.setLineDash([WL * wp, WL]); xc.stroke(wordPath);
        if (dp > 0) { xc.lineWidth = 13; xc.setLineDash([DL * dp, DL]); xc.stroke(dotPath); }
        const cd = xc.getImageData(0, 0, W, H).data;
        for (let k = 0; k < N; k++) if (isInk[k] && order[k] > 1 && cd[k * 4 + 3] > 30) order[k] = p;
      }
      // Spread timings into thick strokes and loops the narrow pen missed
      for (let pass = 0; pass < 90; pass++) {
        let changed = 0;
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            const k = y * W + x;
            if (!isInk[k] || order[k] <= 1) continue;
            let best = 9;
            for (let dy = -1; dy <= 1; dy++) {
              const ny = y + dy; if (ny < 0 || ny >= H) continue;
              for (let dx = -1; dx <= 1; dx++) {
                const nx = x + dx; if (nx < 0 || nx >= W) continue;
                const o = order[ny * W + nx];
                if (o <= 1 && o < best) best = o;
              }
            }
            if (best <= 1) { order[k] = Math.min(1, best + 0.0025); changed++; }
          }
        }
        if (!changed) break;
      }
      for (let k = 0; k < N; k++) if (order[k] > 1) order[k] = 1;
    };

    const out = ctx.createImageData(W * S, H * S);
    const draw = (p) => {
      const cut = p * (1 + FEATHER);
      const a = artData.data, o = out.data;
      for (let y = 0; y < H * S; y++) {
        const orow = (y >> 1) * W;
        for (let x = 0; x < W * S; x++) {
          const i4 = (y * W * S + x) * 4;
          const m = clamp((cut - order[orow + (x >> 1)]) / FEATHER, 0, 1);
          o[i4] = a[i4]; o[i4 + 1] = a[i4 + 1]; o[i4 + 2] = a[i4 + 2]; o[i4 + 3] = a[i4 + 3] * m;
        }
      }
      ctx.putImageData(out, 0, 0);
    };

    art.onload = () => {
      try { build(); } catch (e) { hide(); return; }
      draw(0);
      const t0 = performance.now();
      const step = (now) => {
        const p = DUR ? Math.min(1, (now - t0) / DUR) : 1;
        draw(p < 1 ? easeWrite(p) : 1);
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      setTimeout(hide, DUR + 620);
    };
    art.onerror = hide;
    setTimeout(() => { art.src = 'assets/img/maria-script.png'; }, 260);
  }

  /* ---------------------------------------------------------------- 3 ---
     Hero: the wildflower clip is scrubbed by scroll position instead of
     playing on its own. The hero section grows to 320vh so there is room
     to scroll through it; the stage inside stays pinned (position: sticky). */
  function setupHeroScrub() {
    const section = $('#pf-hero');
    const video = $('#pf-hero-video');
    const copy = $('#pf-hero-copy');
    const cue = $('#pf-scroll-cue');
    if (!section || !video) return;

    let duration = 0, current = 0;
    const progress = () => {
      const total = section.offsetHeight - window.innerHeight;
      return total > 0 ? clamp(-section.getBoundingClientRect().top / total, 0, 1) : 0;
    };
    const paint = (p) => {
      // Copy holds through the first stretch, then lifts and fades as the sky turns
      const out = clamp((p - 0.42) / 0.44, 0, 1);
      if (copy) { copy.style.opacity = String(1 - out); copy.style.transform = 'translateY(' + (-70 * out) + 'px)'; }
      if (cue) cue.style.opacity = String(clamp(1 - p * 5, 0, 1));
      video.style.transform = 'scale(' + (1 + p * 0.07) + ')';
    };

    video.addEventListener('loadedmetadata', () => {
      duration = video.duration || 0;
      if (duration) { section.style.height = '320vh'; video.classList.add('is-ready'); }
    });
    video.addEventListener('error', () => { section.style.height = '100vh'; });

    // Seeking needs the whole file; loading it as a blob makes scrubbing
    // reliable on hosts that ignore HTTP range requests.
    const src = video.dataset.src;
    fetch(src).then((r) => r.blob()).then((blob) => {
      video.src = URL.createObjectURL(new Blob([blob], { type: 'video/mp4' }));
      video.load();
    }).catch(() => { video.src = src; });
    video.pause();

    const tick = () => {
      current += (progress() - current) * (reducedMotion ? 1 : 0.12);  // ease toward the scroll position
      if (duration) {
        const t = clamp(current * duration, 0, duration - 0.05);
        if (Math.abs(video.currentTime - t) > 0.02) { try { video.currentTime = t; } catch (e) {} }
      }
      paint(current);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ---------------------------------------------------------------- 4 ---
     Nav reads cream over the dark hero, then switches to the page colours. */
  function setupNavOverHero() {
    const nav = $('#pf-nav');
    const hero = $('#pf-hero');
    if (!nav || !hero) return;
    let last = null;
    const sync = () => {
      const over = hero.getBoundingClientRect().bottom > nav.offsetHeight;
      if (over !== last) { last = over; nav.classList.toggle('is-over-hero', over); }
      requestAnimationFrame(sync);
    };
    requestAnimationFrame(sync);
  }

  /* ---------------------------------------------------------------- 5 ---
     A soft pill slides behind the nav link for the section on screen. */
  function setupNavIndicator() {
    const ind = $('#pf-nav-ind');
    const links = $$('#pf-nav [data-nav-link]');
    if (!ind || !links.length) return;
    if (reducedMotion) ind.style.transition = 'none';
    let last;
    const sync = () => {
      const mid = window.innerHeight * 0.45;
      let active = null;
      links.forEach((a) => {
        const sec = document.getElementById(a.dataset.navLink);
        if (!sec) return;
        const r = sec.getBoundingClientRect();
        if (r.top <= mid && r.bottom > mid) active = a;
      });
      if (active && !active.offsetWidth) active = null;   // hidden on mobile
      if (active !== last) {
        last = active;
        links.forEach((a) => a.toggleAttribute('aria-current', a === active));
        if (!active) ind.style.opacity = '0';
        else {
          ind.style.opacity = '1';
          ind.style.transform = 'translateX(' + (active.offsetLeft - 10) + 'px) scaleX(' + (active.offsetWidth + 20) + ')';
        }
      }
      requestAnimationFrame(sync);
    };
    requestAnimationFrame(sync);
  }

  /* ---------------------------------------------------------------- 6 --- */
  function setupMobileMenu() {
    const nav = $('#pf-nav');
    const btn = $('#pf-menu-btn');
    const menu = $('#pf-mobile-menu');
    if (!nav || !btn || !menu) return;
    const set = (open) => {
      nav.classList.toggle('is-menu-open', open);
      btn.setAttribute('aria-expanded', String(open));
      btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      menu.setAttribute('aria-hidden', String(!open));
    };
    btn.addEventListener('click', () => set(btn.getAttribute('aria-expanded') !== 'true'));
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && btn.getAttribute('aria-expanded') === 'true') { set(false); btn.focus(); }
    });
    matchMedia('(max-width: 1000px)').addEventListener('change', (e) => { if (!e.matches) set(false); });
  }

  /* ---------------------------------------------------------------- 7 ---
     Accessible tabs: click, or arrow keys / Home / End when focused. */
  function setupTabs() {
    const tabs = $$('#pf-services [role="tab"]');
    if (!tabs.length) return;
    const select = (i, focus) => {
      tabs.forEach((t, k) => {
        const on = k === i;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
      });
      if (focus) tabs[i].focus();
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(i));
      t.addEventListener('keydown', (e) => {
        const n = tabs.length;
        let k = i;
        if (e.key === 'ArrowRight') k = (i + 1) % n;
        else if (e.key === 'ArrowLeft') k = (i + n - 1) % n;
        else if (e.key === 'Home') k = 0;
        else if (e.key === 'End') k = n - 1;
        else return;
        e.preventDefault();
        select(k, true);
      });
    });
  }

  /* ---------------------------------------------------------------- 8 ---
     Envelope. Pull the wax seal down (or click it, or press the caption).
     Opening runs in four beats:
       1. the seal lifts off,
       2. the top flap swings open on its hinge,
       3. the polaroids float up out of the envelope, middle one first,
       4. they drift apart into a fan, and you can drag them anywhere.
     Closing plays it backwards. The CSS holds every position; this code only
     adds classes in order and sets each card's delays. */
  function setupEnvelope() {
    const rise = $('#pf-env-rise');
    const envelope = $('.envelope');
    const seal = $('.env-seal');
    const caption = $('.env-caption');
    const status = $('#pf-env-status');
    if (!envelope || !seal || !caption) return;

    const cards = $$('.polaroid', envelope);
    // Order the cards leave in: from the middle outward
    const OUT_ORDER = ['moldova', 'comics', 'coffee', 'watercolor', 'bay'];
    const STATUS = 'Envelope opened. Photos: Watercolours on weekends; Ten years in comics before pixels; Born in Moldova; Iced americanos, always; Lives in the Bay Area.';
    // Timings in ms (all zero for reduced motion)
    const m = reducedMotion ? 0 : 1;
    const SEAL = 240 * m, FLAP = 650 * m, STAGGER = 80 * m, RISE = 950 * m, DRIFT_AFTER = 220 * m;

    let phase = 'closed';           // closed → opening → open → closing → closed
    let timers = [];
    const later = (ms, fn) => { timers.push(setTimeout(fn, ms)); };

    const setDelays = (opening) => {
      cards.forEach((card) => {
        const i = OUT_ORDER.indexOf(card.dataset.card);
        if (opening) {
          // rise first, then drift sideways: the path curves like something floating
          card.style.setProperty('--rise-delay', (i * STAGGER) + 'ms');
          card.style.setProperty('--drift-delay', (i * STAGGER + DRIFT_AFTER) + 'ms');
        } else {
          // gather in first, then sink, outer cards first
          const j = OUT_ORDER.length - 1 - i;
          card.style.setProperty('--drift-delay', (j * STAGGER * 0.6) + 'ms');
          card.style.setProperty('--rise-delay', (j * STAGGER * 0.6 + DRIFT_AFTER) + 'ms');
        }
      });
    };

    const setCaption = (open) => {
      caption.textContent = open ? 'tap to re-seal' : 'pull the seal ↓';
      caption.setAttribute('aria-label', open ? 'Re-seal the envelope' : 'Pull the seal to open the envelope');
      caption.setAttribute('aria-expanded', String(open));
    };

    function open() {
      if (phase !== 'closed') return;
      phase = 'opening';
      seal.classList.add('is-broken');
      seal.style.transform = '';
      setCaption(true);
      setDelays(true);
      later(SEAL, () => envelope.classList.add('is-open'));                        // flap starts to swing
      later(SEAL + FLAP / 2, () => envelope.classList.add('flap-behind'));          // past upright: tuck it behind the cards
      later(SEAL + FLAP * 0.75, () => envelope.classList.add('is-out'));            // cards float out
      const done = SEAL + FLAP * 0.75 + (OUT_ORDER.length - 1) * STAGGER + DRIFT_AFTER + RISE;
      later(done, () => {
        phase = 'open';
        envelope.classList.add('is-open-done');
        cards.forEach((c) => c.setAttribute('aria-hidden', 'false'));
        status.textContent = STATUS;
      });
    }

    function close() {
      if (phase !== 'open') return;
      phase = 'closing';
      timers.forEach(clearTimeout); timers = [];
      envelope.classList.remove('is-open-done');
      status.textContent = '';
      setCaption(false);
      setDelays(false);
      cards.forEach((c) => {
        c.style.setProperty('--dx', '0px'); c.style.setProperty('--dy', '0px');
        c.classList.remove('is-moved');
        c.setAttribute('aria-hidden', 'true');
      });
      envelope.classList.remove('is-out');                                          // cards gather and sink
      const sunk = (OUT_ORDER.length - 1) * STAGGER * 0.6 + DRIFT_AFTER + RISE * 0.7;
      later(sunk, () => envelope.classList.remove('is-open'));                      // flap swings shut
      later(sunk + FLAP / 2, () => envelope.classList.remove('flap-behind'));       // past upright: back over the pocket
      later(sunk + FLAP, () => { seal.classList.remove('is-broken'); phase = 'closed'; });
    }

    caption.addEventListener('click', () => (phase === 'open' ? close() : open()));

    // Seal: drag it down past 50px to break it, or just click it
    let sealDrag = null, sealMoved = false;
    seal.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || phase !== 'closed') return;
      e.preventDefault();
      sealDrag = { y: e.clientY, pull: 0 }; sealMoved = false;
      seal.setPointerCapture(e.pointerId);
      seal.classList.add('is-dragging');
    });
    seal.addEventListener('pointermove', (e) => {
      if (!sealDrag) return;
      const dy = e.clientY - sealDrag.y;
      if (Math.abs(dy) > 3) sealMoved = true;
      sealDrag.pull = clamp(dy, 0, 130);
      seal.style.transform = 'translateY(' + sealDrag.pull + 'px) rotate(' + (sealDrag.pull * 0.45) + 'deg)';
    });
    const sealUp = () => {
      if (!sealDrag) return;
      const pulled = sealDrag.pull;
      sealDrag = null;
      seal.classList.remove('is-dragging');
      if (pulled > 50) open(); else seal.style.transform = '';                     // springs back if not pulled far enough
      setTimeout(() => { sealMoved = false; }, 60);
    };
    seal.addEventListener('pointerup', sealUp);
    seal.addEventListener('pointercancel', sealUp);
    seal.addEventListener('click', () => { if (!sealMoved) open(); });

    // Polaroids: drag anywhere once they're out
    cards.forEach((card) => {
      let drag = null;
      card.addEventListener('pointerdown', (e) => {
        if (phase !== 'open' || e.button !== 0) return;
        e.preventDefault();
        drag = {
          sx: e.clientX, sy: e.clientY,
          ox: parseFloat(card.style.getPropertyValue('--dx')) || 0,
          oy: parseFloat(card.style.getPropertyValue('--dy')) || 0,
        };
        card.setPointerCapture(e.pointerId);
        card.classList.add('is-held', 'is-moved');
      });
      card.addEventListener('pointermove', (e) => {
        if (!drag) return;
        card.style.setProperty('--dx', Math.round(drag.ox + e.clientX - drag.sx) + 'px');
        card.style.setProperty('--dy', Math.round(drag.oy + e.clientY - drag.sy) + 'px');
      });
      const up = () => { drag = null; card.classList.remove('is-held'); };
      card.addEventListener('pointerup', up);
      card.addEventListener('pointercancel', up);
    });

    // Entrance: the whole envelope drops in once it is 80% up the screen
    if (rise && !reducedMotion) {
      const check = () => {
        const top = rise.getBoundingClientRect().top;
        const vh = window.innerHeight;
        if (top < vh * 0.8) rise.classList.add('is-in');
        else if (top > vh) rise.classList.remove('is-in');  // replays if you scroll back up
      };
      window.addEventListener('scroll', check, { passive: true });
      check();
    }
  }

  /* ---------------------------------------------------------------- 9 --- */
  function setupContact() {
    const btn = $('#pf-copy-email');
    const label = $('.copy-label', btn);
    const status = $('#pf-copy-status');
    let timer;
    if (btn) btn.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText('mariasweeneyart@gmail.com'); } catch (e) {}
      btn.classList.add('is-copied');
      label.textContent = 'Copied!';
      status.textContent = 'Email address copied to clipboard';
      clearTimeout(timer);
      timer = setTimeout(() => {
        btn.classList.remove('is-copied');
        label.textContent = 'mariasweeneyart@gmail.com';
        status.textContent = '';
      }, 1800);
    });
    const top = $('#pf-to-top');
    if (top) top.addEventListener('click', () => {
      if (window.__lenis) window.__lenis.scrollTo(0); else window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
      const skip = $('.skip-link'); if (skip) skip.focus({ preventScroll: true });
    });
  }

  /* --------------------------------------------------------------- 10 ---
     Banker's lamp: a hidden drawing in the contact section that only shows
     inside a circle of lamplight that follows the pointer. */
  function setupLamp() {
    const sec = $('#pf-contact');
    const stage = $('#pf-lamp-stage');
    const btn = $('#pf-lamp-btn');
    if (!sec || !stage || !btn) return;
    let on = false, pointed = false;
    const setMask = (m) => { stage.style.maskImage = m; stage.style.webkitMaskImage = m; };
    btn.addEventListener('click', () => {
      on = !on;
      stage.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', String(on));
      btn.setAttribute('aria-label', on ? "Turn off the banker's lamp" : "Turn on the banker's lamp");
      if (on && !pointed) setMask('none');
    });
    sec.addEventListener('pointermove', (e) => {
      if (!on) return;
      pointed = true;
      const r = sec.getBoundingClientRect();
      setMask('radial-gradient(circle 150px at ' + Math.round(e.clientX - r.left) + 'px ' + Math.round(e.clientY - r.top) + 'px, #000 0%, #000 44%, rgba(0,0,0,0) 78%)');
    });
    sec.addEventListener('pointerleave', () => { if (on) setMask('none'); });
  }

  /* --------------------------------------------------------------- 11 ---
     Theme toggle. The new background wipes out in a circle from the button,
     then the real theme switches underneath and the wipe fades away. */
  function setupTheme() {
    const btn = $('#pf-theme-btn');
    if (!btn) return;
    const root = document.documentElement;
    const label = () => {
      const dark = root.getAttribute('data-pf-theme') === 'dark';
      const text = dark ? 'Switch to light mode' : 'Switch to dark mode';
      btn.setAttribute('aria-label', text); btn.title = text;
    };
    const apply = (theme) => { root.setAttribute('data-pf-theme', theme); label(); };
    label();
    btn.addEventListener('click', () => {
      const next = root.getAttribute('data-pf-theme') === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('pf-theme', next); } catch (e) {}
      if (reducedMotion) { apply(next); return; }
      const r = btn.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const radius = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)));
      const at = 'px at ' + x.toFixed(1) + 'px ' + y.toFixed(1) + 'px)';
      const veil = document.createElement('div');
      veil.className = 'theme-veil';
      veil.setAttribute('aria-hidden', 'true');
      veil.style.background = next === 'dark' ? '#191310' : '#F5EFE6';
      veil.style.clipPath = 'circle(0' + at;
      document.body.appendChild(veil);
      veil.getBoundingClientRect();                 // commit the start state
      veil.style.transition = 'clip-path .42s var(--ease-out)';
      veil.style.clipPath = 'circle(' + radius + at;
      setTimeout(() => {
        apply(next);
        veil.style.transition = 'opacity .26s var(--ease-out)';
        veil.style.opacity = '0';
        setTimeout(() => veil.remove(), 300);
      }, 380);
    });
  }

  /* --------------------------------------------------------------- 12 --- */
  function setupReveals() {
    const items = $$('[data-reveal]');
    if (!('IntersectionObserver' in window)) { items.forEach((el) => el.classList.add('is-in')); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) { entry.target.classList.add('is-in'); io.unobserve(entry.target); }
      });
    }, { threshold: 0.15 });
    items.forEach((el) => io.observe(el));
  }

  // The portrait leans gently toward the pointer (mouse/trackpad only)
  function setupPortraitTilt() {
    const well = $('#pf-about-photo-well');
    const scope = $('#pf-about-window');
    if (!well || !scope || reducedMotion || !finePointer) return;
    well.style.transition = 'transform .5s var(--ease-out)';
    let raf = 0;
    scope.addEventListener('pointermove', (e) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const r = scope.getBoundingClientRect();
        const nx = ((e.clientX - r.left) / r.width - 0.5) * 2;
        const ny = ((e.clientY - r.top) / r.height - 0.5) * 2;
        well.style.transform = 'perspective(900px) rotateY(' + (nx * 5).toFixed(2) + 'deg) rotateX(' +
          (-ny * 3.4).toFixed(2) + 'deg) translate3d(' + (nx * 8).toFixed(1) + 'px,' + (ny * 5).toFixed(1) + 'px,0)';
      });
    });
    scope.addEventListener('pointerleave', () => { well.style.transform = 'none'; });
  }

  // ---------------------------------------------------------------- go
  setupLenis();
  setupLoader();
  setupHeroScrub();
  setupNavOverHero();
  setupNavIndicator();
  setupMobileMenu();
  setupTabs();
  setupEnvelope();
  setupContact();
  setupLamp();
  setupTheme();
  setupReveals();
  setupPortraitTilt();
})();
