// Flight model and mission rules for the little lantern plane "Kunyit".
// Arcade-honest: throttle, drag, lift, stall, banked turns, wind, fuel and hull.
import { RINGS, RUNWAY, START, terrainHeight, wrapAngle } from "./world.js";

export const MISSIONS = [
  { id: "lantern", name: "Lantern Run", rings: 8, fuel: 100, wind: 3,
    brief: "Thread all 8 lantern rings, then land northbound at Teluk Pulang." },
  { id: "dusk", name: "Dusk Delivery", rings: 6, fuel: 78, wind: 7,
    brief: "Six rings on a lean tank in a freshening crosswind. Land gently." },
  { id: "storm", name: "Bara Storm", rings: 8, fuel: 92, wind: 12,
    brief: "All 8 rings in volcanic gusts. Hull and fuel both matter." },
];

export function newFlight(missionIndex = 0) {
  const m = MISSIONS[missionIndex];
  return {
    mission: m, missionIndex,
    x: START.x, y: START.y, z: START.z, heading: START.heading,
    pitch: 0, roll: 0, speed: 62, throttle: 0.62, vy: 0,
    fuel: m.fuel, hull: 100, score: 0, time: 0,
    ring: 0, ringsHit: 0, phase: "title", // title | flying | won | lost
    message: "", messageT: 0, stall: false, onGround: false,
    windPhase: 0, shake: 0, combo: 0, bestCombo: 0, landGrade: "",
  };
}

export function startFlight(f) {
  const fresh = newFlight(f.missionIndex);
  Object.assign(f, fresh, { phase: "flying" });
  f.message = f.mission.brief; f.messageT = 6;
  return f;
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// controls: {rollIn, pitchIn, throttleIn, brake, flap} each -1..1 / boolean
export function stepFlight(f, c, dt) {
  if (f.phase !== "flying") return f;
  f.time += dt;
  f.messageT = Math.max(0, f.messageT - dt);
  f.windPhase += dt;

  // Throttle and engine: fuel burn grows with throttle squared.
  f.throttle = clamp(f.throttle + c.throttleIn * dt * 0.55, 0, 1);
  if (f.fuel <= 0) f.throttle = Math.max(0, f.throttle - dt * 0.4);
  f.fuel = Math.max(0, f.fuel - dt * (0.16 + f.throttle * f.throttle * 0.85));

  // Attitude: roll banks into a turn, pitch trades speed for altitude.
  const authority = clamp(f.speed / 55, 0.35, 1.25);
  f.roll = clamp(f.roll + (c.rollIn * 1.9 - f.roll * 1.6) * dt * authority, -1.15, 1.15);
  f.pitch = clamp(f.pitch + (c.pitchIn * 0.85 - f.pitch * 0.9) * dt * authority, -0.62, 0.55);
  f.heading = wrapAngle(f.heading + Math.sin(f.roll) * dt * 0.62 * authority);

  // Speed: thrust against drag, gravity along the flight path, flap/brake drag.
  const thrust = f.throttle * 34;
  const drag = 0.0038 * f.speed * f.speed + (c.brake ? 9 : 0) + (c.flap ? 4.5 : 0);
  f.speed = clamp(f.speed + (thrust - drag - Math.sin(f.pitch) * 26) * dt, 8, 148);

  // Lift and stall: below flying speed the nose drops and altitude bleeds.
  const stallSpeed = c.flap ? 30 : 38;
  f.stall = f.speed < stallSpeed;
  const lift = clamp((f.speed - stallSpeed) / 26, -1, 1);
  f.vy = Math.sin(f.pitch) * f.speed * 0.82 + lift * 4 - 2 - (f.stall ? 11 : 0);
  if (f.stall) f.pitch = clamp(f.pitch - dt * 0.35, -0.62, 0.55);

  // Crosswind gusts push the plane sideways; stronger in later missions.
  const gust = Math.sin(f.windPhase * 0.7) + Math.sin(f.windPhase * 1.9) * 0.5;
  const windX = gust * f.mission.wind * 0.55;
  const fx = Math.sin(f.heading), fz = Math.cos(f.heading);
  f.x += (fx * f.speed + windX) * dt;
  f.z += fz * f.speed * dt;
  f.y += f.vy * dt;
  f.y = Math.min(f.y, 2400);

  checkRing(f);
  checkGround(f, c);
  if (f.fuel <= 0 && f.y > terrainHeight(f.x, f.z) + 4) {
    f.message = "Tank dry — glide her home!"; f.messageT = Math.max(f.messageT, 0.4);
  }
  return f;
}

function checkRing(f) {
  const total = f.mission.rings;
  if (f.ring >= total) return;
  const ring = RINGS[f.ring];
  const dx = f.x - ring.x, dy = f.y - ring.y, dz = f.z - ring.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < ring.r * 0.92) {
    const centred = 1 - dist / ring.r;
    f.combo += 1; f.bestCombo = Math.max(f.bestCombo, f.combo);
    const points = Math.round(400 + centred * 600 + f.combo * 60);
    f.score += points; f.ringsHit += 1; f.ring += 1;
    f.fuel = Math.min(100, f.fuel + 3); // lantern keepers top up a splash
    f.message = f.ring >= total
      ? `Last ring +${points}! Runway ahead — land northbound, slow and level.`
      : `Ring ${f.ringsHit}/${total} +${points}${f.combo > 1 ? `  combo x${f.combo}` : ""}`;
    f.messageT = 3.4;
    f.justRing = f.time;
  } else if (f.z > ring.z + 420 && f.ring < total) {
    // Sailed past it: the lantern goes dark, combo breaks, course moves on.
    f.combo = 0; f.ring += 1; f.hull = Math.max(0, f.hull - 4);
    f.message = "Ring missed — the lantern keeper shakes a fist. Onward!";
    f.messageT = 3.4;
  }
}

