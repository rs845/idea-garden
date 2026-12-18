import { createStore } from './store.js';
import { plantSVG } from './plant.js';
import { CARE, STAGES, growthOf, wateredToday } from './growth.js';
import { createSpace } from './space.js';

const COLORS = ['#ff8fab', '#b79cff', '#ffd166', '#ffb37a', '#7cc6fe', '#ff6b6b', '#f7a6e0', '#9be7c4'];
const CRITTERS = ['🐸', '🐰', '🦊', '🐻', '🐝', '🐞', '🐌', '🦔', '🐱', '🐶', '🐼', '🦋'];

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const modal = $('#modal');

let store;
let seeds = [];
let filter = 'all';
let openSeedId = null;
const lastStage = new Map();

// ---------- identity ----------
const ME_KEY = 'idea-garden-me';
const getMe = () => JSON.parse(localStorage.getItem(ME_KEY) || 'null');
const setMe = (me) => localStorage.setItem(ME_KEY, JSON.stringify(me));

const LEVELS = [
  { at: 0,  title: 'Seedling Sitter' },
  { at: 5,  title: 'Sprout Scout' },
  { at: 15, title: 'Garden Helper' },
  { at: 35, title: 'Green Thumb' },
  { at: 70, title: 'Master Gardener' },
];

function gardenerStats(me) {
  let xp = 0;
  let today = 0;
  const todayStr = new Date().toDateString();
  for (const s of seeds) for (const n of s.nurtures) {
    if (n.author !== me.name) continue;
    xp += CARE[n.kind]?.points ?? 0;
    if (new Date(n.created_at).toDateString() === todayStr) today++;
  }
  xp += seeds.filter((s) => s.planter === me.name).length * 2; // planting counts too
  let lvl = 0;
  LEVELS.forEach((l, i) => { if (xp >= l.at) lvl = i; });
  const next = LEVELS[lvl + 1];
  const progress = next ? (xp - LEVELS[lvl].at) / (next.at - LEVELS[lvl].at) : 1;
  return { xp, lvl, title: LEVELS[lvl].title, next, progress, today };
}

function renderMe() {
  const me = getMe();
  const hud = $('#hud');
  if (!me) { hud.innerHTML = ''; return; }
  const st = gardenerStats(me);
  const thirsty = seeds.filter((s) => growthOf(s).thirsty).length;
  hud.innerHTML = `
    <div class="hud-player">
      <div class="avatar">${esc(me.emoji)}</div>
      <div class="hud-info">
        <div class="hud-name">${esc(me.name)} <button class="link" id="switch-me">switch</button></div>
        <div class="hud-level"><span class="lvl">Lv ${st.lvl + 1}</span> ${st.title}</div>
        <div class="xpbar" title="${st.xp} XP"><div style="width:${Math.round(st.progress * 100)}%"></div></div>
      </div>
    </div>
    <div class="hud-stats">
      <div class="stat"><b>${seeds.length}</b><span>🌱 plants</span></div>
      <div class="stat"><b>${st.today}</b><span>✨ your care today</span></div>
      <div class="stat ${thirsty ? 'warn' : ''}"><b>${thirsty}</b><span>💧 thirsty</span></div>
    </div>`;
  $('#switch-me')?.addEventListener('click', () => openWelcome(true));
}

function openWelcome(canCancel = false) {
  const me = getMe() || { name: '', emoji: CRITTERS[Math.floor(Math.random() * CRITTERS.length)] };
  modal.innerHTML = `
    <form method="dialog" class="sheet welcome" id="welcome-form">
      <div class="welcome-plant">${plantSVG({ id: 'welcome', stage: 4, color: '#ff8fab', ground: true })}</div>
      <h2>Welcome to the Idea Garden!</h2>
      <p class="muted">Everyone has more ideas than time. Plant yours here, water your friends', and watch what grows.</p>
      <label>What should the garden call you?
        <input name="name" maxlength="40" required placeholder="e.g. Sunny" value="${esc(me.name)}" autocomplete="nickname" />
      </label>
      <fieldset class="critters"><legend>Pick your garden buddy</legend>
        ${CRITTERS.map((c) => `<label class="critter"><input type="radio" name="emoji" value="${c}" ${c === me.emoji ? 'checked' : ''}/><span>${c}</span></label>`).join('')}
      </fieldset>
      <div class="actions">
        ${canCancel ? '<button type="button" class="btn" id="cancel">Cancel</button>' : ''}
        <button class="btn primary" type="submit">Enter the garden 🌷</button>
      </div>
    </form>`;
  modal.dataset.locked = canCancel ? '' : 'yes';
  $('#cancel')?.addEventListener('click', () => modal.close());
  $('#welcome-form').addEventListener('submit', (e) => {
    const data = new FormData(e.target);
    setMe({ name: data.get('name').trim(), emoji: data.get('emoji') || '🌱' });
    modal.dataset.locked = '';
    renderMe();
    renderGarden();
  });
  if (!modal.open) modal.showModal();
}

