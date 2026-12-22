// entities.js — karts, arcade physics, drift/mini-turbo, AI drivers, items, ranking.
import {
  KART, SURFACE, BOOST_PAD, ITEM_BOX, ITEM_KINDS, ITEM_NAMES, itemRoll, RACERS, TRACK,
} from './config.js';
import {
  centerline, gatesList, shortcut, surfaceAt, nearestSample, itemBoxes, boostPads, pond,
} from './track.js';

const TAU = Math.PI * 2;
function angDiff(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

export class Kart {
  constructor(racer, index) {
    this.racer = racer;
    this.isPlayer = !!racer.isPlayer;
    this.color = racer.color;
    this.accent = racer.accent;
    this.index = index;
    this.x = 0; this.y = 0;
    this.heading = 0;
    this.speed = 0;
    this.gateIdx = 0;          // next checkpoint to hit
    this.lap = 0;              // completed laps
    this.finished = false;
    this.finishTime = 0;
    this.progress = 0;         // lap*GATES + gate + fraction toward next gate
    this.rank = index + 1;
    this.item = null;
    this.boostT = 0;
    this.boostMult = 1;
    this.driftCharge = 0;
    this.drifting = false;
    this.spinT = 0;
    this.invulnT = 0;
    this.shield = false;
    this.aiItemTimer = 2 + Math.random() * 2;
    this.aiLane = 0;
    this.laneTarget = 0;
    this.surface = 'road';
    this.lastLapTime = 0;
    this.hitFlashT = 0;
    this.spinDir = 1;
  }

  placeOnGrid(slot, total) {
    const row = Math.floor(slot / 2), col = slot % 2;
    const p = centerline[(TRACK.samples - 6 - row * 6) % TRACK.samples];
    const side = col === 0 ? -1 : 1;
    this.x = p.x + p.nx * side * 44;
    this.y = p.y + p.ny * side * 44;
    this.heading = Math.atan2(p.ty, p.tx);
    this.speed = 0;
    this.gateIdx = 0;
    this.lap = 0;
    this.finished = false;
    this.item = null;
    this.boostT = 0; this.spinT = 0; this.invulnT = 0; this.shield = false;
    this.driftCharge = 0; this.drifting = false;
  }

  // One fixed-step physics update. ctrl: {throttle,brake,steer,drift}.
  update(dt, ctrl, world) {
    if (this.finished && !this.isPlayer) {
      // Finished AI karts keep cruising gently along the line.
      ctrl = { throttle: 0.5, brake: 0, steer: 0, drift: false };
    }
    const surf = surfaceAt(this.x, this.y);
    this.surface = surf.kind;
    const pad = this.onBoostPad();

    if (this.spinT > 0) {
      this.spinT -= dt;
      this.heading += this.spinDir * 9 * dt;
      this.speed = Math.max(this.speed - 420 * dt, 40);
      this.driftCharge = 0; this.drifting = false;
    } else {
      const boost = this.boostT > 0 || pad;
      let effMax = KART.maxSpeed * surf.mult;
      if (this.boostT > 0) effMax = KART.maxSpeed * this.boostMult;
      else if (pad) effMax = KART.maxSpeed * BOOST_PAD.mult;
      if (this.finished) effMax *= 0.6;

      if (ctrl.throttle > 0) this.speed += KART.accel * surf.mult * dt;
      else if (ctrl.brake > 0) this.speed -= KART.brake * dt;
      else this.speed -= KART.engineBrake * dt * (this.speed > 0 ? 1 : 0);
      // Surface drag bleeds speed but never reverses the kart on its own.
      if (surf.drag && !boost && this.speed > 0) {
        this.speed = Math.max(0, this.speed - surf.drag * dt);
      }
      if (this.speed > effMax) this.speed = Math.max(effMax, this.speed - 500 * dt);
      if (!ctrl.brake && this.speed < 0) this.speed = Math.min(this.speed + KART.accel * 2 * dt, 0);
      if (this.speed < KART.reverseMax) this.speed = KART.reverseMax;

      const speedNorm = Math.min(1, Math.abs(this.speed) / KART.maxSpeed);
      const wantDrift = ctrl.drift && this.speed > 140 && !this.finished;
      if (wantDrift && !this.drifting && Math.abs(ctrl.steer) > 0) this.drifting = true;
      if (!wantDrift && this.drifting) {
        if (this.driftCharge >= KART.driftChargeTime) {
          this.boostT = KART.miniTurboTime;
          this.boostMult = KART.miniTurboMult;
          if (this.isPlayer) world.audio.sfx('boost');
        }
        this.drifting = false; this.driftCharge = 0;
      }
      if (this.drifting) this.driftCharge += dt;

      const baseTurn = this.drifting ? KART.driftTurn : KART.turn;
      const steerAuth = 0.35 + 0.65 * speedNorm;
      let turn = ctrl.steer * baseTurn * steerAuth;
      if (this.drifting) turn *= ctrl.steer >= 0 ? 1.25 : 1.0;
      if (Math.abs(this.speed) > 5) this.heading += turn * dt * Math.sign(this.speed || 1);
      if (this.drifting) this.heading += ctrl.steer * 0.5 * dt;
    }

    if (this.boostT > 0) this.boostT -= dt;
    if (this.invulnT > 0) this.invulnT -= dt;
    if (this.hitFlashT > 0) this.hitFlashT -= dt;

    this.x += Math.cos(this.heading) * this.speed * dt;
    this.y += Math.sin(this.heading) * this.speed * dt;
    this.x = Math.max(60, Math.min(world.w - 60, this.x));
    this.y = Math.max(60, Math.min(world.h - 60, this.y));

    this.updateCheckpoints(world);
  }

  onBoostPad() {
    for (const p of boostPads) {
      if (Math.hypot(p.x - this.x, p.y - this.y) < 55) return true;
    }
    return false;
  }

  updateCheckpoints(world) {
    const g = gatesList[this.gateIdx];
    if (Math.hypot(g.x - this.x, g.y - this.y) < g.radius) {
      this.gateIdx = (this.gateIdx + 1) % TRACK.gates;
      if (this.gateIdx === 1) {              // passed gate 0: lap complete
        this.lap += 1;
        if (this.isPlayer) world.audio.sfx(this.lap >= world.laps ? 'finish' : 'lap');
        if (this.lap >= world.laps && !this.finished) {
          this.finished = true;
          this.finishTime = world.raceTime;
          world.onKartFinish(this);
        }
      }
    }
    // Progress score: laps + gates + fraction past the last gate crossed.
    // frac counts distance travelled past the previous gate (clockwise along
    // the racing line), so ranking inside a gate segment is correct.
    const { idx } = nearestSample(this.x, this.y);
    const prevGateIdx = ((this.gateIdx + TRACK.gates - 1) % TRACK.gates) * (TRACK.samples / TRACK.gates);
    let past = (idx - prevGateIdx + TRACK.samples) % TRACK.samples;
    past = Math.min(past, TRACK.samples - past);   // clamp across-gate jumps
    const frac = Math.min(1, past / (TRACK.samples / TRACK.gates));
    this.progress = this.finished
      ? 1e9 - this.finishTime
      : this.lap * TRACK.gates + ((this.gateIdx + TRACK.gates - 1) % TRACK.gates) + frac;
  }

  giveItem(kind) { this.item = kind; }

  useItem(world, karts) {
    if (!this.item || this.spinT > 0) return;
    const kind = this.item;
    this.item = null;
    if (this.isPlayer) world.audio.sfx('boost');
    if (kind === 'chili') {
      this.boostT = 1.6;
      this.boostMult = 1.5;
    } else if (kind === 'shield') {
      this.shield = true;
    } else if (kind === 'oil') {
      world.oils.push({ x: this.x - Math.cos(this.heading) * 50, y: this.y - Math.sin(this.heading) * 50, t: 9 });
    } else if (kind === 'parcel') {
      // Spin the closest kart ranked ahead within range; shield blocks it.
      let victim = null, best = Infinity;
      for (const k of karts) {
        if (k === this || k.rank >= this.rank) continue;
        const d = Math.hypot(k.x - this.x, k.y - this.y);
        if (d < 1000 && d < best) { best = d; victim = k; }
      }
      if (victim) world.applyHit(victim, this, true);
    }
  }
}

export function createKarts() {
  return RACERS.map((r, i) => new Kart(r, i));
}

// --- AI ---------------------------------------------------------------------
export function aiControl(k, world, karts, dt) {
  if (k.finished) return { throttle: 0.45, brake: 0, steer: 0, drift: false };
  const { idx } = nearestSample(k.x, k.y);
  const onShortcutNow = k.surface === 'shortcut';
  // Chase a point ~12 samples ahead on the racing line (with lane offset).
  // If off the road, beeline to the track to recover.
  const offRoad = k.surface === 'grass' || k.surface === 'water';
  const look = (idx + (offRoad ? 4 : 12)) % TRACK.samples;
  const p = centerline[look];
  if (Math.random() < 0.01) k.laneTarget = (Math.random() - 0.5) * 46;
  k.aiLane += (k.laneTarget - k.aiLane) * 0.02;
  const tx = p.x + p.nx * (offRoad ? 0 : k.aiLane);
  const ty = p.y + p.ny * (offRoad ? 0 : k.aiLane);
  const want = Math.atan2(ty - k.y, tx - k.x);
  let steer = Math.max(-1, Math.min(1, angDiff(want, k.heading) * 2.2));

  // Rubber band: relative progress to the player (no teleporting).
  const player = karts[0];
  let band = 1;
  if (!k.isPlayer) {
    const gap = (player.progress - k.progress) / TRACK.gates; // in laps-ish
    band = Math.max(0.86, Math.min(1.16, 1 + gap * 0.35));
  }
  // Slow down for sharp turns ahead.
  const ahead = centerline[(idx + 14) % TRACK.samples];
  const bend = Math.abs(angDiff(Math.atan2(ahead.ty, ahead.tx), Math.atan2(p.ty, p.tx)));
  let throttle = band * (bend > 0.5 && k.speed > 260 ? 0.35 : 1);

  // Separation / follow avoidance: steer away from karts directly ahead and
  // lift the throttle when very close, so the pack spreads out naturally.
  let avoid = 0, blocked = false;
  for (const o of karts) {
    if (o === k || o.finished) continue;
    const dx = o.x - k.x, dy = o.y - k.y;
    const d = Math.hypot(dx, dy);
    if (d > 120 || d === 0) continue;
    const fx = Math.cos(k.heading), fy = Math.sin(k.heading);
    const fwd = (dx * fx + dy * fy) / d;          // how much "in front"
    if (fwd < 0.3) continue;
    const side = dx * fy - dy * fx;               // + = kart is to the left
    avoid += side > 0 ? -1 : 1;                   // steer away from it
    if (d < 78) blocked = true;
  }
  if (avoid !== 0) steer = Math.max(-1, Math.min(1, steer + avoid * 0.5));
  if (blocked) throttle *= 0.5;

  // Items: pick up and use after a short delay.
  if (!k.item) {
    for (const b of itemBoxes) {
      if (b.active && Math.hypot(b.x - k.x, b.y - k.y) < ITEM_BOX.radius) {
        b.active = false; b.respawnT = ITEM_BOX.respawn;
        k.giveItem(itemRoll(k.rank, karts.length));
        if (world.audio && world.near(k)) world.audio.sfx('itemRoll');
        break;
      }
    }
  }
  k.aiItemTimer -= dt;
  const ctrl = { throttle, brake: 0, steer, drift: false };
  if (k.item && k.aiItemTimer <= 0) {
    k.useItem(world, karts);
    k.aiItemTimer = 1.5 + Math.random() * 2.5;
  }
  return ctrl;
}

// --- Collisions -------------------------------------------------------------
export function resolveCollisions(karts, world) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = KART.radius * 2;
      if (d > 0 && d < min) {
        const nx = dx / d, ny = dy / d;
        // Always separate positions (soft push apart).
        const push = (min - d) / 2 + 0.5;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        // Impulse only when actually closing in, and only once per contact.
        const vax = Math.cos(a.heading) * a.speed, vay = Math.sin(a.heading) * a.speed;
        const vbx = Math.cos(b.heading) * b.speed, vby = Math.sin(b.heading) * b.speed;
        const closing = (vbx - vax) * nx + (vby - vay) * ny; // <0 = approaching
        if (closing < -40) {
          a.speed *= 0.86;
          b.speed *= 0.86;
          if (world.near(a) && Math.abs(closing) > 140) world.audio.sfx('bump');
        }
      }
    }
  }
}

// --- World-level item effects (called from main game step) -------------------
export function updateWorldObjects(karts, world, dt) {
  for (const b of itemBoxes) {
    if (!b.active) {
      b.respawnT -= dt;
      if (b.respawnT <= 0) b.active = true;
    } else {
      for (const k of karts) {
        if (!k.item && Math.hypot(b.x - k.x, b.y - k.y) < ITEM_BOX.radius) {
          b.active = false; b.respawnT = ITEM_BOX.respawn;
          k.giveItem(itemRoll(k.rank, karts.length));
          if (k.isPlayer) world.audio.sfx('pickup');
          break;
        }
      }
    }
  }
  for (let i = world.oils.length - 1; i >= 0; i--) {
    const o = world.oils[i];
    o.t -= dt;
    if (o.t <= 0) { world.oils.splice(i, 1); continue; }
    for (const k of karts) {
      if (k.spinT <= 0 && k.invulnT <= 0 && Math.hypot(o.x - k.x, o.y - k.y) < 42) {
        world.applyHit(k, null, false, 'oil');
      }
    }
  }
}

export function updateRanks(karts) {
  const order = [...karts].sort((a, b) => b.progress - a.progress);
  order.forEach((k, i) => { k.rank = i + 1; });
  return order;
}
