const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

/* Glass sheen follows the cursor / touch */
document.querySelectorAll('.glass').forEach((el) => {
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    el.style.setProperty('--my', (e.clientY - r.top) + 'px');
  });
});

/* Footer year */
const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = new Date().getFullYear();

/* ============================================================
   NAVIGATION: liquid glass indicator (spring physics) + smooth scroll
   ============================================================ */
const nav = document.getElementById('nav');
const links = [...nav.querySelectorAll('a')];
const sections = links.map((a) => document.querySelector(a.getAttribute('href')));

/* The navbar itself never moves, only the glass indicator inside it */
nav.classList.remove('draggable', 'dragging');
nav.addEventListener('dragstart', (e) => e.preventDefault());

const pill = document.createElement('span');
pill.className = 'nav-glass';
const lens = document.createElement('span');
lens.className = 'lens';
lens.setAttribute('aria-hidden', 'true');
pill.appendChild(lens);
nav.prepend(pill);

/* A copy of the labels lives inside the glass and gets magnified,
   so the text looks refracted by the lens like iOS 26. */
const lensItems = links.map((a) => {
  const s = document.createElement('span');
  s.className = 'lens-item';
  s.textContent = a.textContent;
  lens.appendChild(s);
  return s;
});

function layoutLens() {
  lens.style.width = nav.scrollWidth + 'px';
  lens.style.height = nav.scrollHeight + 'px';
  links.forEach((a, k) => {
    const s = lensItems[k];
    s.style.left = a.offsetLeft + 'px';
    s.style.top = a.offsetTop + 'px';
    s.style.width = a.offsetWidth + 'px';
    s.style.height = a.offsetHeight + 'px';
    s.style.fontSize = getComputedStyle(a).fontSize;
  });
}

let current = -1;
let navLock = false;          // locks scroll detection while auto-scrolling
let pillDragging = false;     // true while the glass is being held

/* ---- spring physics ---- */
const mk = (v) => ({ x: v, v: 0, t: v });
const S = { x: mk(0), y: mk(0), w: mk(0), h: mk(0), m: mk(1.08), g: mk(0) };
const IDLE_MAG = 1.08, HOLD_MAG = 1.28;
let running = false, last = 0, holding = false;

const stepSpring = (s, k, c, dt) => {
  const a = (s.t - s.x) * k - s.v * c;
  s.v += a * dt;
  s.x += s.v * dt;
};
const settled = (s) => Math.abs(s.v) < 0.02 && Math.abs(s.t - s.x) < 0.02;

function render() {
  const stretch = reduce ? 0 : Math.min(Math.abs(S.x.v) * 0.07, 26);   // liquid stretch while moving
  const g = S.g.x;
  const w = S.w.x + stretch + g * 14;
  const h = S.h.x + g * 8;
  const x = S.x.x - stretch / 2 - g * 7;
  const y = S.y.x - g * 4;
  pill.style.width = w + 'px';
  pill.style.height = h + 'px';
  pill.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
  lens.style.transformOrigin = (x + w / 2) + 'px ' + (y + h / 2) + 'px';
  lens.style.transform = 'translate(' + (-x) + 'px,' + (-y) + 'px) scale(' + S.m.x.toFixed(4) + ')';

  /* hide the real label wherever the glass sits on top of it,
     so only the magnified copy inside the lens is visible there */
  links.forEach((a) => {
    const l = x - a.offsetLeft, r = l + w;
    let m = '';
    if (r > 0 && l < a.offsetWidth) {
      m = 'linear-gradient(90deg,#000 ' + (l - 2) + 'px,transparent ' + (l + 8) + 'px,transparent ' + (r - 8) + 'px,#000 ' + (r + 2) + 'px)';
    }
    a.style.webkitMaskImage = m;
    a.style.maskImage = m;
  });
}