modal.addEventListener('cancel', (e) => { if (modal.dataset.locked === 'yes') e.preventDefault(); });
modal.addEventListener('close', () => { openSeedId = null; });
modal.addEventListener('click', (e) => { if (e.target === modal && modal.dataset.locked !== 'yes') modal.close(); });

// ---------- garden ----------
function careCounts(seed) {
  const c = { water: 0, comment: 0, experiment: 0 };
  seed.nurtures.forEach((n) => { c[n.kind] = (c[n.kind] || 0) + 1; });
  return c;
}

function visibleSeeds() {
  const me = getMe();
  return seeds.filter((s) => {
    const g = growthOf(s);
    if (filter === 'mine') return me && s.planter === me.name;
    if (filter === 'thirsty') return g.thirsty;
    if (filter === 'complete') return g.stage === STAGES.length - 1;
    return true;
  });
}

function emptyPlot(label = 'Plant here') {
  return `<button class="tile empty-plot" data-action="plant" aria-label="Plant a new seed">
    <div class="tile-plant">${plantSVG({ id: 'empty', stage: 0, ground: true }).replace('plant-top', 'plant-top hidden')}</div>
    <div class="plus">＋</div>
    <div class="sign"><span class="sign-title">${label}</span></div>
  </button>`;
}

function renderGarden() {
  renderMe();
  const me = getMe();
  const list = visibleSeeds();
  const garden = $('#garden');
  if (!seeds.length) {
    garden.innerHTML = `<div class="welcome-sign"><b>The garden is empty… for now!</b><br>Click a patch of soil to plant the first idea.</div>`
      + emptyPlot('Plant the first idea!') + emptyPlot() + emptyPlot();
    return;
  }
  if (!list.length) {
    garden.innerHTML = `<div class="welcome-sign">Nothing here yet. Try another filter 🌼</div>`;
    return;
  }
  const tiles = list.map((s) => {
    const g = growthOf(s);
    const c = careCounts(s);
    const watered = me && wateredToday(s, me.name);
    const pips = STAGES.map((_, i) => `<i class="${i <= g.stage ? 'on' : ''}"></i>`).join('');
    return `<article class="tile ${g.thirsty ? 'is-thirsty' : ''} stage-tile-${g.stage}" data-id="${s.id}" tabindex="0" aria-label="${esc(s.title)}, ${g.stageInfo.name}">
      ${g.thirsty ? '<div class="bubble">💧?</div>' : ''}
      ${g.stage === STAGES.length - 1 ? '<div class="glow"></div>' : ''}
      <div class="tile-plant">${plantSVG({ id: s.id, stage: g.stageInfo.visual, color: s.color, thirsty: g.thirsty, ground: true })}</div>
      <button class="can ${watered ? 'done' : ''}" data-action="water" data-id="${s.id}"
        ${watered ? 'disabled aria-label="Watered today"' : 'aria-label="Water this plant"'} title="${watered ? 'You watered this today' : 'Water (+1)'}">${canSVG()}</button>
      <div class="sign">
        <span class="sign-title">${esc(s.title)}</span>
        <span class="sign-meta"><span class="planter" title="${esc(s.planter)}">${esc(s.planter_emoji)} ${esc(s.planter)}</span><span class="pips" title="${g.stageInfo.name}">${pips}</span></span>
      </div>
      <div class="tile-counts">💧${c.water} 💬${c.comment} 🧪${c.experiment}</div>
    </article>`;
  });
  patchGarden(garden, list.map((s) => s.id), tiles, filter === 'all' || filter === 'mine');
}

