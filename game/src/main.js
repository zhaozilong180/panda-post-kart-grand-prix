// main.js — game state machine, fixed-step loop, camera, shots, window.__kart.
import { WORLD, RACE, ITEM_KINDS, ITEM_NAMES, TRACK } from './config.js';
import { createKarts, aiControl, resolveCollisions, updateWorldObjects, updateRanks } from './entities.js';
import { centerline, nearestSample, itemBoxes } from './track.js';
import { Input } from './input.js';
import { AudioSys } from './audio.js';
import { buildStaticLayer, renderWorld, renderHUD } from './render.js';

const FIXED_DT = 1 / 120;
const ZOOM = 0.62;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const menuEl = document.getElementById('menu');
const finishEl = document.getElementById('finish');
const standingsEl = document.getElementById('standings');

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';

const game = {
  w: 0, h: 0,
  state: 'menu',          // menu | countdown | race | finish
  karts: createKarts(),
  oils: [],
  floaters: [],
  laps: RACE.laps,
  countdownT: RACE.countdown,
  raceTime: 0,
  message: '',
  messageT: 0,
  paused: false,
  muted: false,
  autopilot: false,       // shot mode: the player kart is driven by the AI controller
  frozen: false,          // shot mode: stop simulating so the frame stays put
  camera: { x: WORLD.w / 2, y: WORLD.h / 2, zoom: ZOOM },
  audio: new AudioSys(),
  finishOrder: [],
  staticLayer: null,
  time: 0,
};

game.near = (k) => Math.hypot(k.x - game.karts[0].x, k.y - game.karts[0].y) < 1100;
game.onKartFinish = (k) => {
  if (!game.finishOrder.includes(k)) game.finishOrder.push(k);
  if (k.isPlayer) showFinish();
};
game.applyHit = (victim, attacker, isParcel) => {
  if (victim.finished || victim.invulnT > 0) return;
  if (victim.shield) {
    victim.shield = false;
    game.audio.sfx('shieldBreak');
    if (game.near(victim)) addFloater(victim, 'BLOCKED!', '#66d9ff');
    return;
  }
  victim.spinT = 1.05;
  victim.spinDir = Math.random() > 0.5 ? 1 : -1;
  victim.invulnT = 1.6;
  victim.hitFlashT = 0.4;
  game.audio.sfx(victim === game.karts[0] ? 'hit' : 'spin');
  if (game.near(victim)) {
    addFloater(victim, isParcel ? 'SPUN!' : 'SLIPPED!', '#ff6b6b');
  }
};
function addFloater(kart, text, color) {
  game.floaters.push({ x: kart.x, y: kart.y - 40, text, color, t: 0.9 });
}

const input = new Input();

// ---------- UI plumbing -----------------------------------------------------
document.getElementById('startBtn').addEventListener('click', () => {
  game.audio.init();
  startRace();
});
document.getElementById('againBtn').addEventListener('click', () => {
  finishEl.classList.add('hidden');
  startRace();
});

function startRace() {
  menuEl.classList.add('hidden');
  finishEl.classList.add('hidden');
  for (const k of game.karts) k.placeOnGrid(k.index, game.karts.length);
  game.oils = [];
  game.floaters = [];
  game.finishOrder = [];
  game.raceTime = 0;
  game.countdownT = RACE.countdown;
  game.state = 'countdown';
  game.paused = false;
  game.message = '';
  game.messageT = 0;
  // Snap the camera onto the player for the countdown framing.
  const p = game.karts[0];
  game.camera.x = p.x;
  game.camera.y = p.y;
}

