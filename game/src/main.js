// Dusk Strait: Lantern Run. Game state, flight model, input and screens.
//
// You are the evening mail pilot for a string of island villages. Each
// village lights a lantern ring at dusk; thread every ring in order,
// gather the mail satchels floating on marker balloons, keep clear of
// storm pillars and bird flocks, and land on the lit runway at Ujung
// Pelita. Three routes, rising wind, deepening dusk.
//
// Controls: A/D or Left/Right bank and turn. Up/Down climb and descend.
// W/S throttle. Shift boost (thirsty). Space brake. Hold the mouse and
// drag to steer. P pause, M mute, R restart, H help.

import { ROUTES, buildRoute, groundHeight } from "./world.js";
import { W, H, drawWorld, drawPlane, drawHUD, panel, label } from "./render.js";
import { FlightAudio } from "./audio.js";

const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d");
if (!ctx) document.getElementById("fallback").hidden = false;
canvas.tabIndex = 0;

const audio = new FlightAudio();
const params = new URLSearchParams(location.search);
const shot = params.get("shot");

const state = {
  screen: "title", // title | fly | pause | crash | win
  routeIndex: 0,
  world: null,
  plane: null,
  phase: "rings", // rings | landing | done
  nextRing: 0,
  target: null,
  score: 0,
  combo: 0,
  bestCombo: 0,
  fuel: 100,
  hull: 100,
  elapsed: 0,
  time: 0,
  particles: [],
  banner: "",
  bannerSub: "",
  bannerUntil: 0,
  stalled: false,
  inStorm: false,
  shake: 0,
  satchelsGot: 0,
  ringsPerfect: 0,
  crashReason: "",
  grade: "",
  help: false,
  buttons: [],
  birdCooldown: 0,
  alarmAt: 0,
};

const keys = new Set();
let mouseSteer = null;

function freshPlane() {
  return {
    x: 0, y: 150, z: -260,
    heading: 0, pitch: 0.02, roll: 0,
    speed: 44, throttle: 0.62, vy: 0,
  };
}

function startRoute(index) {
  state.routeIndex = index;
  state.world = buildRoute(ROUTES[index]);
  state.plane = freshPlane();
  state.phase = "rings";
  state.nextRing = 0;
  state.score = 0;
  state.combo = 0;
  state.bestCombo = 0;
  state.fuel = ROUTES[index].fuel;
  state.hull = 100;
  state.elapsed = 0;
  state.particles = [];
  state.satchelsGot = 0;
  state.ringsPerfect = 0;
  state.shake = 0;
  state.help = false;
  updateTarget();
  showBanner(
    ROUTES[index].name,
    `${ROUTES[index].rings} lantern rings, then land at Ujung Pelita`,
    3.4,
  );
  state.screen = "fly";
  audio.ensure();
}

function updateTarget() {
  if (state.phase === "landing") {
    const rw = state.world.runway;
    state.target = { x: rw.x, y: 60, z: rw.z, village: "Ujung Pelita" };
  } else if (state.nextRing < state.world.rings.length) {
    state.target = state.world.rings[state.nextRing];
  } else {
    state.target = null;
  }
}

function showBanner(text, sub, seconds) {
  state.banner = text;
  state.bannerSub = sub || "";
  state.bannerUntil = state.time + (seconds || 2.2);
}

function burst(x, y, z, colour, count, spread) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.3 + Math.random() * 0.7) * (spread || 14);
    state.particles.push({
      x, y, z,
      vx: Math.cos(a) * v,
      vy: Math.random() * v * 0.7,
      vz: Math.sin(a) * v,
      life: 0,
      maxLife: 0.9 + Math.random() * 0.9,
      size: 2.2 + Math.random() * 3.4,
      colour,
    });
  }
}

function angleDiff(a, b) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

