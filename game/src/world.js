// world.js — the valley Pepper flies over: terrain height, biomes, the home
// runway, three courier sorties and their palettes. Pure data and maths, no
// drawing and no game state, so render.js and flight.js share one truth.

export const RUNWAY = {
  x: 0, zNear: -260, zFar: 560, halfWidth: 16, heading: 0, // due north
  thresholdZ: -180,
};

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

// Deterministic 2D hash in [0,1): trees, houses and clouds are placed by it,
// so the valley is the same on every load and in every screenshot.
export function hash2(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
}

// The river bends down the valley floor; the town hugs its east bank.
export function riverX(z) { return 620 + 340 * Math.sin(z / 1150) + 120 * Math.sin(z / 430); }

// Analytic terrain: rolling hills, a western ridge, an eastern fall to the
// sea, flattened around the runway and carved by the river.
export function terrainHeight(x, z) {
  let h = 46
    + 38 * Math.sin(x / 720 + 1.7) * Math.cos(z / 860)
    + 26 * Math.sin(x / 340 - z / 520)
    + 14 * Math.sin(x / 150 + z / 190)
    + 7 * Math.sin(x / 64) * Math.sin(z / 71);
  // Western ridge, snow-capped in the palettes.
  h += 330 * smoothstep(-900, -2600, x) * (0.75 + 0.25 * Math.sin(z / 640));
  // Northern hills close the valley.
  h += 190 * smoothstep(2600, 4600, z);
  // Eastern fall to the coast and the sea floor.
  h -= 150 * smoothstep(1500, 3000, x);
  // River carve.
  const rd = Math.abs(x - riverX(z));
  h = lerp(3, h, smoothstep(46, 190, rd));
  // Airfield plateau around the runway.
  const ax = Math.abs(x - RUNWAY.x);
  const az = z < RUNWAY.zNear ? RUNWAY.zNear - z : z > RUNWAY.zFar ? z - RUNWAY.zFar : 0;
  const ad = Math.hypot(Math.max(0, ax - 90), az);
  h = lerp(0, h, smoothstep(60, 520, ad));
  return h;
}

export function isWater(x, z, h) {
  return h < 4.5 && (Math.abs(x - riverX(z)) < 120 || x > 1750);
}

// One sortie: palette, fuel, and the ring course as [x, z, altitude] gates.
// Every course starts on the runway heading north and loops home to land.
export const MISSIONS = [
  {
    id: 'dawn', name: 'Dawn Valley', tag: 'Mail for the river town, first light',
    fuel: 100, parTime: 150,
    palette: {
      skyTop: '#2e4a7d', skyMid: '#7fa6c9', skyLow: '#f6c177', fog: '#eec39a',
      sun: '#ffd9a0', sunAzimuth: 0.9, sunHeight: 0.16,
      grass: '#5d8f4e', grassDry: '#93a95c', forest: '#38603c', rock: '#7a7268',
      snow: '#f4f0e6', sand: '#d9bd8a', water: '#4d84a6', waterSparkle: '#bfe0ee',
      cloud: 'rgba(255,240,224,0.85)', ambient: 0.92,
    },
    rings: [
      [120, 1250, 210], [620, 2050, 260], [1180, 2650, 320], [760, 3450, 380],
      [-260, 3750, 340], [-980, 3050, 300], [-1050, 1950, 250], [-420, 950, 190],
    ],
  },
  {
    id: 'coast', name: 'Coastal Run', tag: 'Parcels for the lighthouse keeper',
    fuel: 92, parTime: 165,
    palette: {
      skyTop: '#1d5f9e', skyMid: '#5fb2dd', skyLow: '#cfeef2', fog: '#c4e4ea',
      sun: '#fff3cf', sunAzimuth: 2.4, sunHeight: 0.55,
      grass: '#4f9a52', grassDry: '#a8b96a', forest: '#2f6b3e', rock: '#8a8175',
      snow: '#ffffff', sand: '#ecd9a4', water: '#1f7fa8', waterSparkle: '#d8f4ff',
      cloud: 'rgba(255,255,255,0.92)', ambient: 1.0,
    },
    rings: [
      [300, 1400, 240], [1150, 2150, 300], [2050, 2750, 260], [2450, 3600, 330],
      [1500, 4200, 400], [250, 4050, 360], [-850, 2900, 300], [-520, 1300, 210],
    ],
  },
  {
    id: 'dusk', name: 'Dusk City', tag: 'Last letters before the lamps come on',
    fuel: 88, parTime: 160,
    palette: {
      skyTop: '#241f4e', skyMid: '#5b4378', skyLow: '#e2703a', fog: '#8a5a63',
      sun: '#ffb37a', sunAzimuth: -1.1, sunHeight: 0.07,
      grass: '#3f6b46', grassDry: '#6f7f4c', forest: '#274a33', rock: '#5d5560',
      snow: '#e8ddf2', sand: '#b99a76', water: '#2c4d75', waterSparkle: '#e8a37c',
      cloud: 'rgba(214,170,190,0.75)', ambient: 0.78,
    },
    rings: [
      [-160, 1300, 230], [540, 1980, 300], [1020, 2820, 360], [420, 3680, 420],
      [-620, 3980, 380], [-1280, 3180, 320], [-1180, 2050, 260], [-460, 1050, 200],
    ],
  },
];

// Town blocks east of the river, a lighthouse on the coast, hangars by the
// strip: fixed landmarks the pilot can navigate by.
export const TOWN = { x: 980, z: 2350, radius: 520 };
export const LIGHTHOUSE = { x: 2380, z: 3180 };
export const HANGARS = [
  { x: -120, z: 60, w: 54, d: 38, h: 17, tone: '#b5543c' },
  { x: -128, z: 150, w: 46, d: 34, h: 14, tone: '#c8b28a' },
  { x: 118, z: 210, w: 40, d: 30, h: 13, tone: '#7d8fa3' },
];
export const TOWER = { x: 96, z: -40, h: 34 };

// Wind turbines along the western ridge, blades turning in render.js.
export const TURBINES = [
  [-1500, 900], [-1720, 1750], [-1450, 2600], [-1850, 3450], [-1350, 4200],
];