function loop(ts) {
  const dt = Math.min((ts - last) / 1000, 1 / 30);
  last = ts;
  stepSpring(S.x, holding ? 520 : 210, holding ? 46 : 19, dt);
  stepSpring(S.y, 300, 30, dt);
  stepSpring(S.w, holding ? 420 : 230, holding ? 40 : 21, dt);
  stepSpring(S.h, 300, 30, dt);
  stepSpring(S.m, 260, 24, dt);
  stepSpring(S.g, 300, 22, dt);
  render();
  if (holding || ![S.x, S.y, S.w, S.h, S.m, S.g].every(settled)) {
    requestAnimationFrame(loop);
  } else {
    [S.x, S.y, S.w, S.h, S.m, S.g].forEach((s) => { s.x = s.t; s.v = 0; });
    render();
    running = false;
  }
}
function kick() {
  if (running) return;
  running = true;
  last = performance.now();
  requestAnimationFrame(loop);
}

function placePill(i, animate) {
  const a = links[i];
  if (!a) return;
  layoutLens();
  const first = !pill.classList.contains('on');
  S.x.t = a.offsetLeft; S.y.t = a.offsetTop; S.w.t = a.offsetWidth; S.h.t = a.offsetHeight;
  S.m.t = IDLE_MAG; S.g.t = 0;
  if (!animate || reduce || first) {
    [S.x, S.y, S.w, S.h, S.m, S.g].forEach((s) => { s.x = s.t; s.v = 0; });
    render();
  } else {
    kick();
  }
  pill.classList.add('on');
}

function setActive(i) {
  if (i === current) return;
  const first = current === -1;
  current = i;
  links.forEach((a, k) => a.classList.toggle('active', k === i));
  placePill(i, !first);

  if (nav.scrollWidth > nav.clientWidth) {
    const a = links[i];
    nav.scrollTo({
      left: a.offsetLeft - (nav.clientWidth - a.offsetWidth) / 2,
      behavior: reduce ? 'auto' : 'smooth'
    });
  }
}

function detectSection() {
  if (navLock || pillDragging) return;
  const probe = scrollY + innerHeight * 0.4;
  let idx = 0;
  sections.forEach((s, k) => {
    if (s && s.getBoundingClientRect().top + scrollY <= probe) idx = k;
  });
  if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) idx = sections.length - 1;
  setActive(idx);
}

/* Progress bar + section detection + timeline fill */
const bar = document.querySelector('.progress');
const timeline = document.querySelector('.timeline');
let ticking = false;

function frameUpdate() {
  ticking = false;
  const h = document.documentElement;
  const max = h.scrollHeight - h.clientHeight;
  if (bar) bar.style.transform = 'scaleX(' + (max > 0 ? scrollY / max : 0) + ')';
  if (timeline) {
    const r = timeline.getBoundingClientRect();
    const p = Math.min(Math.max((innerHeight * 0.62 - r.top) / r.height, 0), 1);
    timeline.style.setProperty('--tp', p.toFixed(4));
  }
  detectSection();
}
function onScroll() {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(frameUpdate);
}

addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', () => { placePill(Math.max(current, 0), false); onScroll(); });
addEventListener('load', () => { placePill(Math.max(current, 0), false); onScroll(); });
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => placePill(Math.max(current, 0), false));
}
frameUpdate();

/* Smooth scroll */
let scrollRaf = null;
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function cancelScroll() {
  if (scrollRaf) { cancelAnimationFrame(scrollRaf); scrollRaf = null; }
  if (navLock) { navLock = false; onScroll(); }
}
['wheel', 'touchstart', 'keydown'].forEach((ev) =>
  addEventListener(ev, cancelScroll, { passive: true })
);

function smoothTo(targetY) {
  cancelScroll();
  const max = document.documentElement.scrollHeight - innerHeight;
  targetY = Math.max(0, Math.min(targetY, max));
  const startY = scrollY;
  const dist = targetY - startY;
  if (Math.abs(dist) < 2) return;
  if (reduce) { scrollTo({ top: targetY, behavior: 'instant' }); return; }

  navLock = true;
  const dur = Math.min(1300, Math.max(700, Math.abs(dist) * 0.5));
  let t0 = null;
  const step = (ts) => {
    if (t0 === null) t0 = ts;
    const p = Math.min((ts - t0) / dur, 1);
    scrollTo({ top: startY + dist * easeInOutCubic(p), behavior: 'instant' });
    if (p < 1) {
      scrollRaf = requestAnimationFrame(step);
    } else {
      scrollRaf = null;
      navLock = false;
      onScroll();
    }
  };
  scrollRaf = requestAnimationFrame(step);
}

