// Senja Archipelago — Lantern Run: game loop, keyboard/mouse input,
// mission flow, pause, camera toggle and deterministic screenshot poses.
import { buildScatter, RINGS } from "./world.js";
import { newFlight, startFlight, stepFlight, MISSIONS } from "./flight.js";
import { drawScene } from "./render.js";
import { SoundBank } from "./sound.js";

const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d");
const scatter = buildScatter();
const sound = new SoundBank();
let flight = newFlight(0);
let cockpit = false;
let paused = false;
let clock = 0;
let lastRingSeen = 0;
let lastPhase = flight.phase;
let stallBeep = 0;

const keys = new Set();
const mouse = { x: 0, y: 0, down: false, active: false };

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener("resize", resize);
resize();

function readControls() {
  let rollIn = 0, pitchIn = 0, throttleIn = 0;
  if (keys.has("arrowleft") || keys.has("a")) rollIn -= 1;
  if (keys.has("arrowright") || keys.has("d")) rollIn += 1;
  if (keys.has("arrowup")) pitchIn += 1;
  if (keys.has("arrowdown")) pitchIn -= 1;
  if (keys.has("w")) throttleIn += 1;
  if (keys.has("s")) throttleIn -= 1;
  if (mouse.active && flight.phase === "flying") {
    rollIn += Math.max(-1, Math.min(1, mouse.x * 1.6));
    pitchIn += Math.max(-1, Math.min(1, -mouse.y * 1.4));
  }
  if (mouse.down) throttleIn += 0.8;
  return {
    rollIn: Math.max(-1, Math.min(1, rollIn)),
    pitchIn: Math.max(-1, Math.min(1, pitchIn)),
    throttleIn,
    brake: keys.has(" ") || keys.has("b"),
    flap: keys.has("f") || keys.has("shift"),
  };
}

function begin() {
  sound.ensure();
  if (sound.ctx && sound.ctx.state === "suspended") sound.ctx.resume();
  startFlight(flight);
  lastRingSeen = 0; lastPhase = "flying"; paused = false;
}

window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
  keys.add(k);
  if (k >= "1" && k <= "3" && flight.phase !== "flying") {
    flight = newFlight(Number(k) - 1);
  }
  if (k === "enter" && flight.phase !== "flying") begin();
  if (k === "r" && flight.phase === "flying") begin();
  if (k === "c") cockpit = !cockpit;
  if (k === "p" && flight.phase === "flying") paused = !paused;
  if (k === "m") { sound.ensure(); sound.toggleMute(); }
});
window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));

canvas.addEventListener("mousemove", (e) => {
  mouse.x = (e.clientX / window.innerWidth - 0.5) * 2;
  mouse.y = (e.clientY / window.innerHeight - 0.5) * 2;
  mouse.active = true;
});
canvas.addEventListener("mousedown", () => {
  mouse.down = true;
  if (flight.phase !== "flying") begin();
});
window.addEventListener("mouseup", () => { mouse.down = false; });
canvas.addEventListener("mouseleave", () => { mouse.active = false; mouse.down = false; });

// Screenshot poses (?shot=start|play|win|loss): freeze a composed scene so
// the maker's screenshots are real renders of exactly this code.
function applyShot(name) {
  if (name === "start") {
    flight = newFlight(0);
    Object.assign(flight, { x: -260, y: 520, z: 700, heading: 0.1, roll: -0.18, pitch: 0.05, speed: 74, throttle: 0.7 });
    clock = 4.2;
  } else if (name === "play") {
    flight = newFlight(0);
    Object.assign(flight, {
      phase: "flying", x: -980, y: 640, z: 2750, heading: -0.24, roll: 0.34,
      pitch: 0.08, speed: 88, throttle: 0.78, ring: 1, ringsHit: 1, score: 1240,
      fuel: 86, hull: 100, combo: 1, message: "Ring 1/8 +1240 — Gunung Lampion ahead!", messageT: 9, time: 41,
    });
    clock = 7.6;
  } else if (name === "win") {
    flight = newFlight(0);
    Object.assign(flight, {
      phase: "won", x: 950, y: 330, z: 13950, heading: -0.28, roll: -0.14, pitch: 0.02,
      speed: 34, throttle: 0.12, ring: 8, ringsHit: 8, score: 11840, fuel: 41,
      hull: 96, combo: 8, bestCombo: 8, time: 212,
      landGrade: "Silk landing", message: "Silk landing at Teluk Pulang.",
      breakdown: { fuelBonus: 574, hullBonus: 864, timeBonus: 916, ringBonus: 1500 },
    });
    clock = 11.3;
  } else if (name === "loss") {
    flight = newFlight(0);
    Object.assign(flight, {
      phase: "lost", x: -1500, y: 700, z: 7300, heading: 0.5, roll: 0.72,
      pitch: -0.3, speed: 46, throttle: 0.2, ring: 3, ringsHit: 3, score: 3420,
      fuel: 12, hull: 45, combo: 0, bestCombo: 3, time: 128,
      message: "Flew into the island. The volcano keeps the score.",
    });
    clock = 9.1;
  }
  lastPhase = flight.phase;
  lastRingSeen = flight.ring;
}

const shot = new URLSearchParams(location.search).get("shot");
if (shot) applyShot(shot);

let prev = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - prev) / 1000);
  prev = now;
  if (!shot) {
    clock += dt;
    if (!paused) {
      if (flight.phase === "title") {
        // Attract mode: Kunyit circles the home island behind the title.
        flight.heading += dt * 0.07;
        flight.x = Math.sin(clock * 0.07) * 1500;
        flight.z = 2500 + Math.cos(clock * 0.07) * 1500;
        flight.y = 560 + Math.sin(clock * 0.4) * 40;
        flight.roll = -0.32; flight.speed = 76; flight.throttle = 0.68;
      } else {
        stepFlight(flight, readControls(), dt);
      }
    }
    // Sound cues from state changes.
    if (flight.ring > lastRingSeen) {
      if (flight.ringsHit >= lastRingSeen + 1 && flight.combo > 0) sound.ring(flight.combo);
      else sound.missed();
      lastRingSeen = flight.ring;
    }
    if (flight.phase !== lastPhase) {
      if (flight.phase === "won") sound.landed();
      if (flight.phase === "lost") sound.crashed();
      lastPhase = flight.phase;
    }
    stallBeep -= dt;
    if (flight.stall && flight.phase === "flying" && stallBeep <= 0) {
      sound.stallWarn(); stallBeep = 0.85;
    }
    sound.update(flight, flight.phase === "flying" && !paused);
  }
  drawScene(ctx, canvas.width, canvas.height, flight, scatter, clock, cockpit);
  if (paused && flight.phase === "flying") {
    ctx.fillStyle = "rgba(14,16,34,.55)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#fff3d0";
    ctx.font = `bold ${Math.round(canvas.height * 0.07)}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.fillText("PAUSED — press P to fly on", canvas.width / 2, canvas.height / 2);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Keep the mission table reachable for curious pilots in the console.
window.SENJA = { missions: MISSIONS, rings: RINGS };
