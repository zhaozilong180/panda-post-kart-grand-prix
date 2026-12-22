// track.js — closed Catmull-Rom circuit, checkpoints, shortcut, surfaces, decoration layout.
import { WORLD, TRACK, SURFACE } from './config.js';

function catmullRomClosed(ctrl, perSeg) {
  const n = ctrl.length;
  const pts = [];
  const P = (i) => ctrl[((i % n) + n) % n];
  for (let i = 0; i < n; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    for (let j = 0; j < perSeg; j++) {
      const t = j / perSeg, t2 = t * t, t3 = t2 * t;
      pts.push({
        x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  return pts;
}

// Deterministic PRNG so decorations and item boxes are identical every run.
export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const CTRL = [
  [620, 420], [1450, 300], [2350, 340], [2980, 560],
  [3120, 1150], [2740, 1480], [2960, 1880], [2620, 2260],
  [1900, 2430], [1150, 2380], [700, 2080], [480, 1450], [430, 860],
];

function buildCenterline() {
  const raw = catmullRomClosed(CTRL.map(([x, y]) => ({ x, y })), TRACK.samples / CTRL.length);
  const pts = [];
  for (let i = 0; i < TRACK.samples; i++) {
    const a = raw[i], b = raw[(i + 1) % TRACK.samples];
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    pts.push({ x: a.x, y: a.y, tx: dx / len, ty: dy / len, nx: -dy / len, ny: dx / len });
  }
  return pts;
}

export const centerline = buildCenterline();

// --- Shortcut ---------------------------------------------------------------
// Entry sits exactly on gate 3 (sample 60); exit sits exactly on gate 4,
// which is therefore anchored to the shortcut exit sample instead of a
// uniform multiple — racers on either path pass the same gates in order.
const SH_ENTRY = 60, SH_EXIT = 84;
const e = centerline[SH_ENTRY], x0 = centerline[SH_EXIT];
const mid = { x: (e.x + x0.x) / 2 + (e.nx + x0.nx) * 120, y: (e.y + x0.y) / 2 + (e.ny + x0.ny) * 120 };
export const shortcut = {
  entry: SH_ENTRY, exit: SH_EXIT,
  pts: [ { x: e.x, y: e.y }, { x: mid.x, y: mid.y }, { x: x0.x, y: x0.y } ],
};

// --- Checkpoint gates -------------------------------------------------------
// Gate i sits at sample i*(samples/gates), except gate 4 which anchors to the
// shortcut exit (see above). Skipping gates entirely is impossible.
const gates = [];
for (let i = 0; i < TRACK.gates; i++) {
  const idx = Math.round((i * TRACK.samples) / TRACK.gates) % TRACK.samples;
  const p = centerline[idx];
  gates.push({ idx, x: p.x, y: p.y, radius: 95 });
}
gates[4] = { idx: SH_EXIT, x: x0.x, y: x0.y, radius: 95 };

// --- Nearest-sample lookup grid (fast surface queries) ----------------------
const CELL = 48;
const minX = 200, minY = 200;
const gw = Math.ceil((WORLD.w + 400) / CELL), gh = Math.ceil((WORLD.h + 400) / CELL);
const grid = new Int16Array(gw * gh).fill(-1);
for (let gy = 0; gy < gh; gy++) {
  for (let gx = 0; gx < gw; gx++) {
    const wx = minX + gx * CELL, wy = minY + gy * CELL;
    let best = -1, bd = Infinity;
    for (let i = 0; i < TRACK.samples; i += 2) {
      const p = centerline[i];
      const d = (p.x - wx) * (p.x - wx) + (p.y - wy) * (p.y - wy);
      if (d < bd) { bd = d; best = i; }
    }
    grid[gy * gw + gx] = best;
  }
}
function refine(wx, wy, coarse) {
  let best = coarse, bd = Infinity;
  for (let o = -3; o <= 4; o++) {
    const i = ((coarse + o) % TRACK.samples + TRACK.samples) % TRACK.samples;
    const p = centerline[i];
    const d = (p.x - wx) * (p.x - wx) + (p.y - wy) * (p.y - wy);
    if (d < bd) { bd = d; best = i; }
  }
  return { idx: best, dist: Math.sqrt(bd) };
}

function nearestOnPolyline(pts, wx, wy) {
  let bd = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const abx = b.x - a.x, aby = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((wx - a.x) * abx + (wy - a.y) * aby) / ((abx * abx + aby * aby) || 1)));
    const d = Math.hypot(a.x + abx * t - wx, a.y + aby * t - wy);
    if (d < bd) bd = d;
  }
  return bd;
}

// Pond (shallow water) — placed inside the big sweeping bend, away from road.
export const pond = { x: 1750, y: 1550, r: 240 };
// Bridge: where the decorative river crosses the track.
export const bridge = { idx: 150 };

export function nearestSample(wx, wy) {
  const gx = Math.max(0, Math.min(gw - 1, Math.floor((wx - minX) / CELL)));
  const gy = Math.max(0, Math.min(gh - 1, Math.floor((wy - minY) / CELL)));
  const coarse = grid[gy * gw + gx];
  if (coarse < 0) return refine(wx, wy, 0);
  return refine(wx, wy, coarse);
}

export function onShortcut(wx, wy) {
  return nearestOnPolyline(shortcut.pts, wx, wy) < TRACK.shortcutWidth;
}

export function surfaceAt(wx, wy) {
  const { dist } = nearestSample(wx, wy);
  if (dist > TRACK.halfWidth) {
    if (onShortcut(wx, wy)) return { kind: 'shortcut', ...SURFACE.shortcut };
    if (Math.hypot(wx - pond.x, wy - pond.y) < pond.r) return { kind: 'water', ...SURFACE.water };
    return { kind: 'grass', ...SURFACE.grass };
  }
  return { kind: 'road', ...SURFACE.road };
}

// --- Static objects ---------------------------------------------------------
const rng = makeRng(20240712);

function spreadOnSide(idxFrom, idxTo, count, side, offset) {
  const list = [];
  for (let k = 0; k < count; k++) {
    const i = Math.round(idxFrom + ((idxTo - idxFrom) * k) / Math.max(1, count - 1)) % TRACK.samples;
    const p = centerline[i];
    list.push({ x: p.x + p.nx * side * offset + (rng() - 0.5) * 30, y: p.y + p.ny * side * offset + (rng() - 0.5) * 30 });
  }
  return list;
}

function offRoadSpot(rngLocal) {
  for (let tries = 0; tries < 200; tries++) {
    const x = 250 + rngLocal() * (WORLD.w - 500);
    const y = 250 + rngLocal() * (WORLD.h - 500);
    const { dist } = nearestSample(x, y);
    const ds = nearestOnPolyline(shortcut.pts, x, y);
    if (dist > TRACK.halfWidth + 90 && ds > TRACK.shortcutWidth + 90 &&
        Math.hypot(x - pond.x, y - pond.y) > pond.r + 90) return { x, y };
  }
  return { x: 300, y: 300 };
}

export const decor = (() => {
  const lanterns = spreadOnSide(4, 236, 20, 1, TRACK.halfWidth + 34)
    .concat(spreadOnSide(20, 130, 10, -1, TRACK.halfWidth + 34));
  const houses = [];
  for (let i = 0; i < 7; i++) houses.push({ ...offRoadSpot(rng), w: 130 + rng() * 70, roof: rng() > 0.5 ? 'red' : 'teal' });
  houses.push({ x: centerline[30].x + centerline[30].nx * -170, y: centerline[30].y + centerline[30].ny * -170, w: 170, roof: 'red' });
  const trees = [];
  for (let i = 0; i < 26; i++) trees.push({ ...offRoadSpot(rng), r: 26 + rng() * 26 });
  // Bamboo groves flanking the shortcut.
  const bamboos = [];
  for (let i = 0; i < 34; i++) {
    const t = rng();
    const a = shortcut.pts[0], b = shortcut.pts[1], c = shortcut.pts[2];
    const px = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * b.x + t * t * c.x;
    const py = (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * b.y + t * t * c.y;
    const side = i % 2 ? 1 : -1;
    bamboos.push({ x: px + side * (52 + rng() * 40), y: py + (rng() - 0.5) * 90, h: 40 + rng() * 30 });
  }
  const flowers = [];
  for (let i = 0; i < 8; i++) {
    const s = offRoadSpot(rng);
    flowers.push({ x: s.x, y: s.y, r: 120 + rng() * 160 });
  }
  // River polyline, forced to pass through the bridge point on the track.
  const bp = centerline[bridge.idx];
  const river = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    river.push({
      x: -100 + t * (WORLD.w + 200) + Math.sin(t * 9) * 160,
      y: bp.y + Math.cos(t * 7 - 1) * 420,
    });
  }
  river[3] = { x: bp.x, y: bp.y };
  return { lanterns, houses, trees, bamboos, flowers, river };
})();

export const itemBoxes = [
  { x: centerline[36].x, y: centerline[36].y },
  { x: centerline[70].x, y: centerline[70].y },
  { x: centerline[108].x, y: centerline[108].y },
  { x: centerline[144].x, y: centerline[144].y },
  { x: centerline[182].x, y: centerline[182].y },
  { x: centerline[216].x, y: centerline[216].y },
].map((p, i) => ({ id: i, x: p.x, y: p.y, active: true, respawnT: 0 }));

export const boostPads = [
  { x: centerline[95].x, y: centerline[95].y, tx: centerline[95].tx, ty: centerline[95].ty },
  { x: centerline[160].x, y: centerline[160].y, tx: centerline[160].tx, ty: centerline[160].ty },
  { x: centerline[200].x, y: centerline[200].y, tx: centerline[200].tx, ty: centerline[200].ty },
];

export const gatesList = gates;
export { TRACK as TRACKCFG };