document.querySelectorAll('a[href^="#"]').forEach((a) => {
  const id = a.getAttribute('href');
  if (id.length < 2) return;
  const target = document.querySelector(id);
  if (!target) return;
  a.addEventListener('click', (e) => {
    e.preventDefault();
    smoothTo(target.getBoundingClientRect().top + scrollY);
    const idx = sections.indexOf(target);
    if (idx >= 0) setActive(idx);
    history.replaceState(null, '', id);
  });
});

/* ============================================================
   HOLD & DRAG the glass indicator
   - Mouse: press and drag. Touch: press and hold briefly, then drag.
   - On release it snaps to the nearest menu item and jumps to that section.
   ============================================================ */
(function () {
  const HOLD_MS = 280;
  const SLOP = 5;
  const html = document.documentElement;
  let st = null;
  let swallowClick = false;

  const navX = (clientX) => clientX - nav.getBoundingClientRect().left + nav.scrollLeft - nav.clientLeft;

  function overPill(e) {
    if (!pill.classList.contains('on')) return false;
    const r = pill.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  }

  function nearest(centerX) {
    let best = 0, bestD = Infinity;
    links.forEach((a, k) => {
      const d = Math.abs(a.offsetLeft + a.offsetWidth / 2 - centerX);
      if (d < bestD) { bestD = d; best = k; }
    });
    return best;
  }

  const showActive = (i) => links.forEach((a, k) => a.classList.toggle('active', k === i));

  function begin() {
    if (!st || st.active) return;
    st.active = true;
    clearTimeout(st.timer);
    pillDragging = true;
    holding = true;
    S.m.t = HOLD_MAG;
    S.g.t = 1;
    pill.classList.add('holding');
    nav.classList.add('pill-held');
    html.classList.add('is-dragging');
    const sel = getSelection();
    if (sel) sel.removeAllRanges();
    if (st.touch && navigator.vibrate) navigator.vibrate(12);
    kick();
  }

  function move() {
    const first = links[0], lastLink = links[links.length - 1];
    const minX = first.offsetLeft;
    const maxEdge = lastLink.offsetLeft + lastLink.offsetWidth;
    let w = S.w.t;
    let x = navX(st.ex) - st.grab;
    x = Math.max(minX, Math.min(x, maxEdge - w));
    const k = nearest(x + w / 2);
    const a = links[k];
    st.near = k;
    w = a.offsetWidth;
    x = Math.max(minX, Math.min(x, maxEdge - w));
    S.x.t = x; S.w.t = w; S.h.t = a.offsetHeight; S.y.t = a.offsetTop;
    showActive(k);
  }

  nav.addEventListener('pointerdown', (e) => {
    if (st) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!overPill(e)) return;
    const pr = pill.getBoundingClientRect();
    st = {
      id: e.pointerId, touch: e.pointerType === 'touch',
      cx: e.clientX, cy: e.clientY, ex: e.clientX,
      grab: navX(e.clientX) - (pr.left - nav.getBoundingClientRect().left + nav.scrollLeft - nav.clientLeft),
      active: false, timer: null, near: Math.max(current, 0)
    };
    if (st.touch) st.timer = setTimeout(begin, HOLD_MS);
  });

  nav.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || st) return;
    nav.classList.toggle('over-pill', overPill(e));
  }, { passive: true });
  nav.addEventListener('pointerleave', () => nav.classList.remove('over-pill'));

  addEventListener('pointermove', (e) => {
    if (!st || e.pointerId !== st.id) return;
    st.ex = e.clientX;
    if (!st.active) {
      const dist = Math.hypot(e.clientX - st.cx, e.clientY - st.cy);
      if (st.touch) {
        if (dist > 10) { clearTimeout(st.timer); st = null; }
        return;
      }
      if (dist < SLOP) return;
      begin();
    }
    move();
  }, { passive: true });

  function end(e) {
    if (!st || e.pointerId !== st.id) return;
    const s = st;
    st = null;
    clearTimeout(s.timer);
    if (!s.active) return;

    holding = false;
    pillDragging = false;
    pill.classList.remove('holding');
    nav.classList.remove('pill-held', 'over-pill');
    html.classList.remove('is-dragging');
    swallowClick = true;
    setTimeout(() => { swallowClick = false; }, 80);

    const k = s.near;
    if (k !== current) {
      smoothTo(sections[k].getBoundingClientRect().top + scrollY);
      setActive(k);
      history.replaceState(null, '', links[k].getAttribute('href'));
    } else {
      showActive(current);
      placePill(current, true);
    }
  }
  addEventListener('pointerup', end);
  addEventListener('pointercancel', end);

  addEventListener('touchmove', (e) => { if (st && st.active) e.preventDefault(); }, { passive: false });
  addEventListener('contextmenu', (e) => { if (st && st.touch) e.preventDefault(); });
  addEventListener('click', (e) => {
    if (swallowClick) { e.preventDefault(); e.stopPropagation(); }
  }, true);
})();