function onRunway(f) {
  return Math.abs(f.x - RUNWAY.x) < RUNWAY.width
    && Math.abs(f.z - RUNWAY.z) < RUNWAY.length / 2;
}

function checkGround(f, c) {
  const ground = Math.max(terrainHeight(f.x, f.z), 0);
  const clearance = f.y - ground;
  f.onGround = clearance <= 3;
  if (clearance > 3) return;
  const headingErr = Math.abs(wrapAngle(f.heading));
  const gentle = f.vy > -9 && Math.abs(f.roll) < 0.38;
  if (onRunway(f) && f.ring >= f.mission.rings) {
    if (f.speed < 58 && gentle && headingErr < 0.5) return land(f, true);
    if (f.speed >= 58 || !gentle) return crash(f, "Too hot and heavy — the gear folded on touchdown.");
    return crash(f, "Sideways onto the strip. The runway wins that argument.");
  }
  if (ground <= 1) return crash(f, "Ditched in the Senja Sea. The boats will fish you out.");
  if (onRunway(f)) return crash(f, "Landed early with lanterns still lit — the keeper sends you back.");
  if (f.speed < 34 && gentle) return crash(f, "A rough field landing. Kunyit survives; the sortie does not.");
  return crash(f, "Flew into the island. The volcano keeps the score.");
}

function land(f, _ok) {
  const fuelBonus = Math.round(f.fuel * 14);
  const hullBonus = Math.round(f.hull * 9);
  const timeBonus = Math.max(0, Math.round(2400 - f.time * 7));
  const ringBonus = f.ringsHit === f.mission.rings ? 1500 : 0;
  f.landGrade = f.vy > -3.5 && f.speed < 42 ? "Silk landing" : f.vy > -6 ? "Firm landing" : "Thumped it on";
  f.score += fuelBonus + hullBonus + timeBonus + ringBonus;
  f.breakdown = { fuelBonus, hullBonus, timeBonus, ringBonus };
  f.phase = "won"; f.y = RUNWAY.elev + 3; f.pitch = 0; f.roll = 0;
  f.message = `${f.landGrade} at Teluk Pulang.`;
}

function crash(f, why) {
  f.phase = "lost"; f.hull = Math.max(0, f.hull - 55); f.shake = 1;
  f.message = why;
}

// Guidance to the next objective, for the HUD arrow and distance readout.
export function objective(f) {
  if (f.ring < f.mission.rings) {
    const r = RINGS[f.ring];
    return { x: r.x, y: r.y, z: r.z, label: `Ring ${f.ring + 1}`, kind: "ring" };
  }
  return { x: RUNWAY.x, y: RUNWAY.elev + 30, z: RUNWAY.z - 500, label: "Runway 36", kind: "runway" };
}

export function bearingTo(f, t) {
  const want = Math.atan2(t.x - f.x, t.z - f.z);
  return { rel: wrapAngle(want - f.heading), dist: Math.hypot(t.x - f.x, t.z - f.z) };
}
