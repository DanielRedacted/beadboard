// Wires the editor together: state, actions (menus + buttons + keys + gestures), pointer/touch input, autosave.
import * as C from './core.js';
import { MEDIA, PARTS, typeKey } from './presets.js';
import { geom, drawCells, hitTest, readTheme, fitView, drawThumb, drawNumbers, drawHeights, cellStyle, sizeCanvas } from './render.js';
import { initBracelet } from './bracelet.js';
import { drawIso } from './iso.js';
import { loadImageFile, imageFromUrl, coverFit, sampleGrid, drawPhoto } from './photo.js';
import * as store from './store.js';
import { exportDesign, exportJson } from './export.js';
import { printDesign } from './print.js';
import { initPalette, swatch } from './palette.js';
import { initSetup, card, sample, sizeLabel, legoFits } from './board.js';
import { buildMenu, syncMenu, matchShortcut, popupMenu, run, MAC } from './menu.js';
import { initUpdater } from './updater.js';
import { ownTouch, watchTouch } from './touch.js';

const $ = s => document.querySelector(s);
const cv = $('#editor'), ctx = cv.getContext('2d');
const isoCv = $('#iso'), isoCtx = isoCv.getContext('2d');

let design = null, view = { s: 20, ox: 0, oy: 0 }, tool = 'hand', color = 0, highlightOn = false;
let undo = [], redo = [], placing = null, theme = null, action = null, photoImg = null, isoRot = 0, nativeMenu = false;
let photoVis = 0; // 0..1: how much of the photo shows through the beads. Starts at 0 for every design.
// On the home screen: { medium, palette, cells: [], redraw } stands in for a design, so the color dialog edits a medium's saved palette.
let palTarget = null, homePart = 'plate';
const pref = (k, def) => (localStorage[k] == null ? def : localStorage[k] === '1');
let showNumbers = pref('numbers', true), showHeights = pref('heights', true);

const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 3000); };
const fail = (what, err) => { console.error(err); toast(`${what}: ${err?.message || err}`); };
const closeDialogs = () => document.querySelectorAll('dialog[open]').forEach(d => d.close());
const highlight = () => (highlightOn && design?.palette?.[color] ? color : null);
// The open design if it's a grid (mosaic); null on the home screen or while a bracelet is open.
const grid = () => (design && !design.kind ? design : null);

// ---------- palette + board dialog + bracelet ----------
const palette = initPalette({
  get design() { return design ? grid() : palTarget; },
  get color() { return color; },
  get placing() { return !!placing; },
  get highlightOn() { return highlightOn; },
  setColor(i) { color = i; palette.render(); syncUI(); draw(); },
  changed() { if (design) changed(); else palTarget?.redraw(); },
  resetHistory() { undo = []; redo = []; syncUI(); },
  useChanged() { if (!design) return palTarget?.redraw(); palette.render(); preview(); save(); },
  clearColor(i) { pushUndo(); C.clearColor(design.cells, i); redo = []; changed(); },
  toggleHighlight: () => actions.toggleHighlight(),
  fail,
});

const setup = initSetup({
  current: () => grid(),
  placing: () => !!placing,
  setType: (m, p) => setType(m, p),
  setBoard: (b, l) => setBoard(b, l),
  reposition: () => actions.replacePhoto(),
});
const setupBox = $('#setup');
setupBox.addEventListener('toggle', () => requestAnimationFrame(fit)); // the canvas just changed height

const bracelet = initBracelet({
  get design() { return design?.kind === 'bracelet' ? design : null; },
  get theme() { return theme; },
  edit(fn) { pushUndo(); redo = []; fn(); changed(); },
  create: d => openDesign(d, true),
  redraw: () => draw(),
  refreshHome: () => { if (!design) home(); },
  fail, toast,
});

// A medium's saved palette; seeded from the built-in one the first time.
async function mediumPalette(medium) {
  let pal = await store.loadPalette(medium).catch(() => null);
  if (!Array.isArray(pal) || !pal.length) { pal = structuredClone(MEDIA[medium].palette); await store.savePalette(medium, pal).catch(e => fail('Could not save palette', e)); }
  return pal;
}

// A new design isn't written to disk until its first change, so looking at a template leaves nothing behind.
// photo = { img, dataUrl } goes straight into placement. showSetup opens the board settings bar.
async function create({ name = 'Untitled', medium, part, board, lattice, photo, look = 'raw', showSetup = false }) {
  localStorage.lastMedium = medium;
  if (part) localStorage.lastPart = part;
  const d = { version: 1, id: crypto.randomUUID(), name, medium, part, lattice, board, palette: await mediumPalette(medium), cells: C.emptyCells(board), photo: null, look, rev: 0, updatedAt: Date.now() };
  await openDesign(d, true, showSetup);
  if (photo) startPlacing(photo.img, photo.dataUrl, null);
}

// Custom and image starts: last-used type on its first board, settings bar open. Images preview fused, as the beads will end up.
function startNew(photo) {
  const m = MEDIA[localStorage.lastMedium] ? localStorage.lastMedium : 'perler', s = MEDIA[m].sizes[0];
  const part = m === 'lego' ? (PARTS[localStorage.lastPart] ? localStorage.lastPart : 'plate') : undefined;
  return create({ name: photo?.name || 'Untitled', medium: m, part, board: structuredClone(s.board), lattice: s.lattice || MEDIA[m].lattice, photo, look: photo && m !== 'lego' ? 'ironed' : 'raw', showSetup: true });
}

// Every upload is kept once in the home screen's "My images" row.
async function keepImage(photo) {
  const list = await store.listImages().catch(() => []);
  if (!list.some(x => x.dataUrl === photo.dataUrl)) await store.saveImage({ id: crypto.randomUUID(), name: photo.name, dataUrl: photo.dataUrl, addedAt: Date.now() }).catch(e => fail('Could not keep the image', e));
}

// ---------- theme ----------
function applyTheme() {
  const t = localStorage.theme || 'auto';
  if (t === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
  theme = readTheme();
  syncUI();
  draw();
  draw3D();
}
const retheme = () => { applyTheme(); if (!design) home(); }; // the home screen's thumbnails use theme colors too
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', retheme);

// ---------- touch mode: follows the pointer actually being used ----------
const setTouch = on => { if (document.body.classList.contains('touch') !== on) document.body.classList.toggle('touch', on); };
setTouch(matchMedia('(pointer: coarse)').matches);
watchTouch(setTouch);
// WebKitGTK (Linux/ChromeOS) pinch-zooms the whole window, controls and all. Only the board zooms (ownTouch below).
for (const t of ['touchstart', 'touchmove']) addEventListener(t, e => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });

