// "Float" view: the garden as a zero-gravity 3D space.
// Plain CSS 3D transforms (no WebGL), so every plant stays the same
// clickable HTML tile it is in the field view. Drag to spin, scroll or
// pinch to zoom. Plants drift on their own, like they forgot about gravity.

const TAU = Math.PI * 2;
const PERSPECTIVE = 1000;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function hash(str) {
  let h = 2166136261;
  for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
const rand01 = (seed, salt) => (hash(`${seed}:${salt}`) % 10000) / 10000;

export function createSpace({ field, garden }) {
  const stars = document.createElement('div');
  stars.className = 'space-stars';
  stars.setAttribute('aria-hidden', 'true');
  field.prepend(stars);

  const hint = document.createElement('div');
  hint.className = 'space-hint';
  hint.textContent = 'Drag to spin · scroll or pinch to zoom';
  field.append(hint);

  // camera
  let yaw = 0.4;
  let pitch = -0.18;
  let vyaw = 0;
  let vpitch = 0;
  let dist = 0; // set from radius on first layout
  let userDist = null;
  let radius = 300;
  let enabled = false;
  let raf = 0;
  let last = 0;
  let idleSince = 0;
  let focusTarget = null; // yaw/pitch we are easing toward

  const homes = new Map(); // key -> {x,y,z, phase, amp}

  function key(el, i) {
    return el.dataset.id || `slot-${i}`;
  }

  // Spread tiles over a sphere (Fibonacci lattice) so nothing overlaps.
  function layout(els) {
    const n = els.length;
    radius = Math.max(220, Math.min(620, 150 + 70 * Math.sqrt(n)));
    radius = Math.min(radius, Math.max(150, field.clientWidth * 0.5)); // tighter cloud on phones
    if (n === 1) radius = 0;
    const tall = Math.max(0.75, Math.min(1.9, field.clientHeight / (field.clientWidth || 1))); // use the height on phones
    els.forEach((el, i) => {
      const k = key(el, i);
      const y = n === 1 ? 0 : 1 - (i / (n - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const theta = i * 2.399963 + rand01(k, 'spin') * 0.3; // golden angle
      const jitter = 0.85 + rand01(k, 'r') * 0.3;
      homes.set(k, {
        x: Math.cos(theta) * r * radius * jitter,
        y: y * radius * tall * jitter,
        z: Math.sin(theta) * r * radius * jitter,
        phase: rand01(k, 'p') * TAU,
        amp: 14 + rand01(k, 'a') * 22,
        speed: 0.35 + rand01(k, 's') * 0.35,
      });
    });
    if (!userDist) {
      // pull back far enough that the whole cloud fits the box (phones are narrow)
      const half = Math.min(field.clientWidth, field.clientHeight * 1.3) / 2 - 40;
      const fit = half > 40 ? (PERSPECTIVE * radius) / half - PERSPECTIVE : radius * 2;
      dist = Math.max(radius * 0.9 + 80, fit);
    }
  }

  let laidOutFor = '';
  function tiles() {
    return [...garden.children].filter((el) => el.matches('.tile, .welcome-sign'));
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    const t = now / 1000;
    const still = reducedMotion.matches;

    const els = tiles();
    const sig = els.map((el, i) => key(el, i)).join('|');
    if (sig !== laidOutFor) { laidOutFor = sig; layout(els); }

    // camera motion: inertia, then a lazy drift once you let go
    if (!dragging) {
      if (focusTarget) {
        let dy = ((focusTarget.yaw - yaw + Math.PI) % TAU + TAU) % TAU - Math.PI;
        yaw += dy * Math.min(1, dt * 4);
        pitch += (focusTarget.pitch - pitch) * Math.min(1, dt * 4);
        if (Math.abs(dy) < 0.002) focusTarget = null;
      } else {
        yaw += vyaw * dt;
        pitch += vpitch * dt;
        const damp = Math.exp(-dt * 2.5);
        vyaw *= damp;
        vpitch *= damp;
        if (!still && now - idleSince > 2500) yaw += 0.06 * dt; // slow auto-orbit
      }
    }
    pitch = Math.max(-1.2, Math.min(1.2, pitch));

    const world = `translateZ(${-dist}px) rotateX(${pitch}rad) rotateY(${yaw}rad)`;
    garden.style.transform = world;
    stars.style.transform = `rotateX(${pitch}rad) rotateY(${yaw}rad)`;

    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const billboard = `rotateY(${-yaw}rad) rotateX(${-pitch}rad)`;
    els.forEach((el, i) => {
      const h = homes.get(key(el, i));
      if (!h) return;
      const w = still ? 0 : 1;
      const x = h.x + Math.sin(t * h.speed + h.phase) * h.amp * w;
      const y = h.y + Math.sin(t * h.speed * 0.8 + h.phase * 1.7) * h.amp * 1.3 * w;
      const z = h.z + Math.cos(t * h.speed * 0.6 + h.phase) * h.amp * w;
      const roll = Math.sin(t * h.speed * 0.9 + h.phase) * 6 * w;
      el.style.transform = `translate3d(${x}px, ${y}px, ${z}px) ${billboard} translate(-50%, -50%) rotate(${roll}deg)`;
      // depth in camera space (CSS rotates Y first, then X): bigger = closer
      const z1 = -x * sy + z * cy;
      const zc = y * sp + z1 * cp;
      const near = (zc + radius) / (2 * radius || 1); // 0 back .. 1 front
      el.style.opacity = String(0.45 + 0.55 * Math.max(0, Math.min(1, near)));
    });
  }

  // ---------- input ----------
  let dragging = false;
  let moved = 0;
  let lastX = 0;
  let lastY = 0;
  let lastT = 0;
  const pointers = new Map();
  let pinchStart = 0;
  let pinchDist = 0;

  const clampDist = (d) => Math.max(Math.max(60, radius - PERSPECTIVE * 0.55), Math.min(radius * 3 + 400, d));

  field.addEventListener('pointerdown', (e) => {
    if (!enabled) return;
    if (e.target.closest('button, a, input, textarea')) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchStart = Math.hypot(a.x - b.x, a.y - b.y);
      pinchDist = dist;
      return;
    }
    dragging = true;
    moved = 0;
    focusTarget = null;
    lastX = e.clientX; lastY = e.clientY; lastT = performance.now();
    vyaw = vpitch = 0;
    field.classList.add('grabbing');
  });

  window.addEventListener('pointermove', (e) => {
    if (!enabled || !pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchStart) { dist = userDist = clampDist(pinchDist * (pinchStart / d)); moved = 99; }
      return;
    }
    if (!dragging) return;
    const now = performance.now();
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    moved += Math.abs(dx) + Math.abs(dy);
    const k = 0.006;
    yaw += dx * k;
    pitch -= dy * k;
    const dtm = Math.max(1, now - lastT) / 1000;
    vyaw = (dx * k) / dtm;
    vpitch = (-dy * k) / dtm;
    lastX = e.clientX; lastY = e.clientY; lastT = now;
  });

  const end = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchStart = 0;
    if (pointers.size === 0) {
      if (performance.now() - lastT > 80) vyaw = vpitch = 0; // held still before letting go
      vyaw = Math.max(-4, Math.min(4, vyaw));
      vpitch = Math.max(-3, Math.min(3, vpitch));
      dragging = false;
      idleSince = performance.now();
      field.classList.remove('grabbing');
    }
  };
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);

  // A drag that ends on a plant should not open it.
  field.addEventListener('click', (e) => {
    if (enabled && moved > 8) { e.stopPropagation(); e.preventDefault(); }
    moved = 0;
  }, true);

  field.addEventListener('wheel', (e) => {
    if (!enabled) return;
    e.preventDefault();
    dist = userDist = clampDist(dist * Math.exp(e.deltaY * 0.0012));
    idleSince = performance.now();
  }, { passive: false });

  field.addEventListener('keydown', (e) => {
    if (!enabled) return;
    const step = { ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, 0.2], ArrowDown: [0, -0.2] }[e.key];
    if (!step) return;
    e.preventDefault();
    focusTarget = { yaw: yaw + step[0], pitch: Math.max(-1.2, Math.min(1.2, pitch + step[1])) };
    idleSince = performance.now();
  });

  // Keyboard users tabbing through plants: swing the camera to face them.
  garden.addEventListener('focusin', (e) => {
    const t = e.target.closest('.tile[data-id]');
    if (enabled && t && t.matches(':focus-visible')) focus(t.dataset.id);
  });

  function buildStars() {
    if (stars.childElementCount) return;
    const R = 1400;
    let html = '';
    for (let i = 0; i < 140; i++) {
      const u = rand01('star', i) * 2 - 1;
      const th = rand01('star', i + 500) * TAU;
      const r = Math.sqrt(1 - u * u);
      const size = 1.5 + rand01('star', i + 900) * 3;
      const delay = -rand01('star', i + 1300) * 4;
      html += `<i style="transform:translate3d(${(Math.cos(th) * r * R).toFixed(0)}px,${(u * R).toFixed(0)}px,${(Math.sin(th) * r * R).toFixed(0)}px);width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;animation-delay:${delay.toFixed(2)}s"></i>`;
    }
    stars.innerHTML = html;
  }

  function setEnabled(on) {
    enabled = on;
    field.classList.toggle('space', on);
    field.tabIndex = on ? 0 : -1;
    if (on) {
      buildStars();
      laidOutFor = '';
      last = 0;
      idleSince = performance.now();
      if (!raf) raf = requestAnimationFrame(frame);
    } else {
      cancelAnimationFrame(raf);
      raf = 0;
      garden.style.transform = '';
      tiles().forEach((el) => { el.style.transform = el.style.opacity = ''; });
    }
  }

  // Turn the camera so a plant floats to the front.
  function focus(id) {
    if (!enabled) return;
    const els = tiles();
    const i = els.findIndex((el) => el.dataset.id === id);
    const h = i >= 0 && homes.get(key(els[i], i));
    if (!h) return;
    focusTarget = {
      yaw: Math.atan2(-h.x, h.z),
      pitch: Math.max(-1.2, Math.min(1.2, Math.atan2(h.y, Math.hypot(h.x, h.z)) * 0.8)),
    };
    idleSince = performance.now() + 3000;
  }

  return { setEnabled, focus, get enabled() { return enabled; } };
}