function crash(reason) {
  if (state.screen !== "fly") return;
  state.crashReason = reason;
  state.screen = "crash";
  state.phase = "done";
  burst(state.plane.x, state.plane.y, state.plane.z, "#ffb454", 42, 22);
  burst(state.plane.x, state.plane.y, state.plane.z, "#fdf3df", 30, 16);
  audio.thud();
  audio.splash();
  audio.update(0, 0, false);
}

function land() {
  const plane = state.plane;
  const timeBonus = Math.max(0, Math.round(2400 - state.elapsed * 6));
  const fuelBonus = Math.round(state.fuel) * 9;
  const hullBonus = Math.round(state.hull) * 7;
  state.score += 1500 + timeBonus + fuelBonus + hullBonus;
  state.landing = { timeBonus, fuelBonus, hullBonus };
  const total = state.score;
  state.grade = total >= 9500 ? "S" : total >= 7200 ? "A" : total >= 5000 ? "B" : "C";
  state.screen = "win";
  state.phase = "done";
  burst(plane.x, plane.y + 12, plane.z, "#7fd8a4", 36, 18);
  burst(plane.x, plane.y + 12, plane.z, "#ffb454", 36, 14);
  audio.fanfare();
  audio.update(0, 0, false);
  try {
    const key = `dusk-strait-best-${ROUTES[state.routeIndex].id}`;
    const prev = Number(localStorage.getItem(key) || 0);
    if (total > prev) localStorage.setItem(key, String(total));
  } catch (err) { /* storage is a nicety, never a requirement */ }
}

function bestScore(index) {
  try {
    return Number(localStorage.getItem(`dusk-strait-best-${ROUTES[index].id}`) || 0);
  } catch (err) {
    return 0;
  }
}

