// Rendering for Dusk Strait: a hand-rolled perspective projection on
// canvas 2D. No engine, no images: sky, sea, islands, rings, storms and
// the little mail plane are all drawn from code every frame.
//
// Palette reasoning (antislop R-29, R-31): three core colours only.
// Deep teal is the sea and the night coming on. Amber is the last sun
// and every lit instrument and lantern. Coral is reserved for the one
// thing the eye must find next: the active ring and warnings. Cream is
// the neutral for text. The sky gradient is not decoration, it is the
// time of day, and it deepens as the route's dusk value rises.

import { headingDeg, headingName, mulberry } from "./world.js";

export const W = 1280;
export const H = 800;

const CREAM = "#fdf3df";
const AMBER = "#ffb454";
const CORAL = "#ff6b4a";
const TEAL_DARK = "#07303d";

export function makeCamera(plane) {
  const back = 30;
  const fx = Math.sin(plane.heading);
  const fz = Math.cos(plane.heading);
  return {
    x: plane.x - fx * back,
    y: plane.y + 8.5,
    z: plane.z - fz * back,
    heading: plane.heading,
    pitch: plane.pitch * 0.55,
    roll: plane.roll * 0.35,
  };
}

// Project a world point. Returns {x, y, s, d} in screen space, or null
// when the point is behind the camera. s is pixels per metre there.
export function project(cam, x, y, z) {
  let dx = x - cam.x;
  let dy = y - cam.y;
  let dz = z - cam.z;
  // Right vector is (cos H, -sin H), forward is (sin H, cos H).
  const sh = Math.sin(cam.heading);
  const ch = Math.cos(cam.heading);
  const rx = dx * ch - dz * sh;
  const rz = dx * sh + dz * ch;
  const sp = Math.sin(cam.pitch);
  const cp = Math.cos(cam.pitch);
  const ry = dy * cp - rz * sp;
  const fwd = dy * sp + rz * cp;
  if (fwd < 2) return null;
  const f = H * 0.92;
  let sx = W / 2 + (rx * f) / fwd;
  let sy = H / 2 - (ry * f) / fwd;
  // Camera roll: rotate the whole frame a little against the bank.
  const cr = Math.cos(cam.roll);
  const sr = Math.sin(cam.roll);
  const ox = sx - W / 2;
  const oy = sy - H / 2;
  sx = W / 2 + ox * cr - oy * sr;
  sy = H / 2 + ox * sr + oy * cr;
  return { x: sx, y: sy, s: f / fwd, d: fwd };
}

function lerp(a, b, t) { return a + (b - a) * t; }

function mixColor(c1, c2, t) {
  const p = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const a = p(c1);
  const b = p(c2);
  const r = Math.round(lerp(a[0], b[0], t));
  const g = Math.round(lerp(a[1], b[1], t));
  const bl = Math.round(lerp(a[2], b[2], t));
  return `rgb(${r},${g},${bl})`;
}

export function drawSky(ctx, dusk, time, cam) {
  const top = mixColor("#2a6f8e", "#101d3d", dusk);
  const mid = mixColor("#e8906a", "#7a4a6e", dusk);
  const low = mixColor("#ffd9a0", "#e8765a", dusk);
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  grad.addColorStop(0, top);
  grad.addColorStop(0.55, mid);
  grad.addColorStop(1, low);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Stars fade in with the dusk, fixed to the sky, parallaxed by heading.
  if (dusk > 0.3) {
    const rand = mulberry(4242);
    ctx.fillStyle = CREAM;
    for (let i = 0; i < 170; i++) {
      const sx = ((rand() * 2400 - cam.heading * 420) % 2400 + 2400) % 2400 - 560;
      const sy = rand() * H * 0.42;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.7 + i * 1.7));
      ctx.globalAlpha = (dusk - 0.3) * 1.3 * tw * (1 - sy / (H * 0.5));
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  // The sun sits low in the west; heading north it glows off the left.
  const sunAngle = -Math.PI / 2 - cam.heading;
  const sunX = W / 2 + Math.sin(sunAngle) * W * 0.85;
  const sunY = H * (0.52 + dusk * 0.1) + cam.pitch * 320;
  if (sunX > -260 && sunX < W + 260) {
    const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 340);
    glow.addColorStop(0, "rgba(255,214,150,0.95)");
    glow.addColorStop(0.25, "rgba(255,160,90,0.55)");
    glow.addColorStop(1, "rgba(255,130,80,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 340, sunY - 340, 680, 680);
    ctx.fillStyle = "#fff0cd";
    ctx.beginPath();
    ctx.arc(sunX, sunY, 34 - dusk * 8, 0, Math.PI * 2);
    ctx.fill();
  }
  return { sunX, sunY };
}

export function drawSea(ctx, cam, dusk, time, sunX) {
  // Horizon from camera pitch; sea fills below it.
  const horizonY = H / 2 + cam.pitch * H * 0.92;
  const grad = ctx.createLinearGradient(0, horizonY, 0, H);
  grad.addColorStop(0, mixColor("#3d8aa5", "#274b6e", dusk));
  grad.addColorStop(0.35, mixColor("#1d647e", "#16324e", dusk));
  grad.addColorStop(1, mixColor("#0b3d52", "#0a2438", dusk));
  ctx.fillStyle = grad;
  ctx.fillRect(0, Math.max(0, horizonY), W, H);

  // Sun glitter path on the water.
  if (sunX > -200 && sunX < W + 200) {
    const rand = mulberry(99);
    for (let i = 0; i < 130; i++) {
      const t = rand();
      const y = horizonY + 8 + t * t * (H - horizonY);
      const spread = 26 + t * 300;
      const x = sunX + (rand() - 0.5) * spread + Math.sin(time * 1.6 + i) * 6;
      const wdt = 8 + t * 54 * rand();
      ctx.globalAlpha = 0.1 + rand() * 0.4 * (1 - t * 0.5);
      ctx.fillStyle = "#ffd9a0";
      ctx.fillRect(x - wdt / 2, y, wdt, 2 + t * 2);
    }
    ctx.globalAlpha = 1;
  }

  // Whitecap flecks scrolling past give the speed its feel.
  const rand = mulberry(7);
  ctx.fillStyle = "rgba(253,243,223,0.5)";
  for (let i = 0; i < 90; i++) {
    const gx = Math.floor(cam.x / 90) * 90 + (rand() - 0.5) * 2600;
    const gz = Math.floor(cam.z / 90) * 90 + rand() * 2600 - 300;
    const p = project(cam, gx, 0, gz);
    if (!p || p.y < horizonY || p.y > H) continue;
    ctx.globalAlpha = Math.min(0.5, p.s * 0.5);
    ctx.fillRect(p.x, p.y, Math.max(2, 14 * p.s), 1.6);
  }
  ctx.globalAlpha = 1;
}

