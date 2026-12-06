// world.js — the Hollow Reach: charted worlds, sites, and seeded scenery.
// Everything here is fixed data or a seeded generator, so every expedition
// sails the same Reach and a screenshot is a place a player can return to.

export const WORLD = { width: 3600, height: 2400 };

// A small deterministic generator (mulberry32) for stars, rocks and terrain.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Eight survey worlds. hue drives the painted disc; `yield` is what a
// landing party brings home; `note` is the first line of its log entry.
export const PLANETS = [
  { id: 'velora', name: 'VELORA', kind: 'verdant world', x: 1180, y: 940, r: 56,
    hue: 145, hue2: 95, ring: false, yield: 'spore-glass', data: 16,
    note: 'Green seas under a braided aurora; the forests hum at dusk.' },
  { id: 'cindral', name: 'CINDRAL', kind: 'ember world', x: 1720, y: 720, r: 47,
    hue: 18, hue2: 42, ring: false, yield: 'ember ore', data: 15,
    note: 'Lava rivers braid a black crust; the ground ticks as it cools.' },
  { id: 'ossune', name: 'OSSUNE', kind: 'ocean world', x: 660, y: 850, r: 50,
    hue: 205, hue2: 175, ring: true, yield: 'tide pearls', data: 15,
    note: 'One shallow ocean, ringed by ice; storms draw white spirals.' },
  { id: 'marith', name: 'MARITH', kind: 'ice world', x: 2180, y: 1220, r: 52,
    hue: 195, hue2: 230, ring: false, yield: 'cryo salts', data: 17,
    note: 'Blue crevasses glow from within — something warm sleeps below.' },
  { id: 'thaleen', name: 'THALEEN', kind: 'dune world', x: 1400, y: 1320, r: 49,
    hue: 38, hue2: 24, ring: false, yield: 'sun amber', data: 14,
    note: 'Dunes the size of mountain ranges, singing in the thin wind.' },
  { id: 'nyxara', name: 'NYXARA', kind: 'violet giant', x: 2680, y: 640, r: 68,
    hue: 268, hue2: 315, ring: true, yield: 'storm isotopes', data: 20,
    note: 'A violet giant; its great storm has watched us for a century.' },
  { id: 'solmere', name: 'SOLMERE', kind: 'golden world', x: 2920, y: 1620, r: 54,
    hue: 46, hue2: 28, ring: false, yield: 'auric dust', data: 18,
    note: 'Golden plains and mirror lakes; noon lasts nine hours here.' },
  { id: 'pellune', name: 'PELLUNE', kind: 'crystal world', x: 760, y: 1780, r: 45,
    hue: 165, hue2: 200, ring: false, yield: 'resonant crystal', data: 16,
    note: 'Crystal forests ring like bells when the solar wind passes.' },
];

// Places that are not worlds: the home dock and things worth a detour.
export const SITES = [
  { id: 'haven', name: 'HAVEN RING', kind: 'home dock', x: 900, y: 1120, r: 34,
    note: 'Refuel, repair, and sell ore. The kettle is always on.' },
  { id: 'derelict', name: 'SSV QUIET VERDICT', kind: 'derelict hulk', x: 1980, y: 430, r: 26,
    note: 'A survey ship that stopped answering forty years ago.' },
  { id: 'comet', name: 'COMET ILO', kind: 'bright comet', x: 2420, y: 1880, r: 24,
    note: 'A slow comet dragging a tail of blue ice and old starlight.' },
  { id: 'choir', name: 'THE CHOIR', kind: 'singing nebula', x: 1240, y: 420, r: 150,
    note: 'Gas that resonates at 432 Hz. Instruments come home humming.' },
];

// Asteroid fields: harvestable, and hard on the hull if you drift in fast.
export const FIELDS = [
  { id: 'belt-a', name: 'KHARON BELT', x: 1500, y: 1120, r: 190, seed: 71 },
  { id: 'belt-b', name: 'SABLE SHOALS', x: 2520, y: 1120, r: 210, seed: 97 },
  { id: 'belt-c', name: 'PALE REEF', x: 620, y: 1320, r: 150, seed: 53 },
];

export function fieldRocks(field) {
  const rng = makeRng(field.seed * 1000 + 7);
  const rocks = [];
  for (let i = 0; i < 42; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = Math.sqrt(rng()) * field.r;
    rocks.push({
      x: field.x + Math.cos(ang) * dist,
      y: field.y + Math.sin(ang) * dist * 0.72,
      r: 5 + rng() * 12,
      rot: rng() * Math.PI * 2,
      shade: 0.35 + rng() * 0.5,
    });
  }
  return rocks;
}

// Parallax star layers, generated once from a seed.
export function starLayers() {
  const layers = [];
  const specs = [
    { count: 1100, par: 0.25, size: 1.1, alpha: 0.6 },
    { count: 700, par: 0.5, size: 1.7, alpha: 0.85 },
    { count: 340, par: 0.8, size: 2.4, alpha: 1 },
  ];
  specs.forEach((spec, li) => {
    const rng = makeRng(4000 + li * 131);
    const stars = [];
    for (let i = 0; i < spec.count; i++) {
      stars.push({
        x: rng() * WORLD.width, y: rng() * WORLD.height,
        tw: rng() * Math.PI * 2, warm: rng() > 0.72,
      });
    }
    layers.push({ ...spec, stars });
  });
  return layers;
}

// Nebula washes painted behind everything, in world space.
export const NEBULAE = [
  { x: 1240, y: 420, r: 430, hue: 265, alpha: 0.30 },
  { x: 2600, y: 900, r: 520, hue: 205, alpha: 0.24 },
  { x: 900, y: 1700, r: 460, hue: 160, alpha: 0.20 },
  { x: 3100, y: 1900, r: 420, hue: 320, alpha: 0.22 },
  { x: 500, y: 500, r: 380, hue: 225, alpha: 0.24 },
];

// Surface layout for a landing: sample nodes and one ruin, seeded per world.
export function surfaceLayout(planet) {
  const rng = makeRng(planet.x * 3 + planet.y);
  const nodes = [];
  for (let i = 0; i < 6; i++) {
    nodes.push({
      x: 90 + rng() * 700, y: 60 + rng() * 330,
      taken: false, glow: rng() * Math.PI * 2,
    });
  }
  const craters = [];
  for (let i = 0; i < 14; i++) {
    craters.push({ x: rng() * 880, y: rng() * 560, r: 18 + rng() * 54 });
  }
  const rocks = [];
  for (let i = 0; i < 26; i++) {
    rocks.push({ x: rng() * 880, y: rng() * 560, r: 5 + rng() * 15, rot: rng() * 6.28 });
  }
  return { nodes, craters, rocks, ruin: { x: 640 + rng() * 140, y: 90 + rng() * 120, read: false } };
}