// Only re-draw tiles that changed, so animations on other plants keep playing.
const tileCache = new Map();
function patchGarden(garden, ids, tiles, withEmpty) {
  const current = [...garden.querySelectorAll(':scope > .tile[data-id]')].map((el) => el.dataset.id);
  const sameLayout = current.length === ids.length && current.every((id, i) => id === ids[i])
    && !!garden.querySelector(':scope > .empty-plot') === withEmpty && !garden.querySelector(':scope > .welcome-sign');
  if (!sameLayout) {
    garden.innerHTML = tiles.join('') + (withEmpty ? emptyPlot() : '');
    tileCache.clear();
    ids.forEach((id, i) => tileCache.set(id, tiles[i]));
    return;
  }
  ids.forEach((id, i) => {
    if (tileCache.get(id) === tiles[i]) return;
    tileCache.set(id, tiles[i]);
    const el = garden.querySelector(`.tile[data-id="${id}"]`);
    const tpl = document.createElement('template');
    tpl.innerHTML = tiles[i].trim();
    el.replaceWith(tpl.content.firstElementChild);
  });
}

function canSVG() {
  return `<svg viewBox="0 0 48 40" aria-hidden="true"><path d="M8 14 h22 l-2 22 h-18 z" fill="#7cc6fe" stroke="#2b77b7" stroke-width="2" stroke-linejoin="round"/>
    <path d="M12 14 q8 -12 16 0" fill="none" stroke="#2b77b7" stroke-width="2.5"/>
    <path d="M29 20 l14 -10 l2 3 l-13 11 z" fill="#7cc6fe" stroke="#2b77b7" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="44" cy="11" r="3" fill="#2b77b7"/></svg>`;
}

function renderScenery() {
  const deco = $('#deco');
  const bits = [
    ['🌳', 2, 6, 54], ['🌲', 92, 10, 46], ['🌳', 95, 55, 50], ['🌷', 5, 40, 22], ['🍄', 3, 72, 20],
    ['🌼', 90, 38, 20], ['🪨', 6, 90, 22], ['🌿', 94, 85, 26], ['🌻', 1, 22, 26], ['🍄', 97, 30, 18],
  ];
  deco.innerHTML = bits.map(([e, x, y, size]) => `<span style="left:${x}%;top:${y}%;font-size:${size}px">${e}</span>`).join('');
  const night = isNight();
  document.body.classList.toggle('night', night);
  $('#flyers').innerHTML = night
    ? Array.from({ length: 14 }, (_, i) => `<span class="firefly" style="left:${(i * 37) % 95}%;top:${(i * 53) % 90}%;animation-delay:${-i * 0.7}s"></span>`).join('')
    : `<span class="flyer f1">🦋</span><span class="flyer f2">🐝</span><span class="flyer f3">🦋</span>`;
}

const isNight = () => {
  const forced = new URLSearchParams(location.search).get('time');
  if (forced) return forced === 'night';
  const h = new Date().getHours();
  return h >= 19 || h < 6;
};

// ---------- seed detail ----------
const timeAgo = (iso) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString();
};

function detailParts(seed) {
  const g = growthOf(seed);
  const me = getMe();
  const watered = me && wateredToday(seed, me.name);
  const stageDots = STAGES.map((st, i) => `<span class="dot ${i <= g.stage ? 'on' : ''}" title="${st.name}">${i <= g.stage ? '●' : '○'}</span>`).join('');
  return {
    plant: plantSVG({ id: seed.id, stage: g.stageInfo.visual, color: seed.color, thirsty: g.thirsty, ground: true }),
    progress: `
      <div class="stage-row"><span class="stage stage-${g.stage}">${g.stageInfo.name}</span> ${stageDots}</div>
      <p class="muted">${g.thirsty ? 'Looking a little thirsty… give it some love! ' : ''}${g.stageInfo.blurb}</p>
      <div class="bar"><div style="width:${Math.round(g.progress * 100)}%"></div></div>
      <p class="small muted">${g.next ? `${g.toNext} more care point${g.toNext === 1 ? '' : 's'} until <b>${g.next.name}</b>` : 'Complete! Go share it with the world 🌸'}</p>`,
    water: watered,
    timeline: seed.nurtures.length
      ? [...seed.nurtures].reverse().map((n) => `
        <li class="care care-${n.kind}">
          <span class="care-icon">${CARE[n.kind].emoji}</span>
          <div><p><b>${esc(n.author_emoji)} ${esc(n.author)}</b> ${CARE[n.kind].verb} <span class="muted small">· ${timeAgo(n.created_at)}</span></p>
          ${n.body ? `<p class="care-body">${esc(n.body)}</p>` : ''}</div>
        </li>`).join('')
      : '<li class="muted">No care yet. Be the first to water it!</li>',
  };
}

