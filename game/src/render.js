// render.js — the chase camera and everything it sees: gradient sky and sun,
// a projected heightfield valley with river, town and coast, the home runway,
// glowing courier rings, and Pepper's red prop plane drawn as a detailed
// vector sprite. Canvas 2D only; the world maths lives in world.js.
import {
  HANGARS, LIGHTHOUSE, RUNWAY, TOWER, TOWN, TURBINES,
  clamp, hash2, isWater, lerp, riverX, terrainHeight,
} from './world.js';
import { RING_RADIUS, gateFrame } from './flight.js';

export class Camera {
  constructor(width, height) { this.w = width; this.h = height; }

  // Sit behind and above the aircraft, looking along its heading with a
  // little of its pitch, so the horizon rolls as the pilot banks.
  follow(flight, cockpit) {
    const back = cockpit ? 2 : 42;
    const up = cockpit ? 3.4 : 9.5;
    const sh = Math.sin(flight.heading), ch = Math.cos(flight.heading);
    this.x = flight.x - sh * back;
    this.y = flight.y + up;
    this.z = flight.z - ch * back;
    this.heading = flight.heading;
    this.pitch = flight.pitch * 0.55 - (cockpit ? 0.02 : 0.065);
    this.roll = flight.roll;
    this.focal = this.h * 1.18;
    const cp = Math.cos(this.pitch);
    this.f = [sh * cp, Math.sin(this.pitch), ch * cp];
    this.r = [ch, 0, -sh];
    this.u = [
      this.f[1] * this.r[2] - this.f[2] * this.r[1],
      this.f[2] * this.r[0] - this.f[0] * this.r[2],
      this.f[0] * this.r[1] - this.f[1] * this.r[0],
    ];
  }

  // World point -> screen point, or null behind the camera.
  project(x, y, z) {
    const dx = x - this.x, dy = y - this.y, dz = z - this.z;
    const cz = dx * this.f[0] + dy * this.f[1] + dz * this.f[2];
    if (cz < 4) return null;
    let sx = (dx * this.r[0] + dy * this.r[1] + dz * this.r[2]) / cz * this.focal;
    let sy = -(dx * this.u[0] + dy * this.u[1] + dz * this.u[2]) / cz * this.focal;
    const roll = -this.roll * 0.52;
    const cos = Math.cos(roll), sin = Math.sin(roll);
    const rx = sx * cos - sy * sin, ry = sx * sin + sy * cos;
    return { x: this.w / 2 + rx, y: this.h * 0.54 + ry, z: cz, s: this.focal / cz };
  }
}

function hexRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
const rgbCache = new Map();
function shade(hex, factor, fogHex, fogT) {
  const key = hex + fogHex;
  let pair = rgbCache.get(key);
  if (!pair) { pair = [hexRgb(hex), hexRgb(fogHex)]; rgbCache.set(key, pair); }
  const [c, f] = pair;
  const r = Math.round(lerp(clamp(c[0] * factor, 0, 255), f[0], fogT));
  const g = Math.round(lerp(clamp(c[1] * factor, 0, 255), f[1], fogT));
  const b = Math.round(lerp(clamp(c[2] * factor, 0, 255), f[2], fogT));
  return `rgb(${r},${g},${b})`;
}

export function drawSky(ctx, cam, palette, time) {
  const { w, h } = cam;
  const grad = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  grad.addColorStop(0, palette.skyTop);
  grad.addColorStop(0.55, palette.skyMid);
  grad.addColorStop(1, palette.skyLow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  // The sun, placed by azimuth relative to the heading, with a soft halo.
  let rel = palette.sunAzimuth - cam.heading;
  rel = Math.atan2(Math.sin(rel), Math.cos(rel));
  if (Math.abs(rel) < 1.25) {
    const sx = w / 2 + Math.tan(rel) * cam.focal;
    const sy = h * 0.54 - Math.tan(palette.sunHeight - cam.pitch) * cam.focal;
    const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, 240);
    halo.addColorStop(0, palette.sun);
    halo.addColorStop(0.18, palette.sun + '88');
    halo.addColorStop(1, palette.sun + '00');
    ctx.fillStyle = halo;
    ctx.fillRect(sx - 240, sy - 240, 480, 480);
    ctx.beginPath(); ctx.arc(sx, sy, 26, 0, Math.PI * 2);
    ctx.fillStyle = '#fff8e6'; ctx.fill();
  }
  // Early stars when the palette is dusk-dark.
  if (palette.ambient < 0.85) {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 90; i++) {
      const x = hash2(i, 77) * w, y = hash2(i, 78) * h * 0.34;
      const tw = 0.5 + 0.5 * Math.sin(time * 2 + i);
      ctx.globalAlpha = 0.25 + 0.55 * tw;
      ctx.fillRect(x, y, 1.8, 1.8);
    }
    ctx.globalAlpha = 1;
  }
}

