// hud.js — everything drawn over the world: compass tape, objective banner,
// the lit instrument panel (horizon, speed, altitude, fuel, hull, throttle),
// menus and the delivery report. Read-only over flight state.
import { MISSIONS, clamp } from './world.js';
import { headingDegrees, nextObjective } from './flight.js';

const INK = '#f4ecd9';
const DIM = 'rgba(244,236,217,0.72)';
const GOLD = '#ffc440';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(16,20,30,0.62)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function label(ctx, text, x, y, size = 13, colour = DIM, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

export function drawCompass(ctx, flight, w) {
  const cx = w / 2, y = 30, half = 210;
  panel(ctx, cx - half - 14, 12, (half + 14) * 2 + 56, 38, 10);
  const hdg = headingDegrees(flight);
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - half, 14, half * 2, 34);
  ctx.clip();
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  for (let d = -90; d <= 90; d += 5) {
    const deg = ((Math.round((hdg + d) / 5) * 5) % 360 + 360) % 360;
    const off = ((deg - hdg + 540) % 360) - 180;
    const x = cx + off * 2.35;
    const major = deg % 45 === 0;
    ctx.fillStyle = major ? INK : DIM;
    ctx.fillRect(x - 0.8, major ? 36 : 40, 1.6, major ? 9 : 5);
    if (major) label(ctx, points[deg / 45], x, 26, 15, deg === 0 ? GOLD : INK, 'center', 800);
    else if (deg % 30 === 0) label(ctx, String(deg / 10).padStart(2, '0'), x, 26, 11, DIM, 'center');
  }
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(cx - 7, 14); ctx.lineTo(cx + 7, 14); ctx.lineTo(cx, 24);
  ctx.closePath();
  ctx.fillStyle = GOLD;
  ctx.fill();
  label(ctx, `${String(Math.round(hdg)).padStart(3, '0')}°`, cx + half + 40, 31, 15, GOLD, 'center', 800);
}

export function drawObjective(ctx, flight, w, time) {
  const obj = nextObjective(flight);
  const dist = Math.hypot(flight.x - obj.x, flight.z - obj.z);
  const bearing = Math.atan2(obj.x - flight.x, obj.z - flight.z);
  let rel = bearing - flight.heading;
  rel = Math.atan2(Math.sin(rel), Math.cos(rel));
  const text = flight.phase === 'roll'
    ? 'FULL THROTTLE (W) — ROTATE AT 120 KM/H'
    : `${obj.label} · ${dist >= 1000 ? (dist / 1000).toFixed(1) + ' KM' : Math.round(dist) + ' M'}`;
  ctx.font = '800 19px "Segoe UI", system-ui, sans-serif';
  const tw = ctx.measureText(text).width;
  const x = w / 2 - tw / 2 - 34, y = 62;
  panel(ctx, x, y, tw + 68, 38, 10);
  // Bearing arrow to the objective.
  ctx.save();
  ctx.translate(x + 24, y + 19);
  ctx.rotate(rel);
  ctx.beginPath();
  ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 3); ctx.lineTo(-7, 8);
  ctx.closePath();
  ctx.fillStyle = GOLD;
  ctx.fill();
  ctx.restore();
  label(ctx, text, w / 2 + 12, y + 20, 19, INK, 'center', 800);
  if (flight.warning) {
    const blink = Math.sin(time * 9) > -0.25;
    if (blink) {
      ctx.font = '900 25px "Segoe UI", system-ui, sans-serif';
      const ww = ctx.measureText(flight.warning).width;
      panel(ctx, w / 2 - ww / 2 - 22, 112, ww + 44, 42, 10);
      label(ctx, flight.warning, w / 2, 134, 25, '#ff6a55', 'center', 900);
    }
  }
}