function updateFlight(dt) {
  const plane = state.plane;
  const route = ROUTES[state.routeIndex];
  state.elapsed += dt;

  // --- Controls ---
  let rollInput = 0;
  if (keys.has("arrowleft") || keys.has("a")) rollInput -= 1;
  if (keys.has("arrowright") || keys.has("d")) rollInput += 1;
  let pitchInput = 0;
  if (keys.has("arrowup")) pitchInput += 1;
  if (keys.has("arrowdown")) pitchInput -= 1;
  if (mouseSteer) {
    rollInput += mouseSteer.x;
    pitchInput += -mouseSteer.y;
  }
  if (keys.has("w")) plane.throttle = Math.min(1, plane.throttle + dt * 0.55);
  if (keys.has("s")) plane.throttle = Math.max(0, plane.throttle - dt * 0.55);
  const boost = keys.has("shift") && state.fuel > 0;
  const brake = keys.has(" ");

  const targetRoll = Math.max(-1, Math.min(1, rollInput)) * 0.95;
  plane.roll += (targetRoll - plane.roll) * Math.min(1, dt * 3.4);
  const targetPitch = Math.max(-1, Math.min(1, pitchInput)) * 0.52;
  plane.pitch += (targetPitch - plane.pitch) * Math.min(1, dt * 2.6);
  if (!pitchInput) plane.pitch += (0.01 - plane.pitch) * Math.min(1, dt * 0.7);

  // --- Flight model: simple, forgiving, readable ---
  const turnRate = Math.sin(plane.roll) * 0.62 * (34 / Math.max(20, plane.speed));
  plane.heading += turnRate * dt;

  const thrust = plane.throttle * 30 + (boost ? 17 : 0);
  const drag = plane.speed * plane.speed * 0.0062 + (brake ? 15 : 0);
  const gravityAlongPath = Math.sin(plane.pitch) * 21;
  plane.speed += (thrust - drag - gravityAlongPath) * dt;
  plane.speed = Math.max(9, Math.min(78, plane.speed));

  state.stalled = plane.speed < 23;
  if (state.stalled) {
    plane.pitch -= dt * 0.55;
    state.shake = Math.max(state.shake, 0.35);
  }
  const liftSink = plane.speed < 30 ? (30 - plane.speed) * 0.55 : 0;
  plane.vy = Math.sin(plane.pitch) * plane.speed - liftSink;

  const windX = Math.sin(state.time * 0.24 + plane.z * 0.0006) * route.wind * 3.2;
  plane.x += (Math.sin(plane.heading) * Math.cos(plane.pitch) * plane.speed + windX) * dt;
  plane.z += Math.cos(plane.heading) * Math.cos(plane.pitch) * plane.speed * dt;
  plane.y += plane.vy * dt;
  plane.y = Math.min(plane.y, 880);

  // Fuel: cruise sips, boost gulps, an empty tank means a glider.
  const burn = (0.34 + plane.throttle * 0.85 + (boost ? 1.5 : 0)) * dt;
  state.fuel = Math.max(0, state.fuel - burn);
  if (state.fuel <= 0) plane.throttle = Math.max(0, plane.throttle - dt * 0.4);
  if (state.fuel < 18 && state.time > state.alarmAt) {
    state.alarmAt = state.time + 2.6;
    audio.alarm();
  }

  // Contrail puffs from the wingtips.
  if (Math.random() < 0.75) {
    const rx = Math.cos(plane.heading);
    const rz = -Math.sin(plane.heading);
    for (const side of [-1, 1]) {
      state.particles.push({
        x: plane.x + rx * side * 11,
        y: plane.y - 1,
        z: plane.z + rz * side * 11,
        vx: 0, vy: -0.6, vz: 0,
        life: 0, maxLife: 1.5,
        size: 1.7,
        colour: "rgba(253,243,223,0.85)",
      });
    }
  }

  // --- Rings ---
  if (state.phase === "rings") {
    const ring = state.world.rings[state.nextRing];
    if (ring) {
      const d = Math.hypot(plane.x - ring.x, plane.y - ring.y, plane.z - ring.z);
      if (d < ring.r) {
        ring.done = true;
        const perfect = d < ring.r * 0.38;
        state.combo = perfect || state.combo === 0 ? state.combo + 1 : 1;
        state.bestCombo = Math.max(state.bestCombo, state.combo);
        const points = (perfect ? 650 : 400) + state.combo * 60;
        state.score += points;
        if (perfect) state.ringsPerfect += 1;
        state.fuel = Math.min(100, state.fuel + 5);
        burst(ring.x, ring.y, ring.z, perfect ? "#ffd9a0" : "#ffb454", perfect ? 46 : 28, 20);
        showBanner(
          perfect ? `Dead centre over ${ring.village}` : `${ring.village} lit`,
          `+${points} points, combo x${state.combo}, a splash of fuel from the village`,
          2.1,
        );
        audio.ring(state.combo);
        state.nextRing += 1;
        if (state.nextRing >= state.world.rings.length) {
          state.phase = "landing";
          showBanner("Every lantern lit", "Now bring her down at Ujung Pelita", 3);
        }
        updateTarget();
      }
    }
  }

  // --- Mail satchels ---
  for (const satchel of state.world.satchels) {
    if (satchel.taken) continue;
    const d = Math.hypot(plane.x - satchel.x, plane.y - satchel.y, plane.z - satchel.z);
    if (d < 30) {
      satchel.taken = true;
      state.satchelsGot += 1;
      state.score += 300;
      burst(satchel.x, satchel.y, satchel.z, "#ff6b4a", 24, 13);
      showBanner("Mail satchel aboard", "+300 points. Someone will be glad of that letter.", 1.9);
      audio.satchel();
    }
  }

  // --- Storm pillars ---
  state.inStorm = false;
  for (const storm of state.world.storms) {
    const d = Math.hypot(plane.x - storm.x, plane.z - storm.z);
    if (d < storm.r && plane.y < storm.top) {
      state.inStorm = true;
      state.shake = Math.max(state.shake, 0.9);
      plane.roll += Math.sin(state.time * 13) * dt * 1.5;
      plane.pitch += Math.cos(state.time * 11) * dt * 0.7;
      state.hull -= dt * 7;
      if (Math.random() < dt * 2) audio.thud();
      if (state.hull <= 0) {
        crash("The storm pillar shook the little plane apart.");
        return;
      }
    }
  }

  // --- Bird flocks ---
  state.birdCooldown = Math.max(0, state.birdCooldown - dt);
  if (state.birdCooldown === 0) {
    for (const flock of state.world.flocks) {
      const d = Math.hypot(plane.x - flock.cx, plane.z - flock.cz);
      if (d < flock.radius * 0.62 && Math.abs(plane.y - flock.cy) < 34) {
        state.birdCooldown = 2.4;
        state.hull -= 11;
        state.shake = 1;
        burst(plane.x, plane.y, plane.z, "#fdf3df", 20, 12);
        showBanner("Bird strike", "Feathers everywhere. The hull remembers that.", 2);
        audio.thud();
        if (state.hull <= 0) {
          crash("One bird too many through the propeller arc.");
          return;
        }
        break;
      }
    }
  }

  // --- Ground, sea and the runway ---
  const rw = state.world.runway;
  const fx = Math.sin(rw.heading);
  const fz = Math.cos(rw.heading);
  const rx = Math.cos(rw.heading);
  const rz = -Math.sin(rw.heading);
  const relX = plane.x - rw.x;
  const relZ = plane.z - rw.z;
  const along = relX * fx + relZ * fz;
  const side = relX * rx + relZ * rz;
  const overRunway = Math.abs(along) < rw.length / 2 && Math.abs(side) < rw.width / 2 + 6;

  if (overRunway && plane.y <= 42) {
    if (state.phase !== "landing") {
      showBanner("Not yet", "Light every lantern ring before you land.", 2);
      plane.y = 46;
      plane.vy = Math.abs(plane.vy) * 0.4 + 4;
    } else {
      const headingOk = Math.abs(angleDiff(plane.heading, rw.heading)) < 0.42;
      const speedOk = plane.speed < 46;
      const sinkOk = plane.vy > -8.5;
      const rollOk = Math.abs(plane.roll) < 0.45;
      if (headingOk && speedOk && sinkOk && rollOk) {
        plane.y = 40;
        land();
        return;
      }
      const why = !headingOk
        ? "She touched down across the strip and slewed into the palms."
        : !speedOk
          ? "Too fast: she floated the whole strip and met the far palms."
          : !sinkOk
            ? "That arrival was more fall than landing. The floats folded."
            : "A wingtip dug in on touchdown and cartwheeled her.";
      crash(why);
      return;
    }
  }

  const ground = groundHeight(state.world, plane.x, plane.z);
  if (plane.y <= Math.max(4, ground + 3)) {
    if (ground > 8) {
      crash("The hillside arrived before the runway did.");
    } else {
      crash("A water landing with no runway in sight. The mail is damp.");
    }
    return;
  }

  audio.update(plane.throttle, plane.speed / 70, true);
}

