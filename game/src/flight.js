// flight.js — how Pepper's little courier flies: throttle, pitch and roll
// discipline, stall, fuel and hull, ring gates, touchdown grading. Pure
// simulation stepped by main.js; events are returned for sound and banners.
import { MISSIONS, RUNWAY, clamp, lerp, terrainHeight } from './world.js';

export const RING_RADIUS = 46;

export function createFlight(missionIndex) {
  const mission = MISSIONS[missionIndex];
  return {
    missionIndex, mission,
    phase: 'roll', // roll -> fly -> land rollout handled inside fly; done/crashed end it
    x: RUNWAY.x, y: 2.2, z: RUNWAY.thresholdZ - 60,
    heading: 0, pitch: 0, roll: 0,
    speed: 0, throttle: 0, verticalSpeed: 0,
    fuel: mission.fuel, hull: 100,
    flaps: false, gear: true, brake: false,
    ringIndex: 0, ringsHit: 0, score: 0,
    time: 0, airborne: false, stall: false, warning: '',
    result: null, lastRingAt: -9, shake: 0,
    prevGateSide: null,
  };
}

// Gate frame: each ring faces the course direction from the previous point.
export function gateFrame(flight, index) {
  const rings = flight.mission.rings;
  const [gx, gz, gy] = rings[index];
  const prev = index === 0 ? [RUNWAY.x, RUNWAY.zFar] : [rings[index - 1][0], rings[index - 1][1]];
  const dx = gx - prev[0], dz = gz - prev[1];
  const len = Math.hypot(dx, dz) || 1;
  return { x: gx, y: gy, z: gz, nx: dx / len, nz: dz / len };
}

export function nextObjective(flight) {
  if (flight.ringIndex < flight.mission.rings.length) {
    const g = gateFrame(flight, flight.ringIndex);
    return { kind: 'ring', ...g, label: `RING ${flight.ringIndex + 1}/${flight.mission.rings.length}` };
  }
  return {
    kind: 'runway', x: RUNWAY.x, y: 0, z: RUNWAY.thresholdZ + 160,
    label: 'LAND ON THE RUNWAY',
  };
}

function endFlight(flight, ok, title, detail, bonus) {
  flight.phase = ok ? 'done' : 'crashed';
  flight.score += bonus;
  const grade = !ok ? '—'
    : flight.score >= 12500 ? 'S' : flight.score >= 10500 ? 'A'
    : flight.score >= 8500 ? 'B' : 'C';
  flight.result = { ok, title, detail, grade };
}