function showFinish() {
  game.state = 'finish';
  const fmt = (t) =>
    `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}.${Math.floor((t * 10) % 10)}`;
  const order = [...game.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  const winnerT = order[0].finished ? order[0].finishTime : null;
  standingsEl.innerHTML = order
    .map((k, i) => {
      const medals = ['🥇', '🥈', '🥉'];
      const label = medals[i] || `${i + 1}.`;
      let time = '—';
      if (k.finished) {
        time = fmt(k.finishTime);
        if (i > 0 && winnerT !== null) time += ` (+${(k.finishTime - winnerT).toFixed(1)}s)`;
      }
      return `<div class="${k.isPlayer ? 'me' : ''}">${label} ${k.racer.name} (${k.racer.cn}) — ${time}</div>`;
    })
    .join('');
  finishEl.classList.remove('hidden');
}

// ---------- Simulation ------------------------------------------------------
function step(dt) {
  game.time += dt;
  if (game.state === 'countdown') {
    const prev = game.countdownT;
    game.countdownT -= dt;
    if (Math.ceil(prev) !== Math.ceil(game.countdownT) && game.countdownT > 0.4) {
      game.audio.sfx('countdown');
    }
    if (game.countdownT <= 0.4 && prev > 0.4) game.audio.sfx('go');
    if (game.countdownT <= 0) game.state = 'race';
    // karts idle on the grid
    return;
  }
  if (game.state !== 'race') return;

  game.raceTime += dt;
  const karts = game.karts;

  // Player control
  const player = karts[0];
  const ctrl = game.autopilot && !game.paused
    ? aiControl(player, game, karts, dt)
    : game.paused
      ? { throttle: 0, brake: 0, steer: 0, drift: false }
      : { throttle: input.throttle, brake: input.brake, steer: input.steer, drift: input.drifting };
  if (!game.paused && !game.autopilot && input.itemPressed && player.item) {
    const shown = ITEM_NAMES[player.item];
    player.useItem(game, karts);
    addFloater(player, shown, '#ffd166');
  }

  player.update(dt, game.paused ? { throttle: 0, brake: 1, steer: 0, drift: false } : ctrl, game);
  for (let i = 1; i < karts.length; i++) {
    karts[i].update(dt, aiControl(karts[i], game, karts, dt), game);
  }
  if (!game.paused) {
    resolveCollisions(karts, game);
    updateWorldObjects(karts, game, dt);
  }
  updateRanks(karts);

  // Final-lap banner
  if (player.lap === game.laps - 1 && game.messageT <= 0 && !player.finished) {
    game.message = 'FINAL LAP!';
    game.messageT = 2.2;
  }

  for (let i = game.floaters.length - 1; i >= 0; i--) {
    game.floaters[i].t -= dt;
    if (game.floaters[i].t <= 0) game.floaters.splice(i, 1);
  }
  if (game.messageT > 0) game.messageT -= dt;

  // Engine sound follows the player.
  game.audio.setEngine(
    Math.max(0, player.speed) / 350 + (player.boostT > 0 ? 0.35 : 0),
    game.state === 'race' && !game.paused,
  );

  // Camera follow (smoothed, clamped to world).
  const cam = game.camera;
  const vw = game.w / cam.zoom / 2, vh = game.h / cam.zoom / 2;
  const tx = Math.max(vw - 120, Math.min(WORLD.w - vw + 120, player.x));
  const ty = Math.max(vh - 120, Math.min(WORLD.h - vh + 120, player.y));
  cam.x += (tx - cam.x) * Math.min(1, 6 * dt);
  cam.y += (ty - cam.y) * Math.min(1, 6 * dt);
}

// ---------- Render ----------------------------------------------------------
function draw() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = canvas.clientWidth || window.innerWidth;
  const H = canvas.clientHeight || window.innerHeight;
  if (game.w !== W || game.h !== H) {
    game.w = W; game.h = H;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#7ea45c';
  ctx.fillRect(0, 0, W, H);
  if (game.staticLayer) {
    renderWorld(ctx, game, game.staticLayer, game.time);
    renderHUD(ctx, game, game.time);
  }
}

// ---------- Main loop -------------------------------------------------------
let last = performance.now();
let acc = 0;
function frame(now) {
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.1) dt = 0.1;

  // Global keys
  if (input.mutePressed) { game.muted = !game.muted; game.audio.setMuted(game.muted); }
  if (input.restartPressed && game.state !== 'menu') startRace();
  if (input.pausePressed && game.state === 'race') game.paused = !game.paused;
  input.clearEdges();

  if (!game.paused) {
    if (!game.frozen) {
      acc += dt;
      while (acc >= FIXED_DT) { step(FIXED_DT); acc -= FIXED_DT; }
    } else {
      acc = 0;
    }
  }
  draw();
  requestAnimationFrame(frame);
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  game.w = window.innerWidth;
  game.h = window.innerHeight;
  canvas.width = game.w * dpr;
  canvas.height = game.h * dpr;
}
window.addEventListener('resize', resize);

// ---------- Test / screenshot hooks ----------------------------------------
game.staticLayer = buildStaticLayer();
resize();

// Real rendered states for screenshots: every mode runs the actual game, but
// mid-race / finish states use deterministic placement + a frozen simulation —
// no long autopilot search, no fake overlay layers.
function stageKarts(rankOrder) {
  const karts = game.karts;
  rankOrder.forEach((kart, i) => {
    // 10 samples (~1/24 of a lap) between karts, strung out in rank order,
    // slight alternating lateral offset so the pack reads naturally.
    const idx = (TRACK.samples - 8 - i * 10 + TRACK.samples) % TRACK.samples;
    const q = centerline[idx];
    const side = i % 2 === 0 ? 14 : -14;
    kart.x = q.x + q.nx * side;
    kart.y = q.y + q.ny * side;
    kart.heading = Math.atan2(q.ty, q.tx);
    kart.speed = 205;
    kart.finished = false;
    kart.finishTime = 0;
    kart.boostT = 0; kart.spinT = 0; kart.invulnT = 0; kart.shield = false;
    kart.driftCharge = 0; kart.drifting = false; kart.hitFlashT = 0;
    kart.item = null;
    // Checkpoint state consistent with the sample position: 2nd lap, the last
    // gate already passed is the one *behind* the sample, so rank/progress
    // math is honest and orders karts by placement.
    const { idx: nearest } = nearestSample(kart.x, kart.y);
    const lastGate = Math.floor(idx / (TRACK.samples / TRACK.gates)) % TRACK.gates;
    kart.gateIdx = (lastGate + 1) % TRACK.gates;   // next checkpoint to hit
    kart.lap = 1;
    const prevGate = lastGate * (TRACK.samples / TRACK.gates);
    let past = (nearest - prevGate + TRACK.samples) % TRACK.samples;
    past = Math.min(past, TRACK.samples - past);
    kart.progress = kart.lap * TRACK.gates + lastGate +
      Math.min(1, past / (TRACK.samples / TRACK.gates));
  });
  updateRanks(karts);
}