function gauge(ctx, cx, cy, r, title, valueText, fraction, colour) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#141922';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const start = Math.PI * 0.78, sweep = Math.PI * 1.44;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 6, start, start + sweep);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 6, start, start + sweep * clamp(fraction, 0, 1));
  ctx.strokeStyle = colour;
  ctx.stroke();
  const a = start + sweep * clamp(fraction, 0, 1);
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * (r - 13), cy + Math.sin(a) * (r - 13));
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 3.6, 0, Math.PI * 2);
  ctx.fillStyle = INK; ctx.fill();
  label(ctx, valueText, cx, cy + r * 0.52, 15, INK, 'center', 800);
  label(ctx, title, cx, cy - r - 9, 10.5, DIM, 'center', 700);
}

function horizon(ctx, cx, cy, r, flight) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-flight.roll);
  const pitchPx = clamp(flight.pitch, -0.5, 0.5) * r * 1.15;
  ctx.fillStyle = '#4d84a6';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a6b48';
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-r * 1.6, pitchPx - 1.2, r * 3.2, 2.4);
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy); ctx.lineTo(cx, cy + 5);
  ctx.lineTo(cx + r * 0.2, cy); ctx.lineTo(cx + r * 0.62, cy);
  ctx.stroke();
  label(ctx, 'ATTITUDE', cx, cy - r - 9, 10.5, DIM, 'center', 700);
}

function bar(ctx, x, y, w, title, fraction, colour, valueText) {
  label(ctx, title, x, y, 11, DIM, 'left', 700);
  label(ctx, valueText, x + w, y, 12, INK, 'right', 800);
  ctx.beginPath();
  ctx.roundRect(x, y + 9, w, 9, 4.5);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x, y + 9, Math.max(9, w * clamp(fraction, 0, 1)), 9, 4.5);
  ctx.fillStyle = colour;
  ctx.fill();
}

export function drawInstruments(ctx, flight, w, h) {
  const panelH = 106, y = h - panelH - 10;
  panel(ctx, 16, y, w - 32, panelH, 16);
  const cy = y + panelH / 2 + 4;
  horizon(ctx, 104, cy, 40, flight);
  gauge(ctx, 228, cy, 40, 'SPEED KM/H', String(Math.round(flight.speed * 3.6)),
    flight.speed / 118, flight.stall ? '#ff6a55' : '#6fd3e7');
  gauge(ctx, 352, cy, 40, 'ALTITUDE M', String(Math.max(0, Math.round(flight.y))),
    flight.y / 700, '#9fe870');
  gauge(ctx, 476, cy, 40, 'VERT M/S',
    (flight.verticalSpeed >= 0 ? '+' : '') + flight.verticalSpeed.toFixed(1),
    (flight.verticalSpeed + 18) / 36, '#f0c75e');

  const bx = 566, bw = 196;
  bar(ctx, bx, y + 20, bw, 'THROTTLE', flight.throttle, '#ffc440',
    `${Math.round(flight.throttle * 100)}%`);
  bar(ctx, bx, y + 54, bw, 'FUEL', flight.fuel / flight.mission.fuel,
    flight.fuel < 14 ? '#ff6a55' : '#6fd3e7', `${Math.round(flight.fuel)}`);
  bar(ctx, bx, y + 88, bw, 'HULL', flight.hull / 100,
    flight.hull < 35 ? '#ff6a55' : '#9fe870', `${Math.round(flight.hull)}%`);

  const rx = w - 300;
  label(ctx, 'SCORE', rx, y + 24, 11, DIM, 'left', 700);
  label(ctx, flight.score.toLocaleString('en-US'), rx + 252, y + 24, 24, GOLD, 'right', 900);
  label(ctx, 'RINGS', rx, y + 54, 11, DIM, 'left', 700);
  label(ctx, `${flight.ringsHit} / ${flight.mission.rings.length}`, rx + 252, y + 54, 17, INK, 'right', 800);
  const mins = Math.floor(flight.time / 60), secs = Math.floor(flight.time % 60);
  label(ctx, 'TIME', rx, y + 82, 11, DIM, 'left', 700);
  label(ctx, `${mins}:${String(secs).padStart(2, '0')}`, rx + 252, y + 82, 17, INK, 'right', 800);
  const flags = [
    flight.flaps ? 'FLAPS' : '', flight.gear ? 'GEAR ↓' : 'GEAR ↑',
    flight.brake ? 'BRAKE' : '',
  ].filter(Boolean).join('  ');
  if (flags) label(ctx, flags, rx + 252, y + 104, 12, '#6fd3e7', 'right', 800);
}

