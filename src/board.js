// The editor's board settings bar (type, size, shape, rows, image placement), plus the picture cards and sample
// designs the home screen's template rows are drawn with.
import * as C from './core.js';
import { MEDIA, TYPES, typeKey, mediumLabel } from './presets.js';

const $ = s => document.querySelector(s);
const SAMPLE = [{ name: 'a', hex: '#e2574c' }, { name: 'b', hex: '#f2cd37' }, { name: 'c', hex: '#3370c0' }];

// Concentric rings in three colors, so cards show what the medium looks like.
export function sample(medium, part, board, lattice) {
  const cells = C.emptyCells(board), { rows, cols } = C.dims(board);
  const cy = (rows - 1) / 2, cx = (cols - 1) / 2, R = Math.max(1, Math.min(rows, cols) / 2);
  C.each(cells, (s, r, c) => { const d = Math.hypot(r - cy, c - cx) / R; if (d < 0.98) s.push(d < 0.4 ? 0 : d < 0.7 ? 1 : 2); });
  return { medium, part, board, lattice, palette: SAMPLE, cells, look: 'raw' };
}

export const sizeLabel = board => (board.shape === 'hex' ? `Hexagon ${board.n}` : `${board.w} × ${board.h}`);
// LEGO studs can't be offset by half a stud, so LEGO only fits straight-row rectangles.
export const legoFits = (board, lattice) => board.shape === 'rect' && lattice === 'straight';

// A picture card: thumbnail canvas, label, optional small print.
export function card(container, { label, sub, selected, draw, onClick }) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'opt' + (selected ? ' selected' : '');
  if (selected != null) b.setAttribute('aria-pressed', !!selected);
  const cv = document.createElement('canvas');
  cv.width = 192;
  cv.height = 128;
  b.append(cv);
  const t = document.createElement('b');
  t.textContent = label;
  b.append(t);
  if (sub) { const s = document.createElement('small'); s.textContent = sub; b.append(s); }
  b.onclick = onClick;
  container.append(b);
  draw?.(cv);
}

// app: { current() -> open mosaic or null, placing() -> bool, setType(medium, part), setBoard(board, lattice), reposition() }
export function initSetup(app) {
  const box = $('#setup'), type = $('#s-type'), size = $('#s-size');
  const val = (sel, v) => { if (document.activeElement !== sel) sel.value = v; }; // never fight a field being typed in

  for (const t of TYPES) type.add(new Option(mediumLabel(t), typeKey(t)));
  type.onchange = () => { const [m, p] = type.value.split('/'); app.setType(m, p); };
  size.onchange = () => {
    const d = app.current(), p = MEDIA[d.medium].sizes[+size.value];
    if (p) app.setBoard(structuredClone(p.board), p.lattice || MEDIA[d.medium].lattice);
  };

  function readFields() {
    const d = app.current(), hex = d.medium !== 'lego' && $('#b-shape').value === 'hex';
    const ins = (hex ? ['#b-n'] : ['#b-w', '#b-h']).map($);
    const bad = ins.find(i => !i.checkValidity());
    if (bad) return bad.reportValidity();
    const board = hex ? { shape: 'hex', n: +ins[0].value } : { shape: 'rect', w: +ins[0].value, h: +ins[1].value };
    app.setBoard(board, hex ? 'bond' : d.medium === 'lego' ? 'straight' : $('#b-lattice').value);
  }
  // change, not input: typing "58" must not pass through a 5-wide board on the way.
  for (const id of ['#b-shape', '#b-w', '#b-h', '#b-n', '#b-lattice']) $(id).addEventListener('change', readFields);
  $('#s-place').onclick = () => app.reposition();

  function render() {
    const d = app.current();
    if (!d) return;
    const lego = d.medium === 'lego', hex = d.board.shape === 'hex', fits = legoFits(d.board, d.lattice);
    box.classList.toggle('lego', lego);
    box.classList.toggle('hex', hex);
    val(type, typeKey(d));
    for (const o of type.options) if (o.value.startsWith('lego')) {
      o.disabled = !fits;
      o.textContent = mediumLabel({ medium: 'lego', part: o.value.split('/')[1] }) + (fits ? '' : ' (needs a rectangle with straight rows)');
    }
    const sizes = MEDIA[d.medium].sizes, key = JSON.stringify([d.board, d.lattice]);
    const i = sizes.findIndex(p => JSON.stringify([p.board, p.lattice || MEDIA[d.medium].lattice]) === key);
    size.replaceChildren(...sizes.map((p, k) => new Option(p.label, k)), new Option('Custom size', ''));
    size.value = i >= 0 ? i : '';
    val($('#b-shape'), d.board.shape);
    val($('#b-w'), d.board.w ?? 29);
    val($('#b-h'), d.board.h ?? 29);
    val($('#b-n'), d.board.n ?? 15);
    val($('#b-lattice'), d.lattice);
    $('#s-place').hidden = !d.photo || app.placing();
    const { rows, cols } = C.dims(d.board), n = C.emptyCells(d.board).flat().filter(Boolean).length;
    const mm = d.pitchMm || MEDIA[d.medium].pitch, pitch = !lego && d.lattice === 'bond' ? Math.sqrt(3) / 2 : 1;
    const cm = x => ((x * mm) / 10).toFixed(1);
    $('#setup-sum').textContent = `${mediumLabel(d)} · ${sizeLabel(d.board)}`;
    $('#setup-info').textContent = `· ${hex ? `${cols} × ${rows} · ` : ''}${n} ${lego ? 'studs' : 'pegs'} · about ${cm(cols + (d.lattice === 'bond' ? 0.5 : 0))} × ${cm((rows - 1) * pitch + 1)} cm`;
  }

  return { render };
}