// ---------- drawing ----------
let frame = 0, isoFrame = 0;
const draw = () => { frame ||= requestAnimationFrame(() => { frame = 0; paint(); }); };
// The 3D view is redrawn on stroke end / imports / view changes, not per painted cell (it's heavy on big boards).
const stacked = () => document.body.classList.contains('stacked'); // the 3D minimap only exists while something is stacked
const draw3D = () => { if (stacked()) isoFrame ||= requestAnimationFrame(() => { isoFrame = 0; paint3D(); }); };

// Keep at least a quarter of the board on screen so it can't be lost by panning.
function clampView() {
  const g = geom(design), W = cv.clientWidth, H = cv.clientHeight, bw = g.w * view.s, bh = g.h * view.s;
  const mx = Math.min(bw * 0.25, W * 0.5), my = Math.min(bh * 0.25, H * 0.5);
  view.ox = Math.min(W - mx, Math.max(mx - bw, view.ox));
  view.oy = Math.min(H - my, Math.max(my - bh, view.oy));
}

function paint() {
  const dpr = sizeCanvas(cv);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cv.width, cv.height);
  if (!design) return;
  if (design.kind) return bracelet.render();
  clampView();
  ctx.setTransform(dpr * view.s, 0, 0, dpr * view.s, dpr * view.ox, dpr * view.oy);
  const hl = highlight();
  if (placing) {
    // The converted pieces are the preview; the image shows around the board (for positioning) and through the slider.
    const g = geom(design);
    drawPhoto(ctx, placing.img, placing.t);
    ctx.save();
    ctx.globalAlpha = 1 - photoVis;
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, g.w, g.h);
    ctx.restore();
    drawCells(ctx, design, { theme, alpha: 1 - photoVis, colorAt: (r, c) => placing.grid?.[r]?.[c] ?? -1 }); // the grid lags a frame behind a board change
    ctx.lineWidth = 2 / view.s;
    ctx.strokeStyle = theme.accent;
    ctx.strokeRect(0, 0, g.w, g.h);
  } else if (photoVis > 0 && design.photo && photoImg) {
    drawCells(ctx, design, { theme, colorAt: () => -1 });
    drawPhoto(ctx, photoImg, design.photo);
    drawCells(ctx, design, { theme, alpha: 1 - photoVis, empty: false, highlight: hl });
  } else drawCells(ctx, design, { theme, highlight: hl });
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (showNumbers) drawNumbers(ctx, design, view, theme.muted);
  if (showHeights && C.stackable(design) && !placing) drawHeights(ctx, design, view);
}

function paint3D() {
  if (!design || !stacked()) return;
  const dpr = sizeCanvas(isoCv);
  isoCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawIso(isoCtx, design, isoRot, isoCv.clientWidth, isoCv.clientHeight, theme.bg);
}
isoCv.onclick = () => $('#iso-wrap').classList.toggle('big'); // the resize redraws it

function fit() {
  if (!grid()) return;
  const pad = showNumbers ? 30 : 20, bar = placing ? 90 : 0; // leave room for numbers and the placement bar
  Object.assign(view, fitView(geom(design), cv.clientWidth, cv.clientHeight - bar, pad));
  draw();
}
const resized = new ResizeObserver(() => { draw(); draw3D(); });
resized.observe($('#editor-wrap'));
resized.observe($('#iso-wrap'));

// ---------- history ----------
// design.photo and design.stash are never changed in place (edits make new objects), so a snapshot keeps them by reference.
const snap = () => (design.kind ? structuredClone({ beads: design.beads, wristMm: design.wristMm, fit: design.fit })
  : { ...structuredClone({ cells: design.cells, board: design.board, lattice: design.lattice }), photo: design.photo, stash: design.stash, entry: design.entry, rev: design.rev });
// design.rev is a token replaced by every change to the pieces (edit = true). Board changes and rotations aren't edits:
// they're applied to every type's pieces alike. Comparing tokens tells whether anything was edited since a type was left
// (setType) or since the image was converted (photo.rev).
function pushUndo(edit = true) { undo.push(snap()); if (undo.length > 100) undo.shift(); if (edit && !design.kind) design.rev = Math.random(); }
// Discard a snapshot that turned out to change nothing.
function dropUndo() { const s = undo.pop(); if (s && !design.kind) design.rev = s.rev; return s; }
function restore(s) {
  const reshaped = JSON.stringify(s.board) !== JSON.stringify(design.board) || s.lattice !== design.lattice, url = design.photo?.dataUrl;
  Object.assign(design, s);
  if (design.photo?.dataUrl !== url) { loadPhoto(); palette.clearPickImage(); }
  if (reshaped) fit();
  changed();
}
function loadPhoto() {
  const d = design, url = d?.photo?.dataUrl;
  photoImg = null;
  if (url) imageFromUrl(url).then(img => { if (design === d && d.photo?.dataUrl === url) { photoImg = img; draw(); } }).catch(() => {});
}
function changed() { save(); if (design?.kind) bracelet.panel(); palette.render(); syncUI(); draw(); draw3D(); }

// ---------- saving ----------
let saveTimer = null, dirty = false, saving = Promise.resolve();
const status = t => { $('#save-status').textContent = t; };
const timeNow = () => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
function save() { if (!design) return; dirty = true; status('Edited'); clearTimeout(saveTimer); saveTimer = setTimeout(flush, 600); }
// Saves are serialised so two writes never race on the same temp file.
function flush(backup = false) {
  clearTimeout(saveTimer);
  saveTimer = null;
  const d = design;
  if (!d || (!dirty && !backup)) return saving;
  dirty = false;
  status('Saving…');
  return (saving = saving.then(() => store.saveDesign(d, backup)).then(
    () => { if (d === design) status(`Saved ${timeNow()}`); },
    e => { if (d === design) { dirty = true; status('Not saved'); } fail('Could not save', e); },
  ));
}
store.onClose(() => flush());