function mixHex(a, b, t) {
  const ca = hexRgb(a), cb = hexRgb(b);
  return '#' + ca.map((v, i) => Math.round(lerp(v, cb[i], t)).toString(16).padStart(2, '0')).join('');
}

function biomeColor(palette, x, z, h, slope, noise) {
  if (isWater(x, z, h)) return palette.water;
  if (h > 300) return palette.snow;
  if (h > 205 || slope > 0.62) return palette.rock;
  if (Math.abs(x) < 300 && z > -460 && z < 860) return mixHex(palette.grassDry, palette.grass, 0.45);
  if (h < 7) return palette.sand;
  const meadow = mixHex(palette.grass, palette.grassDry, clamp((noise - 0.25) * 1.5, 0, 1));
  if (noise > 0.66 && h > 26) return mixHex(meadow, palette.forest, clamp((noise - 0.66) * 2.6, 0, 0.85));
  return meadow;
}

export function drawTerrain(ctx, cam, flight, palette, time) {
  const cell = 82, range = 3400;
  const cx0 = Math.round(flight.x / cell), cz0 = Math.round(flight.z / cell);
  const span = Math.ceil(range / cell);
  const heights = new Map();
  const heightAt = (ix, iz) => {
    const key = ix + ':' + iz;
    let v = heights.get(key);
    if (v === undefined) { v = terrainHeight(ix * cell, iz * cell); heights.set(key, v); }
    return v;
  };
  const cells = [];
  for (let iz = cz0 - span; iz < cz0 + span; iz++) {
    for (let ix = cx0 - span; ix < cx0 + span; ix++) {
      const wx = ix * cell, wz = iz * cell;
      const dx = wx - flight.x, dz = wz - flight.z;
      if (dx * dx + dz * dz > range * range) continue;
      const h00 = heightAt(ix, iz), h10 = heightAt(ix + 1, iz);
      const h01 = heightAt(ix, iz + 1), h11 = heightAt(ix + 1, iz + 1);
      const avg = (h00 + h10 + h01 + h11) / 4;
      const mid = cam.project(wx + cell / 2, avg, wz + cell / 2);
      if (!mid || mid.x < -320 || mid.x > cam.w + 320 || mid.y < -320 || mid.y > cam.h + 420) continue;
      cells.push({ ix, iz, wx, wz, h00, h10, h01, h11, avg, depth: mid.z });
    }
  }
  cells.sort((a, b) => b.depth - a.depth);
  const sunX = Math.sin(palette.sunAzimuth), sunZ = Math.cos(palette.sunAzimuth);
  for (const c of cells) {
    const water = isWater(c.wx + cell / 2, c.wz + cell / 2, c.avg);
    const lift = water ? 4.2 : 0;
    const pts = [
      cam.project(c.wx, (water ? lift : c.h00), c.wz),
      cam.project(c.wx + cell, (water ? lift : c.h10), c.wz),
      cam.project(c.wx + cell, (water ? lift : c.h11), c.wz + cell),
      cam.project(c.wx, (water ? lift : c.h01), c.wz + cell),
    ];
    if (pts.some((p) => !p)) continue;
    const slope = Math.max(Math.abs(c.h10 - c.h00), Math.abs(c.h01 - c.h00)) / cell;
    const noise = hash2(Math.floor(c.ix / 3), Math.floor(c.iz / 3)) * 0.82
      + hash2(c.ix * 3, c.iz * 3) * 0.18;
    let base = biomeColor(palette, c.wx + cell / 2, c.wz + cell / 2, c.avg, slope, noise);
    if (water && hash2(c.ix + Math.floor(time * 1.4), c.iz) > 0.86) base = palette.waterSparkle;
    const gradX = (c.h10 + c.h11 - c.h00 - c.h01) / (2 * cell);
    const gradZ = (c.h01 + c.h11 - c.h00 - c.h10) / (2 * cell);
    const lit = water ? 1 : clamp(0.82 + (gradX * sunX + gradZ * sunZ) * 0.55, 0.55, 1.22);
    const fogT = clamp((c.depth - 500) / 2600, 0, 0.92);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = shade(base, lit * palette.ambient + (1 - palette.ambient) * 0.35, palette.fog, fogT);
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
}

function poly(ctx, pts, fill) {
  if (pts.some((p) => !p)) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

// A simple building: two walls and a roof, enough to read as a town.
function drawBox(ctx, cam, x, z, w, d, h, wall, roof, palette, depth) {
  const ground = terrainHeight(x, z);
  const y0 = ground, y1 = ground + h;
  const c = [
    [x - w / 2, z - d / 2], [x + w / 2, z - d / 2],
    [x + w / 2, z + d / 2], [x - w / 2, z + d / 2],
  ];
  const fogT = clamp((depth - 700) / 2900, 0, 0.85);
  for (let i = 0; i < 4; i++) {
    const a = c[i], b = c[(i + 1) % 4];
    const mx = (a[0] + b[0]) / 2 - x, mz = (a[1] + b[1]) / 2 - z;
    if (mx * (cam.x - x) + mz * (cam.z - z) <= 0) continue;
    poly(ctx, [
      cam.project(a[0], y0, a[1]), cam.project(b[0], y0, b[1]),
      cam.project(b[0], y1, b[1]), cam.project(a[0], y1, a[1]),
    ], shade(wall, (i % 2 ? 0.78 : 1.0) * palette.ambient + 0.12, palette.fog, fogT));
  }
  poly(ctx, c.map(([px, pz]) => cam.project(px, y1, pz)),
    shade(roof, palette.ambient + 0.1, palette.fog, fogT));
  // Lit windows at dusk sell the town.
  if (palette.ambient < 0.85 && depth < 1500) {
    ctx.fillStyle = 'rgba(255,205,120,0.95)';
    const seed = Math.floor(x * 0.37 + z * 0.73);
    for (let i = 0; i < 5; i++) {
      const wx = x - w / 2 + hash2(seed, i) * w;
      const wy = y0 + 3 + hash2(seed, i + 9) * (h - 6);
      const p = cam.project(wx, wy, z + d / 2 + 0.4);
      if (p) ctx.fillRect(p.x, p.y, Math.max(1.4, p.s * 2.2), Math.max(1.4, p.s * 2.8));
    }
  }
}

export function drawLandmarks(ctx, cam, flight, palette, time) {
  const items = [];
  const push = (x, z, draw) => {
    const p = cam.project(x, terrainHeight(x, z), z);
    if (p && p.z < 3200 && p.x > -260 && p.x < cam.w + 260) items.push({ depth: p.z, draw });
  };
  // Trees and town houses from the deterministic hash field.
  const step = 150;
  const ix0 = Math.round(flight.x / step), iz0 = Math.round(flight.z / step);
  for (let iz = iz0 - 13; iz < iz0 + 13; iz++) {
    for (let ix = ix0 - 13; ix < ix0 + 13; ix++) {
      const wx = ix * step + hash2(ix, iz) * 90;
      const wz = iz * step + hash2(iz, ix) * 90;
      const h = terrainHeight(wx, wz);
      const inTown = Math.hypot(wx - TOWN.x, wz - TOWN.z) < TOWN.radius;
      if (inTown && hash2(ix * 7, iz * 7) > 0.32 && h > 6) {
        const bh = 16 + hash2(ix, iz * 5) * 42;
        const walls = ['#d8c6a5', '#c9a189', '#aebfd0', '#e3d7c2', '#b98d6b'];
        const wall = walls[Math.floor(hash2(iz, ix * 3) * walls.length)];
        push(wx, wz, (depth) => drawBox(ctx, cam, wx, wz, 34, 30, bh, wall, '#6e4a3a', palette, depth));
      } else if (h > 24 && h < 215 && hash2(ix * 11, iz * 11) > 0.42
        && Math.abs(wx - riverX(wz)) > 130 && Math.abs(wx) > 130) {
        push(wx, wz, (depth) => {
          const base = cam.project(wx, h, wz);
          const top = cam.project(wx, h + 24, wz);
          if (!base || !top) return;
          const fogT = clamp((depth - 700) / 2900, 0, 0.85);
          const half = Math.max(1.5, base.s * 8.5);
          ctx.beginPath();
          ctx.moveTo(base.x - half, base.y);
          ctx.lineTo(top.x, top.y);
          ctx.lineTo(base.x + half, base.y);
          ctx.closePath();
          ctx.fillStyle = shade(palette.forest, palette.ambient + 0.05, palette.fog, fogT);
          ctx.fill();
        });
      }
    }
  }
  for (const hangar of HANGARS) {
    push(hangar.x, hangar.z, (depth) =>
      drawBox(ctx, cam, hangar.x, hangar.z, hangar.w, hangar.d, hangar.h, hangar.tone, '#54453c', palette, depth));
  }
  push(TOWER.x, TOWER.z, (depth) => {
    drawBox(ctx, cam, TOWER.x, TOWER.z, 16, 16, TOWER.h, '#d9d2c2', '#3c4c5e', palette, depth);
    const cab = cam.project(TOWER.x, terrainHeight(TOWER.x, TOWER.z) + TOWER.h + 5, TOWER.z);
    if (cab) {
      ctx.fillStyle = palette.ambient < 0.85 ? '#ffd98a' : '#9fd4e8';
      const s = Math.max(3, cab.s * 13);
      ctx.fillRect(cab.x - s / 2, cab.y - s / 2, s, s * 0.7);
    }
  });
  push(LIGHTHOUSE.x, LIGHTHOUSE.z, () => {
    const gy = Math.max(terrainHeight(LIGHTHOUSE.x, LIGHTHOUSE.z), 4);
    for (let i = 0; i < 5; i++) {
      const a = cam.project(LIGHTHOUSE.x, gy + i * 13, LIGHTHOUSE.z);
      const b = cam.project(LIGHTHOUSE.x, gy + (i + 1) * 13, LIGHTHOUSE.z);
      if (!a || !b) return;
      ctx.strokeStyle = i % 2 ? '#c33d2e' : '#f2ead8';
      ctx.lineWidth = Math.max(2, a.s * (15 - i * 1.6));
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    const lamp = cam.project(LIGHTHOUSE.x, gy + 69, LIGHTHOUSE.z);
    if (lamp) {
      const glow = ctx.createRadialGradient(lamp.x, lamp.y, 1, lamp.x, lamp.y, 46);
      glow.addColorStop(0, 'rgba(255,236,170,0.95)');
      glow.addColorStop(1, 'rgba(255,236,170,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(lamp.x - 46, lamp.y - 46, 92, 92);
    }
  });
  for (const [tx, tz] of TURBINES) {
    push(tx, tz, () => {
      const gy = terrainHeight(tx, tz);
      const base = cam.project(tx, gy, tz);
      const hub = cam.project(tx, gy + 86, tz);
      if (!base || !hub) return;
      ctx.strokeStyle = '#e8ecf0';
      ctx.lineWidth = Math.max(1.4, base.s * 3.4);
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(hub.x, hub.y); ctx.stroke();
      const blade = Math.max(6, hub.s * 44);
      ctx.lineWidth = Math.max(1.2, hub.s * 3);
      for (let i = 0; i < 3; i++) {
        const a = time * 1.7 + i * Math.PI * 2 / 3 + tx * 0.01;
        ctx.beginPath();
        ctx.moveTo(hub.x, hub.y);
        ctx.lineTo(hub.x + Math.cos(a) * blade, hub.y + Math.sin(a) * blade);
        ctx.stroke();
      }
    });
  }
  items.sort((a, b) => b.depth - a.depth);
  for (const item of items) item.draw(item.depth);
}

export function drawRunway(ctx, cam, palette, time, finalApproach) {
  const { x, zNear, zFar, halfWidth } = RUNWAY;
  const y = 0.6;
  for (let z = zNear; z < zFar; z += 68) {
    const z2 = Math.min(z + 68, zFar);
    poly(ctx, [
      cam.project(x - halfWidth - 7, y, z), cam.project(x + halfWidth + 7, y, z),
      cam.project(x + halfWidth + 7, y, z2), cam.project(x - halfWidth - 7, y, z2),
    ], shade('#8a9a5b', palette.ambient, palette.fog, 0.1));
    poly(ctx, [
      cam.project(x - halfWidth, y + 0.2, z), cam.project(x + halfWidth, y + 0.2, z),
      cam.project(x + halfWidth, y + 0.2, z2), cam.project(x - halfWidth, y + 0.2, z2),
    ], shade('#3a3f47', palette.ambient + 0.08, palette.fog, 0.05));
  }
  // Threshold piano keys and centreline dashes.
  ctx.fillStyle = 'rgba(245,245,240,0.92)';
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    poly(ctx, [
      cam.project(x + i * 4.2 - 1.1, y + 0.4, zNear + 26), cam.project(x + i * 4.2 + 1.1, y + 0.4, zNear + 26),
      cam.project(x + i * 4.2 + 1.1, y + 0.4, zNear + 72), cam.project(x + i * 4.2 - 1.1, y + 0.4, zNear + 72),
    ], 'rgba(245,245,240,0.92)');
  }
  for (let z = zNear + 110; z < zFar - 40; z += 64) {
    poly(ctx, [
      cam.project(x - 0.8, y + 0.4, z), cam.project(x + 0.8, y + 0.4, z),
      cam.project(x + 0.8, y + 0.4, z + 34), cam.project(x - 0.8, y + 0.4, z + 34),
    ], 'rgba(245,245,240,0.85)');
  }
  // Edge lights, brighter on final approach; PAPI beside the threshold.
  const blink = 0.72 + 0.28 * Math.sin(time * 4);
  for (let z = zNear; z <= zFar; z += 82) {
    for (const side of [-1, 1]) {
      const p = cam.project(x + side * (halfWidth + 3), y + 1.6, z);
      if (!p) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, clamp(p.s * 2.4, 1.2, 5) * (finalApproach ? 1.5 : 1), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,214,120,${blink})`;
      ctx.fill();
    }
  }
  for (let i = 0; i < 4; i++) {
    const p = cam.project(x - halfWidth - 12 - i * 5, y + 2, zNear + 120);
    if (!p) continue;
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.s * 2.6, 1.4, 5.5), 0, Math.PI * 2);
    ctx.fillStyle = i < 2 ? '#ffffff' : '#ff5040';
    ctx.fill();
  }
}

export function drawRings(ctx, cam, flight, time) {
  const rings = flight.mission.rings;
  for (let i = Math.min(rings.length - 1, flight.ringIndex + 1); i >= flight.ringIndex; i--) {
    const g = gateFrame(flight, i);
    const isNext = i === flight.ringIndex;
    const done = i < flight.ringIndex;
    const centre = cam.project(g.x, g.y, g.z);
    if (!centre || centre.z > 5200) continue;
    // Ring plane: horizontal axis across the course, vertical axis up.
    const ax = g.nz, az = -g.nx;
    const pts = [];
    for (let k = 0; k <= 40; k++) {
      const a = k / 40 * Math.PI * 2;
      const px = g.x + ax * Math.cos(a) * RING_RADIUS;
      const pz = g.z + az * Math.cos(a) * RING_RADIUS;
      const py = g.y + Math.sin(a) * RING_RADIUS;
      pts.push(cam.project(px, py, pz));
    }
    if (pts.some((p) => !p)) continue;
    const pulse = isNext ? 0.75 + 0.25 * Math.sin(time * 5) : 1;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    if (isNext) {
      ctx.fillStyle = `rgba(255,196,64,${0.10 * pulse})`;
      ctx.fill();
    }
    ctx.lineWidth = clamp(centre.s * (isNext ? 7.5 : 4.5), 1.6, 15);
    ctx.strokeStyle = done ? 'rgba(110,220,150,0.4)'
      : isNext ? `rgba(255,196,64,${pulse})` : 'rgba(110,210,240,0.55)';
    ctx.shadowColor = isNext ? 'rgba(255,180,40,0.9)' : 'transparent';
    ctx.shadowBlur = isNext ? 22 : 0;
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Chevrons on the next ring point the way through.
    if (isNext && centre.z < 2400) {
      ctx.fillStyle = 'rgba(255,220,130,0.95)';
      const s = clamp(centre.s * 13, 5, 26);
      for (const dy of [-1.7, 0, 1.7]) {
        const cy = centre.y + dy * s * 0.62 + Math.sin(time * 5) * 3;
        ctx.beginPath();
        ctx.moveTo(centre.x - s, cy - s * 0.42);
        ctx.lineTo(centre.x, cy + s * 0.34);
        ctx.lineTo(centre.x + s, cy - s * 0.42);
        ctx.lineTo(centre.x + s, cy - s * 0.05);
        ctx.lineTo(centre.x, cy + s * 0.72);
        ctx.lineTo(centre.x - s, cy - s * 0.05);
        ctx.closePath(); ctx.fill();
      }
      // A light column so the gate reads from far off.
      const ground = cam.project(g.x, terrainHeight(g.x, g.z), g.z);
      if (ground) {
        const grad = ctx.createLinearGradient(0, centre.y, 0, ground.y);
        grad.addColorStop(0, 'rgba(255,205,90,0.34)');
        grad.addColorStop(1, 'rgba(255,205,90,0)');
        ctx.fillStyle = grad;
        const wdt = clamp(centre.s * 9, 2, 26);
        ctx.fillRect(centre.x - wdt / 2, centre.y, wdt, ground.y - centre.y);
      }
    }
  }
}

export function drawClouds(ctx, cam, flight, palette, time) {
  const step = 950;
  const ix0 = Math.round(flight.x / step), iz0 = Math.round(flight.z / step);
  const puffs = [];
  for (let iz = iz0 - 4; iz < iz0 + 4; iz++) {
    for (let ix = ix0 - 4; ix < ix0 + 4; ix++) {
      if (hash2(ix * 13, iz * 13) < 0.42) continue;
      const wx = ix * step + hash2(ix, iz) * 500 + time * 6;
      const wz = iz * step + hash2(iz, ix) * 500;
      const wy = 540 + hash2(ix * 3, iz * 3) * 260;
      const p = cam.project(wx, wy, wz);
      if (p && p.z < 6500) puffs.push({ p, seed: ix * 31 + iz });
    }
  }
  puffs.sort((a, b) => b.p.z - a.p.z);
  ctx.fillStyle = palette.cloud;
  for (const { p, seed } of puffs) {
    const base = clamp(p.s * 150, 14, 230);
    for (let i = 0; i < 6; i++) {
      const ox = (hash2(seed, i) - 0.5) * base * 1.7;
      const oy = (hash2(seed, i + 20) - 0.5) * base * 0.34;
      const r = base * (0.34 + hash2(seed, i + 40) * 0.3);
      ctx.beginPath();
      ctx.ellipse(p.x + ox, p.y + oy, r, r * 0.42, 0, 0, Math.PI * 2);
      ctx.globalAlpha = clamp(1.15 - p.z / 6500, 0.25, 0.9);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// Exhaust puffs and wingtip trails, aged in main.js's loop.
export class Particles {
  constructor() { this.list = []; }
  spawn(x, y, z, vx, vy, vz, life, size, colour) {
    if (this.list.length > 260) this.list.shift();
    this.list.push({ x, y, z, vx, vy, vz, life, age: 0, size, colour });
  }
  step(dt) {
    for (const p of this.list) {
      p.age += dt;
      p.x += p.vx * dt; p.y += p.vy * dt + dt * 2.2; p.z += p.vz * dt;
    }
    this.list = this.list.filter((p) => p.age < p.life);
  }
  draw(ctx, cam) {
    const sorted = [...this.list].sort((a, b) => {
      const da = (a.x - cam.x) ** 2 + (a.z - cam.z) ** 2;
      const db = (b.x - cam.x) ** 2 + (b.z - cam.z) ** 2;
      return db - da;
    });
    for (const p of sorted) {
      const s = cam.project(p.x, p.y, p.z);
      if (!s) continue;
      const t = p.age / p.life;
      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.max(1, s.s * p.size * (0.6 + t)), 0, Math.PI * 2);
      ctx.fillStyle = p.colour;
      ctx.globalAlpha = 0.34 * (1 - t);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
