// Read-only isometric view of LEGO on a baseplate, rotatable in 90° steps. Always fitted to the canvas.
// note: painter's algorithm sorted by column depth; fine for unit columns on a grid, no z-buffer.
import { geom, mix } from './render.js';

const COS = Math.cos(Math.PI / 6);
const PLATE = 0.4; // 3.2 mm plate on an 8 mm stud pitch
const BASE = 0.3; // baseplate thickness
const STUD_H = 0.17, STUD_R = 0.3;
const BASE_HEX = '#a0a5a9'; // Light Bluish Gray baseplate

export function drawIso(ctx, d, rot, W, H, bg) {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const g = geom(d), part = d.part || 'plate', cols = [];
  let maxH = 0;
  d.cells.forEach((row, r) => row.forEach((s, c) => {
    if (!s) return; // outside the board: no baseplate there either
    let x = g.x(r, c) + 0.5 - g.w / 2, y = g.y(r) + 0.5 - g.h / 2;
    for (let k = 0; k < rot; k++) [x, y] = [-y, x];
    cols.push({ x, y, s });
    maxH = Math.max(maxH, s.length);
  }));
  cols.sort((a, b) => a.x + a.y - (b.x + b.y));
  const span = g.w + g.h, above = maxH * PLATE + STUD_H + 0.1;
  const s = 0.9 * Math.min(W / (span * COS), H / (span / 2 + above + BASE));
  const X0 = W / 2, Y0 = H / 2 + ((above - BASE) / 2) * s;
  const P = (x, y, z) => [X0 + (x - y) * COS * s, Y0 + (x + y) * 0.5 * s - z * s];
  ctx.lineWidth = Math.max(0.4, s * 0.025);
  ctx.strokeStyle = 'rgba(0,0,0,.22)';
  const poly = (fill, ...pts) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.stroke();
  };
  const box = (x, y, z0, z1, hex) => {
    const a = x - 0.5, b = x + 0.5, e = y - 0.5, f = y + 0.5;
    poly(mix(hex, 0.62), P(a, f, z0), P(b, f, z0), P(b, f, z1), P(a, f, z1)); // front-left face
    poly(mix(hex, 0.8), P(b, e, z0), P(b, f, z0), P(b, f, z1), P(b, e, z1)); // front-right face
    poly(hex, P(a, e, z1), P(b, e, z1), P(b, f, z1), P(a, f, z1)); // top
  };
  // Upright cylinder (studs). An iso circle is an ellipse with rx = r·√2·cos30, ry = r·√2·½.
  const cyl = (x, y, z0, z1, r, hex) => {
    const [cx, cy] = P(x, y, z0), h = (z1 - z0) * s, rx = r * Math.SQRT2 * COS * s, ry = r * Math.SQRT2 * 0.5 * s;
    ctx.fillStyle = mix(hex, 0.75);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI);
    ctx.lineTo(cx - rx, cy - h);
    ctx.ellipse(cx, cy - h, rx, ry, 0, Math.PI, 0, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = mix(hex, 1.08);
    ctx.beginPath();
    ctx.ellipse(cx, cy - h, rx, ry, 0, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
  };
  const draw = (x, y, z, hex, topmost) => {
    box(x, y, z, z + PLATE, hex);
    if (part === 'plate' && topmost) cyl(x, y, z + PLATE, z + PLATE + STUD_H, STUD_R, hex);
  };
  for (const { x, y, s: stack } of cols) {
    box(x, y, -BASE, 0, BASE_HEX);
    if (!stack.length) cyl(x, y, 0, STUD_H, STUD_R, BASE_HEX); // pieces sit over the stud and hide it
    stack.forEach((i, k) => draw(x, y, k * PLATE, d.palette[i]?.hex || '#888888', k === stack.length - 1));
  }
}