function openSeed(id) {
  const seed = seeds.find((s) => s.id === id);
  if (!seed) return;
  openSeedId = id;
  const p = detailParts(seed);
  lastDetailPlant = p.plant;
  modal.innerHTML = `
    <div class="sheet detail">
      <button class="close" aria-label="Close" id="close">✕</button>
      <div class="detail-head">
        <div class="detail-plant" id="d-plant">${p.plant}</div>
        <div>
          <h2>${esc(seed.title)}</h2>
          <p class="by">planted by ${esc(seed.planter_emoji)} ${esc(seed.planter)} · ${timeAgo(seed.created_at)}</p>
          ${seed.description ? `<p class="desc">${esc(seed.description)}</p>` : ''}
          <div id="d-progress">${p.progress}</div>
        </div>
      </div>
      <div class="care-actions">
        <button class="btn water ${p.water ? 'done' : ''}" id="d-water" data-action="water" data-id="${seed.id}" ${p.water ? 'disabled' : ''}>💧 ${p.water ? 'Watered today' : 'Water (+1)'}</button>
        <button class="btn" data-kind="comment">💬 Comment (+2)</button>
        <button class="btn" data-kind="experiment">🧪 Log an experiment (+4)</button>
      </div>
      <form class="care-form" id="care-form" hidden>
        <input type="hidden" name="kind" />
        <textarea name="body" maxlength="1000" rows="3" required></textarea>
        <div class="actions"><button type="button" class="btn" id="care-cancel">Cancel</button><button class="btn primary" type="submit">Add</button></div>
      </form>
      <h3 class="tl-title">Garden journal</h3>
      <ul class="timeline" id="d-timeline">${p.timeline}</ul>
    </div>`;
  modal.dataset.locked = '';
  $('#close').addEventListener('click', () => modal.close());

  const form = $('#care-form');
  const placeholders = {
    comment: 'Cheer it on, ask a question, build on it…',
    experiment: 'What did you try, and what happened? Tiny tests count! (e.g. "Asked 3 people if they\'d pay for this. 2 said yes!")',
  };
  modal.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => {
    form.hidden = false;
    form.elements.kind.value = b.dataset.kind;
    form.elements.body.placeholder = placeholders[b.dataset.kind];
    form.elements.body.focus();
  }));
  $('#care-cancel').addEventListener('click', () => { form.hidden = true; form.reset(); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const kind = form.elements.kind.value;
    const body = form.elements.body.value.trim();
    if (!body) return;
    form.querySelector('[type=submit]').disabled = true;
    const ok = await care(seed.id, kind, body);
    form.querySelector('[type=submit]').disabled = false;
    if (ok) { form.reset(); form.hidden = true; }
  });

  if (!modal.open) modal.showModal();
}

let lastDetailPlant = '';
function refreshDetail() {
  if (!openSeedId || !modal.open) return;
  const seed = seeds.find((s) => s.id === openSeedId);
  if (!seed) return;
  const p = detailParts(seed);
  if (lastDetailPlant !== p.plant) { lastDetailPlant = p.plant; $('#d-plant').innerHTML = p.plant; }
  $('#d-progress').innerHTML = p.progress;
  $('#d-timeline').innerHTML = p.timeline;
  const w = $('#d-water');
  w.disabled = p.water;
  w.classList.toggle('done', p.water);
  w.textContent = p.water ? '💧 Watered today' : '💧 Water (+1)';
}