function updateParticles(dt) {
  for (const pt of state.particles) {
    pt.life += dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.z += pt.vz * dt;
    pt.vy -= dt * 2.2;
  }
  state.particles = state.particles.filter((pt) => pt.life < pt.maxLife);
  for (const cloud of state.world.clouds) {
    cloud.x += cloud.drift * dt;
    if (cloud.x > 5200) cloud.x = -5200;
  }
}

// Gentle autopilot for the title backdrop: the plane cruises the first
// route on its own so the menu already feels like flying.
function updateDemo(dt) {
  const plane = state.plane;
  const ring = state.world.rings[state.nextRing % state.world.rings.length];
  const want = Math.atan2(ring.x - plane.x, ring.z - plane.z);
  const diff = angleDiff(want, plane.heading);
  plane.roll += (Math.max(-0.6, Math.min(0.6, diff * 1.4)) - plane.roll) * dt * 2;
  plane.heading += Math.sin(plane.roll) * 0.5 * dt;
  plane.pitch += ((ring.y - plane.y) * 0.0016 - plane.pitch) * dt * 1.6;
  plane.speed = 46;
  plane.throttle = 0.66;
  plane.vy = Math.sin(plane.pitch) * plane.speed;
  plane.x += Math.sin(plane.heading) * plane.speed * dt;
  plane.z += Math.cos(plane.heading) * plane.speed * dt;
  plane.y += plane.vy * dt;
  if (Math.hypot(plane.x - ring.x, plane.y - ring.y, plane.z - ring.z) < ring.r * 1.6) {
    state.nextRing = (state.nextRing + 1) % state.world.rings.length;
    updateTarget();
  }
  if (plane.z > state.world.runway.z + 400) {
    state.plane = freshPlane();
    state.nextRing = 0;
    updateTarget();
  }
}