/* ============================================================
   SECTION ANIMATIONS
   ============================================================ */

/* split text into words */
function splitWords(el, mode) {
  const text = el.textContent.trim().replace(/\s+/g, ' ');
  el.setAttribute('aria-label', text);
  el.classList.add(mode === 'mask' ? 'split-mask' : 'split-fade');
  el.innerHTML = text.split(' ').map((w, i) => {
    const word = '<span class="wi" style="--i:' + i + '">' + w + '</span>';
    return mode === 'mask' ? '<span class="w" aria-hidden="true">' + word + '</span>' : '<span aria-hidden="true">' + word + '</span>';
  }).join(' ');
}
document.querySelectorAll('.section h2').forEach((h) => splitWords(h, 'mask'));
document.querySelectorAll('.lead-card p, .contact p').forEach((p) => splitWords(p, 'fade'));

/* eyebrow labels: 01 — About */
document.querySelectorAll('.section').forEach((sec) => {
  const first = sec.firstElementChild;
  if (!first || first.tagName !== 'H2') return;
  const k = sections.indexOf(sec);
  if (k < 1) return;
  const e = document.createElement('p');
  e.className = 'eyebrow';
  e.innerHTML = '<span class="num">' + String(k).padStart(2, '0') + '</span><span class="rule"></span><span>' + links[k].textContent + '</span>';
  sec.insertBefore(e, first);
});

/* stagger indexes for tags, facts and awards */
document.querySelectorAll('.tags').forEach((ul) => [...ul.children].forEach((li, i) => li.style.setProperty('--i', i)));
document.querySelectorAll('.facts dl > div').forEach((d, i) => d.style.setProperty('--i', i));
document.querySelectorAll('.awards li').forEach((d, i) => d.style.setProperty('--i', i));

/* marquee band above the contact card */
const marq = document.querySelector('.marquee-track');
if (marq) marq.innerHTML = marq.innerHTML + marq.innerHTML;

/* reveal on scroll (staggered) */
const revealEls = document.querySelectorAll('.section h2, .section .card, .eyebrow, .marquee');
revealEls.forEach((el) => {
  el.classList.add('reveal');
  const sib = [...el.parentElement.children].filter((c) => c.classList.contains('reveal') || c === el);
  el.style.setProperty('--d', (sib.indexOf(el) % 4) * 90 + 'ms');
});
if (reduce || !('IntersectionObserver' in window)) {
  revealEls.forEach((el) => el.classList.add('in'));
} else {
  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('in');
        revealObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  revealEls.forEach((el) => revealObserver.observe(el));
}

/* Terminal style typing effect */
const typed = document.getElementById('typed');
if (typed) {
  const words = ['cyber security', 'web development', 'iot systems', 'data analysis'];
  if (reduce) {
    typed.textContent = words[0];
  } else {
    let w = 0, i = 0, deleting = false;
    const tick = () => {
      const word = words[w];
      typed.textContent = word.slice(0, i);
      let delay = deleting ? 40 : 85;
      if (!deleting && i === word.length) { deleting = true; delay = 1700; }
      else if (deleting && i === 0) { deleting = false; w = (w + 1) % words.length; delay = 350; }
      i += deleting ? -1 : 1;
      setTimeout(tick, delay);
    };
    setTimeout(tick, 1100);
  }
}

