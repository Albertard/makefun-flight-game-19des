// All drawing for Senja Archipelago — Lantern Run: dusk sky, projected island terrain,
// the chase-view plane, lantern rings, runway, lit instruments and screens.
import { RINGS, RUNWAY, ISLANDS, terrainHeight, compass } from "./world.js";
import { objective, bearingTo, MISSIONS } from "./flight.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

function mix(c1, c2, t) {
  return `rgb(${Math.round(lerp(c1[0], c2[0], t))},${Math.round(lerp(c1[1], c2[1], t))},${Math.round(lerp(c1[2], c2[2], t))})`;
}

// Camera-space projector: forward/right basis from heading, pitch tilts horizon.
export function makeCamera(f, W, H, cockpit) {
  const back = cockpit ? 0 : 46, up = cockpit ? 4 : 15;
  const fx = Math.sin(f.heading), fz = Math.cos(f.heading);
  const rx = Math.cos(f.heading), rz = -Math.sin(f.heading);
  const cam = { x: f.x - fx * back, y: f.y + up, z: f.z - fz * back };
  const focal = H * 1.05;
  const horizon = H * 0.46 + f.pitch * H * 0.55;
  return {
    cam, horizon, focal,
    project(x, y, z) {
      const dx = x - cam.x, dz = z - cam.z;
      const cz = dx * fx + dz * fz;
      const cx = dx * rx + dz * rz;
      if (cz < 8) return null;
      return {
        x: W / 2 + (cx / cz) * focal,
        y: horizon - ((y - cam.y) / cz) * focal,
        cz, scale: focal / cz,
      };
    },
  };
}