// ---------- open / close ----------
const knownMedia = Object.keys(MEDIA), knownParts = Object.keys(PARTS);
function normalize(d) {
  d.version ??= 1;
  if (d.kind) return d;
  d.look ??= 'raw';
  if (d.medium === 'lego') {
    if (d.part === 'round') d.part = 'tile'; // round tiles are no longer offered; old designs open as tiles
    d.part ??= 'plate';
    if (d.board?.shape === 'rect') d.lattice = 'straight';
  }
  d.rev ??= 0; // older files count as hand-edited, so a type switch maps their colors rather than reconverting the image
  // Saved versions of the other types. A bad one is dropped rather than stopping the design from opening.
  if (d.stash && typeof d.stash === 'object') {
    for (const [k, e] of Object.entries(d.stash))
      if (!e || typeof e !== 'object' || k === typeKey(d) || typeKey(e) !== k || (e.medium === 'lego' && !legoFits(d.board || {}, d.lattice))
        || C.validateDesign({ ...d, ...e, stash: undefined }, knownMedia, knownParts)) delete d.stash[k];
  } else delete d.stash;
  if (d.entry && C.validateDesign({ ...d, cells: d.entry, stash: undefined }, knownMedia, knownParts)) delete d.entry;
  return d;
}
const check = d => (d && !d.broken ? C.validateDesign(normalize(d), knownMedia, knownParts) : 'unreadable file');

// fresh = just created: nothing is written (not even the backup) until the first change.
async function openDesign(d, fresh = false, showSetup = false) {
  await flush(); // leaving a design always saves it first
  if (placing) endPlacing();
  design = d ? normalize(d) : null;
  undo = []; redo = []; color = 0; highlightOn = false; photoVis = 0;
  palette.clearPickImage();
  loadPhoto();
  handTools.open = false;
  setTool('hand');
  $('#iso-wrap').classList.remove('big');
  setupBox.open = showSetup;
  status('');
  if (!d) {
    localStorage.removeItem('lastDesign');
    store.setTitle('');
    home();
  } else {
    localStorage.lastDesign = d.id;
    store.setTitle(d.name);
    if (!fresh) store.saveBackup(d).catch(() => {}); // "Revert to Saved" goes back to the design as it was opened
  }
  if (design?.kind) bracelet.panel();
  palette.render();
  syncUI();
  requestAnimationFrame(() => { fit(); draw(); draw3D(); });
}

// The name lives in the window title; this is the only place it is edited. d may be a design that isn't open (home screen card).
function rename(d) {
  const dlg = $('#rename-dlg'), input = $('#rename-name');
  input.value = d.name;
  $('#rename-form').onsubmit = async e => {
    e.preventDefault();
    dlg.close();
    d.name = input.value.trim() || 'Untitled';
    if (d === design) { store.setTitle(d.name); save(); }
    else { await store.saveDesign(d).catch(err => fail('Could not rename', err)); home(); }
  };
  closeDialogs();
  dlg.showModal();
  input.select();
}
$('#rename-cancel').onclick = () => $('#rename-dlg').close();

// ---------- home screen: start buttons, my designs, then one row of templates (and a palette) per medium ----------
const DOTS = '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></svg>';
// A card that isn't a <button> (it holds one): reachable with Tab, opened with Enter.
const keyable = c => { c.tabIndex = 0; c.setAttribute('role', 'button'); c.onkeydown = e => { if (e.key === 'Enter' && e.target === c) c.click(); }; };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

async function home() {
  const root = el('div'), list = await store.listDesigns().catch(e => (fail('Could not list designs', e), []));

  const start = el('div', 'shelf'), upload = el('button', 'start primary'), custom = el('button', 'start');
  upload.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 5h16v14H4z M4 16l5-5 4 4 3-3 4 4" /><circle cx="9" cy="9" r="1.5" /></svg>Upload image…';
  upload.onclick = () => actions.importPhoto();
  custom.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 5v14 M5 12h14" /></svg>Custom…';
  custom.onclick = () => actions.new();
  start.append(custom, upload);
  root.append(start);

  const head = el('div', 'shelf-head'), mine = el('div', 'shelf');
  head.append(el('h3', '', 'My designs'));
  if (!list.length) mine.append(el('p', 'hint', 'Nothing here yet. Upload an image, or pick a board below.'));
  for (const d of list) {
    const c = el('div', 'card'), err = check(d);
    mine.append(c);
    if (err) {
      c.classList.add('broken');
      c.append(el('b', '', d.name || d.broken || 'Damaged design'), el('small', '', `Can't open: ${err}`));
      continue;
    }
    const cvs = el('canvas'), meta = el('div', 'meta'), txt = el('div'), more = el('button', 'icon');
    more.innerHTML = DOTS;
    cvs.width = cvs.height = 320;
    if (d.kind) bracelet.thumb(cvs, d); else drawThumb(cvs, d, theme);
    txt.append(el('b', '', d.name), el('small', '', `${d.kind ? 'Bracelet' : MEDIA[d.medium].label} · ${new Date(d.updatedAt).toLocaleDateString()}`));
    more.title = 'Rename, export or delete';
    more.setAttribute('aria-label', `More for ${d.name}`);
    meta.append(txt, more);
    c.append(cvs, meta);
    const menu = e => popupMenu(e, [
      ['Rename…', () => rename(d)],
      ['Export…', () => exportJson(d).catch(e2 => fail('Could not export', e2))],
      ['Delete', async () => {
        if (!(await store.ask(`Delete "${d.name}"? This can't be undone.`))) return;
        await store.deleteDesign(d.id).catch(e2 => fail('Could not delete', e2));
        home();
      }, 'danger'],
    ]);
    c.onclick = () => openDesign(d);
    keyable(c);
    c.oncontextmenu = more.onclick = menu; // right-click, long-press or the ⋯ button
  }
  root.append(head, mine);

  const images = await store.listImages().catch(e => (fail('Could not list images', e), []));
  if (images.length) {
    const ih = el('div', 'shelf-head'), row = el('div', 'shelf');
    ih.append(el('h3', '', 'My images'));
    for (const im of images) {
      const c = el('div', 'card'), img = el('img'), meta = el('div', 'meta'), txt = el('div'), more = el('button', 'icon');
      more.innerHTML = DOTS;
      img.src = im.dataUrl;
      img.alt = '';
      txt.append(el('b', '', im.name || 'Image'), el('small', '', new Date(im.addedAt).toLocaleDateString()));
      more.title = 'Delete';
      more.setAttribute('aria-label', `More for ${im.name || 'image'}`);
      meta.append(txt, more);
      c.append(img, meta);
      c.title = 'Start a design from this image';
      keyable(c);
      c.onclick = async () => { try { startNew({ img: await imageFromUrl(im.dataUrl), dataUrl: im.dataUrl, name: im.name }); } catch (e) { fail('Could not open image', e); } };
      c.oncontextmenu = more.onclick = e => popupMenu(e, [['Delete', async () => {
        if (!(await store.ask(`Delete this image from My images? Designs made from it keep their copy.`))) return;
        await store.deleteImage(im.id).catch(e2 => fail('Could not delete', e2));
        home();
      }, 'danger']]);
      row.append(c);
    }
    root.append(ih, row);
  }

  for (const k of Object.keys(MEDIA)) root.append(...(await mediumRows(k)));
  root.append(...bracelet.homeRows());
  $('#home').replaceChildren(...root.childNodes); // built off-screen, so overlapping refreshes can't interleave
}

