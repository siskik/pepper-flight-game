// main.js — Pepper Sky Courier's boot and loop: input (mouse and keyboard),
// game states (menu, flying, paused, delivered), particles and banners, and
// the ?shot= poses the screenshots were taken from. Simulation lives in
// flight.js, drawing in render.js / aircraft.js / hud.js.
import { MISSIONS, clamp, terrainHeight } from './world.js';
import { createFlight, stepFlight } from './flight.js';
import {
  Camera, Particles, drawClouds, drawLandmarks, drawRings,
  drawRunway, drawSky, drawTerrain,
} from './render.js';
import { drawAircraft, drawCockpit } from './aircraft.js';
import {
  drawBanner, drawCompass, drawInstruments, drawMenu,
  drawObjective, drawPaused, drawResult,
} from './hud.js';
import { CourierAudio } from './audio.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const cam = new Camera(W, H);
const audio = new CourierAudio();
const particles = new Particles();
const params = new URLSearchParams(location.search);

let missionIndex = clamp(Number(params.get('mission') ?? 0) || 0, 0, MISSIONS.length - 1);
let flight = createFlight(missionIndex);
let state = 'menu'; // menu | fly | paused
let cockpit = false;
let banner = { text: '', until: 0 };
let time = 0;
let stallBeepAt = 0;

const keys = new Set();
const mouse = { x: 0, y: 0, active: false };

function showBanner(text, seconds = 1.8) {
  banner = { text, until: time + seconds };
}

function startSortie(index) {
  missionIndex = index;
  flight = createFlight(index);
  state = 'fly';
  particles.list.length = 0;
  showBanner(MISSIONS[index].name.toUpperCase(), 2.2);
  audio.ensure();
}

// Deterministic poses for screenshots and the menu backdrop: real renders of
// the same code the pilot flies, frozen mid-sortie.
function poseShot(n) {
  const poses = {
    1: { mission: 0, x: 800, y: 292, z: 2240, heading: 0.75, speed: 74, throttle: 0.8, ring: 2, hit: 2, score: 2850, fuel: 74, gear: false, roll: 0.34, pitch: 0.05, t: 64 },
    2: { mission: 0, x: 0, y: 36, z: -30, heading: 0.02, speed: 50, throttle: 1, ring: 0, hit: 0, score: 0, fuel: 97, gear: true, roll: 0.05, pitch: 0.14, t: 11 },
    3: { mission: 1, x: 1680, y: 315, z: 2380, heading: 0.74, speed: 78, throttle: 0.82, ring: 2, hit: 2, score: 3100, fuel: 68, gear: false, roll: -0.3, pitch: 0.03, t: 72 },
    4: { mission: 2, x: -55, y: 155, z: -880, heading: 0.07, speed: 43, throttle: 0.34, ring: 8, hit: 7, score: 9050, fuel: 31, gear: true, flaps: true, roll: 0.1, pitch: -0.05, t: 141 },
  };
  const p = poses[n] ?? poses[1];
  missionIndex = p.mission;
  flight = createFlight(p.mission);
  Object.assign(flight, {
    phase: 'fly', airborne: true, x: p.x, y: p.y, z: p.z,
    heading: p.heading, pitch: p.pitch, roll: p.roll, speed: p.speed,
    throttle: p.throttle, ringIndex: p.ring, ringsHit: p.hit,
    score: p.score, fuel: p.fuel, gear: p.gear, flaps: !!p.flaps,
    time: p.t, hull: 100,
  });
  state = 'shot';
}

if (params.has('shot')) {
  poseShot(Number(params.get('shot')) || 1);
} else {
  poseShot(1);
  state = 'menu';
}

function readInput() {
  let pitch = 0, roll = 0, throttleDelta = 0;
  if (mouse.active) {
    roll += clamp(mouse.x * 1.25, -1, 1);
    pitch += clamp(-mouse.y * 1.15, -1, 1);
  }
  if (keys.has('ArrowUp')) pitch += 0.85;
  if (keys.has('ArrowDown')) pitch -= 0.85;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 0.9;
  if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 0.9;
  if (keys.has('KeyW')) throttleDelta += 1;
  if (keys.has('KeyS')) throttleDelta -= 1;
  flight.brake = keys.has('Space');
  return {
    pitch: clamp(pitch, -1, 1),
    roll: clamp(roll, -1, 1),
    throttleDelta,
    brake: flight.brake,
  };
}

function handleEvents(events) {
  for (const event of events) {
    audio.event(event.type);
    if (event.type === 'ring') showBanner(`RING! +${1000 + event.bonus}`);
    else if (event.type === 'ring-missed') showBanner('MISSED THE RING', 1.5);
    else if (event.type === 'takeoff') showBanner('AIRBORNE', 1.4);
    else if (event.type === 'scrape') showBanner('SCRAPE! HULL DAMAGED', 1.5);
    else if (event.type === 'fuel-empty') showBanner('ENGINE OUT', 2.2);
    else if (event.type === 'touchdown') showBanner('TOUCHDOWN', 2.0);
  }
}