export function drawSky(ctx, W, H, f, t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#24365e"); g.addColorStop(0.34, "#5a4a7d");
  g.addColorStop(0.52, "#c96f5e"); g.addColorStop(0.62, "#f2a65e");
  g.addColorStop(0.68, "#7d5a6e"); g.addColorStop(1, "#274b63");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Early stars up high, fading into the dusk band.
  ctx.fillStyle = "rgba(255,244,214,.8)";
  for (let i = 0; i < 90; i++) {
    const sx = ((i * 173.3) % W), sy = ((i * 97.7) % (H * 0.34));
    ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(t * 0.7 + i));
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
  // Sun low over the sea, sliding with heading so turns feel real.
  const sunRel = ((Math.atan2(-0.8, 0.35) - f.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  const sunX = W / 2 + sunRel * W * 0.55, sunY = H * 0.585;
  if (sunX > -180 && sunX < W + 180) {
    const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 230);
    halo.addColorStop(0, "rgba(255,214,140,.95)");
    halo.addColorStop(0.18, "rgba(255,170,90,.55)");
    halo.addColorStop(1, "rgba(255,150,80,0)");
    ctx.fillStyle = halo; ctx.fillRect(sunX - 240, sunY - 240, 480, 480);
    ctx.fillStyle = "#ffe3a8";
    ctx.beginPath(); ctx.arc(sunX, sunY, 44, 0, Math.PI * 2); ctx.fill();
  }
  // Crescent moon opposite the sunset.
  const moonX = W / 2 - sunRel * W * 0.5, moonY = H * 0.14;
  if (moonX > 40 && moonX < W - 40) {
    ctx.fillStyle = "#f6ecd2";
    ctx.beginPath(); ctx.arc(moonX, moonY, 21, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#2c3d66";
    ctx.beginPath(); ctx.arc(moonX + 10, moonY - 5, 18, 0, Math.PI * 2); ctx.fill();
  }
}

function terrainColor(h, slope, x, z, cz) {
  const fog = clamp(cz / 9500, 0, 0.78);
  let c;
  if (h < 1.5) {
    const shimmer = 0.5 + 0.5 * Math.sin(x * 0.012 + z * 0.009);
    c = mix([28, 82, 104], [46, 110, 122], shimmer * 0.3);
  } else if (h < 13) c = mix([238, 205, 150], [222, 182, 120], slope);
  else if (h < 120) {
    // Rice terraces: contour stripes on the gentle lowland.
    const terrace = Math.floor(h / 11) % 2;
    c = terrace ? mix([86, 150, 74], [64, 122, 62], slope)
                : mix([128, 178, 84], [96, 146, 70], slope);
  } else if (h < 300) c = mix([52, 112, 66], [38, 84, 58], slope);
  else if (h < 480) c = mix([92, 84, 78], [66, 60, 62], slope);
  else c = mix([128, 116, 108], [240, 226, 205], clamp((h - 480) / 190, 0, 1));
  return mix(parseRgb(c), [216, 138, 110], fog * 0.72);
}
function parseRgb(s) { return s.match(/\d+/g).map(Number); }

export function drawTerrain(ctx, W, H, f, cam) {
  const fx = Math.sin(f.heading), fz = Math.cos(f.heading);
  const rx = Math.cos(f.heading), rz = -Math.sin(f.heading);
  const rows = [];
  for (let i = 0; i <= 44; i++) rows.push(60 + Math.pow(i / 44, 1.72) * 10500);
  const cols = 40, half = 7800;
  const grid = rows.map((cz) => {
    const pts = [];
    for (let j = 0; j <= cols; j++) {
      const cx = -half + (j / cols) * half * 2;
      const wx = f.x + fx * cz + rx * cx, wz = f.z + fz * cz + rz * cx;
      const h = Math.max(terrainHeight(wx, wz), 0);
      pts.push({ p: cam.project(wx, h, wz), h, wx, wz, cz });
    }
    return pts;
  });
  // Painter's order: far rows first.
  for (let i = rows.length - 2; i >= 0; i--) {
    for (let j = 0; j < cols; j++) {
      const a = grid[i][j], b = grid[i][j + 1], c = grid[i + 1][j + 1], d = grid[i + 1][j];
      if (!a.p || !b.p || !c.p || !d.p) continue;
      if (Math.max(a.p.x, b.p.x, c.p.x, d.p.x) < -60 || Math.min(a.p.x, b.p.x, c.p.x, d.p.x) > W + 60) continue;
      const h = (a.h + b.h + c.h + d.h) / 4;
      const slope = clamp(Math.abs(a.h - c.h) / 90, 0, 1);
      ctx.fillStyle = terrainColor(h, slope, a.wx, a.wz, a.cz);
      ctx.beginPath();
      ctx.moveTo(a.p.x, a.p.y); ctx.lineTo(b.p.x, b.p.y);
      ctx.lineTo(c.p.x, c.p.y); ctx.lineTo(d.p.x, d.p.y);
      ctx.closePath(); ctx.fill();
    }
  }
}

function drawRunway(ctx, f, cam, t) {
  const corners = [
    [RUNWAY.x - RUNWAY.width / 2, RUNWAY.z - RUNWAY.length / 2],
    [RUNWAY.x + RUNWAY.width / 2, RUNWAY.z - RUNWAY.length / 2],
    [RUNWAY.x + RUNWAY.width / 2, RUNWAY.z + RUNWAY.length / 2],
    [RUNWAY.x - RUNWAY.width / 2, RUNWAY.z + RUNWAY.length / 2],
  ].map(([x, z]) => cam.project(x, RUNWAY.elev + 2, z));
  if (corners.some((p) => !p)) return;
  ctx.fillStyle = "#3c414d";
  ctx.beginPath();
  corners.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath(); ctx.fill();
  // Centreline dashes, threshold bars and edge lanterns.
  for (let i = 0; i < 14; i++) {
    const z = RUNWAY.z - RUNWAY.length / 2 + 90 + i * 112;
    const a = cam.project(RUNWAY.x, RUNWAY.elev + 3, z);
    const b = cam.project(RUNWAY.x, RUNWAY.elev + 3, z + 52);
    if (a && b) {
      ctx.strokeStyle = "rgba(255,244,214,.92)";
      ctx.lineWidth = Math.max(1, a.scale * 3.4);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  for (let i = 0; i <= 12; i++) {
    const z = RUNWAY.z - RUNWAY.length / 2 + i * (RUNWAY.length / 12);
    for (const side of [-1, 1]) {
      const p = cam.project(RUNWAY.x + side * (RUNWAY.width / 2 + 9), RUNWAY.elev + 7, z);
      if (!p) continue;
      const glow = 0.65 + 0.35 * Math.sin(t * 4 + i);
      ctx.fillStyle = `rgba(255,196,92,${glow})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 2.6, 1.4, 6), 0, Math.PI * 2); ctx.fill();
    }
  }
  // Approach lanterns guiding the final descent.
  for (let i = 1; i <= 6; i++) {
    const p = cam.project(RUNWAY.x, RUNWAY.elev + 6, RUNWAY.z - RUNWAY.length / 2 - i * 150);
    if (!p) continue;
    ctx.fillStyle = "rgba(140,255,190,.9)";
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 3, 1.6, 7), 0, Math.PI * 2); ctx.fill();
  }
}

export function drawRings(ctx, f, cam, t) {
  const total = f.mission.rings;
  for (let i = total - 1; i >= 0; i--) {
    const r = RINGS[i];
    const p = cam.project(r.x, r.y, r.z);
    if (!p) continue;
    const rad = r.r * p.scale;
    if (rad < 3 || p.x < -rad || p.x > ctx.canvas.width + rad) continue;
    const state = i < f.ring ? "done" : i === f.ring ? "next" : "later";
    const pulse = state === "next" ? 1 + Math.sin(t * 3.2) * 0.035 : 1;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(pulse, pulse * 0.96);
    if (state === "next") {
      const halo = ctx.createRadialGradient(0, 0, rad * 0.7, 0, 0, rad * 1.35);
      halo.addColorStop(0, "rgba(255,190,80,0)");
      halo.addColorStop(0.8, "rgba(255,190,80,.34)");
      halo.addColorStop(1, "rgba(255,190,80,0)");
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(0, 0, rad * 1.35, 0, Math.PI * 2); ctx.fill();
    }
    ctx.lineWidth = clamp(rad * 0.055, 2, 13);
    ctx.strokeStyle = state === "done" ? "rgba(140,255,190,.55)"
      : state === "next" ? "#ffc45c" : "rgba(255,214,150,.5)";
    ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = clamp(rad * 0.02, 1, 5);
    ctx.strokeStyle = state === "next" ? "#fff0c8" : "rgba(255,240,200,.55)";
    ctx.beginPath(); ctx.arc(0, 0, rad * 0.93, 0, Math.PI * 2); ctx.stroke();
    // Paper lanterns strung around the hoop.
    const lanterns = 12;
    for (let k = 0; k < lanterns; k++) {
      const a = (k / lanterns) * Math.PI * 2 + t * 0.12;
      const lx = Math.cos(a) * rad, ly = Math.sin(a) * rad;
      const lr = clamp(rad * 0.075, 1.6, 13);
      ctx.fillStyle = k % 2 ? "#ff9d5c" : "#ffd98a";
      ctx.beginPath(); ctx.ellipse(lx, ly, lr * 0.78, lr, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(120,52,30,.85)";
      ctx.fillRect(lx - lr * 0.4, ly - lr * 1.14, lr * 0.8, lr * 0.22);
    }
    if (state === "next" && rad > 26) {
      ctx.fillStyle = "#fff3d0";
      ctx.font = `bold ${clamp(rad * 0.24, 13, 34)}px Georgia, serif`;
      ctx.textAlign = "center";
      ctx.fillText(String(i + 1), 0, -rad - 12);
    }
    ctx.restore();
  }
}

export function drawScatter(ctx, W, H, f, cam, scatter, t) {
  const items = [];
  const add = (kind, o) => {
    const p = cam.project(o.x, o.y || 0, o.z);
    if (p && p.cz < 7200 && p.x > -80 && p.x < W + 80) items.push({ kind, o, p });
  };
  scatter.trees.forEach((o) => add("tree", o));
  scatter.houses.forEach((o) => add("house", o));
  scatter.boats.forEach((o) => add("boat", o));
  items.sort((a, b) => b.p.cz - a.p.cz);
  for (const { kind, o, p } of items) {
    const s = p.scale;
    if (kind === "tree") {
      const hgt = 26 * o.s * s;
      if (hgt < 2) continue;
      ctx.strokeStyle = "#5a4230"; ctx.lineWidth = clamp(2.4 * s, 0.6, 4);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - hgt * 0.55); ctx.stroke();
      if (o.palm) {
        ctx.strokeStyle = "#2e7d4f"; ctx.lineWidth = clamp(2 * s, 0.6, 3.4);
        for (let k = -2; k <= 2; k++) {
          ctx.beginPath(); ctx.moveTo(p.x, p.y - hgt * 0.55);
          ctx.quadraticCurveTo(p.x + k * hgt * 0.24, p.y - hgt * 0.86,
            p.x + k * hgt * 0.42, p.y - hgt * 0.6);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = "#2f7a4c";
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - hgt);
        ctx.lineTo(p.x - hgt * 0.34, p.y - hgt * 0.28);
        ctx.lineTo(p.x + hgt * 0.34, p.y - hgt * 0.28);
        ctx.closePath(); ctx.fill();
      }
    } else if (kind === "house") {
      const w = 34 * o.s * s, hgt = 20 * o.s * s;
      if (w < 2.5) continue;
      ctx.fillStyle = o.hue < 0.5 ? "#e8d9b8" : "#d9b48c";
      ctx.fillRect(p.x - w / 2, p.y - hgt, w, hgt);
      ctx.fillStyle = "#8c4a34";
      ctx.beginPath();
      ctx.moveTo(p.x - w * 0.62, p.y - hgt); ctx.lineTo(p.x, p.y - hgt * 1.75);
      ctx.lineTo(p.x + w * 0.62, p.y - hgt); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,205,110,.95)";
      ctx.fillRect(p.x - w * 0.14, p.y - hgt * 0.62, w * 0.28, hgt * 0.34);
    } else {
      const w = 46 * o.s * s;
      if (w < 3) continue;
      ctx.fillStyle = "#7a4a30";
      ctx.beginPath();
      ctx.moveTo(p.x - w / 2, p.y); ctx.lineTo(p.x + w / 2, p.y);
      ctx.lineTo(p.x + w * 0.34, p.y + w * 0.13); ctx.lineTo(p.x - w * 0.34, p.y + w * 0.13);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#f4e8cc";
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - w * 0.72); ctx.lineTo(p.x, p.y);
      ctx.lineTo(p.x + w * 0.4, p.y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,210,120,.95)";
      ctx.beginPath(); ctx.arc(p.x, p.y - w * 0.78, clamp(w * 0.05, 1, 4), 0, Math.PI * 2); ctx.fill();
    }
  }
  // Volcano smoke plumes and the lighthouse beam on Karang Senja.
  for (const isl of ISLANDS) {
    if (!isl.volcano) continue;
    for (let i = 0; i < 7; i++) {
      const drift = (t * 14 + i * 90) % 620;
      const p = cam.project(isl.x + drift * 0.55, isl.h * 0.92 + drift * 0.42, isl.z);
      if (!p) continue;
      const r = (46 + drift * 0.24) * p.scale;
      if (r < 2) continue;
      ctx.fillStyle = `rgba(238,222,216,${0.34 - drift / 2600})`;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 1.35, r * 0.62, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  const light = cam.project(1150, 150, 900);
  if (light) {
    const s = light.scale;
    ctx.fillStyle = "#f2e6ce";
    ctx.fillRect(light.x - 9 * s, light.y, 18 * s, 120 * s);
    ctx.fillStyle = "#c8543e";
    ctx.fillRect(light.x - 9 * s, light.y + 34 * s, 18 * s, 20 * s);
    ctx.fillRect(light.x - 11 * s, light.y - 14 * s, 22 * s, 14 * s);
    const beamA = t * 0.55;
    ctx.fillStyle = "rgba(255,232,160,.20)";
    ctx.beginPath();
    ctx.moveTo(light.x, light.y - 7 * s);
    ctx.lineTo(light.x + Math.cos(beamA) * 340 * s, light.y - 7 * s + Math.sin(beamA) * 60 * s);
    ctx.lineTo(light.x + Math.cos(beamA) * 340 * s, light.y + 26 * s + Math.sin(beamA) * 60 * s);
    ctx.closePath(); ctx.fill();
  }
}

export function drawClouds(ctx, W, H, f, cam, scatter, t) {
  const sorted = scatter.clouds
    .map((c) => ({ c, p: cam.project(c.x + (t * c.drift) % 900, c.y, c.z) }))
    .filter((o) => o.p && o.p.cz < 11000)
    .sort((a, b) => b.p.cz - a.p.cz);
  for (const { c, p } of sorted) {
    const w = c.s * p.scale;
    if (w < 12 || p.x < -w || p.x > W + w) continue;
    ctx.fillStyle = "rgba(252,214,190,.78)";
    for (let i = 0; i < 5; i++) {
      const ox = (i - 2) * w * 0.3, oy = Math.sin(i * 2.1) * w * 0.05;
      ctx.beginPath();
      ctx.ellipse(p.x + ox, p.y + oy, w * (0.34 - Math.abs(i - 2) * 0.05), w * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(190,120,130,.35)";
    ctx.beginPath(); ctx.ellipse(p.x, p.y + w * 0.09, w * 0.62, w * 0.09, 0, 0, Math.PI * 2); ctx.fill();
  }
  // A skein of swifts crossing the dusk.
  ctx.strokeStyle = "rgba(30,32,54,.85)"; ctx.lineWidth = 2;
  for (const b of scatter.birds) {
    const p = cam.project(b.x + Math.sin(t * 0.2 + b.ph) * 260, b.y + Math.sin(t * 2 + b.ph) * 9, b.z);
    if (!p || p.cz > 2600) continue;
    const w = clamp(15 * p.scale, 3, 17), flap = Math.sin(t * 9 + b.ph) * w * 0.45;
    ctx.beginPath();
    ctx.moveTo(p.x - w, p.y - flap); ctx.quadraticCurveTo(p.x, p.y + 2, p.x + w, p.y - flap);
    ctx.stroke();
  }
}

// The plane herself: a cream-and-turmeric taildragger seen from behind-above.
export function drawPlane(ctx, W, H, f, t, cockpit) {
  if (cockpit) return drawCockpit(ctx, W, H, f, t);
  const cx = W / 2, cy = H * 0.665 + Math.sin(t * 2.1) * 3;
  const s = H / 720;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(f.roll * 0.82);
  ctx.scale(s, s);
  // Propeller disc ahead of the nose, blurred by speed.
  ctx.fillStyle = "rgba(240,230,210,.20)";
  ctx.beginPath(); ctx.ellipse(0, -118, 86, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(70,50,36,.55)"; ctx.lineWidth = 5;
  const pa = t * (18 + f.throttle * 46);
  ctx.beginPath();
  ctx.moveTo(Math.cos(pa) * 84, -118 + Math.sin(pa) * 13);
  ctx.lineTo(-Math.cos(pa) * 84, -118 - Math.sin(pa) * 13);
  ctx.stroke();
  // Main wing with turmeric tips and cream roundels.
  const wing = ctx.createLinearGradient(-265, 0, 265, 0);
  wing.addColorStop(0, "#d98a2b"); wing.addColorStop(0.22, "#f4e3bc");
  wing.addColorStop(0.5, "#f8eed2"); wing.addColorStop(0.78, "#f4e3bc");
  wing.addColorStop(1, "#d98a2b");
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-268, -6); ctx.quadraticCurveTo(-120, -30, 0, -26);
  ctx.quadraticCurveTo(120, -30, 268, -6);
  ctx.quadraticCurveTo(268, 16, 190, 20); ctx.lineTo(-190, 20);
  ctx.quadraticCurveTo(-268, 16, -268, -6);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(120,72,30,.65)"; ctx.lineWidth = 3; ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.fillStyle = "#1f7a72";
    ctx.beginPath(); ctx.arc(side * 196, 2, 25, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffc45c";
    ctx.beginPath(); ctx.arc(side * 196, 2, 13, 0, Math.PI * 2); ctx.fill();
    // Navigation lights: port red, starboard green.
    ctx.fillStyle = side < 0 ? "#ff5a4e" : "#54ff9a";
    ctx.beginPath(); ctx.arc(side * 266, 2, 6, 0, Math.PI * 2); ctx.fill();
  }
  // Fuselage tapering to the tail.
  const body = ctx.createLinearGradient(-46, 0, 46, 0);
  body.addColorStop(0, "#d9c49a"); body.addColorStop(0.5, "#fdf3d8"); body.addColorStop(1, "#cdb184");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-30, -112); ctx.quadraticCurveTo(0, -128, 30, -112);
  ctx.quadraticCurveTo(44, -30, 30, 66); ctx.quadraticCurveTo(16, 118, 0, 128);
  ctx.quadraticCurveTo(-16, 118, -30, 66); ctx.quadraticCurveTo(-44, -30, -30, -112);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // Turmeric cheatline and engine cowling.
  ctx.fillStyle = "#e09a2e";
  ctx.beginPath(); ctx.ellipse(0, -104, 31, 17, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(-33, -58, 66, 9);
  // Canopy glass with the pilot's silhouette and scarf.
  const glass = ctx.createLinearGradient(0, -96, 0, -28);
  glass.addColorStop(0, "#bfe6f2"); glass.addColorStop(1, "#3d6f8e");
  ctx.fillStyle = glass;
  ctx.beginPath(); ctx.ellipse(0, -60, 25, 37, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#7a5a34"; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = "#4a3226";
  ctx.beginPath(); ctx.arc(0, -66, 11, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#c8543e"; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(6, -56);
  ctx.quadraticCurveTo(30 + Math.sin(t * 7) * 6, -42, 44, -28 + Math.sin(t * 9) * 5);
  ctx.stroke();
  // Tailplane and fin with a lantern emblem.
  ctx.fillStyle = "#f4e3bc";
  ctx.beginPath();
  ctx.moveTo(-104, 104); ctx.quadraticCurveTo(0, 88, 104, 104);
  ctx.quadraticCurveTo(104, 122, 60, 124); ctx.lineTo(-60, 124);
  ctx.quadraticCurveTo(-104, 122, -104, 104);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#1f7a72";
  ctx.beginPath();
  ctx.moveTo(-7, 128); ctx.quadraticCurveTo(-4, 62, 3, 44);
  ctx.quadraticCurveTo(16, 66, 13, 128); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#ffc45c";
  ctx.beginPath(); ctx.ellipse(3, 92, 7, 10, 0, 0, Math.PI * 2); ctx.fill();
  // Fixed gear and spats.
  ctx.strokeStyle = "#5a4632"; ctx.lineWidth = 7;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 26, 34); ctx.lineTo(side * 62, 74); ctx.stroke();
    ctx.fillStyle = "#33302c";
    ctx.beginPath(); ctx.ellipse(side * 66, 84, 13, 19, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#e09a2e";
    ctx.beginPath(); ctx.ellipse(side * 66, 76, 15, 11, 0, Math.PI, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  if (f.phase === "lost") drawSmoke(ctx, cx, cy, s, t);
}

function drawSmoke(ctx, cx, cy, s, t) {
  for (let i = 0; i < 16; i++) {
    const age = (t * 0.55 + i / 16) % 1;
    const x = cx + Math.sin(i * 7.3 + t) * 26 * s + age * 130 * s;
    const y = cy - 60 * s - age * 190 * s;
    const r = (16 + age * 62) * s;
    ctx.fillStyle = `rgba(52,48,52,${0.5 * (1 - age)})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    if (age < 0.25) {
      ctx.fillStyle = `rgba(255,140,60,${0.75 * (1 - age * 4)})`;
      ctx.beginPath(); ctx.arc(x, y + r * 0.4, r * 0.55, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawCockpit(ctx, W, H, f, t) {
  const s = H / 720;
  // Nose and spinning prop over the panel.
  ctx.fillStyle = "#e09a2e";
  ctx.beginPath(); ctx.ellipse(W / 2, H * 0.78, 150 * s, 64 * s, 0, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(240,230,210,.16)";
  ctx.beginPath(); ctx.ellipse(W / 2, H * 0.72, 330 * s, 300 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(60,44,30,.8)"; ctx.lineWidth = 16 * s;
  ctx.beginPath(); ctx.moveTo(W * 0.06, H); ctx.lineTo(W * 0.3, H * 0.62); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W * 0.94, H); ctx.lineTo(W * 0.7, H * 0.62); ctx.stroke();
  ctx.strokeStyle = "rgba(255,220,170,.5)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(W / 2, H * 0.72, 318 * s, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  if (f.phase === "lost") drawSmoke(ctx, W / 2, H * 0.72, s, t);
}

function gauge(ctx, x, y, r, frac, label, value, danger) {
  ctx.fillStyle = "#20263a";
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#c9a45c"; ctx.lineWidth = 3; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = i >= 8 && danger ? "#ff7a5c" : "#e8d9ae";
    ctx.lineWidth = i % 5 === 0 ? 3 : 1.6;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
    ctx.lineTo(x + Math.cos(a) * r * 0.93, y + Math.sin(a) * r * 0.93);
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = "#ffd98a"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(a) * r * 0.74, y + Math.sin(a) * r * 0.74); ctx.stroke();
  ctx.fillStyle = "#f4e3bc";
  ctx.beginPath(); ctx.arc(x, y, r * 0.12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffe9bd"; ctx.textAlign = "center";
  ctx.font = `bold ${Math.round(r * 0.42)}px Georgia, serif`;
  ctx.fillText(value, x, y + r * 0.62);
  ctx.font = `${Math.round(r * 0.3)}px Georgia, serif`;
  ctx.fillStyle = "#cbb98a";
  ctx.fillText(label, x, y + r * 1.28);
}

function bar(ctx, x, y, w, frac, label, color) {
  ctx.fillStyle = "rgba(18,22,40,.78)";
  ctx.beginPath(); ctx.roundRect(x, y, w, 17, 8); ctx.fill();
  ctx.fillStyle = frac < 0.22 ? "#ff7a5c" : color;
  ctx.beginPath(); ctx.roundRect(x + 2, y + 2, Math.max(0, (w - 4) * clamp(frac, 0, 1)), 13, 6); ctx.fill();
  ctx.fillStyle = "#ffe9bd"; ctx.font = "bold 12px Georgia, serif"; ctx.textAlign = "left";
  ctx.fillText(label, x + 8, y + 13);
}

export function drawHud(ctx, W, H, f, t) {
  const alt = Math.max(0, Math.round(f.y * 3.28));
  const knots = Math.round(f.speed * 1.94);
  const { deg, label } = compass(f.heading);
  const obj = objective(f), guide = bearingTo(f, obj);
  // Top strip: score, rings, objective.
  ctx.fillStyle = "rgba(16,20,38,.66)";
  ctx.beginPath(); ctx.roundRect(14, 12, W - 28, 52, 14); ctx.fill();
  ctx.strokeStyle = "rgba(232,180,90,.75)"; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = "#ffe9bd"; ctx.textAlign = "left";
  ctx.font = "bold 25px Georgia, serif";
  ctx.fillText(`SCORE ${f.score.toLocaleString("en-US")}`, 30, 47);
  ctx.textAlign = "center";
  ctx.fillText(`🏮 ${f.ringsHit} / ${f.mission.rings} rings`, W / 2, 47);
  ctx.textAlign = "right";
  ctx.font = "bold 21px Georgia, serif";
  ctx.fillText(`${obj.label}  ${(guide.dist / 1000).toFixed(1)} km`, W - 78, 47);
  // Guidance arrow rotating toward the objective.
  ctx.save();
  ctx.translate(W - 44, 38); ctx.rotate(guide.rel);
  ctx.fillStyle = "#ffc45c";
  ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(9, 10); ctx.lineTo(0, 4); ctx.lineTo(-9, 10);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // Compass tape.
  ctx.fillStyle = "rgba(16,20,38,.6)";
  ctx.beginPath(); ctx.roundRect(W / 2 - 210, 72, 420, 34, 10); ctx.fill();
  ctx.font = "bold 17px Georgia, serif"; ctx.textAlign = "center";
  for (let d = -60; d <= 60; d += 15) {
    const shown = ((Math.round(deg / 15) * 15 + d) % 360 + 360) % 360;
    const x = W / 2 + (shown - deg > 180 ? shown - deg - 360 : shown - deg < -180 ? shown - deg + 360 : shown - deg) * 3.4;
    if (x < W / 2 - 200 || x > W / 2 + 200) continue;
    const names = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
    ctx.fillStyle = names[shown] ? "#ffd98a" : "#9fb2c8";
    ctx.fillText(names[shown] || String(Math.round(shown / 10)), x, 95);
  }
  ctx.fillStyle = "#ffc45c";
  ctx.beginPath(); ctx.moveTo(W / 2, 104); ctx.lineTo(W / 2 - 7, 114); ctx.lineTo(W / 2 + 7, 114);
  ctx.closePath(); ctx.fill();
  // Artificial horizon, left.
  ctx.save();
  ctx.beginPath(); ctx.arc(92, 168, 54, 0, Math.PI * 2); ctx.clip();
  ctx.translate(92, 168); ctx.rotate(-f.roll);
  ctx.fillStyle = "#7fb2d9"; ctx.fillRect(-70, -70 + f.pitch * 70, 140, 70);
  ctx.fillStyle = "#8a5f3a"; ctx.fillRect(-70, f.pitch * 70, 140, 70);
  ctx.strokeStyle = "#fff3d0"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-70, f.pitch * 70); ctx.lineTo(70, f.pitch * 70); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = "#c9a45c"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(92, 168, 54, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "#ffd98a"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(58, 168); ctx.lineTo(84, 168); ctx.lineTo(92, 176);
  ctx.lineTo(100, 168); ctx.lineTo(126, 168); ctx.stroke();
  // Minimap, right: islands, course, plane.
  const mx = W - 196, my = 122, mw = 168, mh = 196;
  ctx.fillStyle = "rgba(14,30,48,.72)";
  ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 12); ctx.fill();
  ctx.strokeStyle = "rgba(232,180,90,.7)"; ctx.lineWidth = 1.5; ctx.stroke();
  const mapX = (x) => mx + mw / 2 + x * 0.011;
  const mapY = (z) => my + mh - 14 - (z + 1400) * 0.0102;
  for (const isl of ISLANDS) {
    ctx.fillStyle = "rgba(96,166,92,.85)";
    ctx.beginPath(); ctx.ellipse(mapX(isl.x), mapY(isl.z), isl.r * 0.011, isl.r * 0.0102, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = "rgba(255,196,92,.75)"; ctx.lineWidth = 1.6; ctx.setLineDash([4, 4]);
  ctx.beginPath();
  RINGS.slice(0, f.mission.rings).forEach((r, i) => i ? ctx.lineTo(mapX(r.x), mapY(r.z)) : ctx.moveTo(mapX(r.x), mapY(r.z)));
  ctx.lineTo(mapX(RUNWAY.x), mapY(RUNWAY.z)); ctx.stroke(); ctx.setLineDash([]);
  RINGS.slice(0, f.mission.rings).forEach((r, i) => {
    ctx.fillStyle = i < f.ring ? "#54ff9a" : i === f.ring ? "#ffc45c" : "#ffe9bd";
    ctx.beginPath(); ctx.arc(mapX(r.x), mapY(r.z), i === f.ring ? 5 : 3.4, 0, Math.PI * 2); ctx.fill();
  });
  ctx.fillStyle = "#fff";
  ctx.fillRect(mapX(RUNWAY.x) - 2, mapY(RUNWAY.z) - 8, 4, 16);
  ctx.save();
  ctx.translate(clamp(mapX(f.x), mx + 8, mx + mw - 8), clamp(mapY(f.z), my + 8, my + mh - 8));
  ctx.rotate(f.heading);
  ctx.fillStyle = "#ffd98a";
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#ffe9bd"; ctx.font = "bold 12px Georgia, serif"; ctx.textAlign = "center";
  ctx.fillText("SENJA CHART", mx + mw / 2, my + 16);
  // Instrument panel along the bottom, lamps lit.
  const py = H - 118;
  const panel = ctx.createLinearGradient(0, py, 0, H);
  panel.addColorStop(0, "rgba(38,32,34,.88)"); panel.addColorStop(1, "rgba(20,17,24,.96)");
  ctx.fillStyle = panel;
  ctx.beginPath(); ctx.roundRect(W / 2 - 430, py, 860, 132, 22); ctx.fill();
  ctx.strokeStyle = "#8a6a3c"; ctx.lineWidth = 2.4; ctx.stroke();
  gauge(ctx, W / 2 - 318, py + 52, 42, knots / 290, "KNOTS", String(knots), true);
  gauge(ctx, W / 2 - 196, py + 52, 42, alt / 8000, "ALT FT", alt.toLocaleString("en-US"), false);
  gauge(ctx, W / 2 - 74, py + 52, 42, deg / 360, "HEADING", `${String(Math.round(deg)).padStart(3, "0")}°`, false);
  gauge(ctx, W / 2 + 48, py + 52, 42, clamp(0.5 + f.vy / 60, 0, 1), "CLIMB", `${f.vy >= 0 ? "+" : ""}${Math.round(f.vy * 197)}`, false);
  bar(ctx, W / 2 + 118, py + 24, 210, f.fuel / 100, `FUEL ${Math.round(f.fuel)}%`, "#e8a33c");
  bar(ctx, W / 2 + 118, py + 50, 210, f.hull / 100, `HULL ${Math.round(f.hull)}%`, "#54c98a");
  bar(ctx, W / 2 + 118, py + 76, 210, f.throttle, `THROTTLE ${Math.round(f.throttle * 100)}%`, "#7fb2d9");
  // Warning lamps.
  const lamps = [
    ["STALL", f.stall, "#ff5a4e"], ["LOW FUEL", f.fuel < 22, "#ffb03c"],
    ["GEAR", f.y - Math.max(terrainHeight(f.x, f.z), 0) < 260, "#54ff9a"],
  ];
  lamps.forEach(([name, on, color], i) => {
    const x = W / 2 + 356, y = py + 30 + i * 30;
    ctx.fillStyle = on && Math.sin(t * 7) > -0.4 ? color : "rgba(90,84,80,.7)";
    ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#e8d9ae"; ctx.font = "bold 11px Georgia, serif"; ctx.textAlign = "left";
    ctx.fillText(name, x + 14, y + 4);
  });
  if (f.messageT > 0 && f.phase === "flying") {
    ctx.fillStyle = "rgba(16,20,38,.72)";
    const w = Math.min(W - 80, 44 + f.message.length * 9.4);
    ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, H - 176, w, 40, 12); ctx.fill();
    ctx.fillStyle = "#fff3d0"; ctx.font = "bold 19px Georgia, serif"; ctx.textAlign = "center";
    ctx.fillText(f.message, W / 2, H - 149);
  }
}

function panel(ctx, W, H, w, h, yOff = 0) {
  const x = W / 2 - w / 2, y = H / 2 - h / 2 + yOff;
  ctx.fillStyle = "rgba(18,20,40,.76)";
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 24); ctx.fill();
  ctx.strokeStyle = "#e8b45a"; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.strokeStyle = "rgba(255,217,138,.4)"; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.roundRect(x + 9, y + 9, w - 18, h - 18, 18); ctx.stroke();
  return { x, y };
}

export function drawTitle(ctx, W, H, f, t) {
  const { x, y } = panel(ctx, W, H, 780, 352, -72);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffc45c"; ctx.font = "bold 19px Georgia, serif";
  ctx.fillText("✦  THE LANTERN KEEPERS PRESENT  ✦", W / 2, y + 40);
  ctx.fillStyle = "#fff3d0"; ctx.font = "bold 58px Georgia, serif";
  ctx.fillText("SENJA ARCHIPELAGO", W / 2, y + 100);
  ctx.fillStyle = "#ffb98a"; ctx.font = "italic bold 30px Georgia, serif";
  ctx.fillText("— Lantern Run —", W / 2, y + 140);
  ctx.fillStyle = "#e8dcc0"; ctx.font = "19px Georgia, serif";
  ctx.fillText("Fly Kunyit through glowing rings over volcanic islands, mind fuel,", W / 2, y + 172);
  ctx.fillText("hull and crosswind — then land her home at dusk.", W / 2, y + 197);
  MISSIONS.forEach((m, i) => {
    const bx = x + 52 + i * 228, by = y + 214, sel = i === f.missionIndex;
    ctx.fillStyle = sel ? "rgba(232,163,60,.32)" : "rgba(255,255,255,.07)";
    ctx.beginPath(); ctx.roundRect(bx, by, 212, 78, 14); ctx.fill();
    ctx.strokeStyle = sel ? "#ffc45c" : "rgba(232,217,174,.4)";
    ctx.lineWidth = sel ? 2.6 : 1.2; ctx.stroke();
    ctx.fillStyle = "#fff3d0"; ctx.font = "bold 19px Georgia, serif";
    ctx.fillText(`${i + 1}. ${m.name}`, bx + 106, by + 28);
    ctx.fillStyle = "#d9c9a2"; ctx.font = "15px Georgia, serif";
    ctx.fillText(`${m.rings} rings · fuel ${m.fuel}%`, bx + 106, by + 50);
    ctx.fillText(`wind ${m.wind} kt gusts`, bx + 106, by + 69);
  });
  ctx.fillStyle = "#ffe9bd"; ctx.font = "bold 22px Georgia, serif";
  const blink = Math.sin(t * 3.4) > -0.55;
  if (blink) ctx.fillText("Press ENTER or click to take off", W / 2, y + 322);
  ctx.fillStyle = "#b9c4d8"; ctx.font = "15px Georgia, serif";
  ctx.fillText("Arrows / A D steer · W S throttle · F flaps · Space brake · C camera · P pause · M sound", W / 2, y + 345);
}

export function drawEnd(ctx, W, H, f, t) {
  const won = f.phase === "won";
  const { y } = panel(ctx, W, H, 700, won ? 452 : 400, -30);
  ctx.textAlign = "center";
  ctx.fillStyle = won ? "#54ff9a" : "#ff8a6e";
  ctx.font = "bold 58px Georgia, serif";
  ctx.fillText(won ? "🏮 HOME SAFE 🏮" : "SORTIE LOST", W / 2, y + 84);
  ctx.fillStyle = "#fff3d0"; ctx.font = "italic 22px Georgia, serif";
  wrapText(ctx, f.message, W / 2, y + 126, 600, 30);
  ctx.font = "21px Georgia, serif"; ctx.fillStyle = "#e8dcc0";
  const mins = Math.floor(f.time / 60), secs = String(Math.floor(f.time % 60)).padStart(2, "0");
  const lines = [
    `Lantern rings   ${f.ringsHit} / ${f.mission.rings}      Best combo   x${Math.max(1, f.bestCombo)}`,
    `Flight time   ${mins}:${secs}      Fuel left   ${Math.round(f.fuel)}%      Hull   ${Math.round(f.hull)}%`,
  ];
  if (won && f.breakdown) {
    lines.push(`Fuel bonus +${f.breakdown.fuelBonus} · Hull +${f.breakdown.hullBonus} · Time +${f.breakdown.timeBonus}${f.breakdown.ringBonus ? ` · All rings +${f.breakdown.ringBonus}` : ""}`);
    lines.push(f.landGrade + " — the keepers light one more lantern for you.");
  }
  lines.forEach((line, i) => ctx.fillText(line, W / 2, y + 196 + i * 36));
  ctx.fillStyle = "#ffc45c"; ctx.font = "bold 42px Georgia, serif";
  ctx.fillText(`SCORE  ${f.score.toLocaleString("en-US")}`, W / 2, y + 196 + lines.length * 36 + 34);
  ctx.fillStyle = "#ffe9bd"; ctx.font = "bold 21px Georgia, serif";
  if (Math.sin(t * 3.4) > -0.55) ctx.fillText("Press ENTER to fly again · 1–3 choose mission", W / 2, y + (won ? 414 : 362));
}

function wrapText(ctx, text, x, y, maxW, lh) {
  const words = text.split(" ");
  let line = "", yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) {
      ctx.fillText(line, x, yy); line = ""; yy += lh;
    }
    line += word + " ";
  }
  if (line) ctx.fillText(line.trim(), x, yy);
}

export function drawScene(ctx, W, H, f, scatter, t, cockpit) {
  drawSky(ctx, W, H, f, t);
  const cam = makeCamera(f, W, H, cockpit);
  drawTerrain(ctx, W, H, f, cam);
  drawRunway(ctx, f, cam, t);
  drawScatter(ctx, W, H, f, cam, scatter, t);
  drawRings(ctx, f, cam, t);
  drawClouds(ctx, W, H, f, cam, scatter, t);
  drawPlane(ctx, W, H, f, t, cockpit);
  drawHud(ctx, W, H, f, t);
  if (f.phase === "title") drawTitle(ctx, W, H, f, t);
  if (f.phase === "won" || f.phase === "lost") drawEnd(ctx, W, H, f, t);
  if (f.phase === "lost") drawSmoke(ctx, W * 0.14, H * 0.66, H / 720, t);
}