async function mediumRows(k) {
  const m = MEDIA[k], pal = await mediumPalette(k), part = () => (k === 'lego' ? homePart : undefined);
  const head = el('div', 'shelf-head'), row = el('div', 'shelf'), colors = el('details', 'colors'), sum = el('summary'), box = el('div', 'swatches'), bar = el('menu');
  const target = { medium: k, palette: pal, cells: [], get part() { return part(); }, redraw: swatches };
  const use = fn => () => { palTarget = target; fn(); };

  function cards() {
    row.innerHTML = '';
    for (const p of m.sizes) {
      const lattice = p.lattice || m.lattice;
      card(row, {
        label: sizeLabel(p.board), sub: p.label.replace(/,? \d+ (× \d+|per side)$/, ''), // the label above is the size
        draw: cv => drawThumb(cv, sample(k, part(), p.board, lattice), theme),
        onClick: () => create({ name: 'Untitled', medium: k, part: part(), board: structuredClone(p.board), lattice }),
      });
    }
  }
  function swatches() {
    sum.textContent = `Colors · ${pal.length}`;
    box.dataset.style = cellStyle(target);
    box.innerHTML = '';
    pal.forEach((p, i) => {
      const b = swatch(p);
      b.onclick = use(() => palette.toggleUse(i));
      b.oncontextmenu = e => popupMenu(e, [['Edit…', use(() => palette.open(i))], ['Delete', use(() => palette.remove(i)), 'danger']]);
      box.append(b);
    });
  }

  head.append(el('h3', '', m.label));
  if (k === 'lego') {
    const sel = el('select');
    sel.setAttribute('aria-label', 'LEGO pieces');
    for (const [pk, p] of Object.entries(PARTS)) sel.add(new Option(p.label, pk, false, pk === homePart));
    sel.onchange = () => { homePart = sel.value; cards(); swatches(); };
    head.append(sel);
  }
  const add = el('button', 'primary', '+ Add'), reset = el('button', '', 'Reset to default colors');
  add.onclick = use(() => palette.open(-1));
  reset.onclick = async () => {
    if (!(await store.ask(`Replace your ${m.label} colors with the built-in set? Colors you added will be removed. Existing designs keep their own colors.`))) return;
    pal.splice(0, pal.length, ...structuredClone(m.palette));
    await store.savePalette(k, pal).catch(e => fail('Could not save palette', e));
    swatches();
  };
  bar.append(add, reset, el('span', 'hint', 'Click a color to use or skip it for images. Right-click or long-press to edit or delete.'));
  colors.append(sum, box, bar);
  cards();
  swatches();
  return [head, row, colors];
}

// ---------- tools ----------
// Pan is the resting tool. The hand-edit tools live in a group that opens when one is chosen; closing it goes back to Pan.
const handTools = $('#hand-tools');
function setTool(t) {
  tool = t;
  document.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('active', b.dataset.tool === t));
  if (t !== 'hand') handTools.open = true;
}
document.querySelectorAll('[data-tool]').forEach(b => (b.onclick = () => setTool(b.dataset.tool)));
handTools.addEventListener('toggle', () => { if (!handTools.open && tool !== 'hand') setTool('hand'); });
setTool('hand');

function zoomAt(p, k) {
  const g = toGrid(p);
  if (placing) {
    const t = placing.t;
    Object.assign(t, { x: g.x - (g.x - t.x) * k, y: g.y - (g.y - t.y) * k, scale: t.scale * k });
    return preview();
  }
  view.s = Math.max(2, Math.min(160, view.s * k));
  view.ox = p.x - g.x * view.s;
  view.oy = p.y - g.y * view.s;
  draw();
}
const center = () => ({ x: cv.clientWidth / 2, y: cv.clientHeight / 2 });

// ---------- photo placement ----------
let previewFrame = 0;
function preview() {
  previewFrame ||= requestAnimationFrame(() => {
    previewFrame = 0;
    if (!placing) return;
    placing.grid = C.quantize(sampleGrid(design, placing.img, placing.t), design.palette, placing.dither);
    draw();
  });
}
// t = the design's current photo transform when re-placing its image (Apply then replaces the bottom layer), null for a new image.
function startPlacing(img, dataUrl, t) {
  closeDialogs();
  placing = { img, dataUrl, replace: !!t, t: t ? { x: t.x, y: t.y, scale: t.scale, flip: !!t.flip, rot: t.rot || 0 } : { ...coverFit(img, geom(design)), flip: false, rot: 0 }, dither: t?.dither ?? $('#dither').checked, grid: null };
  $('#flip').checked = placing.t.flip;
  $('#dither').checked = placing.dither;
  document.body.classList.add('placing');
  palette.render();
  syncUI();
  fit();
  preview();
}
function endPlacing() {
  placing = null;
  document.body.classList.remove('placing');
  palette.render();
  syncUI();
  fit();
}
$('#dither').onchange = () => { if (placing) { placing.dither = $('#dither').checked; preview(); } };
$('#flip').onchange = () => { if (placing) { placing.t.flip = $('#flip').checked; preview(); } };
const showPhotoVis = () => { $('#opacity').value = photoVis; $('#opacity-out').textContent = `${Math.round(photoVis * 100)}%`; };
$('#opacity').oninput = () => { photoVis = +$('#opacity').value; showPhotoVis(); draw(); };
$('#place-cancel').onclick = () => endPlacing();
$('#place-apply').onclick = async () => {
  const p = placing, d = design;
  const grid = C.quantize(sampleGrid(d, p.img, p.t), d.palette, p.dither), handEdited = d.photo?.rev !== d.rev;
  if (p.replace) { // same image, moved: it becomes the bottom layer again; plates stacked on top stay
    if (handEdited && !C.isEmpty(d.cells) && !(await store.ask('Convert the image again? Pieces changed by hand on the bottom layer will be replaced.'))) return;
    pushUndo();
    C.setBase(d.cells, grid);
  } else if (C.stackable(d) && !C.isEmpty(d.cells)) { // a new image on LEGO plates slides in as a new bottom layer
    pushUndo();
    if (!C.slideUnder(d.cells, grid)) { dropUndo(); return store.tell(`Some columns already have ${C.MAX_LAYERS} plates, so the image can't slide in underneath. Remove a layer there first.`); }
  } else {
    if (!C.isEmpty(d.cells) && !(await store.ask('Replace the current design with this image?'))) return;
    pushUndo();
    C.setBase(d.cells, grid);
  }
  redo = [];
  design.photo = { dataUrl: p.dataUrl, x: p.t.x, y: p.t.y, scale: p.t.scale, flip: p.t.flip, rot: p.t.rot, dither: p.dither, rev: d.rev };
  photoImg = p.img;
  palette.clearPickImage();
  endPlacing();
  changed();
};