// ---------- planting ----------
function openPlant() {
  let color = COLORS[Math.floor(Math.random() * COLORS.length)];
  modal.innerHTML = `
    <form class="sheet plant-form" id="plant-form">
      <button class="close" type="button" aria-label="Close" id="close">✕</button>
      <h2>Plant a seed 🌰</h2>
      <p class="muted">Any idea counts: a business, an app, a party, a weird art project. Half-baked is perfect.</p>
      <label>Your idea in a few words
        <input name="title" maxlength="80" required placeholder="e.g. A supper club for strangers" />
      </label>
      <label>Tell us a little more <span class="muted small">(optional)</span>
        <textarea name="description" maxlength="1000" rows="4" placeholder="Why it excites you, what you'd want help with, what a first tiny experiment could be…"></textarea>
      </label>
      <div class="color-row">
        <div>
          <p>What color will it bloom?</p>
          <div class="swatches">${COLORS.map((c) => `<button type="button" class="swatch ${c === color ? 'on' : ''}" data-color="${c}" style="background:${c}" aria-label="color ${c}"></button>`).join('')}</div>
        </div>
        <div class="preview" id="preview">${plantSVG({ id: 'preview', stage: 4, color, ground: true })}</div>
      </div>
      <div class="actions"><button class="btn primary" type="submit">Plant it! 🌱</button></div>
    </form>`;
  modal.dataset.locked = '';
  $('#close').addEventListener('click', () => modal.close());
  modal.querySelectorAll('.swatch').forEach((b) => b.addEventListener('click', () => {
    color = b.dataset.color;
    modal.querySelectorAll('.swatch').forEach((x) => x.classList.toggle('on', x === b));
    $('#preview').innerHTML = plantSVG({ id: 'preview', stage: 4, color, ground: true });
  }));
  $('#plant-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const me = getMe();
    const f = e.target;
    const btn = f.querySelector('[type=submit]');
    btn.disabled = true;
    try {
      const row = await store.plantSeed({
        title: f.elements.title.value.trim(),
        description: f.elements.description.value.trim(),
        color,
        planter: me.name,
        planter_emoji: me.emoji,
      });
      modal.close();
      toast('🌱 Planted! Now get your friends to water it.');
      await refresh();
      highlight(row.id, 'just-planted');
    } catch (err) {
      btn.disabled = false;
      toast(`Oops, couldn't plant: ${err.message}`);
    }
  });
  modal.showModal();
}

// ---------- care ----------
async function care(seedId, kind, body = '') {
  const me = getMe();
  if (!me) return openWelcome();
  try {
    await store.nurture({ seed_id: seedId, kind, body, author: me.name, author_emoji: me.emoji });
    toast(kind === 'water' ? '💧 Glug glug! Thanks for watering.' : kind === 'comment' ? '💬 Thought planted.' : '🧪 Experiment logged. Science!');
    await refresh();
    if (kind === 'water') rain(seedId);
    else { const t = document.querySelector(`.tile[data-id="${seedId}"] .tile-plant`); const d = $('#d-plant'); [t, openSeedId === seedId ? d : null].filter(Boolean).forEach((el) => floatText(el, kind === 'comment' ? '+2 💬' : '+4 🧪')); }
    return true;
  } catch (err) {
    toast(`Oops: ${err.message}`);
    return false;
  }
}

// ---------- delight ----------
function rain(seedId, label = '+1 💧') {
  const targets = [
    document.querySelector(`.tile[data-id="${seedId}"] .tile-plant`),
    openSeedId === seedId ? $('#d-plant') : null,
  ].filter(Boolean);
  targets.forEach((t) => {
    const can = document.createElement('div');
    can.className = 'pour';
    can.innerHTML = canSVG();
    t.appendChild(can);
    for (let i = 0; i < 9; i++) {
      const d = document.createElement('span');
      d.className = 'drop';
      d.style.left = `${38 + Math.random() * 30}%`;
      d.style.animationDelay = `${0.35 + Math.random() * 0.6}s`;
      t.appendChild(d);
      setTimeout(() => d.remove(), 1800);
    }
    floatText(t, label);
    t.classList.remove('hop'); void t.offsetWidth; t.classList.add('hop');
    setTimeout(() => { can.remove(); t.classList.remove('hop'); }, 1800);
  });
}