// ---------- Screens ----------

function button(x, y, w, h, text, action, primary) {
  state.buttons.push({ x, y, w, h, action });
  ctx.fillStyle = primary ? "#c2432b" : "rgba(6,34,43,0.85)";
  ctx.strokeStyle = primary ? "#ffd9a0" : "rgba(255,180,84,0.7)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.stroke();
  label(ctx, text, x + w / 2, y + h / 2 + 1, 20, primary ? "#fff7e8" : "#fdf3df", "center", "bold");
}

function drawTitle() {
  // Soft darkening so the menu text sits calmly over the flight.
  ctx.fillStyle = "rgba(5,26,34,0.38)";
  ctx.fillRect(0, 0, W, H);
  label(ctx, "DUSK STRAIT", W / 2, 92, 76, "#fff7e8", "center", "bold");
  label(ctx, "L A N T E R N   R U N", W / 2, 148, 30, "#ffb454", "center", "bold");
  label(
    ctx,
    "Fly the evening mail. Thread every village lantern ring, gather the satchels, land before dark.",
    W / 2, 190, 19, "#fdf3df", "center",
  );

  ROUTES.forEach((route, i) => {
    const x = 110 + i * 372;
    const y = 238;
    const w = 336;
    const h = 252;
    state.buttons.push({ x, y, w, h, action: () => startRoute(i) });
    panel(ctx, x, y, w, h, 0.78);
    label(ctx, `ROUTE ${i + 1}`, x + 26, y + 36, 15, "#ffb454", "left", "bold");
    label(ctx, route.name, x + 26, y + 72, 31, "#fff7e8", "left", "bold");
    label(ctx, route.subtitle, x + 26, y + 102, 17, "#f4d9ae", "left");
    wrapText(route.blurb, x + 26, y + 134, w - 52, 18, "#fdf3df", 24);
    const meta = `${route.rings} rings  ·  wind ${route.wind < 1 ? "light" : route.wind < 1.8 ? "fresh" : "strong"}  ·  ${route.storms} storm${route.storms === 1 ? "" : "s"}`;
    label(ctx, meta, x + 26, y + h - 52, 15, "#8fd0e8", "left");
    const best = bestScore(i);
    label(
      ctx,
      best ? `Best score ${best.toLocaleString("en-GB")}` : "Not flown yet",
      x + 26, y + h - 30, 15, best ? "#7fd8a4" : "#cbb691",
      "left",
    );
  });

  panel(ctx, W / 2 - 470, 528, 940, 168, 0.72);
  label(ctx, "HOW TO FLY", W / 2, 558, 18, "#ffb454", "center", "bold");
  const lines = [
    "A / D or Left / Right: bank and turn      Up / Down: climb and descend      W / S: throttle",
    "Shift: boost (thirsty)      Space: brake      Hold mouse and drag: steer      P: pause      M: mute",
    "Thread the coral ring, then follow the compass bug. Land slow, level and aligned with the strip.",
  ];
  lines.forEach((line, i) => {
    label(ctx, line, W / 2, 594 + i * 32, 18, "#fdf3df", "center");
  });
  label(ctx, "Press 1, 2 or 3, or click a route card, to take off.", W / 2, 736, 18, "#ffd9a0", "center");
}

