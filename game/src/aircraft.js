// aircraft.js — Pepper's red-and-cream courier plane as a hand-drawn vector
// sprite in chase view (banking, prop blur, nav lights, gear, flaps), plus
// the cockpit frame for the C camera. Screen space only; flight.js owns
// where the aircraft actually is.
import { clamp } from './world.js';

function wing(ctx, side, span, chord, dihedral, fill, tipFill) {
  ctx.beginPath();
  ctx.moveTo(side * 14, -6);
  ctx.lineTo(side * span, -6 - dihedral);
  ctx.lineTo(side * span, -6 - dihedral + chord * 0.55);
  ctx.lineTo(side * 20, chord * 0.72);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  // Cream tip band with a red stripe, the courier livery.
  ctx.beginPath();
  ctx.moveTo(side * (span - 34), -6 - dihedral * 0.82);
  ctx.lineTo(side * span, -6 - dihedral);
  ctx.lineTo(side * span, -6 - dihedral + chord * 0.55);
  ctx.lineTo(side * (span - 34), -6 - dihedral * 0.82 + chord * 0.6);
  ctx.closePath();
  ctx.fillStyle = tipFill;
  ctx.fill();
}

export function drawAircraft(ctx, flight, cx, cy, scale, time) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(flight.roll * 0.92);
  ctx.scale(scale, scale);
  const pitchSquash = 1 - clamp(flight.pitch, -0.4, 0.4) * 0.22;
  ctx.scale(1, pitchSquash);

  // Propeller blur disc ahead of the nose, blades strobing inside it.
  const rpm = flight.fuel > 0 ? flight.throttle : 0;
  if (rpm > 0.03 || flight.speed > 12) {
    ctx.beginPath();
    ctx.ellipse(0, -16, 62, 58, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(230,235,240,${0.05 + rpm * 0.10})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(240,245,250,${0.10 + rpm * 0.16})`;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(40,36,34,0.55)';
    ctx.lineWidth = 5;
    for (let i = 0; i < 3; i++) {
      const a = time * (14 + rpm * 46) + i * Math.PI * 2 / 3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 10, -16 + Math.sin(a) * 10);
      ctx.lineTo(Math.cos(a) * 58, -16 + Math.sin(a) * 54);
      ctx.stroke();
    }
  }

  // Main wings with dihedral, flaps drooping when set.
  const flapDrop = flight.flaps ? 9 : 0;
  wing(ctx, -1, 196, 44, 17, '#c33d2e', '#f4e3c2');
  wing(ctx, 1, 196, 44, 17, '#d1462f', '#f8ead0');
  ctx.fillStyle = '#a93224';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 34, 24);
    ctx.lineTo(side * 118, 12 + flapDrop);
    ctx.lineTo(side * 118, 20 + flapDrop);
    ctx.lineTo(side * 36, 33);
    ctx.closePath();
    ctx.fill();
  }
  // Wing struts down to the fuselage.
  ctx.strokeStyle = '#7e2a1f';
  ctx.lineWidth = 3.4;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 96, 2);
    ctx.lineTo(side * 15, 34);
    ctx.stroke();
  }

  // Fuselage: cream belly, red spine, tapering to the tail.
  ctx.beginPath();
  ctx.ellipse(0, 4, 27, 46, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#f4e3c2';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -6, 19, 38, 0, Math.PI, Math.PI * 2);
  ctx.fillStyle = '#c33d2e';
  ctx.fill();
  // Engine cowling and spinner.
  ctx.beginPath();
  ctx.ellipse(0, -30, 17, 15, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#8e2b1f';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -36, 7, 8, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#f0c75e';
  ctx.fill();

  // Canopy with a sky reflection and Pepper's silhouette inside.
  const glass = ctx.createLinearGradient(-16, -34, 16, 2);
  glass.addColorStop(0, '#bfe3f2');
  glass.addColorStop(0.55, '#5d93b5');
  glass.addColorStop(1, '#33566e');
  ctx.beginPath();
  ctx.ellipse(0, -12, 15.5, 21, 0, 0, Math.PI * 2);
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-4, -20, 5.5, 9, -0.4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fill();
  ctx.beginPath(); // pilot head and scarf
  ctx.arc(0, -8, 6.4, 0, Math.PI * 2);
  ctx.fillStyle = '#3a2e28';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(3, 0, 8.5, 3.6, 0.25 + Math.sin(time * 9) * 0.14, 0, Math.PI * 2);
  ctx.fillStyle = '#f0c75e';
  ctx.fill();

  // Tail: fin with the courier roundel, stabilisers, rudder deflection.
  ctx.beginPath();
  ctx.moveTo(-4, 34);
  ctx.quadraticCurveTo(-3, 2, 3, -2);
  ctx.quadraticCurveTo(7, 18, 6, 38);
  ctx.closePath();
  ctx.fillStyle = '#c33d2e';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(1.5, 16, 6.4, 0, Math.PI * 2);
  ctx.fillStyle = '#f8ead0';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(1.5, 16, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = '#2e6f8e';
  ctx.fill();
  const rudder = clamp(-flight.roll, -1, 1) * 7;
  wing(ctx, -1, 74, 20, 4, '#b53a2a', '#f4e3c2');
  wing(ctx, 1, 74, 20, 4, '#c33d2e', '#f8ead0');
  ctx.save();
  ctx.translate(0, 40);
  ctx.rotate(rudder * 0.012);
  ctx.fillStyle = '#a93224';
  ctx.fillRect(-3.5, 0, 7, 17);
  ctx.restore();

  // Fixed gear with spats, only when down.
  if (flight.gear) {
    ctx.strokeStyle = '#4a423c';
    ctx.lineWidth = 4.4;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 13, 30);
      ctx.lineTo(side * 30, 58);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(side * 32, 63, 10, 13, side * 0.12, 0, Math.PI * 2);
      ctx.fillStyle = '#2c2c30';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(side * 32, 63, 4.6, 6, side * 0.12, 0, Math.PI * 2);
      ctx.fillStyle = '#c8ccd2';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(0, 52, 5, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#2c2c30';
    ctx.fill();
  }

  // Navigation lights: red left, green right, white tail strobe.
  const strobe = (time % 1.1) < 0.07;
  const light = (x, y, colour, r) => {
    const g = ctx.createRadialGradient(x, y, 0.5, x, y, r * 3.2);
    g.addColorStop(0, colour);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff'; ctx.fill();
  };
  light(-196, -16, 'rgba(255,60,50,0.9)', 3.4);
  light(196, -16, 'rgba(60,255,140,0.9)', 3.4);
  if (strobe) light(0, 56, 'rgba(255,255,255,0.95)', 3.8);

  ctx.restore();
}

// Cockpit frame for the C camera: glareshield, pillars, nose and prop arc.
export function drawCockpit(ctx, flight, w, h, time) {
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(flight.roll * 0.35);
  ctx.translate(-w / 2, -h / 2);
  // Nose and cowling low in the frame.
  const nose = ctx.createLinearGradient(0, h * 0.62, 0, h);
  nose.addColorStop(0, '#d1462f');
  nose.addColorStop(1, '#7e2a1f');
  ctx.beginPath();
  ctx.moveTo(w * 0.36, h);
  ctx.quadraticCurveTo(w * 0.44, h * 0.66, w * 0.5, h * 0.64);
  ctx.quadraticCurveTo(w * 0.56, h * 0.66, w * 0.64, h);
  ctx.closePath();
  ctx.fillStyle = nose;
  ctx.fill();
  // Prop arc.
  const rpm = flight.fuel > 0 ? flight.throttle : 0;
  if (rpm > 0.03) {
    ctx.beginPath();
    ctx.ellipse(w / 2, h * 0.63, w * 0.17, h * 0.30, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(240,245,250,${0.08 + rpm * 0.13})`;
    ctx.lineWidth = 7;
    ctx.stroke();
  }
  // Glareshield and pillars.
  ctx.fillStyle = '#22252c';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.86);
  ctx.quadraticCurveTo(w * 0.5, h * 0.74, w, h * 0.86);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2b2f38';
  for (const side of [0, 1]) {
    ctx.beginPath();
    const x = side ? w : 0;
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (side ? -1 : 1) * w * 0.045, 0);
    ctx.lineTo(x + (side ? -1 : 1) * w * 0.13, h * 0.88);
    ctx.lineTo(x, h * 0.9);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