/* Particle network (warm gold) */
const cv = document.getElementById('net');
if (cv) {
  const ctx = cv.getContext('2d');
  let W, H, dpr, pts = [];
  const mouse = { x: -999, y: -999 };
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 1.5);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.min(60, Math.round(W * H / 24000));
    pts = Array.from({ length: n }, () => ({
      x: Math.random() * W, y: Math.random() * H,
      vx: (Math.random() - .5) * .35, vy: (Math.random() - .5) * .35,
      r: Math.random() * 1.2 + .8
    }));
  }
  function frame() {
    ctx.clearRect(0, 0, W, H);
    for (const p of pts) {
      if (!reduce) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > W) p.vx *= -1;
        if (p.y < 0 || p.y > H) p.vy *= -1;
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, 6.283);
      ctx.fillStyle = 'rgba(217,183,121,.55)';
      ctx.fill();
    }
    for (let a = 0; a < pts.length; a++) {
      for (let b = a + 1; b < pts.length; b++) {
        const dx = pts[a].x - pts[b].x, dy = pts[a].y - pts[b].y, d = Math.hypot(dx, dy);
        if (d < 130) {
          ctx.strokeStyle = 'rgba(244,239,231,' + (1 - d / 130) * .13 + ')';
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(pts[a].x, pts[a].y); ctx.lineTo(pts[b].x, pts[b].y); ctx.stroke();
        }
      }
      const mx = pts[a].x - mouse.x, my = pts[a].y - mouse.y, md = Math.hypot(mx, my);
      if (md < 170) {
        ctx.strokeStyle = 'rgba(217,183,121,' + (1 - md / 170) * .5 + ')';
        ctx.beginPath(); ctx.moveTo(pts[a].x, pts[a].y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
      }
    }
    if (!reduce) requestAnimationFrame(frame);
  }
  resize();
  addEventListener('resize', resize);
  addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
  addEventListener('pointerleave', () => { mouse.x = mouse.y = -999; });
  frame();
}

/* Mouse-only effects */
if (fine && !reduce) {
  const glow = document.createElement('div');
  glow.className = 'cursor-glow';
  document.body.appendChild(glow);
  let tx = innerWidth / 2, ty = innerHeight / 2, gx = tx, gy = ty;
  addEventListener('pointermove', (e) => { tx = e.clientX; ty = e.clientY; }, { passive: true });
  (function follow() {
    gx += (tx - gx) * .12; gy += (ty - gy) * .12;
    glow.style.transform = 'translate3d(' + gx + 'px,' + gy + 'px,0)';
    requestAnimationFrame(follow);
  })();

  const name = document.querySelector('.hero');
  addEventListener('pointermove', (e) => {
    name.style.setProperty('--px', (e.clientX / innerWidth - .5).toFixed(3));
    name.style.setProperty('--py', (e.clientY / innerHeight - .5).toFixed(3));
  }, { passive: true });

  /* 3D tilt cards */
  document.querySelectorAll('.project, .tl-item, .skills .card, .about .card').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - .5;
      const py = (e.clientY - r.top) / r.height - .5;
      el.style.transform = 'perspective(900px) rotateX(' + (-py * 5) + 'deg) rotateY(' + (px * 5) + 'deg) translateY(-4px)';
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });

  /* Magnetic buttons */
  document.querySelectorAll('.btn').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = e.clientX - (r.left + r.width / 2);
      const y = e.clientY - (r.top + r.height / 2);
      el.style.transform = 'translate(' + x * .22 + 'px,' + (y * .3 - 2) + 'px)';
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}

/* Count-up numbers */
document.querySelectorAll('[data-count]').forEach((el) => {
  const target = +el.dataset.count;
  if (reduce) { el.textContent = target; return; }
  el.textContent = '0';
  const t0 = performance.now() + 1000, dur = 1400;
  (function step(now) {
    const p = Math.min(Math.max((now - t0) / dur, 0), 1);
    el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
    if (p < 1) requestAnimationFrame(step);
  })(performance.now());
});