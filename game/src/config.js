// config.js — all tunable constants and the racer roster.
export const WORLD = { w: 3600, h: 2600 };

export const TRACK = {
  halfWidth: 56,
  samples: 240,
  gates: 12,           // checkpoints around the loop
  shortcutWidth: 34,
};

export const KART = {
  maxSpeed: 265,
  accel: 330,
  brake: 560,
  engineBrake: 180,    // natural slowdown when off throttle
  reverseMax: -110,
  turn: 2.35,
  driftTurn: 3.55,
  radius: 24,
  driftChargeTime: 0.85,   // seconds of drift for a mini-turbo
  miniTurboTime: 0.95,
  miniTurboMult: 1.42,
  hitSpinTime: 1.05,
  invulnTime: 1.6,
};

export const SURFACE = {
  road:     { mult: 1.0,  drag: 0 },
  shortcut: { mult: 0.82, drag: 0 },
  grass:    { mult: 0.42, drag: 90 },
  water:    { mult: 0.30, drag: 40 },
};

export const BOOST_PAD = { mult: 1.5, time: 1.2 };

export const ITEM_BOX = { radius: 34, respawn: 3.0 };

export const RACERS = [
  { name: 'Mei (Panda)',    cn: '美美熊猫', color: '#3a3f4b', accent: '#f2f4f8', isPlayer: true },
  { name: 'Hong (Red Panda)', cn: '小熊猫红红', color: '#e2543a', accent: '#5c2a1c' },
  { name: 'Lulu (Egret)',   cn: '白鹭露露',  color: '#3f7fc1', accent: '#16324f' },
  { name: 'Tuzi (Rabbit)',  cn: '兔子土土',  color: '#e35d9c', accent: '#7a2450' },
  { name: 'Yangyang (Goat)',cn: '山羊扬扬',  color: '#c9a227', accent: '#5f4a0e' },
  { name: 'Houhou (Monkey)',cn: '猴猴候候',  color: '#8a5a2b', accent: '#3f2a10' },
  { name: 'Manman (Turtle)',cn: '乌龟漫漫',  color: '#3e7d5a', accent: '#1e3f2c' },
  { name: 'Ali (Fox)',      cn: '狐狸阿狸',  color: '#e07b2f', accent: '#7a3a10' },
];

export const ITEM_KINDS = ['chili', 'shield', 'oil', 'parcel'];
export const ITEM_NAMES = {
  chili:  'Chili Dash',
  shield: 'Bamboo Shield',
  oil:    'Tea Oil Slick',
  parcel: 'Parcel Seeker',
};
// Roll weights shift by rank: trailing racers get stronger offensive items.
export function itemRoll(rank, total) {
  const behind = rank / (total - 1);           // 0 = leader, 1 = last
  const w = {
    chili:  0.30 + 0.15 * behind,
    shield: 0.25 + 0.10 * (1 - behind),
    oil:    0.22,
    parcel: 0.23 + 0.10 * behind,
  };
  let sum = 0; for (const k of ITEM_KINDS) sum += w[k];
  let r = Math.random() * sum;
  for (const k of ITEM_KINDS) { r -= w[k]; if (r <= 0) return k; }
  return 'chili';
}

export const RACE = { laps: 3, countdown: 3.4 };

export const COLORS = {
  grass: '#a9d27f',
  grassDark: '#93c06c',
  flower: '#f6d75c',
  river: '#4fa8c7',
  riverLight: '#7cc4da',
  road: '#e7dcc4',
  roadEdge: '#c9b48a',
  dirt: '#c8a06a',
  roofRed: '#c0392b',
  roofTeal: '#2f7f77',
  wall: '#fdf3dd',
  bamboo: '#3f8f4f',
  bambooDark: '#2e6f3a',
  lantern: '#d8433b',
};