if (SHOT === 'grid') {
  startRace();
  game.countdownT = 3.0;   // frozen at "3" — the loop does not tick in grid mode
  game.state = 'countdown';
  game.frozen = true;
} else if (SHOT === 'race' || SHOT === 'item') {
  startRace();
  game.state = 'race';
  game.autopilot = false;
  game.raceTime = 41.3;
  // Deterministic mid-race staging (no autopilot search): the 8 karts are
  // placed along sampled track points in rank order, then the sim is frozen,
  // so the frame is identical at every capture. See stageKarts() below.
  stageKarts([
    game.karts[1], game.karts[2], game.karts[0], game.karts[3],
    game.karts[4], game.karts[5], game.karts[6], game.karts[7],
  ]);
  // All item boxes active so one sits plainly ahead of the player.
  for (const b of itemBoxes) b.active = true;
  const p = game.karts[0];
  if (SHOT === 'item') {
    // Real boost state (flame + speed lines render from k.boostT) while the
    // chili stays held in the item slot; one nearby rival spins out.
    p.giveItem('chili');
    p.boostT = 1.2;
    p.boostMult = 1.5;
    addFloater(p, ITEM_NAMES.chili, '#ffd166');
    const foe = game.karts.find((k) => k !== p && Math.hypot(k.x - p.x, k.y - p.y) < 300);
    if (foe) {
      foe.spinT = 1.05;
      foe.invulnT = 0;
      foe.speed = 120;
      foe.heading += Math.PI / 3;   // visibly askew: caught mid-spin, frozen
      addFloater(foe, 'SPUN!', '#ff6b6b');
    }
  }
  // Freeze: snap the camera exactly onto the player and stop simulating.
  game.camera.x = p.x;
  game.camera.y = p.y;
  game.frozen = true;
} else if (SHOT === 'finish') {
  // Deterministic finish: the player won, every kart carries a real finish
  // time (winner 1:03 + honest gaps), the standings panel renders from that
  // data and the frozen background shows karts spread along the track.
  startRace();
  game.state = 'finish';
  game.autopilot = false;
  const karts = game.karts;
  karts.forEach((k, i) => {
    const idx = (TRACK.samples - 4 - i * 12 + TRACK.samples) % TRACK.samples;
    const q = centerline[idx];
    k.x = q.x - q.nx * (i % 2 === 0 ? 12 : -12);
    k.y = q.y - q.ny * (i % 2 === 0 ? 12 : -12);
    k.heading = Math.atan2(q.ty, q.tx);
    k.speed = 180;
    k.lap = RACE.laps;
    k.finished = true;
    k.gateIdx = 0;
    k.finishTime = 63.4 + i * 2.6 + (i % 3) * 0.7;
  });
  karts[0].finishTime = 63.4;
  game.finishOrder = [...karts].sort((a, b) => a.finishTime - b.finishTime);
  game.raceTime = 63.4;
  game.camera.x = karts[0].x;
  game.camera.y = karts[0].y;
  showFinish();
  game.frozen = true;
} else if (SHOT) {
  // unknown shot value: fall back to menu
}

window.__kart = {
  state: () => ({
    phase: game.state,
    paused: game.paused,
    lap: game.karts[0].lap,
    rank: game.karts[0].rank,
    speed: Math.round(game.karts[0].speed),
    time: Math.round(game.raceTime * 100) / 100,
    countdown: Math.round(game.countdownT * 10) / 10,
    racers: game.karts.map((k) => ({ name: k.racer.name, rank: k.rank, lap: k.lap, item: k.item })),
  }),
  start: () => { game.audio.init(); startRace(); },
  useItem: () => {
    const p = game.karts[0];
    if (p.item) {
      const shown = ITEM_NAMES[p.item];
      p.useItem(game, game.karts);
      return shown;
    }
    return null;
  },
  give: (kind) => { if (ITEM_KINDS.includes(kind)) game.karts[0].giveItem(kind); },
};

requestAnimationFrame(frame);
