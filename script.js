const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

/* Kilau kaca mengikuti kursor / sentuhan */
document.querySelectorAll('.glass').forEach((el) => {
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    el.style.setProperty('--my', (e.clientY - r.top) + 'px');
  });
});

/* Tahun di footer */
const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = new Date().getFullYear();

/* ============================================================
   NAVIGASI: kaca yang bergeser + scroll halus antar section
   ============================================================ */
const nav = document.getElementById('nav');
const links = [...nav.querySelectorAll('a')];
const sections = links.map((a) => document.querySelector(a.getAttribute('href')));

/* Kaca penanda menu aktif, meluncur ke menu yang sedang dilihat */
const pill = document.createElement('span');
pill.className = 'nav-glass';
nav.prepend(pill);

let current = -1;
let navLock = false;          // mengunci deteksi scroll saat scroll otomatis berjalan
let pillDragging = false;     // true saat kaca penanda sedang dipegang
let pillX = 0, pillW = 0;

function placePill(i, animate) {
  const a = links[i];
  if (!a) return;

  const toX = a.offsetLeft, toW = a.offsetWidth, y = a.offsetTop;

  /* Posisi kaca saat ini (supaya tetap mulus kalau diklik di tengah animasi) */
  let fromX = pillX, fromW = pillW;
  if (animate) {
    const pr = pill.getBoundingClientRect();
    const nr = nav.getBoundingClientRect();
    fromX = pr.left - nr.left + nav.scrollLeft - nav.clientLeft;
    fromW = pr.width;
  }

  pill.getAnimations().forEach((an) => an.cancel());
  pill.style.height = a.offsetHeight + 'px';
  pill.style.width = toW + 'px';
  pill.style.transform = 'translate3d(' + toX + 'px,' + y + 'px,0)';
  pill.classList.add('on');

  /* Efek swipe: kaca memanjang ke arah tujuan, lalu mengerut di menu baru */
  if (animate && !reduce && pillW) {
    const left = Math.min(fromX, toX);
    const right = Math.max(fromX + fromW, toX + toW);
    pill.animate([
      { transform: 'translate3d(' + fromX + 'px,' + y + 'px,0)', width: fromW + 'px' },
      { transform: 'translate3d(' + left + 'px,' + y + 'px,0)', width: (right - left) + 'px', offset: .45 },
      { transform: 'translate3d(' + toX + 'px,' + y + 'px,0)', width: toW + 'px' }
    ], { duration: 650, easing: 'cubic-bezier(.4, 0, .2, 1)' });
  }

  pillX = toX; pillW = toW;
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

/* Progress bar + deteksi section (tetap sama) */
const bar = document.querySelector('.progress');
let ticking = false;

function frameUpdate() {
  ticking = false;
  const h = document.documentElement;
  const max = h.scrollHeight - h.clientHeight;
  if (bar) bar.style.transform = 'scaleX(' + (max > 0 ? scrollY / max : 0) + ')';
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

/* Scroll halus */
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
    /* Kaca langsung meluncur ke menu tujuan, tidak menunggu scroll selesai */
    const idx = sections.indexOf(target);
    if (idx >= 0) setActive(idx);
    history.replaceState(null, '', id);
  });
});

/* ============================================================
   Reveal saat scroll (berurutan)
   ============================================================ */
const revealEls = document.querySelectorAll('.section h2, .section .card');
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

/* Efek ketik bergaya terminal */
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