export function drawBanner(ctx, text, w, h, alpha) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.font = '900 44px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = GOLD;
  ctx.fillText(text, w / 2, h * 0.30);
  ctx.restore();
}

export function drawMenu(ctx, w, h, selected, time) {
  ctx.fillStyle = 'rgba(10,14,24,0.42)';
  ctx.fillRect(0, 0, w, h);
  label(ctx, 'PEPPER SKY COURIER', w / 2, 118, 58, INK, 'center', 900);
  label(ctx, 'Thread the rings. Mind the fuel. Bring her home.', w / 2, 162, 20, GOLD, 'center', 700);
  const cardW = 330, cardH = 168, gap = 26;
  const x0 = w / 2 - (cardW * 3 + gap * 2) / 2, y = 212;
  MISSIONS.forEach((mission, i) => {
    const x = x0 + i * (cardW + gap);
    const active = i === selected;
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 16);
    ctx.fillStyle = active ? 'rgba(255,196,64,0.20)' : 'rgba(16,20,30,0.66)';
    ctx.fill();
    ctx.strokeStyle = active ? GOLD : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = active ? 3 : 1.4;
    ctx.stroke();
    label(ctx, `${i + 1}`, x + 30, y + 38, 30, active ? GOLD : DIM, 'center', 900);
    label(ctx, mission.name, x + 58, y + 38, 27, INK, 'left', 900);
    label(ctx, mission.tag, x + 26, y + 78, 15.5, DIM, 'left', 600);
    label(ctx, `${mission.rings.length} rings · fuel ${mission.fuel} · par ${mission.parTime}s`,
      x + 26, y + 112, 15, INK, 'left', 700);
    label(ctx, active ? 'ENTER TO FLY' : 'press ' + (i + 1), x + 26, y + 142, 14,
      active ? GOLD : DIM, 'left', 800);
  });
  const bob = Math.sin(time * 2.4) * 3;
  label(ctx, 'Mouse steers · W/S throttle · Space airbrake · F flaps · G gear · C camera',
    w / 2, 452 + bob, 18, INK, 'center', 700);
  label(ctx, 'Take off north, fly every gold ring, then land back on the strip. Gear down, gentle sink!',
    w / 2, 486, 16, DIM, 'center', 600);
}

export function drawResult(ctx, flight, w, h) {
  const result = flight.result;
  if (!result) return;
  ctx.fillStyle = result.ok ? 'rgba(12,26,18,0.48)' : 'rgba(30,12,10,0.52)';
  ctx.fillRect(0, 0, w, h);
  const pw = 640, ph = 300, x = w / 2 - pw / 2, y = h / 2 - ph / 2 - 30;
  panel(ctx, x, y, pw, ph, 20);
  label(ctx, result.title, w / 2, y + 58, 46, result.ok ? '#9fe870' : '#ff8a70', 'center', 900);
  label(ctx, result.detail, w / 2, y + 112, 16.5, DIM, 'center', 600);
  if (result.ok) {
    label(ctx, `GRADE ${result.grade}`, w / 2, y + 168, 40, GOLD, 'center', 900);
  }
  label(ctx, `Score ${flight.score.toLocaleString('en-US')} · rings ${flight.ringsHit}/${flight.mission.rings.length}`
    + ` · hull ${Math.round(flight.hull)}% · fuel ${Math.round(flight.fuel)}`,
  w / 2, y + 216, 18, INK, 'center', 700);
  label(ctx, 'R fly again · 1/2/3 change sortie · Enter menu', w / 2, y + 258, 16, GOLD, 'center', 800);
}

export function drawPaused(ctx, w, h) {
  ctx.fillStyle = 'rgba(10,14,24,0.45)';
  ctx.fillRect(0, 0, w, h);
  label(ctx, 'PAUSED', w / 2, h / 2 - 16, 46, INK, 'center', 900);
  label(ctx, 'P to resume · R restart · M mute', w / 2, h / 2 + 30, 17, DIM, 'center', 700);
}
