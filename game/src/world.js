// world.js — Lantern Vale's geography: one big hand-placed map with five biomes,
// a lake, a river, roads between landmarks, and seeded decoration.
export const WORLD = { w: 5400, h: 3900 };

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const LAKE = { x: 3850, y: 2550, rx: 780, ry: 520 };
export const PEAK = { x: 950, y: 620, r: 760 };
export const DESERT = { x: 4550, y: 720, rx: 1050, ry: 720 };
export const FOREST = { x: 1250, y: 2650, rx: 1150, ry: 950 };

export const LANDMARKS = [
  { id: 'village', name: 'Ember Village', x: 2400, y: 2050, icon: '⌂' },
  { id: 'windmill', name: 'Old Windmill', x: 1750, y: 1500, icon: '✦' },
  { id: 'lighthouse', name: 'Gull Lighthouse', x: 4720, y: 3150, icon: '♜' },
  { id: 'harbor', name: 'Pebble Harbor', x: 3180, y: 3000, icon: '⚓' },
  { id: 'shrine', name: 'Shrine of First Light', x: 980, y: 560, icon: '☀' },
  { id: 'ruin', name: 'Castle Thorn Ruin', x: 3050, y: 900, icon: '♞' },
  { id: 'mine', name: 'Crystal Mine', x: 4550, y: 1450, icon: '◆' },
  { id: 'grove', name: 'Firefly Grove', x: 1150, y: 2850, icon: '✿' },
  { id: 'oasis', name: 'Mirage Oasis', x: 4400, y: 760, icon: '≈' },
];

// Roads: polylines the route marker follows between landmarks.
export const ROADS = [
  [[2400, 2050], [2050, 1800], [1750, 1500], [1400, 1050], [980, 560]],
  [[2400, 2050], [2700, 1600], [3050, 900], [3800, 1050], [4550, 1450]],
  [[2400, 2050], [2850, 2500], [3180, 3000], [3950, 3250], [4720, 3150]],
  [[2400, 2050], [1800, 2400], [1150, 2850]],
  [[3050, 900], [3800, 760], [4400, 760]],
];

// River: a smooth curve from the peak down to the lake, crossed by one bridge.
export const RIVER = [[1500, 500], [1900, 900], [2150, 1400], [2450, 1900], [2900, 2350], [3300, 2620]];
export const BRIDGE = { x: 2450, y: 1900, r: 150 };

export function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx, cy = ay + t * dy;
  return Math.hypot(px - cx, py - cy);
}

export function distToPolyline(px, py, line) {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++)
    best = Math.min(best, distToSegment(px, py, line[i][0], line[i][1], line[i + 1][0], line[i + 1][1]));
  return best;
}

export function biomeAt(x, y) {
  const inLake = ((x - LAKE.x) / LAKE.rx) ** 2 + ((y - LAKE.y) / LAKE.ry) ** 2 < 1;
  if (inLake) return 'lake';
  if (distToPolyline(x, y, RIVER) < 62 && Math.hypot(x - BRIDGE.x, y - BRIDGE.y) > BRIDGE.r) return 'river';
  if (Math.hypot(x - PEAK.x, y - PEAK.y) < PEAK.r) return 'snow';
  if (((x - DESERT.x) / DESERT.rx) ** 2 + ((y - DESERT.y) / DESERT.ry) ** 2 < 1) return 'desert';
  if (((x - FOREST.x) / FOREST.rx) ** 2 + ((y - FOREST.y) / FOREST.ry) ** 2 < 1) return 'forest';
  return 'meadow';
}

export const BIOME_COLORS = {
  meadow: ['#7cb25b', '#79ae58', '#7fb45e'],
  forest: ['#4c7c45', '#4a7943', '#4f7f48'],
  desert: ['#e2bf7d', '#dfbc79', '#e5c281'],
  snow: ['#edf2f6', '#eaeff4', '#eff4f8'],
  lake: ['#407fb6', '#3e7cb2', '#4282ba'],
  river: ['#4a8bc0', '#4888bc', '#4c8ec3'],
};

// Deterministic decoration: trees, pines, cacti, rocks, flowers, grass tufts.
export function scatterDecor() {
  const rnd = mulberry32(20261224);
  const items = [];
  const nearRoad = (x, y) => ROADS.some((r) => distToPolyline(x, y, r) < 95);
  const nearLandmark = (x, y) => LANDMARKS.some((l) => Math.hypot(x - l.x, y - l.y) < 260);
  for (let i = 0; i < 5200 && items.length < 2400; i++) {
    const x = 60 + rnd() * (WORLD.w - 120);
    const y = 60 + rnd() * (WORLD.h - 120);
    const b = biomeAt(x, y);
    if (b === 'lake' || b === 'river') continue;
    if (nearRoad(x, y) || nearLandmark(x, y)) continue;
    const roll = rnd();
    let kind = 'grass';
    if (b === 'forest') kind = roll < 0.62 ? 'pine' : roll < 0.78 ? 'tree' : roll < 0.9 ? 'mushroom' : 'grass';
    else if (b === 'meadow') kind = roll < 0.16 ? 'tree' : roll < 0.42 ? 'flower' : roll < 0.5 ? 'rock' : 'grass';
    else if (b === 'desert') kind = roll < 0.2 ? 'cactus' : roll < 0.38 ? 'rock' : 'grass';
    else if (b === 'snow') kind = roll < 0.4 ? 'pine' : roll < 0.58 ? 'rock' : 'grass';
    items.push({ kind, x, y, s: 0.75 + rnd() * 0.7, hue: rnd(), biome: b });
  }
  items.sort((a, b2) => a.y - b2.y);
  return items;
}

// Signposts at road junctions, pointing travellers to the landmarks.
export const SIGNPOSTS = [
  { x: 2400, y: 2050, text: 'Ember Village' },
  { x: 2050, y: 1800, text: '← Windmill · Shrine' },
  { x: 2700, y: 1600, text: 'Castle Ruin →' },
  { x: 2850, y: 2500, text: 'Pebble Harbor →' },
  { x: 1800, y: 2400, text: '← Firefly Grove' },
];

// Village houses and fences around Ember Village.
export function villageHouses() {
  const rnd = mulberry32(777);
  const houses = [];
  const spots = [
    [-330, -210], [-120, -280], [150, -260], [360, -180], [-420, 40], [430, 30],
    [-300, 270], [-40, 320], [260, 290], [90, -40], [-190, 90],
  ];
  for (const [dx, dy] of spots) {
    houses.push({
      x: 2400 + dx, y: 2050 + dy, w: 118 + rnd() * 36, h: 92 + rnd() * 26,
      roof: ['#b5523c', '#8c5a3b', '#5d7d9c', '#a03d5a'][Math.floor(rnd() * 4)],
      wall: ['#f2e3c2', '#ecd9b8', '#f6ecd4'][Math.floor(rnd() * 3)],
    });
  }
  return houses;
}