/* Jaringan partikel (tema cyber), dibuat lebih ringan */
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
      ctx.fillStyle = 'rgba(110,231,183,.65)';
      ctx.fill();
    }
    for (let a = 0; a < pts.length; a++) {
      for (let b = a + 1; b < pts.length; b++) {
        const dx = pts[a].x - pts[b].x, dy = pts[a].y - pts[b].y, d = Math.hypot(dx, dy);
        if (d < 130) {
          ctx.strokeStyle = 'rgba(95,180,255,' + (1 - d / 130) * .22 + ')';
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(pts[a].x, pts[a].y); ctx.lineTo(pts[b].x, pts[b].y); ctx.stroke();
        }
      }
      const mx = pts[a].x - mouse.x, my = pts[a].y - mouse.y, md = Math.hypot(mx, my);
      if (md < 170) {
        ctx.strokeStyle = 'rgba(110,231,183,' + (1 - md / 170) * .5 + ')';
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

/* Efek khusus perangkat dengan mouse */
if (fine && !reduce) {
  /* Cahaya mengikuti kursor */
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

  /* Nama bergeser halus mengikuti mouse */
  const name = document.querySelector('.hero');
  addEventListener('pointermove', (e) => {
    name.style.setProperty('--px', (e.clientX / innerWidth - .5).toFixed(3));
    name.style.setProperty('--py', (e.clientY / innerHeight - .5).toFixed(3));
  }, { passive: true });

  /* Kartu miring 3D */
  document.querySelectorAll('.project, .tl-item, .skills .card, .about .card').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - .5;
      const py = (e.clientY - r.top) / r.height - .5;
      el.style.transform = 'perspective(900px) rotateX(' + (-py * 5) + 'deg) rotateY(' + (px * 5) + 'deg) translateY(-4px)';
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });

  /* Tombol magnetik */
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

/* Hitung naik pada angka statistik */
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


/* ============================================================
   GESER KACA PENANDA NAVBAR
   Tahan kaca penanda menu aktif, geser ke menu lain, lepas:
   kaca menempel ke menu terdekat dan halaman pindah ke section itu.
   - Mouse: tekan lalu geser
   - Layar sentuh: tahan sebentar dulu, baru geser (scroll tetap normal)
   ============================================================ */
(function () {
  /* navbar sendiri tidak pernah boleh bergeser, hanya kaca penandanya */
  nav.classList.remove('draggable', 'dragging');
  nav.style.removeProperty('--dx');
  nav.style.removeProperty('--dy');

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

  function showActive(i) {
    links.forEach((a, k) => a.classList.toggle('active', k === i));
  }

  function begin() {
    if (!st || st.active) return;
    st.active = true;
    clearTimeout(st.timer);
    pillDragging = true;
    pill.getAnimations().forEach((an) => an.cancel());
    pill.classList.add('holding');
    nav.classList.add('pill-held');
    html.classList.add('is-dragging');
    const sel = getSelection();
    if (sel) sel.removeAllRanges();
    if (st.touch && navigator.vibrate) navigator.vibrate(12);
  }

  function move() {
    const first = links[0], last = links[links.length - 1];
    const minX = first.offsetLeft;
    const maxLeftEdge = last.offsetLeft + last.offsetWidth;

    let w = parseFloat(pill.style.width) || pillW;
    let x = navX(st.ex) - st.grab;
    x = Math.max(minX, Math.min(x, maxLeftEdge - w));

    const k = nearest(x + w / 2);
    const a = links[k];
    st.near = k;
    pill.style.width = a.offsetWidth + 'px';
    pill.style.height = a.offsetHeight + 'px';
    w = a.offsetWidth;
    x = Math.max(minX, Math.min(x, maxLeftEdge - w));
    pill.style.transform = 'translate3d(' + x + 'px,' + a.offsetTop + 'px,0)';
    showActive(k);
  }

  /* cegah tautan ikut "terseret" bawaan browser (itu membatalkan geseran) */
  nav.addEventListener('dragstart', (e) => e.preventDefault());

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

  /* kursor "grab" saat mouse berada di atas kaca penanda */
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

    pill.classList.remove('holding');
    nav.classList.remove('pill-held', 'over-pill');
    html.classList.remove('is-dragging');
    pillDragging = false;
    swallowClick = true;
    setTimeout(() => { swallowClick = false; }, 80);

    const k = s.near;
    if (k !== current) {
      /* pindah ke section tujuan, kaca meluncur dari posisi lepas ke menu itu */
      smoothTo(sections[k].getBoundingClientRect().top + scrollY);
      setActive(k);
      history.replaceState(null, '', links[k].getAttribute('href'));
    } else {
      /* tetap di menu yang sama: kaca kembali ke tempatnya */
      showActive(current);
      placePill(current, true);
    }
  }
  addEventListener('pointerup', end);
  addEventListener('pointercancel', end);

  addEventListener('touchmove', (e) => {
    if (st && st.active) e.preventDefault();
  }, { passive: false });
  addEventListener('contextmenu', (e) => {
    if (st && st.touch) e.preventDefault();
  });
  addEventListener('click', (e) => {
    if (swallowClick) { e.preventDefault(); e.stopPropagation(); }
  }, true);
})();