function floatText(el, text) {
  const f = document.createElement('span');
  f.className = 'float-text';
  f.textContent = text;
  el.appendChild(f);
  setTimeout(() => f.remove(), 1500);
}

function celebrate(seed, stage) {
  const banner = document.createElement('div');
  banner.className = 'levelup';
  banner.innerHTML = `<small>LEVEL UP!</small><b>${esc(STAGES[stage].name)}</b><span>${esc(seed.title)}</span>`;
  document.body.appendChild(banner);
  setTimeout(() => banner.remove(), 2600);
  const burst = document.createElement('div');
  burst.className = 'burst';
  const bits = ['🌸', '✨', '🌼', '🍃', '💖', '🌷'];
  for (let i = 0; i < 24; i++) {
    const b = document.createElement('span');
    b.textContent = bits[i % bits.length];
    b.style.setProperty('--x', `${(Math.random() - 0.5) * 600}px`);
    b.style.setProperty('--y', `${-150 - Math.random() * 350}px`);
    b.style.animationDelay = `${Math.random() * 0.2}s`;
    burst.appendChild(b);
  }
  (modal.open ? modal : document.body).appendChild(burst);
  setTimeout(() => burst.remove(), 2000);
  highlight(seed.id, 'grew');
}

function highlight(id, cls) {
  const el = document.querySelector(`.tile[data-id="${id}"]`);
  if (!el) return;
  el.classList.add(cls);
  if (space.enabled) space.focus(id);
  else el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  setTimeout(() => el.classList.remove(cls), 2000);
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
}

// ---------- wiring ----------
async function refresh() {
  try {
    seeds = await store.listSeeds();
  } catch (err) {
    toast(`Couldn't reach the garden: ${err.message}`);
    return;
  }
  for (const s of seeds) {
    const stage = growthOf(s).stage;
    const prev = lastStage.get(s.id);
    lastStage.set(s.id, stage);
    if (prev !== undefined && stage > prev) setTimeout(() => celebrate(s, stage), 300);
  }
  renderGarden();
  refreshDetail();
}

document.addEventListener('click', (e) => {
  const actionEl = e.target.closest('[data-action]');
  if (actionEl) {
    e.stopPropagation();
    if (actionEl.dataset.action === 'water') care(actionEl.dataset.id, 'water');
    if (actionEl.dataset.action === 'plant') (getMe() ? openPlant() : openWelcome());
    return;
  }
  const tile = e.target.closest('.tile[data-id]');
  if (tile) openSeed(tile.dataset.id);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.classList?.contains('tile') && e.target.dataset.id) openSeed(e.target.dataset.id);
});
// ---------- view: field or floating 3D space ----------
const VIEW_KEY = 'idea-garden-view';
const space = createSpace({ field: $('#field'), garden: $('#garden') });
function setView(view) {
  const on = view === 'space';
  space.setEnabled(on);
  document.body.classList.toggle('in-space', on);
  const b = $('#view-btn');
  b.textContent = on ? '🌾 Field view' : '🪐 Space view';
  b.setAttribute('aria-pressed', String(on));
  localStorage.setItem(VIEW_KEY, view);
}
$('#view-btn').addEventListener('click', () => setView(space.enabled ? 'field' : 'space'));
setView(new URLSearchParams(location.search).get('view') || localStorage.getItem(VIEW_KEY) || 'field');

$('#plant-btn').addEventListener('click', () => (getMe() ? openPlant() : openWelcome()));
$('#filters').addEventListener('click', (e) => {
  const chip = e.target.closest('.chip');
  if (!chip) return;
  filter = chip.dataset.filter;
  document.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === chip));
  renderGarden();
});

(async function main() {
  renderScenery();
  setInterval(renderScenery, 10 * 60 * 1000);
  renderMe();
  store = await createStore();
  $('#mode').textContent = store.mode === 'shared' ? '🌍 Shared garden' : '🏡 Local mode (only you can see this garden)';
  store.onChange(() => { clearTimeout(main.t); main.t = setTimeout(refresh, 150); });
  await refresh();
  if (!getMe()) openWelcome();
})();