function drawIsland(ctx, cam, isl, dusk, time) {
  const centre = project(cam, isl.x, 0, isl.z);
  if (!centre) return;
  if (centre.x < -900 || centre.x > W + 900) return;
  const peak = project(cam, isl.x, isl.h, isl.z);
  if (!peak) return;

  // Fan of triangles from the peak to a ring of shore points, shaded
  // by which side faces the western sun.
  const steps = 22;
  const shore = [];
  const rand = mulberry(isl.seed);
  const wobble = [];
  for (let i = 0; i <= steps; i++) wobble.push(0.82 + rand() * 0.34);
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const r = isl.r * wobble[i];
    const p = project(cam, isl.x + Math.sin(a) * r, 0, isl.z + Math.cos(a) * r);
    shore.push(p);
  }
  const litBase = isl.volcano ? "#5a4a52" : mixColor("#3f7d4e", "#1d4038", dusk);
  const darkBase = isl.volcano ? "#33272e" : mixColor("#26543a", "#12291f", dusk);
  for (let i = 0; i < steps; i++) {
    const a = shore[i];
    const b = shore[i + 1];
    if (!a || !b) continue;
    const facing = Math.sin((i / steps) * Math.PI * 2 - cam.heading);
    ctx.fillStyle = facing > 0 ? litBase : darkBase;
    ctx.beginPath();
    ctx.moveTo(peak.x, peak.y);
    ctx.lineTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.closePath();
    ctx.fill();
  }
  // Sandy rim where the island meets the sea.
  ctx.strokeStyle = mixColor("#e8cf9e", "#8a6a58", dusk);
  ctx.lineWidth = Math.max(1, 7 * centre.s);
  ctx.beginPath();
  let started = false;
  for (const p of shore) {
    if (!p) { started = false; continue; }
    if (!started) { ctx.moveTo(p.x, p.y); started = true; }
    else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();

  // Village lights and palms, only when close enough to read.
  if (centre.d < 2600) {
    const lights = mulberry(isl.seed + 5);
    for (let i = 0; i < 14; i++) {
      const a = lights() * Math.PI * 2;
      const rr = isl.r * (0.25 + lights() * 0.55);
      const lx = isl.x + Math.sin(a) * rr;
      const lz = isl.z + Math.cos(a) * rr;
      const ly = isl.h * Math.pow(Math.max(0, 1 - rr / isl.r), 1.35) + 4;
      const p = project(cam, lx, ly, lz);
      if (!p) continue;
      const flicker = 0.7 + 0.3 * Math.sin(time * 3 + i * 2.4);
      ctx.globalAlpha = Math.min(1, dusk + 0.25) * flicker;
      ctx.fillStyle = AMBER;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.4, 3.2 * p.s), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (centre.d < 1300 && isl.palms > 0) {
      const palms = mulberry(isl.seed + 11);
      ctx.strokeStyle = mixColor("#1e4d33", "#0d2419", dusk);
      for (let i = 0; i < isl.palms; i++) {
        const a = palms() * Math.PI * 2;
        const rr = isl.r * (0.55 + palms() * 0.35);
        const px = isl.x + Math.sin(a) * rr;
        const pz = isl.z + Math.cos(a) * rr;
        const py = isl.h * Math.pow(Math.max(0, 1 - rr / isl.r), 1.35);
        const base = project(cam, px, py, pz);
        const top = project(cam, px + 3, py + 17, pz);
        if (!base || !top) continue;
        ctx.lineWidth = Math.max(1, 2.4 * base.s);
        ctx.beginPath();
        ctx.moveTo(base.x, base.y);
        ctx.quadraticCurveTo(base.x + 4 * base.s, (base.y + top.y) / 2, top.x, top.y);
        ctx.stroke();
        for (let f = 0; f < 5; f++) {
          const fa = (f / 5) * Math.PI - 0.4;
          ctx.beginPath();
          ctx.moveTo(top.x, top.y);
          ctx.quadraticCurveTo(
            top.x + Math.cos(fa) * 15 * base.s,
            top.y - Math.sin(fa) * 9 * base.s - 3,
            top.x + Math.cos(fa) * 24 * base.s,
            top.y - Math.sin(fa) * 5 * base.s + 7 * base.s,
          );
          ctx.stroke();
        }
      }
    }
  }

  // Volcano smoke: a slow column of grey puffs drifting east.
  if (isl.volcano) {
    for (let i = 0; i < 16; i++) {
      const t = ((time * 0.03 + i / 16) % 1);
      const p = project(
        cam,
        isl.x + t * 520,
        isl.h + 30 + t * 340,
        isl.z + Math.sin(t * 9 + i) * 40,
      );
      if (!p) continue;
      ctx.globalAlpha = 0.34 * (1 - t);
      ctx.fillStyle = mixColor("#9a8f96", "#4a4250", dusk);
      ctx.beginPath();
      ctx.arc(p.x, p.y, (26 + t * 120) * p.s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Ember glow in the crater.
    const crater = project(cam, isl.x, isl.h + 6, isl.z);
    if (crater) {
      ctx.globalAlpha = 0.55 + 0.3 * Math.sin(time * 2.2);
      ctx.fillStyle = CORAL;
      ctx.beginPath();
      ctx.arc(crater.x, crater.y, Math.max(2, 26 * crater.s), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

function drawRunway(ctx, cam, runway, dusk, time, active) {
  const fx = Math.sin(runway.heading);
  const fz = Math.cos(runway.heading);
  const rx = Math.cos(runway.heading);
  const rz = -Math.sin(runway.heading);
  const half = runway.length / 2;
  const hw = runway.width / 2;
  const corner = (along, side, y) => project(
    cam,
    runway.x + fx * along + rx * side,
    y || 36,
    runway.z + fz * along + rz * side,
  );
  const c1 = corner(-half, -hw);
  const c2 = corner(-half, hw);
  const c3 = corner(half, hw);
  const c4 = corner(half, -hw);
  if (!c1 || !c2 || !c3 || !c4) return;
  ctx.fillStyle = mixColor("#4c4a4a", "#2c2c34", dusk);
  ctx.beginPath();
  ctx.moveTo(c1.x, c1.y);
  ctx.lineTo(c2.x, c2.y);
  ctx.lineTo(c3.x, c3.y);
  ctx.lineTo(c4.x, c4.y);
  ctx.closePath();
  ctx.fill();
  // Centreline dashes.
  ctx.fillStyle = CREAM;
  for (let a = -half + 40; a < half - 30; a += 74) {
    const p1 = corner(a, -2.4);
    const p2 = corner(a, 2.4);
    const p3 = corner(a + 38, 2.4);
    const p4 = corner(a + 38, -2.4);
    if (!p1 || !p2 || !p3 || !p4) continue;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.lineTo(p4.x, p4.y);
    ctx.closePath();
    ctx.fill();
  }
  // Threshold bars at the approach end.
  for (let s = -hw + 7; s < hw - 4; s += 11) {
    const p1 = corner(-half + 8, s);
    const p2 = corner(-half + 8, s + 6);
    const p3 = corner(-half + 58, s + 6);
    const p4 = corner(-half + 58, s);
    if (!p1 || !p2 || !p3 || !p4) continue;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.lineTo(p4.x, p4.y);
    ctx.closePath();
    ctx.fill();
  }
  // Edge lights, brighter and chasing when this is the active target.
  for (let a = -half; a <= half; a += 62) {
    for (const side of [-hw - 4, hw + 4]) {
      const p = corner(a, side, 38);
      if (!p) continue;
      const chase = active ? 0.55 + 0.45 * Math.sin(time * 6 - a * 0.02) : 0.7;
      ctx.globalAlpha = chase;
      ctx.fillStyle = AMBER;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.6, 3.4 * p.s), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // Approach beacon pillars of light when landing is the job.
  if (active) {
    for (const side of [-hw - 16, hw + 16]) {
      const base = corner(-half - 60, side, 36);
      const top = corner(-half - 60, side, 260);
      if (!base || !top) continue;
      const grad = ctx.createLinearGradient(base.x, base.y, top.x, top.y);
      grad.addColorStop(0, "rgba(255,180,84,0.5)");
      grad.addColorStop(1, "rgba(255,180,84,0)");
      ctx.strokeStyle = grad;
      ctx.lineWidth = Math.max(2, 9 * base.s);
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(top.x, top.y);
      ctx.stroke();
    }
  }
}

function drawRing(ctx, cam, ring, state, time) {
  // state: "next" | "later" | "done"
  const centre = project(cam, ring.x, ring.y, ring.z);
  if (!centre || centre.d < 55) return;
  const fx = Math.cos(ring.heading);
  const fz = -Math.sin(ring.heading);
  const pts = [];
  const steps = 36;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const px = ring.x + fx * Math.cos(a) * ring.r;
    const py = ring.y + Math.sin(a) * ring.r;
    const pz = ring.z + fz * Math.cos(a) * ring.r;
    pts.push(project(cam, px, py, pz));
  }
  if (pts.some((p) => !p)) return;
  const pulse = 1 + Math.sin(time * 2.6 + ring.pulse) * 0.05;

  if (state === "next") {
    // Beacon pillar so the target reads from kilometres away.
    const base = project(cam, ring.x, 0, ring.z);
    const top = project(cam, ring.x, ring.y + ring.r + 130, ring.z);
    if (base && top) {
      const grad = ctx.createLinearGradient(base.x, base.y, top.x, top.y);
      grad.addColorStop(0, "rgba(255,107,74,0.34)");
      grad.addColorStop(1, "rgba(255,107,74,0)");
      ctx.strokeStyle = grad;
      ctx.lineWidth = Math.max(2, 16 * centre.s);
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(top.x, top.y);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(255,180,84,0.13)";
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = centre.x + (p.x - centre.x) * pulse;
      const y = centre.y + (p.y - centre.y) * pulse;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fill();
  }

  const colour = state === "next" ? CORAL : state === "done" ? "#7fd8a4" : AMBER;
  ctx.globalAlpha = state === "later" ? 0.55 : 1;
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.min(16, Math.max(2, (state === "next" ? 7 : 5) * centre.s));
  ctx.shadowColor = colour;
  ctx.shadowBlur = state === "next" ? 22 : 10;
  ctx.beginPath();
  pts.forEach((p, i) => {
    const x = centre.x + (p.x - centre.x) * pulse;
    const y = centre.y + (p.y - centre.y) * pulse;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Paper lanterns strung around the ring.
  for (let i = 0; i < 12; i++) {
    const p = pts[i * 3];
    const sway = Math.sin(time * 2 + i * 1.3 + ring.pulse) * 2;
    ctx.fillStyle = i % 2 ? "#ffd9a0" : CORAL;
    ctx.beginPath();
    ctx.ellipse(
      centre.x + (p.x - centre.x) * pulse,
      centre.y + (p.y - centre.y) * pulse + sway * centre.s,
      Math.min(11, Math.max(1.6, 4.6 * centre.s)),
      Math.min(14, Math.max(2, 6 * centre.s)),
      0, 0, Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSatchel(ctx, cam, satchel, time) {
  if (satchel.taken) return;
  const bob = Math.sin(time * 1.8 + satchel.spin) * 4;
  const p = project(cam, satchel.x, satchel.y + bob, satchel.z);
  if (!p || p.d > 2400 || p.d < 42) return;
  const s = Math.min(p.s, 1.15);
  // Marker balloon above, mail sack below, rope between.
  const balloon = project(cam, satchel.x, satchel.y + bob + 17, satchel.z);
  if (balloon) {
    ctx.strokeStyle = "rgba(253,243,223,0.7)";
    ctx.lineWidth = Math.max(1, 1.4 * s);
    ctx.beginPath();
    ctx.moveTo(balloon.x, balloon.y + 8 * s);
    ctx.lineTo(p.x, p.y - 6 * s);
    ctx.stroke();
    ctx.fillStyle = CORAL;
    ctx.beginPath();
    ctx.ellipse(balloon.x, balloon.y, 8.5 * s, 10.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.ellipse(balloon.x - 3 * s, balloon.y - 3 * s, 3 * s, 5 * s, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.sin(time * 1.4 + satchel.spin) * 0.16);
  ctx.fillStyle = "#b5793c";
  const wdt = 15 * s;
  const hgt = 12 * s;
  ctx.beginPath();
  ctx.roundRect(-wdt / 2, -hgt / 2, wdt, hgt, 3 * s);
  ctx.fill();
  ctx.fillStyle = "#8a5a2b";
  ctx.fillRect(-wdt / 2, -hgt / 2, wdt, 3.4 * s);
  ctx.fillStyle = CREAM;
  ctx.fillRect(-4.4 * s, -1.5 * s, 8.8 * s, 5.6 * s);
  ctx.strokeStyle = "#8a5a2b";
  ctx.lineWidth = Math.max(0.8, 1.1 * s);
  ctx.beginPath();
  ctx.moveTo(-4.4 * s, -1.5 * s);
  ctx.lineTo(0, 1.6 * s);
  ctx.lineTo(4.4 * s, -1.5 * s);
  ctx.stroke();
  ctx.restore();
}

function drawStorm(ctx, cam, storm, dusk, time) {
  const base = project(cam, storm.x, 0, storm.z);
  if (!base || base.d > 5200) return;
  const rand = mulberry(storm.seed);
  // Stacked cloud discs leaning with the wind.
  for (let i = 0; i < 13; i++) {
    const t = i / 12;
    const y = 40 + t * storm.top;
    const lean = t * t * 190;
    const p = project(cam, storm.x + lean, y, storm.z);
    if (!p) continue;
    const r = storm.r * (1.25 - t * 0.55) * p.s;
    ctx.globalAlpha = 0.34 + t * 0.3;
    ctx.fillStyle = mixColor("#5b5f78", "#23263e", dusk);
    for (let b = 0; b < 4; b++) {
      const bx = p.x + (rand() - 0.5) * r * 1.1;
      const by = p.y + (rand() - 0.5) * r * 0.34;
      ctx.beginPath();
      ctx.ellipse(bx, by, r * (0.55 + rand() * 0.4), r * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // Rain veil under the pillar.
  const topP = project(cam, storm.x, storm.top * 0.55, storm.z);
  if (topP && base) {
    ctx.strokeStyle = "rgba(180,205,230,0.28)";
    ctx.lineWidth = Math.max(1, 26 * base.s);
    ctx.beginPath();
    ctx.moveTo(topP.x, topP.y);
    ctx.lineTo(base.x - 30 * base.s, base.y);
    ctx.stroke();
  }
  // Occasional lightning, deterministic per storm.
  const flash = Math.sin(time * 0.9 + storm.seed % 17);
  if (flash > 0.965) {
    const top = project(cam, storm.x + 60, storm.top * 0.8, storm.z);
    if (top && base) {
      ctx.strokeStyle = "rgba(255,244,200,0.95)";
      ctx.lineWidth = 2.4;
      ctx.shadowColor = "#ffe9a8";
      ctx.shadowBlur = 16;
      ctx.beginPath();
      let lx = top.x;
      let ly = top.y;
      ctx.moveTo(lx, ly);
      const bolt = mulberry(storm.seed + Math.floor(time * 3));
      for (let i = 0; i < 6; i++) {
        lx += (bolt() - 0.5) * 70;
        ly += (base.y - top.y) / 6;
        ctx.lineTo(lx, ly);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
  }
}

function drawClouds(ctx, cam, clouds, dusk) {
  const sorted = clouds
    .map((c) => ({ c, p: project(cam, c.x, c.y, c.z) }))
    .filter((e) => e.p && e.p.d < 7000 && e.p.x > -500 && e.p.x < W + 500)
    .sort((a, b) => b.p.d - a.p.d);
  for (const { c, p } of sorted) {
    const wdt = c.s * p.s;
    if (wdt < 14) continue;
    const lit = mixColor("#ffd9b8", "#8a6a8e", dusk);
    const shade = mixColor("#e8a58a", "#4a3d63", dusk);
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + wdt * 0.05, wdt * 0.52, wdt * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.48;
    ctx.fillStyle = lit;
    for (const [ox, oy, s] of [[-0.3, 0, 0.3], [0, -0.09, 0.42], [0.32, 0.01, 0.28]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * wdt, p.y + oy * wdt, wdt * s, wdt * s * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawFlocks(ctx, cam, flocks, time) {
  ctx.strokeStyle = "rgba(20,26,40,0.9)";
  for (const flock of flocks) {
    for (let i = 0; i < flock.birds; i++) {
      const a = time * flock.speed + flock.phase + i * 0.32;
      const r = flock.radius * (0.75 + (i % 4) * 0.12);
      const bx = flock.cx + Math.sin(a) * r;
      const bz = flock.cz + Math.cos(a) * r;
      const by = flock.cy + Math.sin(time * 0.8 + i) * 9 + (i % 3) * 7;
      const p = project(cam, bx, by, bz);
      if (!p || p.d > 1800) continue;
      const flap = Math.sin(time * 9 + i * 1.9) * 0.55;
      const s = Math.max(1.6, 5.2 * p.s);
      ctx.lineWidth = Math.max(1, 1.7 * p.s);
      ctx.beginPath();
      ctx.moveTo(p.x - s, p.y - flap * s);
      ctx.quadraticCurveTo(p.x - s * 0.3, p.y + s * 0.25, p.x, p.y);
      ctx.quadraticCurveTo(p.x + s * 0.3, p.y + s * 0.25, p.x + s, p.y - flap * s);
      ctx.stroke();
    }
  }
}

export function drawWorld(ctx, state) {
  const { world, plane, time } = state;
  const cam = makeCamera(plane);
  const dusk = world.route.dusk;
  const { sunX } = drawSky(ctx, dusk, time, cam);
  drawSea(ctx, cam, dusk, time, sunX);

  const drawables = [];
  for (const isl of world.islands) {
    const d = Math.hypot(isl.x - cam.x, isl.z - cam.z);
    if (d < 9000) drawables.push({ d, fn: () => drawIsland(ctx, cam, isl, dusk, time) });
  }
  const rwD = Math.hypot(world.runway.x - cam.x, world.runway.z - cam.z);
  if (rwD < 9000) {
    drawables.push({
      d: rwD - 10,
      fn: () => drawRunway(ctx, cam, world.runway, dusk, time, state.phase === "landing"),
    });
  }
  for (const storm of world.storms) {
    const d = Math.hypot(storm.x - cam.x, storm.z - cam.z);
    drawables.push({ d, fn: () => drawStorm(ctx, cam, storm, dusk, time) });
  }
  world.rings.forEach((ring, i) => {
    const d = Math.hypot(ring.x - cam.x, ring.z - cam.z);
    const st = ring.done ? "done" : i === state.nextRing ? "next" : "later";
    drawables.push({ d, fn: () => drawRing(ctx, cam, ring, st, time) });
  });
  for (const satchel of world.satchels) {
    const d = Math.hypot(satchel.x - cam.x, satchel.z - cam.z);
    drawables.push({ d, fn: () => drawSatchel(ctx, cam, satchel, time) });
  }
  drawables.sort((a, b) => b.d - a.d);
  for (const item of drawables) item.fn();

  drawClouds(ctx, cam, world.clouds, dusk);
  drawFlocks(ctx, cam, world.flocks, time);
  drawParticles(ctx, cam, state.particles);
  return cam;
}

function drawParticles(ctx, cam, particles) {
  for (const pt of particles) {
    const p = project(cam, pt.x, pt.y, pt.z);
    if (!p) continue;
    ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
    ctx.fillStyle = pt.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(1, pt.size * p.s), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// The plane, seen from behind and slightly above. It banks with roll,
// pitches against the horizon, and its wingtip lanterns blink. Drawn
// big and detailed because it is in every screenshot.
export function drawPlane(ctx, plane, time) {
  const cx = W / 2;
  const cy = H * 0.685 + Math.sin(time * 1.7) * 3 - plane.pitch * 130;
  const bank = -plane.roll;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bank);
  const squash = 1 - Math.abs(plane.pitch) * 0.35;
  ctx.scale(0.84, 0.84 * squash);

  // Wing shadow side first, then the lit top surface.
  const wingSpan = 330;
  const wingY = -16;
  ctx.fillStyle = "#8c3b2e";
  ctx.beginPath();
  ctx.moveTo(-wingSpan, wingY + 16);
  ctx.lineTo(-40, wingY - 6);
  ctx.lineTo(40, wingY - 6);
  ctx.lineTo(wingSpan, wingY + 16);
  ctx.lineTo(wingSpan - 26, wingY + 34);
  ctx.lineTo(-wingSpan + 26, wingY + 34);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#c8543f";
  ctx.beginPath();
  ctx.moveTo(-wingSpan, wingY + 12);
  ctx.lineTo(-40, wingY - 12);
  ctx.lineTo(40, wingY - 12);
  ctx.lineTo(wingSpan, wingY + 12);
  ctx.lineTo(wingSpan - 20, wingY + 26);
  ctx.lineTo(-wingSpan + 20, wingY + 26);
  ctx.closePath();
  ctx.fill();
  // Cream wing stripes and roundels.
  ctx.fillStyle = CREAM;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 215, wingY + 8, 52, 11, side * 0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2a6f8e";
    ctx.beginPath();
    ctx.ellipse(side * 215, wingY + 8, 34, 7.5, side * 0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.ellipse(side * 215, wingY + 8, 15, 4, side * 0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = CREAM;
  }

  // Tailplane and fin.
  ctx.fillStyle = "#a84534";
  ctx.beginPath();
  ctx.moveTo(-118, 86);
  ctx.lineTo(-16, 70);
  ctx.lineTo(16, 70);
  ctx.lineTo(118, 86);
  ctx.lineTo(104, 102);
  ctx.lineTo(-104, 102);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#c8543f";
  ctx.beginPath();
  ctx.moveTo(-9, 96);
  ctx.lineTo(-9, 30);
  ctx.quadraticCurveTo(0, 8, 16, 26);
  ctx.lineTo(20, 96);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.arc(5, 52, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = TEAL_DARK;
  ctx.font = "bold 11px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("M", 5, 56);

  // Fuselage: a rounded body tapering to the tail.
  const bodyGrad = ctx.createLinearGradient(-46, 0, 46, 0);
  bodyGrad.addColorStop(0, "#d8c9a8");
  bodyGrad.addColorStop(0.5, "#fdf3df");
  bodyGrad.addColorStop(1, "#c9b48c");
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-34, -58);
  ctx.quadraticCurveTo(-48, 10, -26, 84);
  ctx.quadraticCurveTo(0, 104, 26, 84);
  ctx.quadraticCurveTo(48, 10, 34, -58);
  ctx.quadraticCurveTo(0, -78, -34, -58);
  ctx.closePath();
  ctx.fill();
  // Coral cheatline.
  ctx.strokeStyle = CORAL;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-40, 6);
  ctx.quadraticCurveTo(0, 20, 40, 6);
  ctx.stroke();
  // Cockpit glass with the pilot's silhouette.
  ctx.fillStyle = "#173f52";
  ctx.beginPath();
  ctx.ellipse(0, -34, 27, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,217,160,0.75)";
  ctx.beginPath();
  ctx.ellipse(-9, -46, 11, 16, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#0d2a38";
  ctx.beginPath();
  ctx.arc(2, -30, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-8, -22, 20, 16);
  // Scarf streaming in the slipstream.
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(6, -24);
  const flap = Math.sin(time * 11) * 7;
  ctx.quadraticCurveTo(30, -8 + flap, 58, 14 + flap * 1.6);
  ctx.stroke();
  ctx.lineCap = "butt";

  // Mail sacks strapped behind the cockpit.
  for (const side of [-1, 1]) {
    ctx.fillStyle = "#b5793c";
    ctx.beginPath();
    ctx.roundRect(side * 30 - 15, 22, 30, 34, 7);
    ctx.fill();
    ctx.fillStyle = "#8a5a2b";
    ctx.fillRect(side * 30 - 15, 22, 30, 8);
    ctx.fillStyle = CREAM;
    ctx.fillRect(side * 30 - 8, 36, 16, 10);
  }

  // Twin floats on struts.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = "#5a4632";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(side * 26, 30);
    ctx.lineTo(side * 88, 92);
    ctx.moveTo(side * 20, 62);
    ctx.lineTo(side * 88, 92);
    ctx.stroke();
    const floatGrad = ctx.createLinearGradient(0, 84, 0, 116);
    floatGrad.addColorStop(0, "#e8dcc0");
    floatGrad.addColorStop(1, "#a8906a");
    ctx.fillStyle = floatGrad;
    ctx.beginPath();
    ctx.moveTo(side * 88 - 17, 92);
    ctx.quadraticCurveTo(side * 88, 80, side * 88 + 17, 92);
    ctx.lineTo(side * 88 + 13, 110);
    ctx.quadraticCurveTo(side * 88, 120, side * 88 - 13, 110);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = CORAL;
    ctx.fillRect(side * 88 - 15, 96, 30, 6);
  }

  // Propeller disc, blurred, with a spinner.
  const propR = 86;
  ctx.globalAlpha = 0.07 + plane.throttle * 0.06;
  ctx.fillStyle = "#fdf3df";
  ctx.beginPath();
  ctx.ellipse(0, -64, propR, propR * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = "#3a2c20";
  ctx.lineWidth = 9;
  const bladeA = time * (24 + plane.throttle * 46);
  for (const off of [0, Math.PI]) {
    ctx.beginPath();
    ctx.moveTo(Math.cos(bladeA + off) * 12, -64 + Math.sin(bladeA + off) * 11);
    ctx.lineTo(Math.cos(bladeA + off) * propR, -64 + Math.sin(bladeA + off) * propR * 0.92);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#8c3b2e";
  ctx.beginPath();
  ctx.ellipse(0, -64, 15, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.ellipse(0, -68, 6, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wingtip lanterns: port coral, starboard green, tail cream.
  const blink = Math.sin(time * 4.2) > 0.25 ? 1 : 0.25;
  const lantern = (x, y, colour, a) => {
    ctx.globalAlpha = a;
    ctx.fillStyle = colour;
    ctx.shadowColor = colour;
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.ellipse(x, y, 7, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  };
  lantern(-wingSpan + 4, wingY + 18, CORAL, 0.95);
  lantern(wingSpan - 4, wingY + 18, "#7fd8a4", 0.95);
  lantern(0, 100, CREAM, blink);

  ctx.restore();
}

// ---------- HUD ----------

export function panel(ctx, x, y, w, h, alpha) {
  // Floor the alpha so cream and amber text keep AA contrast even when
  // a panel sits over the brightest part of the dusk sky.
  const a = Math.max(alpha === undefined ? 0.62 : alpha, 0.8);
  ctx.fillStyle = `rgba(6,34,43,${a})`;
  ctx.strokeStyle = "rgba(255,180,84,0.55)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.stroke();
}

export function label(ctx, text, x, y, size, colour, align, weight) {
  ctx.fillStyle = colour || CREAM;
  ctx.font = `${weight || ""} ${size}px Georgia, "Times New Roman", serif`.trim();
  ctx.textAlign = align || "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}

function tape(ctx, x, y, value, unit, title, step, fmt) {
  panel(ctx, x, y, 104, 168, 0.55);
  label(ctx, title, x + 52, y + 20, 15, AMBER, "center", "bold");
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 6, y + 34, 92, 104, 8);
  ctx.clip();
  const base = Math.round(value / step) * step;
  for (let i = -3; i <= 3; i++) {
    const v = base + i * step;
    const yy = y + 86 - (v - value) * (34 / step);
    if (yy < y + 46 || yy > y + 140) continue;
    if (Math.abs(yy - (y + 86)) < 19) continue;
    ctx.strokeStyle = "rgba(253,243,223,0.5)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + 14, yy);
    ctx.lineTo(x + 30, yy);
    ctx.stroke();
    label(ctx, fmt(v), x + 92, yy, 16, CREAM, "right");
  }
  ctx.restore();
  // Current value lozenge.
  ctx.fillStyle = CORAL;
  ctx.beginPath();
  ctx.roundRect(x + 12, y + 72, 80, 28, 7);
  ctx.fill();
  label(ctx, fmt(Math.round(value)), x + 52, y + 87, 19, "#fff7e8", "center", "bold");
  label(ctx, unit, x + 52, y + 154, 13, "#f4d9ae", "center");
}

function bar(ctx, x, y, w, frac, colour, title, text) {
  label(ctx, title, x, y - 12, 14, AMBER, "left", "bold");
  label(ctx, text, x + w, y - 12, 14, CREAM, "right");
  ctx.fillStyle = "rgba(253,243,223,0.16)";
  ctx.beginPath();
  ctx.roundRect(x, y, w, 13, 6);
  ctx.fill();
  ctx.fillStyle = colour;
  const fw = Math.max(0, Math.min(1, frac)) * w;
  if (fw > 4) {
    ctx.beginPath();
    ctx.roundRect(x, y, fw, 13, 6);
    ctx.fill();
  }
}

function horizon(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.roll);
  const pitchPx = plane.pitch * r * 1.7;
  ctx.fillStyle = "#2a6f8e";
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = "#7a5230";
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r * 1.6, pitchPx);
  ctx.lineTo(r * 1.6, pitchPx);
  ctx.stroke();
  ctx.strokeStyle = "rgba(253,243,223,0.65)";
  ctx.lineWidth = 1.4;
  for (const deg of [-20, -10, 10, 20]) {
    const yy = pitchPx - deg * r * 0.03;
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, yy);
    ctx.lineTo(r * 0.34, yy);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(255,180,84,0.8)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.62, y);
  ctx.lineTo(x - r * 0.2, y);
  ctx.lineTo(x, y + r * 0.14);
  ctx.lineTo(x + r * 0.2, y);
  ctx.lineTo(x + r * 0.62, y);
  ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.arc(x, y, 3.4, 0, Math.PI * 2);
  ctx.fill();
}

function minimap(ctx, state, x, y, size) {
  const { world, plane } = state;
  panel(ctx, x, y, size, size, 0.55);
  const pts = world.rings.concat([world.runway]);
  let minX = Infinity, maxX = -Infinity, minZ = -600, maxZ = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    maxZ = Math.max(maxZ, p.z);
  }
  const pad = 500;
  const sx = (v) => x + 14 + ((v - minX + pad) / (maxX - minX + pad * 2)) * (size - 28);
  const sz = (v) => y + size - 12 - ((v - minZ) / (maxZ - minZ + pad)) * (size - 44);
  ctx.strokeStyle = "rgba(253,243,223,0.35)";
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(sx(0), sz(0));
  for (const p of pts) ctx.lineTo(sx(p.x), sz(p.z));
  ctx.stroke();
  ctx.setLineDash([]);
  world.rings.forEach((ring, i) => {
    ctx.fillStyle = ring.done ? "#7fd8a4" : i === state.nextRing ? CORAL : AMBER;
    ctx.beginPath();
    ctx.arc(sx(ring.x), sz(ring.z), i === state.nextRing ? 6 : 4, 0, Math.PI * 2);
    ctx.fill();
  });
  // Runway tick.
  ctx.save();
  ctx.translate(sx(world.runway.x), sz(world.runway.z));
  ctx.rotate(world.runway.heading);
  ctx.fillStyle = CREAM;
  ctx.fillRect(-2.4, -11, 4.8, 22);
  ctx.restore();
  // Plane arrow.
  ctx.save();
  ctx.translate(sx(plane.x), sz(plane.z));
  ctx.rotate(plane.heading);
  ctx.fillStyle = "#fff7e8";
  ctx.strokeStyle = TEAL_DARK;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(6, 7);
  ctx.lineTo(0, 3);
  ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  label(ctx, "CHART", x + size / 2, y + 15, 13, AMBER, "center", "bold");
}

export function drawHUD(ctx, state) {
  const { plane, world, time } = state;
  const speedKmh = plane.speed * 3.6;
  const altM = Math.max(0, plane.y);

  // Compass tape across the top centre.
  panel(ctx, W / 2 - 270, 16, 540, 54, 0.55);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(W / 2 - 262, 20, 524, 46, 9);
  ctx.clip();
  const deg = headingDeg(plane.heading);
  const firstTick = Math.ceil((deg - 60) / 5) * 5;
  for (let tick = firstTick; tick <= deg + 60; tick += 5) {
    const d = tick - deg;
    const hd = ((tick % 360) + 360) % 360;
    const x = W / 2 + d * 4.4;
    const major = hd % 45 === 0;
    ctx.strokeStyle = major ? AMBER : "rgba(253,243,223,0.55)";
    ctx.lineWidth = major ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, 58);
    ctx.lineTo(x, major ? 44 : 50);
    ctx.stroke();
    if (hd % 45 === 0) {
      label(ctx, headingName((hd * Math.PI) / 180), x, 33, 17, AMBER, "center", "bold");
    } else if (hd % 15 === 0) {
      label(ctx, String(hd), x, 34, 12, "#f4d9ae", "center");
    }
  }
  // Target bug on the compass.
  if (state.target) {
    const rel = Math.atan2(state.target.x - plane.x, state.target.z - plane.z);
    let diff = ((rel - plane.heading) * 180) / Math.PI;
    diff = ((diff + 540) % 360) - 180;
    if (Math.abs(diff) < 62) {
      const x = W / 2 + diff * 4.4;
      ctx.fillStyle = CORAL;
      ctx.beginPath();
      ctx.moveTo(x, 62);
      ctx.lineTo(x - 7, 50);
      ctx.lineTo(x + 7, 50);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.fillStyle = CORAL;
  ctx.beginPath();
  ctx.moveTo(W / 2, 70);
  ctx.lineTo(W / 2 - 8, 56);
  ctx.lineTo(W / 2 + 8, 56);
  ctx.closePath();
  ctx.fill();
  panel(ctx, W / 2 + 282, 16, 76, 54, 0.55);
  label(ctx, `${String(deg).padStart(3, "0")}°`, W / 2 + 320, 43, 19, CREAM, "center", "bold");

  // Speed and altitude tapes, instruments lit amber.
  tape(ctx, 22, 150, speedKmh, "km/h", "SPEED", 20, (v) => String(v));
  tape(ctx, W - 126, 150, altM, "metres", "ALTITUDE", 50, (v) => String(v));
  horizon(ctx, 74, 420, 52, plane);

  // Vertical speed and ground clearance under the horizon.
  panel(ctx, 22, 486, 104, 66, 0.55);
  const vs = plane.vy;
  label(ctx, "CLIMB", 74, 504, 13, AMBER, "center", "bold");
  label(
    ctx,
    `${vs >= 0 ? "+" : ""}${vs.toFixed(1)} m/s`,
    74, 528, 17, vs < -9 ? CORAL : CREAM, "center", "bold",
  );

  // Fuel, hull, throttle on the right.
  panel(ctx, W - 252, 336, 230, 150, 0.55);
  const fuelColour = state.fuel < 22 ? (Math.sin(time * 6) > 0 ? CORAL : AMBER) : AMBER;
  bar(ctx, W - 232, 372, 190, state.fuel / 100, fuelColour, "FUEL", `${Math.round(state.fuel)}%`);
  const hullColour = state.hull < 35 ? CORAL : "#7fd8a4";
  bar(ctx, W - 232, 420, 190, state.hull / 100, hullColour, "HULL", `${Math.round(state.hull)}%`);
  bar(ctx, W - 232, 468, 190, plane.throttle, "#8fd0e8", "THROTTLE", `${Math.round(plane.throttle * 100)}%`);

  minimap(ctx, state, W - 196, H - 196, 174);

  // Score block, top left.
  panel(ctx, 22, 16, 252, 112, 0.55);
  label(ctx, world.route.name.toUpperCase(), 40, 40, 16, AMBER, "left", "bold");
  label(ctx, `Score  ${state.score.toLocaleString("en-GB")}`, 40, 68, 22, CREAM, "left", "bold");
  const ringText = state.phase === "landing"
    ? "All rings lit. Land her."
    : `Rings  ${state.nextRing} / ${world.rings.length}`;
  label(ctx, ringText, 40, 96, 17, "#f4d9ae", "left");
  if (state.combo > 1) {
    label(ctx, `Combo x${state.combo}`, 256, 68, 18, CORAL, "right", "bold");
  }
  const mins = Math.floor(state.elapsed / 60);
  const secs = Math.floor(state.elapsed % 60);
  label(ctx, `${mins}:${String(secs).padStart(2, "0")}`, 256, 96, 17, "#f4d9ae", "right");

  // Next target guidance: name, distance, and an edge arrow when the
  // target is off screen.
  if (state.target) {
    const dist = Math.hypot(state.target.x - plane.x, state.target.z - plane.z);
    const name = state.phase === "landing"
      ? "Runway at Ujung Pelita"
      : `Lantern ring: ${state.target.village}`;
    panel(ctx, W / 2 - 230, H - 74, 460, 52, 0.55);
    label(ctx, name, W / 2, H - 58, 19, CREAM, "center", "bold");
    label(
      ctx,
      dist >= 1000 ? `${(dist / 1000).toFixed(2)} km ahead` : `${Math.round(dist)} m ahead`,
      W / 2, H - 36, 15, "#f4d9ae", "center",
    );
    const cam = makeCamera(plane);
    const p = project(cam, state.target.x, state.target.y || 60, state.target.z);
    const rel = Math.atan2(state.target.x - plane.x, state.target.z - plane.z);
    let diff = rel - plane.heading;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (!p || p.x < 60 || p.x > W - 60 || p.y < 90 || p.y > H - 110) {
      const ax = W / 2 + Math.sin(diff) * 330;
      const ay = H / 2 - Math.cos(diff) * 215 + 40;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(diff);
      ctx.fillStyle = CORAL;
      ctx.shadowColor = CORAL;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(0, -26);
      ctx.lineTo(17, 14);
      ctx.lineTo(0, 5);
      ctx.lineTo(-17, 14);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Warnings, centre screen, only when they matter.
  const warnings = [];
  if (state.stalled) warnings.push("STALL: nose down, add power");
  if (state.fuel < 18 && state.phase !== "done") warnings.push("FUEL LOW");
  if (state.inStorm) warnings.push("STORM PILLAR: get clear");
  if (plane.y < 42 && plane.vy < -7 && state.phase !== "landing") {
    warnings.push("PULL UP");
  }
  warnings.forEach((text, i) => {
    if (Math.sin(time * 7) > -0.35) {
      ctx.font = "bold 25px Georgia, serif";
      const wdt = ctx.measureText(text).width + 44;
      panel(ctx, W / 2 - wdt / 2, 128 + i * 34 - 19, wdt, 38, 0.85);
      label(ctx, text, W / 2, 128 + i * 34, 25, "#ff8a70", "center", "bold");
    }
  });

  // Transient banner messages (ring lit, satchel, and so on).
  if (state.banner && time < state.bannerUntil) {
    const fade = Math.min(1, (state.bannerUntil - time) / 0.5);
    ctx.globalAlpha = fade;
    ctx.font = "bold 34px Georgia, serif";
    const bw = Math.max(
      ctx.measureText(state.banner).width,
      state.bannerSub ? ctx.measureText(state.bannerSub).width * 0.62 : 0,
    ) + 64;
    panel(ctx, W / 2 - bw / 2, 164, bw, state.bannerSub ? 92 : 62, 0.72);
    label(ctx, state.banner, W / 2, 196, 34, "#fff7e8", "center", "bold");
    if (state.bannerSub) {
      label(ctx, state.bannerSub, W / 2, 232, 19, "#ffd9a0", "center");
    }
    ctx.globalAlpha = 1;
  }

  // Vignette to seat the instruments in the dusk.
  const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vig.addColorStop(0, "rgba(4,20,28,0)");
  vig.addColorStop(1, "rgba(4,20,28,0.42)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
}
