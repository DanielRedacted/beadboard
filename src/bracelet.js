// Bracelet builder: spherical beads on a string, edited as a straight strand and previewed as a shaded 3D loop,
// with the string-length / bead-count calculator (math in core.js). Beads on a string carry their own size and
// color(s), so a design never depends on the tray. The bead tray, saved wrist sizes and fit allowances are one
// file shared by every bracelet: palettes/bracelet.json. Lengths are mm internally; wrists show in the chosen unit.
import * as C from './core.js';
import { BRACELET } from './presets.js';
import { sizeCanvas } from './render.js';
import * as store from './store.js';
import { swatch } from './palette.js';
import { card } from './board.js';
import { popupMenu } from './menu.js';
import { ownTouch } from './touch.js';

const $ = s => document.querySelector(s);
const TAU = 2 * Math.PI;
const SAMPLE = ['#e2574c', '#f2cd37', '#3370c0'];
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const closeDialogs = () => document.querySelectorAll('dialog[open]').forEach(d => d.close());

// ---------- kit: tray, wrists, fit allowances ----------
function readKit(k) {
  const kit = { beads: [], wrists: structuredClone(BRACELET.wrists), ease: { ...BRACELET.ease } };
  if (!k || typeof k !== 'object') return kit;
  if (Array.isArray(k.beads)) kit.beads = k.beads.filter(C.validBead);
  if (Array.isArray(k.wrists)) kit.wrists = k.wrists.filter(w => w && typeof w.name === 'string' && Number.isFinite(w.mm) && w.mm > 0);
  for (const f of C.FITS) if (Number.isFinite(k.ease?.[f]) && k.ease[f] >= 0) kit.ease[f] = k.ease[f];
  return kit;
}
// An empty tray starts with the default kit, as an empty medium palette does (mediumPalette() in app.js).
const withBeads = kit => (kit.beads.length ? kit : { ...kit, beads: structuredClone(BRACELET.beads) });
const kit = withBeads(readKit(await store.loadPalette('bracelet').catch(() => null)));

// ---------- units ----------
const unit = () => (['in', 'cm'].includes(localStorage.unit) ? localStorage.unit : navigator.language === 'en-US' ? 'in' : 'cm');
const PER = { in: 25.4, cm: 10 }, DP = { in: 2, cm: 1 };
const toUnit = mm => +(mm / PER[unit()]).toFixed(DP[unit()]);
const fromUnit = v => v * PER[unit()];
const fmt = mm => `${(mm / PER[unit()]).toFixed(DP[unit()])} ${unit()}`;

// ---------- drawing ----------
// Small seeded PRNG (mulberry32) and string hash (FNV-1a), so a marbled bead's veins are stable from frame to frame.
const rng = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = str => [...str].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);