// ---------- type and board: can change at any time ----------
// The open type's pieces and palette live on the design as usual; the other types' versions wait in
// design.stash[typeKey] = { medium, part, cells, palette, rev, pitchMm }. Name, board, image and look are shared.
const copyCells = cells => cells.map(row => row.map(s => s && s.slice()));
const baseLayer = cells => cells.map(row => row.map(s => s && s.slice(0, 1))); // same shape as cells, so resize/rotate apply
const baseOf = s => (s && s.length ? s[0] : -1);
async function setType(medium, part) {
  const d = grid(), from = d && typeKey(d), to = typeKey({ medium, part });
  if (!d || from === to) return;
  if (medium === 'lego' && !legoFits(d.board, d.lattice)) return setup.render();
  const saved = d.stash?.[to];
  const pal = medium === d.medium ? d.palette : saved ? saved.palette : await mediumPalette(medium); // plates and tiles share one
  if (design !== d || typeKey(d) !== from) return; // something else changed it while the palette loaded
  let next;
  if (saved && saved.rev === d.rev) next = { ...saved, palette: pal }; // nothing edited since this type was left: back exactly as it was
  else {
    // Rebuild the bottom layer from what's showing: the image again if the pieces are still just its conversion,
    // else the same pieces (plates <-> tiles) or each one's closest color. Plates stacked above it come back from the stash.
    const same = medium === d.medium, pristine = !same && d.photo && d.photo.rev === d.rev && photoImg;
    let base = same ? d.cells.map(row => row.map(s => s && baseOf(s)))
      : pristine ? C.quantize(sampleGrid(d, photoImg, d.photo), pal, d.photo.dither)
      : C.quantize(C.baseSamples(d.cells, d.palette), pal);
    // Returning to a saved type: only cells changed since leaving it carry over, so colors don't drift on a round trip.
    // d.entry is the bottom layer as it was when the showing type was entered.
    if (saved && !pristine && d.entry) base = base.map((row, r) => row.map((g, c) => (g == null || baseOf(d.entry[r][c]) !== baseOf(d.cells[r][c]) ? g : baseOf(saved.cells[r][c]))));
    const cells = saved ? copyCells(saved.cells) : C.emptyCells(d.board);
    C.setBase(cells, base);
    next = { medium, part, cells, palette: pal, rev: d.rev, pitchMm: saved?.pitchMm };
  }
  const stash = { ...d.stash, [from]: { medium: d.medium, part: d.part, cells: d.cells, palette: d.palette, rev: d.rev, pitchMm: d.pitchMm } };
  delete stash[to];
  Object.assign(d, { medium, part: medium === 'lego' ? part : undefined, cells: next.cells, palette: next.palette, rev: next.rev, pitchMm: next.pitchMm, stash, entry: baseLayer(next.cells) });
  localStorage.lastMedium = medium;
  if (part) localStorage.lastPart = part;
  undo = []; redo = []; color = 0; highlightOn = false; // switching back is the undo
  if (!C.stackable(d)) setTool(tool === 'stack' ? 'pencil' : tool);
  if (placing) preview();
  fit();
  changed();
}

// Three buttons: resolves 'change', 'copy' or null (cancel / Escape).
function choose(msg) {
  const dlg = $('#choice-dlg');
  $('#choice-text').textContent = msg;
  closeDialogs();
  dlg.returnValue = '';
  dlg.showModal();
  return new Promise(res => dlg.addEventListener('close', () => res(dlg.returnValue || null), { once: true }));
}

const uppers = cells => cells.reduce((n, row) => n + row.reduce((m, s) => m + (s ? Math.max(0, s.length - 1) : 0), 0), 0);
// Stacked plates saved for a type that isn't showing, which this board would delete (outside it, or LEGO can't use it).
function hiddenLoss(d, board, lattice) {
  let n = 0;
  for (const e of Object.values(d.stash || {})) if (C.stackable(e)) n += legoFits(board, lattice) ? uppers(e.cells) - uppers(C.resize(e.cells, d.board, board, lattice)) : uppers(e.cells);
  return n;
}

async function setBoard(board, lattice) {
  const d = grid();
  if (!d || (JSON.stringify(board) === JSON.stringify(d.board) && lattice === d.lattice)) return;
  if (d.medium === 'lego' && !legoFits(board, lattice)) return setup.render();
  const n = hiddenLoss(d, board, lattice);
  if (n) {
    const pick = await choose(`This design also has a LEGO plates version with stacked plates. ${n === 1 ? '1 stacked plate' : `${n} stacked plates`} won't fit this board and would be deleted. Change this design anyway, or change a copy and leave this one as it is?`);
    if (design !== d) return;
    if (!pick) return setup.render();
    if (pick === 'copy') { await actions.saveCopy(); setupBox.open = true; }
  }
  applyBoard(board, lattice);
}

// Scale a photo transform about the board centre so the image covers the new board as it covered the old one.
function reframe(t, g0, g1) {
  const k = Math.max(g1.w / g0.w, g1.h / g0.h);
  return { ...t, x: g1.w / 2 + (t.x - g0.w / 2) * k, y: g1.h / 2 + (t.y - g0.h / 2) * k, scale: t.scale * k };
}