function wrapText(text, x, y, maxWidth, size, colour, lineHeight) {
  ctx.font = `${size}px Georgia, "Times New Roman", serif`;
  const words = text.split(" ");
  let line = "";
  let yy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      label(ctx, line, x, yy, size, colour, "left");
      line = word;
      yy += lineHeight;
    } else {
      line = trial;
    }
  }
  if (line) label(ctx, line, x, yy, size, colour, "left");
  return yy;
}

function drawPause() {
  ctx.fillStyle = "rgba(5,26,34,0.55)";
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 300, 210, 600, 380, 0.9);
  label(ctx, "Paused over the strait", W / 2, 268, 36, "#fff7e8", "center", "bold");
  label(ctx, "The lanterns will wait. The light will not, but it is polite about it.", W / 2, 310, 17, "#f4d9ae", "center");
  button(W / 2 - 190, 352, 380, 56, "Keep flying  (P)", () => { state.screen = "fly"; }, true);
  button(W / 2 - 190, 428, 380, 56, "Restart this route  (R)", () => startRoute(state.routeIndex), false);
  button(W / 2 - 190, 504, 380, 56, "Back to the chart table  (T)", () => toTitle(), false);
}

function drawEnd() {
  const won = state.screen === "win";
  ctx.fillStyle = won ? "rgba(5,34,30,0.45)" : "rgba(40,14,10,0.5)";
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 360, 128, 720, 520, 0.92);
  if (won) {
    label(ctx, "The mail is home", W / 2, 192, 44, "#fff7e8", "center", "bold");
    label(ctx, `A smooth arrival at Ujung Pelita. Grade ${state.grade}`, W / 2, 236, 20, "#7fd8a4", "center", "bold");
  } else {
    label(ctx, "Down in the dusk", W / 2, 192, 44, "#fff7e8", "center", "bold");
    wrapText(state.crashReason, W / 2 - 300, 238, 600, 19, "#f4d9ae", 26);
  }
  const rows = [
    ["Lantern rings lit", `${state.nextRing} / ${state.world.rings.length}`],
    ["Dead-centre rings", String(state.ringsPerfect)],
    ["Best combo", `x${Math.max(1, state.bestCombo)}`],
    ["Mail satchels", String(state.satchelsGot)],
    ["Time aloft", `${Math.floor(state.elapsed / 60)}:${String(Math.floor(state.elapsed % 60)).padStart(2, "0")}`],
  ];
  if (won && state.landing) {
    rows.push(["Landing bonus", `+${(1500 + state.landing.timeBonus + state.landing.fuelBonus + state.landing.hullBonus).toLocaleString("en-GB")}`]);
  }
  rows.forEach(([name, value], i) => {
    const y = 300 + i * 38;
    label(ctx, name, W / 2 - 280, y, 19, "#f4d9ae", "left");
    label(ctx, value, W / 2 + 280, y, 19, "#fdf3df", "right", "bold");
  });
  const scoreY = 300 + rows.length * 38 + 16;
  label(ctx, `Score  ${state.score.toLocaleString("en-GB")}`, W / 2, scoreY, 34, "#ffb454", "center", "bold");
  button(W / 2 - 330, 556, 320, 58, won ? "Fly it again  (R)" : "Try again  (R)", () => startRoute(state.routeIndex), true);
  button(W / 2 + 10, 556, 320, 58, "Chart table  (Esc)", () => toTitle(), false);
}

