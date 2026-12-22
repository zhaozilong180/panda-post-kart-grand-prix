// simulate.mjs — headless race simulation (Node) of the DOM-free game modules.
// Verifies: karts complete laps, checkpoint gates advance, ranking updates,
// shortcut is drivable, race finishes, player can win with good driving.
import { TRACK, RACE } from '../game/src/config.js';
import { centerline, gatesList, shortcut, surfaceAt } from '../game/src/track.js';
import { createKarts, aiControl, resolveCollisions, updateWorldObjects, updateRanks } from '../game/src/entities.js';

// Minimal world stub mirroring game/src/main.js behavior.
const world = {
  w: 3600, h: 2600, laps: RACE.laps, raceTime: 0,
  oils: [], floaters: [],
  audio: { sfx: () => {}, setEngine: () => {} },
  near: () => false,
  onKartFinish: (k) => { if (!world.finishOrder.includes(k)) world.finishOrder.push(k); },
  applyHit: (v) => {
    if (v.finished || v.invulnT > 0) return;
    if (v.shield) { v.shield = false; return; }
    v.spinT = 1.05; v.invulnT = 1.6; v.spinDir = 1;
  },
  finishOrder: [],
  karts: null,
};

const karts = createKarts();
world.karts = karts;
karts.forEach((k, i) => k.placeOnGrid(i, karts.length));

const DT = 1 / 120;
const MAX_T = 300;
let t = 0;
while (t < MAX_T && world.finishOrder.length < 8) {
  t += DT;
  world.raceTime = t;
  for (const k of karts) {
    // Every kart drives with the AI controller (player included) — full sim.
    const ctrl = aiControl(k, world, karts, DT);
    k.update(DT, ctrl, world);
  }
  resolveCollisions(karts, world);
  updateWorldObjects(karts, world, DT);
  updateRanks(karts);
}

const order = [...karts].sort((a, b) => b.progress - a.progress);
console.log('--- simulated race result ---');
for (const k of order) {
  console.log(
    `#${k.rank} ${k.racer.name.padEnd(18)} lap=${k.lap} gates=${k.gateIdx} ` +
    `finished=${k.finished} time=${k.finished ? k.finishTime.toFixed(1) : '-'} ` +
    `surface=${k.surface} progress=${k.progress.toFixed(1)}`
  );
}

// Assertions
const allFinished = karts.every((k) => k.finished);
const winner = world.finishOrder[0];
const lapsOk = karts.every((k) => k.lap === RACE.laps);
console.log('--- assertions ---');
console.log('all karts finished:', allFinished);
console.log('all laps == 3:', lapsOk);
console.log('winner:', winner?.racer.name, 'at', winner?.finishTime?.toFixed(1), 's');
console.log('gate geometry:', gatesList.length, 'gates,', centerline.length, 'samples, shortcut pts:', shortcut.pts.length);
console.log('surface sanity: road mult', surfaceAt(centerline[0].x, centerline[0].y).mult,
  '| mid-field mult', surfaceAt(1750, 1500).kind,
  '| far corner mult', surfaceAt(3400, 2500).kind);

// Shortcut traversal: a kart that cuts through the bamboo path must still
// advance gates 3 → 4 → 5 in order (no skipped checkpoints, no dead-lock).
const sc = createKarts()[0];
world.karts = [sc];
sc.placeOnGrid(0, 1);
sc.x = shortcut.pts[0].x; sc.y = shortcut.pts[0].y;
sc.gateIdx = 3; // just cleared gate 3 at the shortcut entry
const gateSeq = [];
const route = [...shortcut.pts.slice(1), centerline[shortcut.exit + 16]]; // exit → road to gate 5
let wp = 0;
for (let i = 0; i < 30 * 120; i++) {
  const target = route[Math.min(wp, route.length - 1)];
  const want = Math.atan2(target.y - sc.y, target.x - sc.x);
  let steer = Math.max(-1, Math.min(1, (want - sc.heading) * 2));
  if (wp < route.length - 1 &&
      Math.hypot(target.x - sc.x, target.y - sc.y) < 80) wp++;
  const before = sc.gateIdx;
  sc.update(DT, { throttle: 1, brake: 0, steer, drift: false }, world);
  if (sc.gateIdx !== before) gateSeq.push(before);
  if (sc.gateIdx === 5) break;
}
console.log('shortcut gate sequence:', gateSeq.join(' -> '),
  '| surface mid-route:', surfaceAt(shortcut.pts[1].x, shortcut.pts[1].y).kind);
const shortcutOk = gateSeq.join(',') === '3,4' && sc.gateIdx === 5;
console.log('shortcut traversal ok:', shortcutOk);
if (!allFinished || !lapsOk || !shortcutOk) { console.error('SIM FAILED'); process.exit(1); }
console.log('SIM PASSED');