function applyBoard(board, lattice) {
  const d = design, oldB = d.board, g0 = geom(d), p = d.photo, pristine = p && p.rev === d.rev;
  pushUndo(false);
  redo = [];
  const { dr, dx } = C.resizeShift(oldB, board, lattice), keepLego = legoFits(board, lattice);
  d.cells = C.resize(d.cells, oldB, board, lattice);
  if (d.entry) d.entry = C.resize(d.entry, oldB, board, lattice);
  if (d.stash) d.stash = Object.fromEntries(Object.entries(d.stash).filter(([, e]) => keepLego || e.medium !== 'lego').map(([k, e]) => [k, { ...e, cells: C.resize(e.cells, oldB, board, lattice) }]));
  Object.assign(d, { board, lattice });
  const g1 = geom(d);
  if (p) d.photo = { ...p, x: p.x + dx, y: p.y + dr * g1.p }; // the underlay moves with the pieces
  fit();
  changed();
  // A design that is still just its image's conversion gets converted again at the new size (Apply or Cancel).
  if (placing) { placing.t = reframe(placing.t, g0, g1); preview(); }
  else if (pristine && photoImg) startPlacing(photoImg, p.dataUrl, reframe(p, g0, g1));
}

// ---------- actions (menus, buttons, shortcuts and gestures all call these) ----------
const needDesign = fn => (...a) => (design ? fn(...a) : undefined);
const needGrid = fn => (...a) => (grid() ? fn(...a) : undefined); // mosaic-only actions do nothing on a bracelet
const inText = () => document.activeElement?.matches?.('input:not([type=range]):not([type=checkbox]):not([type=radio]), textarea');
const canRotate = d => d.board.shape === 'rect' && d.lattice === 'straight'; // offset rows and hexagons have no quarter turn
const actions = {
  new: () => startNew(),
  newBracelet: () => bracelet.create(),
  fitSettings: () => bracelet.fitSettings(),
  save: needDesign(async () => { await flush(true); toast('Saved'); }),
  saveCopy: needDesign(async () => {
    await flush();
    const copy = structuredClone(design);
    Object.assign(copy, { id: crypto.randomUUID(), name: `${design.name} copy` });
    await openDesign(copy);
    save();
    toast('Saved a copy. You are now editing the copy.');
  }),
  revert: needDesign(async () => {
    const bak = await store.loadBackup(design.id).catch(() => null);
    if (!bak || check(bak)) return store.tell('There is no saved version to go back to.');
    if (!(await store.ask(`Go back to the version saved at ${new Date(bak.updatedAt || Date.now()).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}? Changes since then will be lost.`))) return;
    dirty = false;
    clearTimeout(saveTimer);
    await openDesign(bak);
    save();
  }),
  // With a design open the image goes onto it; on the home screen it starts a new design with the settings bar open.
  importPhoto: async () => {
    if (design && !grid()) return;
    try {
      const f = await store.pickFile('image');
      if (!f) return;
      const photo = { ...(await loadImageFile(f)), name: (f.name || '').replace(/\.[^.]+$/, '') || 'Image' };
      keepImage(photo);
      if (design) startPlacing(photo.img, photo.dataUrl, null);
      else startNew(photo);
    } catch (e) { fail('Could not open image', e); }
  },
  replacePhoto: needGrid(async () => {
    if (!design.photo) return;
    try { startPlacing(photoImg || (await imageFromUrl(design.photo.dataUrl)), design.photo.dataUrl, design.photo); } catch (e) { fail('Could not open image', e); }
  }),
  exportPng: needGrid(() => exportDesign(design).then(ok => ok && toast('Template saved.')).catch(e => fail('Export failed', e))),
  exportFile: needDesign(() => exportJson(design).then(ok => ok && toast('Design file saved.')).catch(e => fail('Export failed', e))),
  importFile: async () => {
    try {
      const f = await store.pickFile('design');
      if (!f) return;
      let d;
      try { d = JSON.parse(await f.text()); } catch { throw new Error("that file isn't a Beadboard design"); }
      const err = check(d);
      if (err) throw new Error(err);
      d.id = crypto.randomUUID();
      await openDesign(d);
      save();
    } catch (e) { fail('Could not import', e); }
  },
  print: needGrid(() => {
    closeDialogs();
    $('#p-pitch').value = design.pitchMm || MEDIA[design.medium].pitch;
    $('#p-paper').value = localStorage.paper || (navigator.language === 'en-US' ? 'letter' : 'a4');
    $('#print-dlg').showModal();
  }),
  close: needDesign(() => openDesign(null)), // Home: autosaves, then shows the home screen
  rename: needDesign(() => rename(design)),
  undo: () => {
    if (inText()) return document.execCommand('undo');
    if (!design || placing || !undo.length) return;
    redo.push(snap());
    restore(undo.pop());
  },
  redo: () => {
    if (inText()) return document.execCommand('redo');
    if (!design || placing || !redo.length) return;
    undo.push(snap());
    restore(redo.pop());
  },
  boardSize: needGrid(() => { setupBox.open = true; }),
  rotate: needGrid(() => {
    if (placing || !canRotate(design)) return;
    pushUndo(false);
    redo = [];
    const h = design.board.h, p = design.photo, b = design.board;
    if (design.stash) design.stash = Object.fromEntries(Object.entries(design.stash).map(([k, e]) => [k, { ...e, cells: C.rotate(e.cells, b).cells }]));
    if (design.entry) design.entry = C.rotate(design.entry, b).cells;
    Object.assign(design, C.rotate(design.cells, b));
    if (p) design.photo = { ...p, x: h - p.y, y: p.x, rot: ((p.rot || 0) + 1) % 4 }; // the underlay turns with the board
    fit();
    changed();
  }),
  addColor: needDesign(() => (design.kind ? bracelet.addBead() : palette.open(-1))),
  toggleIroned: needGrid(() => { if (design.medium === 'lego') return; design.look = design.look === 'ironed' ? 'raw' : 'ironed'; save(); palette.render(); syncUI(); draw(); }), // the swatches follow the look
  toggleHighlight: needGrid(() => { highlightOn = !highlightOn && !!design.palette[color]; palette.render(); syncUI(); draw(); }),
  toggleNumbers: () => { showNumbers = !showNumbers; localStorage.numbers = showNumbers ? '1' : '0'; syncUI(); fit(); },
  toggleHeights: () => { showHeights = !showHeights; localStorage.heights = showHeights ? '1' : '0'; syncUI(); draw(); },
  zoomIn: needGrid(() => zoomAt(center(), 1.25)),
  zoomOut: needGrid(() => zoomAt(center(), 0.8)),
  fit: needGrid(() => fit()),
  rotLeft: () => { isoRot = (isoRot + 3) % 4; draw3D(); },
  rotRight: () => { isoRot = (isoRot + 1) % 4; draw3D(); },
  checkUpdates: () => updater.check(false),
  'theme-auto': () => { localStorage.theme = 'auto'; retheme(); },
  'theme-light': () => { localStorage.theme = 'light'; retheme(); },
  'theme-dark': () => { localStorage.theme = 'dark'; retheme(); },
};
window.beadboard = actions; // handy for scripted UI tests
const updater = initUpdater({ flush: () => flush(), tell: store.tell });

