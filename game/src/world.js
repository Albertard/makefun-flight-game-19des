// The Senja Archipelago: a hand-placed chain of volcanic islands at dusk.
// World units are metres. x runs east, z runs north, y is altitude above the sea.
export const ISLANDS = [
  { x: 0, z: 0, r: 1500, h: 210, name: "Karang Senja", volcano: 0 },
  { x: -2600, z: 3400, r: 1900, h: 520, name: "Gunung Lampion", volcano: 1 },
  { x: 2400, z: 5200, r: 1600, h: 300, name: "Pulau Sawah", volcano: 0 },
  { x: -900, z: 8200, r: 2100, h: 640, name: "Gunung Bara", volcano: 1 },
  { x: 2800, z: 10800, r: 1700, h: 260, name: "Pulau Perahu", volcano: 0 },
  { x: 0, z: 14000, r: 2300, h: 340, name: "Teluk Pulang", volcano: 0 },
  { x: -5200, z: 9000, r: 1500, h: 380, name: "Pulau Kabut", volcano: 0 },
  { x: 5600, z: 2200, r: 1400, h: 240, name: "Pulau Garam", volcano: 0 },
  { x: -4800, z: 15000, r: 1800, h: 460, name: "Gunung Tidur", volcano: 1 },
  { x: 5200, z: 15200, r: 1600, h: 300, name: "Pulau Layar", volcano: 0 },
];

// The lantern course: eight glowing rings threading the islands, then home.
export const RINGS = [
  { x: 0, y: 420, z: 1800, r: 150 },
  { x: -1400, y: 620, z: 3600, r: 145 },
  { x: 900, y: 520, z: 5600, r: 140 },
  { x: -300, y: 760, z: 7800, r: 135 },
  { x: 1700, y: 560, z: 10000, r: 130 },
  { x: 500, y: 680, z: 11800, r: 125 },
  { x: -700, y: 500, z: 13100, r: 120 },
  { x: 0, y: 380, z: 14300, r: 115 },
];

// Home runway on Teluk Pulang, pointing north (heading 000).
export const RUNWAY = { x: 0, z: 15800, length: 1700, width: 90, elev: 58 };
export const START = { x: 0, y: 430, z: -900, heading: 0 };

function ridgeNoise(x, z) {
  return Math.sin(x * 0.0016 + z * 0.0007) * 0.5
       + Math.sin(z * 0.0021 - x * 0.0009) * 0.32
       + Math.sin((x + z) * 0.0042) * 0.18;
}

// Height of the land (or sea floor, below zero) at a world point.
export function terrainHeight(x, z) {
  let best = -26;
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dz = z - isl.z;
    const d = Math.sqrt(dx * dx + dz * dz) / isl.r;
    if (d > 1.35) continue;
    const cone = Math.pow(Math.max(0, 1 - d), isl.volcano ? 1.35 : 1.8);
    let h = isl.h * cone;
    h += ridgeNoise(x, z) * 46 * cone;
    if (isl.volcano && d < 0.16) h -= (0.16 - d) * isl.h * 1.5; // crater bowl
    // Flatten a shelf for the home runway so landing is fair.
    const rd = Math.hypot(x - RUNWAY.x, (z - RUNWAY.z) * 0.42);
    if (rd < 1150) h = h * (rd / 1150) + RUNWAY.elev * (1 - rd / 1150);
    if (h > best) best = h;
  }
  return best;
}

// Deterministic scatter so every visit sees the same villages and groves.
export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildScatter() {
  const rand = seeded(20261219);
  const trees = [], houses = [], boats = [], clouds = [], birds = [];
  for (const isl of ISLANDS) {
    for (let i = 0; i < 150; i++) {
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * isl.r * 0.92;
      const x = isl.x + Math.cos(a) * d, z = isl.z + Math.sin(a) * d;
      const h = terrainHeight(x, z);
      if (h > 14 && h < isl.h * 0.72) trees.push({ x, z, y: h, s: 0.7 + rand() * 0.9, palm: rand() < 0.45 });
    }
    for (let i = 0; i < 26; i++) {
      const a = rand() * Math.PI * 2, d = isl.r * (0.55 + rand() * 0.36);
      const x = isl.x + Math.cos(a) * d, z = isl.z + Math.sin(a) * d;
      const h = terrainHeight(x, z);
      if (h > 6 && h < 130) houses.push({ x, z, y: h, s: 0.8 + rand() * 0.7, hue: rand() });
    }
  }
  for (let i = 0; i < 42; i++) {
    const x = (rand() - 0.5) * 15000, z = rand() * 17500 - 1200;
    if (terrainHeight(x, z) < -4) boats.push({ x, z, a: rand() * Math.PI * 2, s: 0.8 + rand() });
  }
  for (let i = 0; i < 90; i++) {
    clouds.push({
      x: (rand() - 0.5) * 19000, z: rand() * 20000 - 2500,
      y: 820 + rand() * 650, s: 260 + rand() * 620, drift: 2 + rand() * 5,
    });
  }
  for (let i = 0; i < 26; i++) {
    birds.push({ x: (rand() - 0.5) * 7000, z: rand() * 15000, y: 380 + rand() * 420, ph: rand() * 9 });
  }
  return { trees, houses, boats, clouds, birds };
}

// Compass label for a heading in radians (0 = north, clockwise).
export function compass(heading) {
  const deg = ((heading * 180 / Math.PI) % 360 + 360) % 360;
  const points = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return { deg, label: points[Math.round(deg / 45) % 8] };
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