function spawnParticles(dt) {
  if (state !== 'fly' && state !== 'shot') return;
  const back = {
    x: flight.x - Math.sin(flight.heading) * 9,
    z: flight.z - Math.cos(flight.heading) * 9,
  };
  if (flight.throttle > 0.08 && flight.fuel > 0 && Math.random() < dt * 42) {
    particles.spawn(back.x, flight.y - 1, back.z,
      -Math.sin(flight.heading) * 14, -2.5, -Math.cos(flight.heading) * 14,
      0.85, 1.5, 'rgba(235,238,242,1)');
  }
  if (Math.abs(flight.roll) > 0.52 && flight.speed > 44) {
    const sideX = Math.cos(flight.heading), sideZ = -Math.sin(flight.heading);
    for (const side of [-1, 1]) {
      particles.spawn(
        flight.x + sideX * side * 11, flight.y + side * Math.sin(flight.roll) * -4,
        flight.z + sideZ * side * 11,
        -Math.sin(flight.heading) * 20, 0.4, -Math.cos(flight.heading) * 20,
        0.7, 0.85, 'rgba(255,255,255,1)');
    }
  }
}

function render() {
  const palette = flight.mission.palette;
  cam.follow(flight, cockpit);
  if (flight.shake > 0) {
    cam.x += (Math.random() - 0.5) * flight.shake * 2.4;
    cam.y += (Math.random() - 0.5) * flight.shake * 2.0;
  }
  drawSky(ctx, cam, palette, time);
  drawTerrain(ctx, cam, flight, palette, time);
  const finalApproach = flight.ringIndex >= flight.mission.rings.length;
  drawRunway(ctx, cam, palette, time, finalApproach);
  drawLandmarks(ctx, cam, flight, palette, time);
  drawRings(ctx, cam, flight, time);
  drawClouds(ctx, cam, flight, palette, time);
  particles.draw(ctx, cam);

  if (cockpit) {
    drawCockpit(ctx, flight, W, H, time);
  } else {
    const at = cam.project(flight.x, flight.y, flight.z);
    const groundY = terrainHeight(flight.x, flight.z);
    const shadow = cam.project(flight.x, groundY + 0.8, flight.z);
    if (shadow && flight.y - groundY < 190) {
      ctx.beginPath();
      ctx.ellipse(shadow.x, shadow.y, clamp(shadow.s * 11, 8, 92),
        clamp(shadow.s * 3.4, 3, 38), 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(20,26,20,${clamp(0.34 - (flight.y - groundY) / 700, 0.05, 0.34)})`;
      ctx.fill();
    }
    if (at) drawAircraft(ctx, flight, at.x, at.y - 4, H / 720 * 1.06, time);
  }

  if (state !== 'menu') {
    drawCompass(ctx, flight, W);
    drawObjective(ctx, flight, W, time);
    drawInstruments(ctx, flight, W, H);
    drawBanner(ctx, banner.text, W, H, clamp(banner.until - time, 0, 1));
  }
  if (state === 'menu') drawMenu(ctx, W, H, missionIndex, time);
  if (state === 'paused') drawPaused(ctx, W, H);
  if (flight.result && state === 'fly') drawResult(ctx, flight, W, H);
}

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  time += dt;
  if (state === 'fly' && !flight.result) {
    handleEvents(stepFlight(flight, readInput(), dt));
    if (flight.stall && time > stallBeepAt) {
      audio.event('stall');
      stallBeepAt = time + 0.55;
    }
  }
  if (state === 'menu') {
    flight.heading += dt * 0.016;
    flight.roll = Math.sin(time * 0.5) * 0.22;
    flight.y = 305 + Math.sin(time * 0.7) * 7;
  }
  spawnParticles(dt);
  particles.step(dt);
  audio.update(flight, state === 'fly' && !flight.result);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

canvas.addEventListener('pointermove', (event) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  mouse.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
  mouse.active = true;
});
canvas.addEventListener('pointerleave', () => { mouse.active = false; });
canvas.addEventListener('pointerdown', (event) => {
  audio.ensure();
  if (state !== 'menu') return;
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width * W;
  const y = (event.clientY - rect.top) / rect.height * H;
  const cardW = 330, gap = 26, x0 = W / 2 - (cardW * 3 + gap * 2) / 2;
  if (y >= 212 && y <= 380) {
    for (let i = 0; i < 3; i++) {
      const cx = x0 + i * (cardW + gap);
      if (x >= cx && x <= cx + cardW) {
        if (missionIndex === i) startSortie(i);
        else { missionIndex = i; poseShot(i + 1); state = 'menu'; }
      }
    }
  }
});

window.addEventListener('keydown', (event) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
    event.preventDefault();
  }
  if (event.repeat) { keys.add(event.code); return; }
  keys.add(event.code);
  audio.ensure();
  const digit = ['Digit1', 'Digit2', 'Digit3'].indexOf(event.code);
  if (digit >= 0 && state !== 'fly') { missionIndex = digit; poseShot(digit + 1); state = 'menu'; }
  else if (digit >= 0 && flight.result) startSortie(digit);
  else if (event.code === 'Enter') {
    if (state === 'menu') startSortie(missionIndex);
    else if (flight.result) { poseShot(missionIndex + 1); state = 'menu'; }
  } else if (event.code === 'KeyR' && state !== 'menu') startSortie(missionIndex);
  else if (event.code === 'KeyP' && (state === 'fly' || state === 'paused')) {
    state = state === 'fly' ? 'paused' : 'fly';
  } else if (event.code === 'KeyC') cockpit = !cockpit;
  else if (event.code === 'KeyF' && state === 'fly') {
    flight.flaps = !flight.flaps;
    showBanner(flight.flaps ? 'FLAPS DOWN' : 'FLAPS UP', 1.1);
  } else if (event.code === 'KeyG' && state === 'fly' && flight.airborne) {
    flight.gear = !flight.gear;
    showBanner(flight.gear ? 'GEAR DOWN' : 'GEAR UP', 1.1);
  } else if (event.code === 'KeyM') {
    showBanner(audio.toggleMute() ? 'SOUND OFF' : 'SOUND ON', 1.1);
  }
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());