function drawHelp() {
  panel(ctx, W / 2 - 340, 150, 680, 330, 0.92);
  label(ctx, "Flying the mail plane", W / 2, 196, 30, "#fff7e8", "center", "bold");
  const lines = [
    "Bank with A/D to turn. The compass bug marks your next ring.",
    "Climb and descend with Up/Down. Watch the horizon ball, left.",
    "W/S works the throttle. Slow flight stalls: nose down, add power.",
    "Shift boosts and drinks fuel. Space brakes for the landing.",
    "Storm pillars shake the hull apart. Bird flocks bite. Villages",
    "refill a little fuel each time you light their ring.",
    "Land under 165 km/h, gently, level, aligned with the strip.",
  ];
  lines.forEach((line, i) => {
    label(ctx, line, W / 2, 244 + i * 30, 18, "#fdf3df", "center");
  });
  label(ctx, "Press H to close", W / 2, 462, 16, "#ffb454", "center", "bold");
}

function toTitle() {
  state.screen = "title";
  state.world = buildRoute(ROUTES[0]);
  state.plane = freshPlane();
  state.nextRing = 0;
  state.phase = "rings";
  state.particles = [];
  updateTarget();
  audio.update(0, 0, false);
}

// ---------- Screenshot staging ----------
// ?shot=cover | title | storm | landing stages exact moments so the
// entry screenshots are real renders of the game at its best.

function stageShot() {
  if (shot === "title") {
    toTitle();
    state.plane.y = 185;
    state.plane.z = -140;
    state.nextRing = 0;
    updateTarget();
    return;
  }
  if (shot === "storm") {
    startRoute(2);
    const ring = state.world.rings[7];
    state.nextRing = 7;
    state.world.rings.forEach((r, i) => { r.done = i < 7; });
    state.plane.x = ring.x - Math.sin(ring.heading) * 620 + Math.cos(ring.heading) * 110;
    state.plane.z = ring.z - Math.cos(ring.heading) * 620 - Math.sin(ring.heading) * 110;
    state.plane.y = ring.y - 34;
    state.plane.heading = ring.heading - 0.17;
    state.plane.roll = 0.34;
    state.plane.pitch = 0.04;
    state.plane.speed = 52;
    state.score = 4850;
    state.combo = 4;
    state.elapsed = 96;
    state.fuel = 63;
    updateTarget();
    showBanner("Puncak Berapi", "Storm pillars ahead. Thread the coral ring.", 30);
    return;
  }
  if (shot === "landing") {
    startRoute(0);
    state.nextRing = state.world.rings.length;
    state.world.rings.forEach((r) => { r.done = true; });
    state.phase = "landing";
    const rw = state.world.runway;
    state.plane.x = rw.x - Math.sin(rw.heading) * 780 + Math.cos(rw.heading) * 270;
    state.plane.z = rw.z - Math.cos(rw.heading) * 780 - Math.sin(rw.heading) * 270;
    state.plane.y = 190;
    state.plane.heading = rw.heading - 0.33;
    state.plane.pitch = -0.07;
    state.plane.roll = 0.05;
    state.plane.speed = 38;
    state.plane.throttle = 0.34;
    state.score = 6210;
    state.elapsed = 154;
    state.fuel = 41;
    updateTarget();
    showBanner("Every lantern lit", "Final approach to Ujung Pelita. Slow, level, aligned.", 30);
    return;
  }
  // Default cover: banking toward a coral ring over the strait.
  startRoute(0);
  const ring = state.world.rings[2];
  state.nextRing = 2;
  state.world.rings[0].done = true;
  state.world.rings[1].done = true;
  state.plane.x = ring.x - Math.sin(ring.heading) * 480 + Math.cos(ring.heading) * 95;
  state.plane.z = ring.z - Math.cos(ring.heading) * 480 - Math.sin(ring.heading) * 95;
  state.plane.y = ring.y - 24;
  state.plane.heading = ring.heading - 0.19;
  state.plane.roll = -0.38;
  state.plane.pitch = 0.05;
  state.plane.speed = 54;
  state.plane.throttle = 0.78;
  state.score = 1740;
  state.combo = 3;
  state.elapsed = 47;
  state.fuel = 82;
  updateTarget();
  showBanner(`${ring.village} ahead`, "Thread the coral lantern ring", 30);
}