// input: {pitch -1..1 (up positive), roll -1..1, throttleDelta, brake}
export function stepFlight(flight, input, dt) {
  const events = [];
  if (flight.phase === 'done' || flight.phase === 'crashed') return events;
  flight.time += dt;
  flight.shake = Math.max(0, flight.shake - dt * 2.2);

  // Throttle and fuel: full power drinks, idle sips, empty means glide.
  flight.throttle = clamp(flight.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  if (flight.fuel > 0) {
    flight.fuel = Math.max(0, flight.fuel - dt * (0.22 + flight.throttle * 0.85));
    if (flight.fuel === 0) events.push({ type: 'fuel-empty' });
  }
  const power = flight.fuel > 0 ? flight.throttle : 0;

  // Pitch and roll answer slower at low speed, briskly in the cruise.
  const authority = clamp(flight.speed / 46, 0.25, 1.15);
  const targetPitch = input.pitch * 0.42 * authority;
  const targetRoll = input.roll * 0.95;
  flight.pitch = lerp(flight.pitch, targetPitch, 1 - Math.exp(-dt * 2.6));
  flight.roll = lerp(flight.roll, targetRoll, 1 - Math.exp(-dt * 3.4));

  // Speed: engine thrust against drag, gravity along the flight path,
  // flaps and the airbrake as extra drag the pilot can spend.
  const thrust = power * 26;
  const drag = 0.0038 * flight.speed * flight.speed
    + (flight.flaps ? 2.6 : 0) + (input.brake ? 7.5 : 0)
    + Math.abs(flight.roll) * 1.6;
  const gravityAlong = -9.8 * Math.sin(flight.pitch);
  flight.speed = clamp(flight.speed + (thrust - drag + gravityAlong) * dt, 0, 118);

  // Stall: too slow with the nose up, the wing lets go.
  const stallSpeed = flight.flaps ? 24 : 31;
  flight.stall = flight.airborne && flight.speed < stallSpeed;
  if (flight.stall) flight.pitch = lerp(flight.pitch, -0.34, 1 - Math.exp(-dt * 2.0));

  // Turn from bank; heading is radians clockwise from north.
  if (flight.airborne) {
    flight.heading += Math.tan(flight.roll) * 9.8 / Math.max(flight.speed, 18) * dt * 1.55;
  } else {
    flight.heading = lerp(flight.heading, 0, 1 - Math.exp(-dt * 3));
    flight.roll = lerp(flight.roll, 0, 1 - Math.exp(-dt * 4));
  }

  const ground = terrainHeight(flight.x, flight.z);
  const climb = flight.airborne
    ? Math.sin(flight.pitch) * flight.speed - (flight.stall ? 13 : 0)
      - Math.max(0, 30 - flight.speed) * 0.22
    : 0;
  flight.verticalSpeed = lerp(flight.verticalSpeed, climb, 1 - Math.exp(-dt * 3));
  flight.x += Math.sin(flight.heading) * Math.cos(flight.pitch) * flight.speed * dt;
  flight.z += Math.cos(flight.heading) * Math.cos(flight.pitch) * flight.speed * dt;
  flight.y += flight.verticalSpeed * dt;

  // Take-off: rotate past flying speed with the nose up.
  if (!flight.airborne) {
    flight.y = ground + 2.2;
    if (flight.speed > 34 && input.pitch > 0.12) {
      flight.airborne = true;
      flight.phase = 'fly';
      events.push({ type: 'takeoff' });
    } else if (flight.z > RUNWAY.zFar + 260 && flight.speed > 20) {
      flight.hull -= 34; flight.shake = 1;
      events.push({ type: 'scrape' });
      flight.speed *= 0.55;
    }
  }

  // Ring gate: crossing the gate plane inside the hoop scores, nearer the
  // centre pays more; crossing outside it still advances the course.
  if (flight.airborne && flight.ringIndex < flight.mission.rings.length) {
    const g = gateFrame(flight, flight.ringIndex);
    const side = (flight.x - g.x) * g.nx + (flight.z - g.z) * g.nz;
    if (flight.prevGateSide !== null && flight.prevGateSide < 0 && side >= 0) {
      const off = Math.hypot(flight.x - g.x, flight.y - g.y, flight.z - g.z);
      if (off <= RING_RADIUS) {
        const centreBonus = Math.round(500 * (1 - off / RING_RADIUS));
        flight.ringsHit++;
        flight.score += 1000 + centreBonus;
        flight.lastRingAt = flight.time;
        events.push({ type: 'ring', bonus: centreBonus, hit: flight.ringsHit });
      } else {
        events.push({ type: 'ring-missed' });
      }
      flight.ringIndex++;
      flight.prevGateSide = null;
    } else {
      flight.prevGateSide = side;
    }
  }

  // Ground contact: a landing on the strip, a scrape, or a crash.
  if (flight.airborne && flight.y <= ground + 2.2) {
    const onStrip = Math.abs(flight.x - RUNWAY.x) <= RUNWAY.halfWidth + 6
      && flight.z >= RUNWAY.zNear && flight.z <= RUNWAY.zFar;
    const sink = -flight.verticalSpeed;
    const aligned = Math.abs(Math.sin(flight.heading)) < 0.34;
    if (onStrip && aligned && flight.gear && sink < 7.5 && flight.speed < 62) {
      flight.airborne = false;
      flight.y = ground + 2.2;
      const softness = Math.round(clamp(900 - sink * 110, 0, 900));
      const centreline = Math.round(clamp(500 - Math.abs(flight.x) * 26, 0, 500));
      const speedBonus = Math.round(clamp(600 - Math.max(0, flight.speed - 34) * 22, 0, 600));
      const timeBonus = Math.max(0, Math.round((flight.mission.parTime - flight.time) * 8));
      const hullBonus = Math.round(flight.hull * 6);
      const fuelBonus = Math.round(flight.fuel * 5);
      events.push({ type: 'touchdown', sink });
      endFlight(flight, true, 'Delivered!',
        `Touchdown ${sink.toFixed(1)} m/s · landing +${softness + centreline + speedBonus}`
        + ` · hull +${hullBonus} · fuel +${fuelBonus} · time +${timeBonus}`,
        softness + centreline + speedBonus + timeBonus + hullBonus + fuelBonus);
      return events;
    }
    if (sink < 4 && flight.speed > 30 && Math.abs(flight.roll) < 0.5) {
      // A bounce off a field: damage, keep flying, learn something.
      flight.hull -= 16; flight.shake = 0.9;
      flight.y = ground + 7;
      flight.pitch = Math.max(flight.pitch, 0.08);
      flight.speed *= 0.86;
      events.push({ type: 'scrape' });
      if (flight.hull <= 0) {
        endFlight(flight, false, 'She broke up', 'The airframe took one knock too many.', 0);
      }
    } else {
      flight.shake = 1.4;
      const why = !flight.gear && onStrip ? 'Gear up on the strip — she bellied in.'
        : sink >= 7.5 ? `Came down at ${sink.toFixed(1)} m/s. The valley keeps the mail.`
        : 'Terrain wins this round.';
      events.push({ type: 'crash' });
      endFlight(flight, false, 'Down in the valley', why, 0);
      return events;
    }
  }

  // Warnings the HUD shouts about, in priority order.
  flight.warning = flight.stall ? 'STALL'
    : flight.fuel <= 0 ? 'ENGINE OUT — GLIDE HOME'
    : flight.fuel < 14 ? 'LOW FUEL'
    : flight.airborne && flight.y - ground < 26 && flight.verticalSpeed < -4 ? 'PULL UP'
    : flight.hull < 35 ? 'AIRFRAME CRITICAL' : '';
  return events;
}

export function headingDegrees(flight) {
  const deg = flight.heading * 180 / Math.PI;
  return ((deg % 360) + 360) % 360;
}
