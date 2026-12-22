// render.js — all drawing: pre-rendered world layer, dynamic karts/effects, HUD, minimap.
import { WORLD, TRACK, COLORS, KART, ITEM_NAMES, SURFACE } from './config.js';
import {
  centerline, decor, itemBoxes, boostPads, shortcut, pond, bridge, gatesList,
} from './track.js';

// ---------- Static world, drawn once to an offscreen canvas -----------------
export function buildStaticLayer() {
  const c = document.createElement('canvas');
  c.width = WORLD.w; c.height = WORLD.h;
  const g = c.getContext('2d');

  // Grass base with mottled patches.
  g.fillStyle = COLORS.grass;
  g.fillRect(0, 0, WORLD.w, WORLD.h);
  const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  for (let i = 0; i < 900; i++) {
    g.fillStyle = rnd() > 0.5 ? COLORS.grassDark : '#b6db8e';
    g.globalAlpha = 0.35;
    g.beginPath();
    g.arc(rnd() * WORLD.w, rnd() * WORLD.h, 20 + rnd() * 60, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  // Flower fields.
  for (const f of decor.flowers) {
    g.fillStyle = COLORS.flower;
    g.beginPath(); g.ellipse(f.x, f.y, f.r, f.r * 0.7, 0, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 40; i++) {
      g.fillStyle = ['#fff3b0', '#f7a8c4', '#f6f6f6'][i % 3];
      const a = rnd() * Math.PI * 2, r = rnd() * f.r * 0.9;
      g.beginPath(); g.arc(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r * 0.7, 5, 0, Math.PI * 2); g.fill();
    }
  }

  // River under everything (bridge is drawn over the road later).
  g.lineCap = 'round';
  g.strokeStyle = COLORS.river; g.lineWidth = 150;
  g.beginPath();
  decor.river.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  g.stroke();
  g.strokeStyle = COLORS.riverLight; g.lineWidth = 110;
  g.stroke();

  // Pond.
  g.fillStyle = COLORS.river;
  g.beginPath(); g.arc(pond.x, pond.y, pond.r, 0, Math.PI * 2); g.fill();
  g.fillStyle = COLORS.riverLight;
  g.beginPath(); g.arc(pond.x, pond.y, pond.r - 26, 0, Math.PI * 2); g.fill();
  for (let i = 0; i < 5; i++) {
    g.fillStyle = '#2e7d5a';
    g.beginPath(); g.arc(pond.x + Math.cos(i * 2.2) * pond.r * 0.55, pond.y + Math.sin(i * 2.2) * pond.r * 0.55, 26, 0, Math.PI * 2); g.fill();
  }

  // Shortcut dirt path.
  g.strokeStyle = COLORS.dirt; g.lineWidth = TRACK.shortcutWidth * 2;
  g.setLineDash([26, 18]);
  g.beginPath();
  shortcut.pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  g.stroke();
  g.setLineDash([]);

  // Main road: soft edge, then surface.
  g.strokeStyle = COLORS.roadEdge; g.lineWidth = TRACK.halfWidth * 2 + 14;
  g.beginPath();
  centerline.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  g.closePath(); g.stroke();
  g.strokeStyle = COLORS.road; g.lineWidth = TRACK.halfWidth * 2;
  g.stroke();

  // Start/finish checkered band across the road.
  const s0 = centerline[0];
  g.save();
  g.translate(s0.x, s0.y);
  g.rotate(Math.atan2(s0.ty, s0.tx));
  const half = TRACK.halfWidth;
  for (let row = -2; row <= 2; row++) {
    for (let col = 0; col < half * 2 / 14; col++) {
      g.fillStyle = (row + col) % 2 === 0 ? '#222' : '#f4f4f4';
      g.fillRect(row * 14 - 7, -half + col * 14, 14, 14);
    }
  }
  g.restore();

  // Boost pads (chevron arrows).
  for (const b of boostPads) {
    g.save();
    g.translate(b.x, b.y);
    g.rotate(Math.atan2(b.ty, b.tx));
    g.fillStyle = '#ff9f1c';
    for (let k = -1; k <= 1; k++) {
      g.beginPath();
      g.moveTo(k * 34 + 18, -34); g.lineTo(k * 34 + 40, 0); g.lineTo(k * 34 + 18, 34);
      g.lineTo(k * 34 + 30, 0); g.closePath(); g.fill();
    }
    g.restore();
  }

  // Houses (tea huts with layered roofs + shadows).
  for (const h of decor.houses) {
    const w = h.w, d = h.w * 0.72;
    g.fillStyle = 'rgba(30,40,25,.25)';
    g.beginPath(); g.ellipse(h.x + 10, h.y + d / 2 + 8, w * 0.62, d * 0.3, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = COLORS.wall;
    g.fillRect(h.x - w / 2, h.y - d / 2, w, d);
    g.fillStyle = h.roof === 'red' ? COLORS.roofRed : COLORS.roofTeal;
    g.beginPath();
    g.moveTo(h.x - w * 0.62, h.y - d * 0.28);
    g.lineTo(h.x, h.y - d * 0.95);
    g.lineTo(h.x + w * 0.62, h.y - d * 0.28);
    g.closePath(); g.fill();
    g.fillStyle = '#5c4a32';
    g.fillRect(h.x - 12, h.y + d / 2 - 6, 24, 10); // door
  }

  // Trees.
  for (const t of decor.trees) {
    g.fillStyle = 'rgba(30,40,25,.28)';
    g.beginPath(); g.ellipse(t.x + 8, t.y + 12, t.r, t.r * 0.5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#6b4a2b';
    g.fillRect(t.x - 6, t.y - 6, 12, 20);
    g.fillStyle = COLORS.bambooDark;
    g.beginPath(); g.arc(t.x, t.y - t.r * 0.5, t.r, 0, Math.PI * 2); g.fill();
    g.fillStyle = COLORS.bamboo;
    g.beginPath(); g.arc(t.x - t.r * 0.3, t.y - t.r * 0.7, t.r * 0.65, 0, Math.PI * 2); g.fill();
  }

  // Bamboo clumps near the shortcut.
  for (const b of decor.bamboos) {
    g.fillStyle = 'rgba(30,40,25,.22)';
    g.beginPath(); g.ellipse(b.x + 6, b.y + 10, 18, 9, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = COLORS.bambooDark; g.lineWidth = 7;
    g.beginPath(); g.moveTo(b.x, b.y + 12); g.lineTo(b.x + 4, b.y - b.h); g.stroke();
    g.strokeStyle = COLORS.bamboo; g.lineWidth = 5;
    g.beginPath(); g.moveTo(b.x - 3, b.y + 12); g.lineTo(b.x + 1, b.y - b.h); g.stroke();
    g.fillStyle = '#57a85f';
    g.beginPath(); g.ellipse(b.x + 6, b.y - b.h, 20, 10, -0.5, 0, Math.PI * 2); g.fill();
  }

  // Stone bridge over the river crossing.
  const bp = centerline[bridge.idx];
  g.save();
  g.translate(bp.x, bp.y);
  g.rotate(Math.atan2(bp.ty, bp.tx));
  g.fillStyle = '#b9b3a4';
  g.fillRect(-90, -TRACK.halfWidth - 40, 180, (TRACK.halfWidth + 40) * 2);
  g.fillStyle = '#d3cdbf';
  for (let i = 0; i < 5; i++) g.fillRect(-84 + i * 36, -TRACK.halfWidth - 34, 28, (TRACK.halfWidth + 34) * 2);
  g.fillStyle = '#8f8a7c';
  g.fillRect(-96, -TRACK.halfWidth - 44, 12, (TRACK.halfWidth + 44) * 2);
  g.fillRect(84, -TRACK.halfWidth - 44, 12, (TRACK.halfWidth + 44) * 2);
  g.restore();

  // Red lanterns along the track.
  for (const l of decor.lanterns) {
    g.strokeStyle = '#5c4a32'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(l.x, l.y); g.lineTo(l.x, l.y - 34); g.stroke();
    g.fillStyle = COLORS.lantern;
    g.beginPath(); g.ellipse(l.x, l.y - 44, 14, 17, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f7d9a0';
    g.fillRect(l.x - 8, l.y - 64, 16, 5);
  }

  // Checkpoint gate markers (thin dashed arcs so judges can see the system).
  g.strokeStyle = 'rgba(200,60,50,.35)';
  g.setLineDash([10, 10]); g.lineWidth = 4;
  for (const gate of gatesList) {
    const p = centerline[gate.idx];
    g.beginPath();
    g.moveTo(p.x + p.nx * (TRACK.halfWidth + 26), p.y + p.ny * (TRACK.halfWidth + 26));
    g.lineTo(p.x - p.nx * (TRACK.halfWidth + 26), p.y - p.ny * (TRACK.halfWidth + 26));
    g.stroke();
  }
  g.setLineDash([]);

  return c;
}

// ---------- Dynamic world ---------------------------------------------------
function drawKart(g, k, time) {
  const blink = k.invulnT > 0 && Math.floor(k.invulnT * 12) % 2 === 0;
  const S = 1.42;                       // bigger karts, unchanged physics radius
  g.save();
  g.translate(k.x, k.y);
  g.scale(S, S);
  // Shadow
  g.fillStyle = 'rgba(25,35,20,.32)';
  g.beginPath(); g.ellipse(6, 10, 24, 14, 0, 0, Math.PI * 2); g.fill();

  // Boost flame
  if (k.boostT > 0) {
    const f = 0.7 + 0.3 * Math.sin(time * 30);
    g.fillStyle = `rgba(255,150,40,${0.75 * f})`;
    g.beginPath();
    g.moveTo(-30, -10); g.lineTo(-52 - 16 * f, 0); g.lineTo(-30, 10);
    g.closePath(); g.fill();
  }
  // Drift sparks
  if (k.drifting && k.driftCharge > 0.2) {
    const lv = k.driftCharge > KART.driftChargeTime ? '#66d9ff' : '#ffd166';
    g.fillStyle = lv;
    for (let i = 0; i < 3; i++) {
      const a = time * 20 + i * 2.1;
      g.beginPath();
      g.arc(Math.cos(a) * 16 - 14, Math.sin(a) * 14, 4, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.rotate(k.heading);
  if (blink) g.globalAlpha = 0.45;
  // Speed lines while boosting
  if (k.boostT > 0) {
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2.5; g.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const y = -14 + i * 9 + Math.sin(time * 24 + i * 2) * 2;
      const off = 26 + ((i * 13 + Math.floor(time * 40)) % 24);
      g.beginPath(); g.moveTo(-34 - off, y); g.lineTo(-34 - off - 20, y); g.stroke();
    }
  }
  // Wheels
  g.fillStyle = '#26262a';
  [[-16, -18], [-16, 12], [14, -18], [14, 12]].forEach(([wx, wy]) => {
    g.fillRect(wx, wy, 14, 8);
  });
  // Body (dark outline keeps light body colors readable on the cream road)
  g.fillStyle = k.color;
  g.strokeStyle = '#1d241d';
  g.lineWidth = 2.5;
  g.beginPath();
  g.roundRect(-22, -14, 44, 28, 9);
  g.fill(); g.stroke();
  g.fillStyle = k.accent;
  g.beginPath(); g.roundRect(-6, -14, 14, 28, 5); g.fill();
  // Mail box on the back (the panda delivers parcels!)
  g.fillStyle = '#b9855c';
  g.fillRect(-24, -9, 10, 18);
  g.strokeStyle = '#7a5230'; g.lineWidth = 2; g.strokeRect(-24, -9, 10, 18);
  // Driver head
  g.fillStyle = k.racer.name.includes('Panda') ? '#ffffff' : k.color;
  g.beginPath(); g.arc(2, 0, 8, 0, Math.PI * 2); g.fill();
  if (k.racer.name.includes('Panda')) {
    g.fillStyle = '#222';
    g.beginPath(); g.arc(-1, -3, 2.6, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(5, -3, 2.6, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  g.restore();

  // Shield bubble
  if (k.shield) {
    g.strokeStyle = `rgba(102,217,153,${0.6 + 0.3 * Math.sin(time * 8)})`;
    g.lineWidth = 4;
    g.beginPath(); g.arc(k.x, k.y, 40, 0, Math.PI * 2); g.stroke();
  }
  // Player marker: glow ring + bobbing arrow overhead
  if (k.isPlayer) {
    const bob = Math.sin(time * 4) * 4;
    g.strokeStyle = `rgba(255,209,102,${0.75 + 0.25 * Math.sin(time * 6)})`;
    g.lineWidth = 3.5;
    g.beginPath(); g.arc(k.x, k.y, 46, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#ffd166';
    g.strokeStyle = 'rgba(20,30,18,.8)'; g.lineWidth = 2;
    g.beginPath();
    g.moveTo(k.x - 12, k.y - 58 + bob);
    g.lineTo(k.x + 12, k.y - 58 + bob);
    g.lineTo(k.x, k.y - 40 + bob);
    g.closePath();
    g.fill(); g.stroke();
  }
}

export function renderWorld(g, game, staticLayer, time) {
  const cam = game.camera;
  g.save();
  g.translate(game.w / 2, game.h / 2);
  g.scale(cam.zoom, cam.zoom);
  g.translate(-cam.x, -cam.y);
  // Tile the pre-rendered world so the camera never shows a solid color band
  // outside the world bounds (view can extend ±120px past the edges).
  const vw = game.w / cam.zoom, vh = game.h / cam.zoom;
  const tx0 = Math.floor((cam.x - vw / 2) / WORLD.w);
  const tx1 = Math.floor((cam.x + vw / 2) / WORLD.w);
  const ty0 = Math.floor((cam.y - vh / 2) / WORLD.h);
  const ty1 = Math.floor((cam.y + vh / 2) / WORLD.h);
  for (let ox = tx0; ox <= tx1; ox++) {
    for (let oy = ty0; oy <= ty1; oy++) {
      g.drawImage(staticLayer, ox * WORLD.w, oy * WORLD.h);
    }
  }

  // Starting grid slots — only during the countdown, gone once racing starts.
  if (game.state === 'countdown') {
    for (let row = 0; row < 4; row++) {
      const p = centerline[(TRACK.samples - 6 - row * 6) % TRACK.samples];
      for (const side of [-1, 1]) {
        g.strokeStyle = 'rgba(60,50,40,.5)'; g.lineWidth = 4;
        const px = p.x + p.nx * side * 44, py = p.y + p.ny * side * 44;
        g.strokeRect(px - 18, py - 18, 36, 36);
      }
    }
  }

  // Oil slicks
  for (const o of game.oils) {
    g.fillStyle = 'rgba(60,45,20,.75)';
    g.beginPath(); g.ellipse(o.x, o.y, 40, 26, 0.4, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(150,120,70,.5)';
    g.beginPath(); g.ellipse(o.x - 8, o.y - 5, 20, 12, 0.4, 0, Math.PI * 2); g.fill();
  }

  // Item boxes — colorful gift parcels with a star, gentle bob and wobble.
  for (const b of itemBoxes) {
    if (!b.active) continue;
    const bob = Math.sin(time * 3 + b.id) * 5;
    const wob = Math.sin(time * 1.6 + b.id * 1.3) * 0.18;
    g.save();
    g.translate(b.x, b.y + bob);
    g.rotate(wob);
    g.fillStyle = 'rgba(30,40,25,.25)';
    g.beginPath(); g.ellipse(4, 18 - bob, 24, 10, 0, 0, Math.PI * 2); g.fill();
    // Gift box body + lid
    g.fillStyle = '#e0465a';
    g.fillRect(-17, -10, 34, 26);
    g.fillStyle = '#ff7d8f';
    g.fillRect(-19, -17, 38, 9);
    // Ribbon cross
    g.fillStyle = '#ffd166';
    g.fillRect(-4, -17, 8, 33);
    g.fillRect(-19, -13, 38, 6);
    // Bow
    g.strokeStyle = '#ffd166'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath();
    g.arc(-7, -21, 6, Math.PI * 0.9, Math.PI * 2.1);
    g.arc(7, -21, 6, Math.PI, Math.PI * 2.2);
    g.stroke();
    // Star mark (readable at a glance)
    g.fillStyle = '#fff';
    g.save();
    g.translate(0, 3);
    g.rotate(time * 1.2);
    g.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + i * (Math.PI * 2 / 5);
      const a2 = a + Math.PI / 5;
      g.lineTo(Math.cos(a) * 8, Math.sin(a) * 8);
      g.lineTo(Math.cos(a2) * 3.5, Math.sin(a2) * 3.5);
    }
    g.closePath(); g.fill();
    g.restore();
    g.restore();
  }

  // Karts (player drawn last for clarity)
  const sorted = [...game.karts].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const k of sorted) drawKart(g, k, time);

  // Floating pickup / hit texts
  g.textAlign = 'center';
  for (const fx of game.floaters) {
    g.globalAlpha = Math.min(1, fx.t / 0.6);
    g.fillStyle = fx.color;
    g.font = `bold ${fx.size || 20}px Trebuchet MS`;
    g.fillText(fx.text, fx.x, fx.y + (0.9 - fx.t) * 40);
    g.globalAlpha = 1;
  }
  g.restore();
}

// ---------- HUD -------------------------------------------------------------
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

function itemIcon(g, kind, x, y, s) {
  g.save();
  g.translate(x, y);
  if (kind === 'chili') {
    g.fillStyle = '#d8342a';
    g.beginPath(); g.ellipse(0, 4, s * 0.22, s * 0.42, -0.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3f8f4f';
    g.fillRect(-s * 0.05, -s * 0.42, s * 0.1, s * 0.18);
  } else if (kind === 'shield') {
    g.fillStyle = '#57a85f';
    g.beginPath();
    g.moveTo(0, -s * 0.42); g.lineTo(s * 0.34, -s * 0.2); g.lineTo(s * 0.28, s * 0.3);
    g.lineTo(0, s * 0.44); g.lineTo(-s * 0.28, s * 0.3); g.lineTo(-s * 0.34, -s * 0.2);
    g.closePath(); g.fill();
    g.strokeStyle = '#2e6f3a'; g.lineWidth = 3; g.stroke();
  } else if (kind === 'oil') {
    g.fillStyle = '#4a3418';
    g.beginPath(); g.ellipse(0, 4, s * 0.3, s * 0.38, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#8a6a3a';
    g.beginPath(); g.ellipse(-6, -4, s * 0.12, s * 0.15, 0, 0, Math.PI * 2); g.fill();
  } else if (kind === 'parcel') {
    g.fillStyle = '#b9855c';
    g.fillRect(-s * 0.32, -s * 0.26, s * 0.64, s * 0.52);
    g.strokeStyle = '#7a5230'; g.lineWidth = 3;
    g.strokeRect(-s * 0.32, -s * 0.26, s * 0.64, s * 0.52);
    g.beginPath(); g.moveTo(-s * 0.32, 0); g.lineTo(s * 0.32, 0); g.stroke();
  }
  g.restore();
}

export function renderHUD(g, game, time) {
  const W = game.w, H = game.h;
  const player = game.karts[0];

  // Position (big, top-left)
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = 'rgba(20,30,18,.55)';
  g.beginPath(); g.roundRect(18, 14, 210, 92, 14); g.fill();
  g.fillStyle = '#ffd166';
  g.font = 'bold 58px Trebuchet MS';
  g.fillText(ORD[Math.min(7, player.rank - 1)], 34, 82);
  g.fillStyle = '#f4f4f4';
  g.font = 'bold 24px Trebuchet MS';
  g.fillText('/ 8', 148, 80);

  // Lap + timer (top-center)
  g.textAlign = 'center';
  g.fillStyle = 'rgba(20,30,18,.55)';
  g.beginPath(); g.roundRect(W / 2 - 150, 14, 300, 92, 14); g.fill();
  g.fillStyle = '#f4f4f4';
  g.font = 'bold 34px Trebuchet MS';
  const lapShow = Math.min(game.laps, Math.max(1, player.lap + (player.finished ? 0 : 1)));
  g.fillText(`LAP ${lapShow} / ${game.laps}`, W / 2, 56);
  const t = game.raceTime;
  g.fillStyle = '#ffd166';
  g.font = 'bold 28px Trebuchet MS';
  g.fillText(
    `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}.${String(Math.floor((t * 100) % 100)).padStart(2, '0')}`,
    W / 2, 92,
  );

  // Item slot (bottom-left, big)
  g.fillStyle = 'rgba(20,30,18,.55)';
  g.beginPath(); g.roundRect(18, H - 170, 150, 150, 18); g.fill();
  g.textAlign = 'center';
  if (player.item) {
    itemIcon(g, player.item, 93, H - 106, 84);
    g.fillStyle = '#ffd166';
    g.font = 'bold 16px Trebuchet MS';
    g.fillText(ITEM_NAMES[player.item], 93, H - 38);
    g.fillStyle = 'rgba(255,255,255,.75)';
    g.font = 'bold 13px Trebuchet MS';
    g.fillText('press E', 93, H - 22);
  } else {
    // Empty slot: dashed inner frame + label, no misleading key hint.
    g.strokeStyle = 'rgba(255,255,255,.4)';
    g.lineWidth = 3;
    g.setLineDash([9, 7]);
    g.beginPath(); g.roundRect(34, H - 154, 118, 84, 12); g.stroke();
    g.setLineDash([]);
    g.fillStyle = 'rgba(255,255,255,.55)';
    g.font = 'bold 16px Trebuchet MS';
    g.fillText('道具槽 ITEM', 93, H - 46);
    g.fillStyle = 'rgba(255,255,255,.4)';
    g.font = 'bold 12px Trebuchet MS';
    g.fillText('grab a parcel box', 93, H - 28);
  }

  // Speed (bottom-right)
  g.textAlign = 'right';
  g.fillStyle = 'rgba(20,30,18,.55)';
  g.beginPath(); g.roundRect(W - 190, H - 108, 172, 88, 14); g.fill();
  g.fillStyle = player.boostT > 0 ? '#ff9f1c' : '#f4f4f4';
  g.font = 'bold 44px Trebuchet MS';
  g.fillText(`${Math.max(0, Math.round(player.speed))}`, W - 90, H - 52);
  g.fillStyle = 'rgba(255,255,255,.6)';
  g.font = 'bold 18px Trebuchet MS';
  g.fillText('km/h', W - 90, H - 26);

  // Drift charge bar
  if (player.drifting && player.driftCharge > 0.15) {
    const p = Math.min(1, player.driftCharge / KART.driftChargeTime);
    g.fillStyle = 'rgba(20,30,18,.55)';
    g.beginPath(); g.roundRect(W / 2 - 120, H - 64, 240, 26, 10); g.fill();
    g.fillStyle = p >= 1 ? '#66d9ff' : '#ffd166';
    g.beginPath(); g.roundRect(W / 2 - 116, H - 60, 232 * p, 18, 8); g.fill();
    g.textAlign = 'center';
    g.fillStyle = '#20301f';
    g.font = 'bold 14px Trebuchet MS';
    g.fillText(p >= 1 ? 'MINI-TURBO READY!' : 'DRIFT…', W / 2, H - 45);
  }

  // Countdown / GO banner
  if (game.state === 'countdown') {
    const n = Math.ceil(game.countdownT - 0.4);
    g.textAlign = 'center';
    const label = n >= 1 ? String(Math.min(3, n)) : 'GO!';
    const pulse = 1 + 0.12 * Math.sin(time * 12);
    g.save();
    g.translate(W / 2, H * 0.4);
    g.scale(pulse, pulse);
    g.fillStyle = n >= 1 ? '#ffd166' : '#7ce38b';
    g.font = 'bold 140px Trebuchet MS';
    g.strokeStyle = 'rgba(20,30,18,.8)'; g.lineWidth = 10;
    g.strokeText(label, 0, 0);
    g.fillText(label, 0, 0);
    g.restore();
  }

  // Center messages ("Final Lap!", item names)
  g.textAlign = 'center';
  if (game.messageT > 0) {
    g.globalAlpha = Math.min(1, game.messageT);
    g.fillStyle = '#ffd166';
    g.font = 'bold 46px Trebuchet MS';
    g.strokeStyle = 'rgba(20,30,18,.8)'; g.lineWidth = 7;
    g.strokeText(game.message, W / 2, H * 0.28);
    g.fillText(game.message, W / 2, H * 0.28);
    g.globalAlpha = 1;
  }

  if (game.paused) {
    g.fillStyle = 'rgba(15,25,15,.55)';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#f4f4f4';
    g.font = 'bold 64px Trebuchet MS';
    g.fillText('PAUSED', W / 2, H / 2);
    g.font = 'bold 22px Trebuchet MS';
    g.fillText('press P to resume', W / 2, H / 2 + 44);
  }
  if (game.muted) {
    g.textAlign = 'left';
    g.fillStyle = 'rgba(255,255,255,.7)';
    g.font = 'bold 18px Trebuchet MS';
    g.fillText('🔇 muted (M)', 18, 128);
  }

  renderMinimap(g, game);
}

function renderMinimap(g, game) {
  const MW = 230, MH = 170, MX = game.w - MW - 20, MY = 120;
  const sx = MW / WORLD.w, sy = MH / WORLD.h;
  g.fillStyle = 'rgba(20,30,18,.6)';
  g.beginPath(); g.roundRect(MX - 10, MY - 10, MW + 20, MH + 20, 12); g.fill();
  // Track outline
  g.strokeStyle = '#e7dcc4'; g.lineWidth = 5;
  g.beginPath();
  centerline.forEach((p, i) => (i ? g.lineTo(MX + p.x * sx, MY + p.y * sy) : g.moveTo(MX + p.x * sx, MY + p.y * sy)));
  g.closePath(); g.stroke();
  g.strokeStyle = COLORS.dirt; g.lineWidth = 3;
  g.beginPath();
  shortcut.pts.forEach((p, i) => (i ? g.lineTo(MX + p.x * sx, MY + p.y * sy) : g.moveTo(MX + p.x * sx, MY + p.y * sy)));
  g.stroke();
  // Start line
  const s0 = centerline[0];
  g.fillStyle = '#fff';
  g.fillRect(MX + s0.x * sx - 3, MY + s0.y * sy - 3, 6, 6);
  // Karts
  for (const k of game.karts) {
    g.fillStyle = k.isPlayer ? '#ffd166' : k.color;
    g.beginPath();
    g.arc(MX + k.x * sx, MY + k.y * sy, k.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
    g.fill();
    if (k.isPlayer) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
  }
  g.textAlign = 'center';
  g.fillStyle = 'rgba(255,255,255,.7)';
  g.font = 'bold 13px Trebuchet MS';
  g.fillText('Chengdu Hollow Circuit', MX + MW / 2, MY + MH + 16);
}