// Buttons that mirror menu items.
const bind = (sel, id) => ($(sel).onclick = () => actions[id]());
bind('#btn-undo', 'undo'); bind('#btn-redo', 'redo'); bind('#br-undo', 'undo'); bind('#br-redo', 'redo');
bind('#btn-home', 'close'); bind('#btn-upload', 'importPhoto'); bind('#btn-fit', 'fit');
bind('#iso-left', 'rotLeft'); bind('#iso-right', 'rotRight');
bind('#btn-ironed', 'toggleIroned');
bind('#hl-clear', 'toggleHighlight');

$('#p-cancel').onclick = () => $('#print-dlg').close();
$('#print-form').onsubmit = e => {
  e.preventDefault();
  const pitchMm = +$('#p-pitch').value, paper = $('#p-paper').value, mode = new FormData(e.target).get('mode');
  if (!(pitchMm > 0)) return;
  if (design.pitchMm !== pitchMm) { design.pitchMm = pitchMm; save(); }
  localStorage.paper = paper;
  $('#print-dlg').close();
  printDesign(design, { mode, paper, pitchMm }).catch(err => fail('Print failed', err));
};

// One place that makes buttons, body classes and menu items reflect the current state.
function syncUI() {
  const d = design, g = grid(), b = document.body.classList, has = !!d, lego = g?.medium === 'lego', t = localStorage.theme || 'auto';
  const tall = !!g && C.maxHeight(g.cells) > 1;
  b.toggle('no-design', !has);
  b.toggle('bracelet', has && !g);
  b.toggle('stackable', !!g && C.stackable(g));
  b.toggle('stacked', tall);
  b.toggle('beads', !!g && !lego);
  $('#opacity-wrap').hidden = !(placing || g?.photo);
  showPhotoVis();
  setup.render();
  $('#btn-ironed').classList.toggle('on', g?.look === 'ironed');
  const hl = highlight();
  $('#hl-chip').hidden = hl == null;
  if (hl != null) $('#hl-chip b').textContent = d.palette[hl].name;
  for (const s of ['#btn-undo', '#br-undo']) $(s).disabled = !undo.length;
  for (const s of ['#btn-redo', '#br-redo']) $(s).disabled = !redo.length;
  const en = v => ({ enabled: !!v });
  syncMenu({
    save: en(has), saveCopy: en(has), rename: en(has), revert: en(has), replacePhoto: en(g?.photo),
    importPhoto: en(!has || g), exportPng: en(g), exportFile: en(has), print: en(g), close: en(has),
    undo: en(has && undo.length && !placing), redo: en(has && redo.length && !placing),
    boardSize: en(g), rotate: en(g && !placing && canRotate(g)), addColor: en(has),
    toggleIroned: { enabled: !!g && !lego, checked: g?.look === 'ironed' },
    toggleHighlight: { enabled: !!g && !!g.palette[color], checked: hl != null },
    toggleNumbers: { enabled: true, checked: showNumbers },
    toggleHeights: { enabled: !!g && C.stackable(g), checked: showHeights },
    zoomIn: en(g), zoomOut: en(g), fit: en(g),
    rotLeft: en(tall), rotRight: en(tall),
    'theme-auto': { checked: t === 'auto' }, 'theme-light': { checked: t === 'light' }, 'theme-dark': { checked: t === 'dark' },
  });
}

