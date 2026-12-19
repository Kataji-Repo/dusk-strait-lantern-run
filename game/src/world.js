// World data for Dusk Strait: Lantern Run.
//
// The fiction: you fly the evening mail in a little twin-float seaplane
// between island villages strung along a strait. Each village lights a
// paper lantern ring; thread the rings in order, pick up mail satchels
// drifting on marker buoys, mind the storm pillars and the bird flocks,
// and put the plane down on the lit runway at the far end before the
// fuel lamp starts blinking at you.
//
// Coordinates are metres in a flat world: x east, z north, y up.
// Everything here is deterministic from a seed so a route is the same
// every time it is flown, and so screenshots can stage exact moments.

export function mulberry(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const ROUTES = [
  {
    id: "selat",
    name: "Selat Senja",
    subtitle: "The Dusk Strait",
    blurb: "Eight lantern rings over calm water. Learn the plane, enjoy the light.",
    rings: 8,
    length: 5200,
    wind: 0.4,
    storms: 0,
    flocks: 1,
    fuel: 100,
    seed: 1912,
    dusk: 0.25,
  },
  {
    id: "karang",
    name: "Gugus Karang",
    subtitle: "The Coral Cluster",
    blurb: "Twelve rings threaded between reef islets, with a crosswind that has opinions.",
    rings: 12,
    length: 7600,
    wind: 1.4,
    storms: 2,
    flocks: 3,
    fuel: 100,
    seed: 4711,
    dusk: 0.55,
  },
  {
    id: "berapi",
    name: "Puncak Berapi",
    subtitle: "The Volcano Run",
    blurb: "Sixteen rings past a smoking cone, storm pillars, and the last of the light.",
    rings: 16,
    length: 9800,
    wind: 2.2,
    storms: 5,
    flocks: 5,
    fuel: 100,
    seed: 90210,
    dusk: 0.85,
  },
];

const VILLAGES = [
  "Kampung Layar", "Teluk Emas", "Pulau Kertas", "Batu Lampion",
  "Sungai Kecil", "Tanjung Angin", "Desa Perahu", "Karang Putih",
  "Muara Senja", "Bukit Garam", "Pantai Kaca", "Lembah Kabut",
  "Gugus Bintang", "Tepi Awan", "Kuala Damai", "Ujung Pelita",
];

// Build one route: a gently curving course of rings heading north,
// islands scattered either side (and occasionally uncomfortably close),
// satchels between rings, storm pillars, bird flocks, and a runway
// island at the end.
export function buildRoute(route) {
  const rand = mulberry(route.seed);
  const rings = [];
  let x = 0;
  let heading = 0; // radians, 0 = north
  let z = 0;
  for (let i = 0; i < route.rings; i++) {
    const leg = route.length / route.rings;
    heading += (rand() - 0.5) * 0.55;
    heading = Math.max(-0.7, Math.min(0.7, heading));
    x += Math.sin(heading) * leg;
    z += Math.cos(heading) * leg;
    const y = 90 + rand() * 190 + Math.sin(i * 1.7) * 45;
    rings.push({
      x, y: Math.max(55, y), z,
      r: 34 - Math.min(10, i * 0.6),
      heading,
      village: VILLAGES[i % VILLAGES.length],
      done: false,
      pulse: rand() * Math.PI * 2,
    });
  }

  // Runway island beyond the last ring, aligned with the final heading.
  const last = rings[rings.length - 1];
  const runway = {
    x: last.x + Math.sin(last.heading) * 900,
    z: last.z + Math.cos(last.heading) * 900,
    heading: last.heading,
    length: 660,
    width: 64,
  };

  const islands = [];
  const islandCount = 26 + route.rings;
  for (let i = 0; i < islandCount; i++) {
    const t = rand();
    const cz = -500 + t * (runway.z + 1400);
    const spread = (rand() - 0.5) * 5200;
    const nearCourse = Math.abs(spread) < 500;
    let ix = spread + Math.sin(cz * 0.0004) * 300;
    // Keep the runway approach and the ring line clear of stray islets:
    // terrain is a hazard you choose to flirt with, not a wall across
    // the final approach.
    if (Math.hypot(ix - runway.x, cz - runway.z) < 1950) {
      ix += ix < runway.x ? -1950 : 1950;
    }
    // Also clear the whole final-approach corridor, not just the strip.
    const apX = runway.x - Math.sin(runway.heading) * 1500;
    const apZ = runway.z - Math.cos(runway.heading) * 1500;
    const segX = runway.x - apX;
    const segZ = runway.z - apZ;
    const segT = Math.max(0, Math.min(1,
      ((ix - apX) * segX + (cz - apZ) * segZ) / (segX * segX + segZ * segZ)));
    const nearX = apX + segX * segT;
    const nearZ = apZ + segZ * segT;
    if (Math.hypot(ix - nearX, cz - nearZ) < 850) {
      ix += ix < nearX ? -1100 : 1100;
    }
    for (const ring of rings) {
      if (Math.hypot(ix - ring.x, cz - ring.z) < 430) {
        ix += ix < ring.x ? -620 : 620;
      }
    }
    islands.push({
      x: ix,
      z: cz,
      r: 220 + rand() * 620,
      h: nearCourse ? 26 + rand() * 60 : 40 + rand() * 240,
      hue: rand(),
      palms: 3 + Math.floor(rand() * 9),
      seed: Math.floor(rand() * 1e9),
    });
  }
  // The home island behind the start and the runway island itself.
  islands.push({ x: 0, z: -420, r: 520, h: 60, hue: 0.3, palms: 12, seed: 77 });
  islands.push({
    x: runway.x, z: runway.z, r: 760, h: 34, hue: 0.55, palms: 14, seed: 78,
  });
  if (route.id === "berapi") {
    // The volcano: one tall cone the course bends around.
    const mid = rings[Math.floor(rings.length / 2)];
    islands.push({
      x: mid.x + 950, z: mid.z + 300, r: 1050, h: 640,
      hue: 0.1, palms: 0, seed: 79, volcano: true,
    });
  }

  const satchels = [];
  for (let i = 0; i < rings.length - 1; i++) {
    if (rand() < 0.75) {
      const a = rings[i];
      const b = rings[i + 1];
      satchels.push({
        x: (a.x + b.x) / 2 + (rand() - 0.5) * 160,
        y: (a.y + b.y) / 2 + (rand() - 0.5) * 70,
        z: (a.z + b.z) / 2,
        taken: false,
        spin: rand() * Math.PI * 2,
      });
    }
  }

  const storms = [];
  for (let i = 0; i < route.storms; i++) {
    const ring = rings[2 + Math.floor(rand() * (rings.length - 3))];
    storms.push({
      x: ring.x + (rand() - 0.5) * 700,
      z: ring.z + (rand() - 0.5) * 500,
      r: 120 + rand() * 90,
      top: 520 + rand() * 260,
      seed: Math.floor(rand() * 1e9),
    });
  }

  const flocks = [];
  for (let i = 0; i < route.flocks; i++) {
    const ring = rings[Math.floor(rand() * rings.length)];
    flocks.push({
      cx: ring.x + (rand() - 0.5) * 500,
      cy: ring.y + 30 + rand() * 90,
      cz: ring.z + (rand() - 0.5) * 400,
      radius: 130 + rand() * 160,
      speed: 0.14 + rand() * 0.12,
      phase: rand() * Math.PI * 2,
      birds: 9 + Math.floor(rand() * 8),
    });
  }

  const clouds = [];
  for (let i = 0; i < 90; i++) {
    clouds.push({
      x: (rand() - 0.5) * 9000,
      y: 340 + rand() * 420,
      z: -800 + rand() * (runway.z + 2400),
      s: 140 + rand() * 340,
      drift: 2 + rand() * 5,
    });
  }

  return { route, rings, runway, islands, satchels, storms, flocks, clouds };
}

// Terrain height at a point, for collision and for the altimeter's
// ground readout. Islands are smooth cones with a flattened top.
export function groundHeight(world, x, z) {
  let h = 0;
  for (const isl of world.islands) {
    const dx = x - isl.x;
    const dz = z - isl.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < isl.r * isl.r) {
      const t = 1 - Math.sqrt(d2) / isl.r;
      const cone = isl.h * Math.pow(t, 1.35);
      if (cone > h) h = cone;
    }
  }
  return h;
}

export function headingName(rad) {
  const names = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const deg = ((rad * 180) / Math.PI % 360 + 360) % 360;
  return names[Math.round(deg / 45) % 8];
}

export function headingDeg(rad) {
  return Math.round(((rad * 180) / Math.PI % 360 + 360) % 360);
}