// One spherical bead at (x, y), radius r. angle = direction of the string through it. dim darkens beads at the back
// of the loop. seed (the bead's place on the string) varies the marbling, so identical beads still differ.
export function drawBead(ctx, x, y, r, b, angle = 0, dim = 0, seed = 0) {
  if (!(r > 0.3)) return;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.clip();
  ctx.translate(x, y);
  ctx.save();
  ctx.rotate(angle);
  ctx.fillStyle = b.hex;
  ctx.fillRect(-r, -r, 2 * r, 2 * r);
  if (b.hex2) {
    if (b.mix === 'blend') {
      const g = ctx.createLinearGradient(0, -r, 0, r);
      g.addColorStop(0.15, b.hex);
      g.addColorStop(0.85, b.hex2);
      ctx.fillStyle = g;
      ctx.fillRect(-r, -r, 2 * r, 2 * r);
    } else { // marble: a faint wash of the second color, soft veins of it, and a thin vein of the first crossing them
      const rnd = rng(hash(b.hex + b.hex2) + seed * 7919), s = () => rnd() * 2 - 1;
      ctx.rotate(rnd() * TAU);
      const wash = ctx.createLinearGradient(-r, -r, r, r);
      wash.addColorStop(0, `${b.hex2}00`);
      wash.addColorStop(1, `${b.hex2}55`);
      ctx.fillStyle = wash;
      ctx.fillRect(-r, -r, 2 * r, 2 * r);
      ctx.lineCap = 'round';
      // Each vein is stroked wide and faint, then narrower and stronger, for a soft edge without ctx.filter.
      const vein = (color, w) => {
        const y0 = s() * 0.8 * r, y1 = s() * 0.8 * r, c1 = s() * 1.2 * r, c2 = s() * 1.2 * r;
        ctx.strokeStyle = color;
        for (const [k, a] of [[1, 0.18], [0.5, 0.4], [0.18, 0.85]]) {
          ctx.globalAlpha = a;
          ctx.lineWidth = w * k * r;
          ctx.beginPath(); ctx.moveTo(-1.1 * r, y0); ctx.bezierCurveTo(-0.3 * r, c1, 0.3 * r, c2, 1.1 * r, y1); ctx.stroke();
        }
      };
      for (let k = 3 + (rnd() < 0.5); k > 0; k--) vein(b.hex2, 0.25 + rnd() * 0.35);
      vein(b.hex, 0.12);
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
  // Light from the top left: a soft highlight falling off to a darker rim.
  const g = ctx.createRadialGradient(-0.35 * r, -0.4 * r, 0.04 * r, 0, 0, r);
  g.addColorStop(0, 'rgba(255,255,255,.8)');
  g.addColorStop(0.15, 'rgba(255,255,255,.3)');
  g.addColorStop(0.45, 'rgba(255,255,255,0)');
  g.addColorStop(0.8, 'rgba(0,0,0,.12)');
  g.addColorStop(1, 'rgba(0,0,0,.45)');
  ctx.fillStyle = g;
  ctx.fillRect(-r, -r, 2 * r, 2 * r);
  if (dim > 0) { ctx.fillStyle = `rgba(0,0,0,${dim})`; ctx.fillRect(-r, -r, 2 * r, 2 * r); }
  ctx.restore();
}

const ring = (ctx, x, y, r, color) => { ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r + 3, 0, TAU); ctx.stroke(); };
const ease = d => kit.ease[d.fit] ?? 0;
// With nothing strung yet, the bead about to be used stands in so the length already allows for its thickness.
const recommended = (d, extra) => C.stringLength(d.beads.length ? d.beads : extra ? [extra] : [], d.wristMm, ease(d));

// The bracelet as a closed loop: beads around a circle as long as the string, tilted toward the viewer, with weak
// perspective, drawn back to front (painter's order, like iso.js). The bare string shows where beads are still missing.
function drawLoop(ctx, d, W, H, { yaw = 0, tilt = 1, sel = -1, theme, extra = null }) {
  const beads = d.beads, L = Math.max(recommended(d, extra), C.strandLength(beads), 1);
  const R = L / TAU, dmax = Math.max(4, ...beads.map(b => b.mm)), D = R * 5;
  const px = (0.92 * Math.min(W, H)) / 2 / ((R + dmax / 2) * (D / (D - R))); // fits the nearest point; steady while tilting
  const at = th => {
    const a = th + yaw, z = R * Math.sin(a), depth = z * Math.cos(tilt), f = D / (D - depth);
    return { x: W / 2 + R * Math.cos(a) * f * px, y: H / 2 + z * Math.sin(tilt) * f * px, depth, f, a };
  };
  const items = [], N = 120;
  for (let k = 0; k < N; k++) {
    const p = at((TAU * k) / N), q = at((TAU * (k + 1)) / N);
    items.push({ depth: (p.depth + q.depth) / 2, draw() {
      ctx.strokeStyle = theme.muted;
      ctx.lineWidth = Math.max(1, 0.8 * px * p.f);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
    } });
  }
  let s = 0;
  beads.forEach((b, i) => {
    const p = at((TAU * (s + b.mm / 2)) / L), r = (b.mm / 2) * px * p.f;
    s += b.mm;
    // Sorted by its front surface, so the string passing through its centre stays hidden.
    items.push({ depth: p.depth + b.mm / 2, draw() {
      drawBead(ctx, p.x, p.y, r, b, Math.atan2(Math.cos(p.a) * Math.sin(tilt), -Math.sin(p.a)), 0.22 * (0.5 - p.depth / (2 * R)), i);
      if (i === sel) ring(ctx, p.x, p.y, r, theme.accent);
    } });
  });
  ctx.lineCap = 'round';
  items.sort((a, b) => a.depth - b.depth).forEach(it => it.draw());
}

export function initBracelet(app) {
  const loopCv = $('#br-loop'), lineCv = $('#br-line'), wristPick = $('#br-wrist-pick'), wristIn = $('#br-wrist'), unitSel = $('#br-unit');
  let sel = -1, cur = null, shown = null, lineX = 0, yaw = 0, tilt = 1.05, hits = [], trayOpen = false;

  const saveKit = () => store.savePalette('bracelet', kit).catch(e => app.fail('Could not save your beads', e));
  const refresh = () => { if (app.design) { panel(); app.redraw(); } else app.refreshHome(); };
  const prep = cv => { const dpr = sizeCanvas(cv), c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); c.setTransform(dpr, 0, 0, dpr, 0, 0); return c; };

  // The strand laid out straight and to scale on a string as long as the recommended length: bare string = room left.
  function drawLine(ctx, d, W, H, theme) {
    const beads = d.beads, used = C.strandLength(beads), rec = recommended(d, cur), L = Math.max(rec, used, 1), pad = 28;
    const s = Math.max(3, (W - 2 * pad) / L); // px per mm; below 3 the strand scrolls sideways instead
    lineX = Math.max(0, Math.min(L * s + 2 * pad - W, lineX));
    const x0 = pad - lineX, y = H / 2 - 8;
    ctx.strokeStyle = theme.muted;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x0, y); ctx.lineTo(x0 + L * s, y);
    for (const x of [x0, x0 + rec * s]) { ctx.moveTo(x, y - 8); ctx.lineTo(x, y + 8); } // start and recommended end
    ctx.stroke();
    hits = [];
    let x = x0;
    beads.forEach((b, i) => {
      const r = (b.mm / 2) * s;
      drawBead(ctx, x + r, y, r, b, 0, 0, i);
      if (i === sel) ring(ctx, x + r, y, r, theme.accent);
      hits.push([x, x + 2 * r]);
      x += 2 * r;
    });
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const left = rec - used, label = left > 1 ? `${fmt(left)} left` : left < -1 ? `${fmt(-left)} over` : '';
    const half = ctx.measureText(label).width / 2 + 4, mid = x0 + (used + Math.max(left, -left) / 2 * Math.sign(left || 1)) * s;
    ctx.fillStyle = left < 0 ? theme.accent : theme.muted;
    ctx.fillText(label, Math.max(half, Math.min(W - half, mid)), H - 6); // kept on screen
  }

  function render() {
    const d = app.design;
    if (!d) return;
    if (sel >= d.beads.length) sel = -1;
    drawLoop(prep(loopCv), d, loopCv.clientWidth, loopCv.clientHeight, { yaw, tilt, sel, theme: app.theme, extra: cur });
    drawLine(prep(lineCv), d, lineCv.clientWidth, lineCv.clientHeight, app.theme);
  }

  function thumb(cv, d) {
    const ctx = cv.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    drawLoop(ctx, d, cv.width, cv.height, { tilt: 0.95, theme: app.theme });
  }

  // ---------- the side panel ----------
  function result(d) {
    const e = ease(d), rec = recommended(d, cur), model = cur || d.beads.at(-1), thick = rec - d.wristMm - e;
    const out = $('#br-rec');
    out.textContent = fmt(rec);
    out.title = `${fmt(d.wristMm)} wrist + ${fmt(e)} ${BRACELET.fits[d.fit].toLowerCase()} fit` + (thick > 0.05 ? ` + ${fmt(thick)} bead thickness` : '');
    const msg = $('#br-more'), add = $('#br-fill');
    add.hidden = true;
    msg.textContent = '';
    if (!model) return;
    const k = C.beadsToFit(d.beads, model.mm, d.wristMm, e), over = C.innerLength(d.beads) - d.wristMm - e;
    if (k > 0) {
      add.hidden = false;
      add.textContent = `Add ${k} × ${model.mm} mm`;
      add.onclick = () => insert(Array(k).fill(model), true);
    } else msg.textContent = over > model.mm / 2 ? `Too long by ${fmt(over)}` : 'Just right';
  }

  function panel() {
    const d = app.design;
    if (!d) return;
    if (d !== shown) { shown = d; sel = -1; lineX = 0; yaw = 0; }
    if (sel >= d.beads.length) sel = -1;
    wristPick.replaceChildren(new Option('Custom', ''), ...kit.wrists.map((w, i) => new Option(w.name, String(i))));
    const m = kit.wrists.findIndex(w => Math.abs(w.mm - d.wristMm) < 0.05);
    wristPick.value = m < 0 ? '' : String(m);
    wristIn.value = toUnit(d.wristMm);
    unitSel.value = unit();
    $('#br-wrist-sum').textContent = `${m < 0 ? '' : `${kit.wrists[m].name} · `}${toUnit(d.wristMm)} ${unit()}`;
    $('#br-fit-sum').textContent = BRACELET.fits[d.fit];
    document.querySelectorAll('#br-fit [data-fit]').forEach(b => b.classList.toggle('on', b.dataset.fit === d.fit));
    result(d);
    const b = d.beads[sel];
    $('#br-sel-text').textContent = b ? `${sel + 1} / ${d.beads.length} · ${b.name ? `${b.name} ` : ''}${b.mm} mm` : '';
    $('#br-sel').classList.toggle('none', !b);
    $('#br-left').disabled = !b || sel === 0;
    $('#br-right').disabled = !b || sel === d.beads.length - 1;
    $('#br-edit').disabled = $('#br-remove').disabled = !b;
    tray($('#br-tray'), i => { cur = kit.beads[i]; insert([cur]); });
  }

  // ---------- editing the string ----------
  function insert(list, atEnd = false) {
    const d = app.design;
    if (d.beads.length + list.length > C.MAX_BEADS) return app.toast(`A bracelet can hold up to ${C.MAX_BEADS} beads.`);
    const at = atEnd || sel < 0 ? d.beads.length : sel + 1;
    if (at === d.beads.length) lineX = Infinity; // keep the end of the strand in view
    app.edit(() => {
      d.beads.splice(at, 0, ...list.map(b => structuredClone(b)));
      if (sel >= 0 && !atEnd) sel = at + list.length - 1;
    });
  }
  function move(dir) {
    const d = app.design, j = sel + dir;
    if (sel < 0 || j < 0 || j >= d.beads.length) return;
    app.edit(() => { [d.beads[sel], d.beads[j]] = [d.beads[j], d.beads[sel]]; sel = j; });
  }
  function remove() {
    const d = app.design;
    if (sel < 0) return;
    app.edit(() => { d.beads.splice(sel, 1); sel = Math.min(sel, d.beads.length - 1); }); // the next bead is selected, so Delete can repeat
  }
  const select = i => { sel = i; panel(); app.redraw(); };
  function editSel() {
    const d = app.design, i = sel;
    if (i < 0) return;
    openBead(d.beads[i], o => app.edit(() => { d.beads[i] = o; }), remove, 'Remove from string');
  }

  function key(e) {
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); move(k === 'ArrowLeft' ? -1 : 1); }
    else if ((k === 'Delete' || k === 'Backspace') && sel >= 0) { e.preventDefault(); remove(); }
    else if (k === 'Escape' && sel >= 0) select(-1);
  }

  // ---------- bead tray ----------
  function tray(box, onPick) {
    box.replaceChildren();
    kit.beads.forEach((b, i) => {
      const s = swatch({ name: b.name || `${b.mm} mm bead`, hex: b.hex }, b === cur);
      if (b.hex2) { s.style.setProperty('--c2', b.hex2); s.dataset.mix = b.mix; }
      s.dataset.count = b.mm; // the size badge
      s.title = `${b.name ? `${b.name} · ` : ''}${b.mm} mm`;
      s.onclick = () => onPick(i);
      s.oncontextmenu = e => popupMenu(e, [['Edit…', () => editTray(i)], ['Delete', () => deleteTray(i), 'danger']]);
      box.append(s);
    });
  }
  const addBead = () => openBead(null, o => { kit.beads.push(o); cur = o; saveKit(); refresh(); });
  const editTray = i => openBead(kit.beads[i], o => { if (cur === kit.beads[i]) cur = o; kit.beads[i] = o; saveKit(); refresh(); }, () => deleteTray(i), 'Delete');
  const deleteTray = i => { if (cur === kit.beads[i]) cur = null; kit.beads.splice(i, 1); saveKit(); refresh(); };

  // ---------- dialogs ----------
  // bead = null adds one. onDelete shows the delete button, labelled delLabel.
  function openBead(bead, onSave, onDelete, delLabel) {
    const dlg = $('#bead-dlg'), form = $('#bead-form'), pv = $('#bead-preview');
    const mm = $('#bead-mm'), hex = $('#bead-hex'), two = $('#bead-two'), hex2 = $('#bead-hex2'), mix = $('#bead-mix'), name = $('#bead-name');
    const b = bead || { mm: cur?.mm || 8, hex: '#e2574c' };
    $('#bead-title').textContent = bead ? 'Edit bead' : 'Add bead';
    mm.value = b.mm; hex.value = b.hex; two.checked = !!b.hex2; hex2.value = b.hex2 || '#ffffff'; mix.value = b.mix || 'marble'; name.value = b.name || '';
    form.classList.toggle('editing', !!onDelete);
    $('#bead-delete').textContent = delLabel || 'Delete';
    const read = () => {
      const o = { mm: +mm.value, hex: hex.value };
      if (two.checked) { o.hex2 = hex2.value; o.mix = mix.value; }
      if (name.value.trim()) o.name = name.value.trim();
      return o;
    };
    const show = () => {
      form.classList.toggle('two', two.checked);
      const c = pv.getContext('2d');
      c.clearRect(0, 0, pv.width, pv.height);
      drawBead(c, pv.width / 2, pv.height / 2, pv.width * 0.42, { ...read(), mm: 1 });
    };
    form.oninput = show;
    show();
    form.onsubmit = e => { e.preventDefault(); const o = read(); if (!C.validBead(o)) return; dlg.close(); onSave(o); };
    $('#bead-delete').onclick = () => { dlg.close(); onDelete?.(); };
    closeDialogs();
    dlg.showModal();
  }

  // i = -1 saves a new wrist size (prefilled with mm).
  function openWrist(i, mm) {
    const dlg = $('#wrist-dlg'), w = kit.wrists[i], size = $('#wrist-mm'), name = $('#wrist-name');
    $('#wrist-title').textContent = w ? 'Edit wrist size' : 'Save wrist size';
    $('#wrist-unit').textContent = unit();
    name.value = w?.name || '';
    size.value = toUnit(w?.mm ?? mm ?? BRACELET.wrists[1].mm);
    $('#wrist-form').onsubmit = e => {
      e.preventDefault();
      const v = fromUnit(+size.value);
      if (!(v > 0 && v <= 1000)) return;
      const nw = { name: name.value.trim() || 'Wrist', mm: v };
      if (w) Object.assign(w, nw); else kit.wrists.push(nw);
      dlg.close();
      saveKit();
      refresh();
    };
    closeDialogs();
    dlg.showModal();
    name.focus();
  }

  // Edit > Bracelet Fit Settings: how much slack each fit adds to the wrist. Bead thickness is always added on top.
  function fitSettings() {
    const ins = C.FITS.map(f => $(`#fit-${f}`)), fill = e => ins.forEach((inp, k) => { inp.value = toUnit(e[C.FITS[k]]); });
    fill(kit.ease);
    $('#fit-unit').textContent = unit() === 'in' ? 'inches' : 'centimeters';
    $('#fit-reset').onclick = () => fill(BRACELET.ease);
    $('#fit-form').onsubmit = e => {
      e.preventDefault();
      const v = ins.map(inp => fromUnit(+inp.value));
      if (!v.every(x => Number.isFinite(x) && x >= 0)) return;
      C.FITS.forEach((f, k) => { kit.ease[f] = v[k]; });
      $('#fit-dlg').close();
      saveKit();
      refresh();
    };
    closeDialogs();
    $('#fit-dlg').showModal();
  }
  for (const id of ['bead', 'wrist', 'fit']) $(`#${id}-cancel`).onclick = () => $(`#${id}-dlg`).close();

  // ---------- home screen ----------
  const sample = mm => ({ wristMm: mm, fit: 'regular', beads: Array.from({ length: C.beadsToFit([], 8, mm, kit.ease.regular) }, (_, i) => ({ mm: 8, hex: SAMPLE[i % 3] })) });
  const create = (mm = (kit.wrists[1] || kit.wrists[0])?.mm || BRACELET.wrists[1].mm) =>
    app.create({ version: 1, kind: 'bracelet', id: crypto.randomUUID(), name: 'Untitled bracelet', wristMm: mm, fit: 'regular', beads: [], updatedAt: Date.now() });
  function plusCard(cv) {
    const c = cv.getContext('2d'), x = cv.width / 2, y = cv.height / 2;
    c.strokeStyle = app.theme.muted;
    c.lineWidth = 3;
    c.setLineDash([8, 8]);
    c.beginPath(); c.arc(x, y, cv.height * 0.32, 0, TAU); c.stroke();
    c.setLineDash([]);
    c.beginPath(); c.moveTo(x - 14, y); c.lineTo(x + 14, y); c.moveTo(x, y - 14); c.lineTo(x, y + 14); c.stroke();
  }

  // One card per saved wrist size (click = new bracelet for it), then the bead tray.
  function homeRows() {
    const head = el('div', 'shelf-head'), row = el('div', 'shelf'), colors = el('details', 'colors'), sum = el('summary'), box = el('div', 'swatches'), bar = el('menu');
    head.append(el('h3', '', 'Bracelets'));
    kit.wrists.forEach((w, i) => {
      card(row, { label: w.name, sub: `${fmt(w.mm)} wrist`, draw: cv => thumb(cv, sample(w.mm)), onClick: () => create(w.mm) });
      row.lastElementChild.oncontextmenu = e => popupMenu(e, [
        ['Edit…', () => openWrist(i)],
        ['Delete', () => { kit.wrists.splice(i, 1); saveKit(); refresh(); }, 'danger'],
      ]);
    });
    card(row, { label: 'New wrist size…', sub: 'Measure and save one', draw: plusCard, onClick: () => openWrist(-1) });
    sum.textContent = `Beads · ${kit.beads.length}`;
    box.dataset.style = 'sphere';
    tray(box, editTray);
    const add = el('button', 'primary', '+ Add bead');
    add.onclick = addBead;
    bar.append(add);
    colors.append(sum, box, bar);
    colors.open = trayOpen;
    colors.ontoggle = () => { trayOpen = colors.open; };
    return [head, row, colors];
  }

  // ---------- wiring ----------
  const setWrist = mm => { const d = app.design; if (Math.abs(d.wristMm - mm) > 1e-6) app.edit(() => { d.wristMm = mm; }); else panel(); };
  wristPick.onchange = () => { const w = kit.wrists[+wristPick.value]; if (w && wristPick.value !== '') setWrist(w.mm); };
  wristIn.onchange = () => { const v = fromUnit(+wristIn.value); if (v > 0 && v <= 1000) setWrist(v); else panel(); };
  unitSel.onchange = () => { localStorage.unit = unitSel.value; panel(); app.redraw(); };
  $('#br-save-wrist').onclick = () => openWrist(-1, app.design?.wristMm);
  document.querySelectorAll('#br-fit [data-fit]').forEach(b => (b.onclick = () => {
    const d = app.design;
    if (d && d.fit !== b.dataset.fit) app.edit(() => { d.fit = b.dataset.fit; });
  }));
  $('#br-add-bead').onclick = addBead;
  $('#br-left').onclick = () => move(-1);
  $('#br-right').onclick = () => move(1);
  $('#br-edit').onclick = editSel;
  $('#br-remove').onclick = remove;

  // Strand: click a bead to select it; drag or scroll to slide along a long strand.
  let drag = null;
  const cx = e => e.clientX - lineCv.getBoundingClientRect().left;
  lineCv.addEventListener('pointerdown', e => { try { lineCv.setPointerCapture(e.pointerId); } catch {} drag = { x: e.clientX, x0: lineX, moved: false }; });
  lineCv.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 6) drag.moved = true;
    if (drag.moved) { lineX = drag.x0 - dx; app.redraw(); }
  });
  lineCv.addEventListener('pointerup', e => { if (drag && !drag.moved) { const x = cx(e); select(hits.findIndex(([a, b]) => x >= a && x <= b)); } drag = null; });
  lineCv.addEventListener('pointercancel', () => { drag = null; });
  lineCv.addEventListener('wheel', e => { e.preventDefault(); lineX += e.deltaX || e.deltaY; app.redraw(); }, { passive: false });
  lineCv.addEventListener('contextmenu', e => e.preventDefault());

  // Loop: drag to turn it and tip it toward or away from you.
  let spin = null;
  loopCv.addEventListener('pointerdown', e => { try { loopCv.setPointerCapture(e.pointerId); } catch {} spin = { x: e.clientX, y: e.clientY }; });
  loopCv.addEventListener('pointermove', e => {
    if (!spin) return;
    yaw -= (e.clientX - spin.x) * 0.01;
    tilt = Math.max(0.12, Math.min(Math.PI / 2, tilt + (e.clientY - spin.y) * 0.01));
    spin = { x: e.clientX, y: e.clientY };
    app.redraw();
  });
  for (const t of ['pointerup', 'pointercancel']) loopCv.addEventListener(t, () => { spin = null; });
  loopCv.addEventListener('contextmenu', e => e.preventDefault());

  ownTouch(lineCv);
  ownTouch(loopCv);

  const resized = new ResizeObserver(() => { if (app.design) app.redraw(); });
  resized.observe($('#br-loop-wrap'));
  resized.observe($('#br-line-wrap'));

  return { render, panel, key, thumb, homeRows, create, addBead, fitSettings };
}