// ---------- pointer input (mouse, touch and pen share one path) ----------
const pointers = new Map();
let penDown = false, tap = null;
const pos = e => { const b = cv.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
const toGrid = (p, v = view) => ({ x: (p.x - v.ox) / v.s, y: (p.y - v.oy) / v.s });
const two = () => { const [a, b] = [...pointers.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }; };

cv.addEventListener('contextmenu', e => e.preventDefault());
ownTouch(cv); // on Linux/ChromeOS a finger drag would otherwise scroll, so a stroke also panned the board
cv.addEventListener('pointerdown', e => {
  if (!design) return;
  if (e.pointerType === 'pen') penDown = true;
  else if (e.pointerType === 'touch' && penDown) return; // palm rejection while drawing with a pen
  try { cv.setPointerCapture(e.pointerId); } catch {} // throws for pointers the browser no longer tracks
  const p = pos(e);
  pointers.set(e.pointerId, p);
  // Multi-finger tap detection: two-finger tap = undo, three-finger tap = redo.
  if (e.pointerType === 'touch') {
    if (pointers.size === 1) tap = { t: performance.now(), n: 1, start: new Map([[e.pointerId, p]]), moved: false };
    else if (tap) { tap.n = Math.max(tap.n, pointers.size); tap.start.set(e.pointerId, p); }
  } else tap = null;
  if (pointers.size === 2) {
    if (action?.type === 'stroke') cancelStroke();
    const { d, m } = two();
    action = { type: 'pinch', d0: d, m0: m, view0: { ...view }, t0: placing && { ...placing.t } };
    return;
  }
  if (pointers.size > 2) return;
  if (placing) action = { type: 'movePhoto', last: p };
  else if (tool === 'hand' || e.button === 1) action = { type: 'pan', last: p };
  else startStroke(e, p);
});
cv.addEventListener('pointermove', e => {
  if (!pointers.has(e.pointerId)) return;
  const p = pos(e);
  pointers.set(e.pointerId, p);
  const s0 = tap?.start.get(e.pointerId);
  if (s0 && Math.hypot(p.x - s0.x, p.y - s0.y) > 10) tap.moved = true;
  if (!action) return;
  if (action.type === 'pinch' && pointers.size === 2) {
    const { d, m } = two(), k = d / action.d0, g0 = toGrid(action.m0, action.view0);
    if (placing) {
      const t0 = action.t0, g1 = toGrid(m);
      Object.assign(placing.t, { scale: t0.scale * k, x: g1.x - (g0.x - t0.x) * k, y: g1.y - (g0.y - t0.y) * k });
      return preview();
    }
    view.s = Math.max(2, Math.min(160, action.view0.s * k));
    view.ox = m.x - g0.x * view.s;
    view.oy = m.y - g0.y * view.s;
    return draw();
  }
  if (action.type === 'pan') { view.ox += p.x - action.last.x; view.oy += p.y - action.last.y; action.last = p; draw(); }
  else if (action.type === 'movePhoto') { placing.t.x += (p.x - action.last.x) / view.s; placing.t.y += (p.y - action.last.y) / view.s; action.last = p; preview(); }
  else if (action.type === 'stroke') strokeTo(p);
});
const lift = e => {
  if (e.pointerType === 'pen') penDown = false;
  if (!pointers.delete(e.pointerId)) return;
  if (action?.type === 'stroke') endStroke();
  else if (action?.type === 'tapTool') { const a = action; action = null; if (pointers.size === 0 && !(tap?.moved)) instant(a.mode, a.g); }
  else if (pointers.size === 0 || action?.type === 'pinch') action = null; // the finger left over from a pinch does nothing
  if (pointers.size === 0 && tap) {
    const quick = performance.now() - tap.t < 300 && !tap.moved;
    if (quick && tap.n === 2) actions.undo();
    else if (quick && tap.n === 3) actions.redo();
    tap = null;
  }
};
cv.addEventListener('pointerup', lift);
cv.addEventListener('pointercancel', lift);
cv.addEventListener('wheel', e => {
  e.preventDefault();
  if (!design || pointers.size) return; // scroll that arrives mid-stroke (touchpad, synthesized touch scroll) never moves the board
  const p = pos(e);
  if (e.ctrlKey || e.metaKey) zoomAt(p, Math.exp(-e.deltaY * 0.01)); // trackpad pinch arrives as ctrl+wheel
  else if (placing) zoomAt(p, Math.exp(-e.deltaY * 0.002));
  else { view.ox -= e.deltaX; view.oy -= e.deltaY; draw(); }
}, { passive: false });

function startStroke(e, p) {
  let mode = e.button === 2 ? 'erase' : tool;
  if (mode === 'pencil' && e.shiftKey && C.stackable(design)) mode = 'stack';
  if (color === -1 && mode === 'pencil') mode = 'erase'; // Empty selected
  if (mode === 'stack' && (color === -1 || !C.stackable(design))) return;
  const g = toGrid(p);
  if (mode === 'fill' || mode === 'picker') {
    // On touch, wait for the finger to lift: it may be the first finger of a two-finger undo tap.
    if (e.pointerType === 'touch') action = { type: 'tapTool', mode, g };
    else instant(mode, g);
    return;
  }
  if (mode !== 'erase' && color !== -1 && !design.palette[color]) return toast('Add a color first.');
  pushUndo();
  action = { type: 'stroke', mode, seen: new Set(), last: g, changed: false };
  applyAt(g);
}
// One-shot tools: fill and pick.
function instant(mode, g) {
  const cell = hitTest(design, g.x, g.y);
  if (mode === 'picker') {
    if (cell) { color = C.top(design.cells[cell[0]][cell[1]]); palette.render(); syncUI(); draw(); setTool('pencil'); }
    return;
  }
  if (color !== -1 && !design.palette[color]) return toast('Add a color first.');
  pushUndo();
  action = { type: 'stroke', changed: !!cell && C.fill(design.cells, design.lattice, cell[0], cell[1], color) > 0 };
  endStroke();
}
function strokeTo(p) {
  const g = toGrid(p), l = action.last, n = Math.ceil(Math.hypot(g.x - l.x, g.y - l.y) / 0.3); // fill gaps on fast drags
  for (let i = 1; i <= n; i++) applyAt({ x: l.x + ((g.x - l.x) * i) / n, y: l.y + ((g.y - l.y) * i) / n });
  action.last = g;
}
function applyAt(g) {
  const cell = hitTest(design, g.x, g.y);
  if (!cell) return;
  const key = cell.join();
  if (action.seen.has(key)) return; // each cell changes at most once per stroke (one plate per stack drag)
  action.seen.add(key);
  const [r, c] = cell, m = action.mode;
  const ok = m === 'erase' ? C.erase(design.cells, r, c) : m === 'stack' ? C.stackOn(design.cells, r, c, color, C.layersFor(design)) : C.paint(design.cells, r, c, color);
  if (ok) { action.changed = true; draw(); }
}
function endStroke() {
  if (action.changed) { redo = []; changed(); } else dropUndo();
  action = null;
}
function cancelStroke() {
  const s = dropUndo();
  if (action.changed) Object.assign(design, s);
  action = null;
  draw();
}

// ---------- keyboard ----------
addEventListener('keydown', e => {
  if (!nativeMenu || !MAC) { // see run() in menu.js for why Windows handles these here as well
    const id = matchShortcut(e);
    if (id && !(inText() && /^(undo|redo)$/.test(id))) { e.preventDefault(); return run(id, 'key'); }
    if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'y' && !inText()) { e.preventDefault(); return run('redo', 'key'); }
  }
  if (e.target.closest?.('input, select, textarea, dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (placing) { if (k === 'escape') endPlacing(); if (k === 'enter') $('#place-apply').click(); return; }
  if (!design) return;
  if (design.kind) return bracelet.key(e);
  if (k === 'escape' && highlightOn) return actions.toggleHighlight();
  const t = { b: 'pencil', p: 'pencil', s: 'stack', e: 'erase', g: 'fill', i: 'picker', h: 'hand' }[k];
  if (t && (t !== 'stack' || C.stackable(design))) setTool(t);
});

// ---------- start ----------
applyTheme();
nativeMenu = await buildMenu(actions);
document.body.classList.toggle('no-menu', !nativeMenu);
syncUI();
{
  const last = localStorage.lastDesign && (await store.getDesign(localStorage.lastDesign).catch(() => null));
  if (last && !check(last)) await openDesign(last);
  else await openDesign(null);
}