// ---------- Input ----------

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
    event.preventDefault();
  }
  keys.add(key === "shift" ? "shift" : key);
  audio.ensure();
  if (state.screen === "title") {
    if (key === "1" || key === "2" || key === "3") startRoute(Number(key) - 1);
    if (key === "enter") startRoute(0);
  } else if (state.screen === "fly") {
    if (key === "p" || key === "escape") {
      state.screen = "pause";
      audio.update(0, 0, false);
    }
    if (key === "h") state.help = !state.help;
    if (key === "r") startRoute(state.routeIndex);
  } else if (state.screen === "pause") {
    if (key === "p" || key === "escape" || key === "enter") state.screen = "fly";
    if (key === "r") startRoute(state.routeIndex);
    if (key === "t") toTitle();
  } else if (state.screen === "crash" || state.screen === "win") {
    if (key === "r" || key === "enter") startRoute(state.routeIndex);
    if (key === "escape") toTitle();
  }
  if (key === "m") {
    const muted = audio.toggleMute();
    showBanner(muted ? "Sound off" : "Sound on", "", 1.2);
  }
});

window.addEventListener("keyup", (event) => {
  keys.delete(event.key.toLowerCase());
});

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * W,
    y: ((event.clientY - rect.top) / rect.height) * H,
  };
}

canvas.addEventListener("pointerdown", (event) => {
  audio.ensure();
  canvas.focus();
  const pos = canvasPos(event);
  for (const btn of state.buttons) {
    if (pos.x >= btn.x && pos.x <= btn.x + btn.w && pos.y >= btn.y && pos.y <= btn.y + btn.h) {
      audio.click();
      btn.action();
      return;
    }
  }
  if (state.screen === "fly") {
    mouseSteer = { x: 0, y: 0, startX: pos.x, startY: pos.y };
    canvas.setPointerCapture(event.pointerId);
  }
});

canvas.addEventListener("pointermove", (event) => {
  if (!mouseSteer) return;
  const pos = canvasPos(event);
  mouseSteer.x = Math.max(-1, Math.min(1, (pos.x - mouseSteer.startX) / 180));
  mouseSteer.y = Math.max(-1, Math.min(1, (pos.y - mouseSteer.startY) / 160));
});

function endSteer() { mouseSteer = null; }
canvas.addEventListener("pointerup", endSteer);
canvas.addEventListener("pointercancel", endSteer);

// ---------- Main loop ----------

toTitle();
if (shot) stageShot();
state.time = shot ? 12.4 : 0;

let lastStamp = performance.now();
function frame(stamp) {
  const dt = Math.min(0.05, (stamp - lastStamp) / 1000);
  lastStamp = stamp;
  state.time += dt;
  state.buttons = [];

  if (state.screen === "title") {
    updateDemo(dt);
    updateParticles(dt);
  } else if (state.screen === "fly") {
    if (!shot) updateFlight(dt);
    updateParticles(dt);
  } else if (state.screen === "crash" || state.screen === "win") {
    updateParticles(dt);
  }
  state.shake = Math.max(0, state.shake - dt * 1.8);

  ctx.save();
  if (state.shake > 0.02) {
    const s = state.shake * 9;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawWorld(ctx, state);
  drawPlane(ctx, state.plane, state.time);
  ctx.restore();

  if (state.screen === "title") {
    drawTitle();
  } else {
    drawHUD(ctx, state);
    if (state.screen === "pause") drawPause();
    if (state.screen === "crash" || state.screen === "win") drawEnd();
    if (state.help && state.screen === "fly") drawHelp();
  }

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
