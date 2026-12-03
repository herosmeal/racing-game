// The race itself: four cars on Sunset Loop, arcade physics, lap and checkpoint rules,
// three AI rivals that follow the racing line with a little rubber-banding, and the
// race clock. One fixed step (1/60 s) advances everything; nothing here reads the clock
// or the screen, so a screenshot scene can play the same race forward deterministically.

import { CAR, LAPS, PALETTE } from './config.js';

export const EVENT_FINISH = 1;
export const EVENT_SCRAPE = 2;
export const EVENT_CHECKPOINT = 4;

const CHECKPOINTS = [0.25, 0.5, 0.75];
/** Lateral acceleration a car can hold in a corner, px/s^2: sets the AI's corner speed. */
const CORNER_GRIP = 1000;
/** Centreline distance the curvature reading spans (8 samples either side of a point). */
const CURVE_SPAN = 48;

function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

function makeCar(name, color, isPlayer, index, skill) {
  return {
    name,
    color,
    isPlayer,
    skill,
    x: 0,
    y: 0,
    angle: 0,
    speed: 0,
    /** Distance along the track of the nearest centreline sample. */
    sample: 0,
    /** Total distance raced, lap after lap; the position order comes from this. */
    lapDist: 0,
    lap: 1,
    lapStart: 0,
    lapStartTime: 0,
    lastS: 0,
    lapTimes: [],
    checkpoints: 0,
    finished: false,
    finishTime: 0,
    offTrack: false,
    sliding: false,
    scrapeCooldown: 0,
    place: index + 1,
  };
}

/**
 * The steering/throttle a driver uses to chase the racing line: aim at the centreline a
 * little ahead, and slow for the sharpest bend coming up. The AI rivals and the
 * screenshot autopilot both drive through this.
 */
export function autopilotInput(track, car, rubberBand) {
  const lookAhead = 70 + car.speed * 0.45;
  const aheadIndex = (car.sample + Math.round(lookAhead / 6)) % track.count;
  const target = track.samples[aheadIndex];
  const want = Math.atan2(target.y - car.y, target.x - car.x);
  const diff = wrapAngle(want - car.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  const curve = track.maxCurveAhead(car.sample, 150);
  let cornerSpeed = CAR.topSpeed;
  // curve is the heading change over CURVE_SPAN px, so the bend's radius is
  // CURVE_SPAN / curve and the speed it allows is sqrt(grip * radius).
  if (curve > 0.002) cornerSpeed = Math.min(cornerSpeed, Math.sqrt(CORNER_GRIP * CURVE_SPAN / curve));
  let targetSpeed = Math.min(CAR.topSpeed * car.skill, cornerSpeed);
  if (rubberBand) targetSpeed *= rubberBand;
  return {
    throttle: car.speed < targetSpeed ? 1 : 0,
    brake: car.speed > targetSpeed * 1.18 ? 1 : 0,
    steer,
  };
}

export function createWorld(track, random) {
  const cars = [
    makeCar(PALETTE.playerName, PALETTE.player, true, 0, 1.0),
    makeCar(PALETTE.rivalNames[0], PALETTE.rivals[0], false, 1, 0.99),
    makeCar(PALETTE.rivalNames[1], PALETTE.rivals[1], false, 2, 0.96),
    makeCar(PALETTE.rivalNames[2], PALETTE.rivals[2], false, 3, 0.93),
  ];
  // A little seeded variety in the rivals' pace, so no two races run identically.
  for (let i = 1; i < cars.length; i += 1) cars[i].skill *= 0.97 + random() * 0.05;

  const state = {
    cars,
    player: cars[0],
    raceTime: 0,
    running: false,
    over: false,
    skids: [],
    sparks: [],
    bestLap: 0,
  };

  /** Line the four cars up behind the start line, two by two, facing up the straight. */
  function reset() {
    const start = track.samples[0];
    const angle = start.angle;
    const nx = Math.cos(angle + Math.PI / 2);
    const ny = Math.sin(angle + Math.PI / 2);
    cars.forEach((car, i) => {
      const row = Math.floor(i / 2);
      const side = i % 2 === 0 ? -1 : 1;
      const back = 26 + row * 44;
      car.x = start.x - Math.cos(angle) * back + nx * side * 26;
      car.y = start.y - Math.sin(angle) * back + ny * side * 26;
      car.angle = angle;
      car.speed = 0;
      car.sample = 0;
      car.lapDist = -back;
      car.lap = 1;
      car.lapStart = 0;
      car.lapStartTime = 0;
      car.lastS = 0;
      car.lapTimes = [];
      car.checkpoints = 0;
      car.finished = false;
      car.finishTime = 0;
      car.offTrack = false;
      car.sliding = false;
      car.place = i + 1;
    });
    state.raceTime = 0;
    state.running = false;
    state.over = false;
    state.skids = [];
    state.sparks = [];
    state.bestLap = 0;
  }

  function updatePlaces() {
    const order = [...cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.lapDist - a.lapDist;
    });
    order.forEach((car, i) => {
      car.place = i + 1;
    });
  }

  function stepCar(car, input, dt) {
    const top = car.offTrack ? CAR.grassSpeed : CAR.topSpeed;
    const wasOff = car.offTrack;
    // Drive the car.
    car.speed += input.throttle * CAR.accel * dt;
    if (input.brake) car.speed -= CAR.brake * dt;
    car.speed -= car.speed * 0.28 * dt;
    if (!input.throttle && !input.brake) car.speed -= car.speed * 0.35 * dt;
    if (car.speed < 0) car.speed = Math.max(car.speed, -60);
    if (car.speed > top) car.speed = Math.max(top, car.speed - 500 * dt);
    const speedFactor = Math.max(-1, Math.min(1, car.speed / 150));
    const agility = 1 - Math.min(0.4, Math.abs(car.speed) / CAR.topSpeed) * 0.5;
    car.angle += input.steer * CAR.steerRate * speedFactor * agility * dt;
    car.x += Math.cos(car.angle) * car.speed * dt;
    car.y += Math.sin(car.angle) * car.speed * dt;

    // Where is it on the track, and is it still on the asphalt?
    const near = track.nearest(car.x, car.y, car.sample);
    car.sample = near.index;
    car.offTrack = near.dist > track.halfWidth;
    if (near.dist > track.halfWidth + track.barrier) {
      // The tyre barrier: shove the car back inside it. The speed cut happens only on
      // first contact (and at most twice a second), so a car grinding along the wall
      // still slides forward instead of being pinned to a crawl.
      const s = track.samples[near.index];
      const dx = car.x - s.x;
      const dy = car.y - s.y;
      const len = Math.hypot(dx, dy) || 1;
      const push = track.halfWidth + track.barrier - 2;
      car.x = s.x + (dx / len) * push;
      car.y = s.y + (dy / len) * push;
      if (car.scrapeCooldown <= 0) {
        car.speed *= 0.55;
        car.scrapeCooldown = 0.5;
        for (let i = 0; i < 6; i += 1) {
          state.sparks.push({ x: car.x, y: car.y, vx: (random() - 0.5) * 260, vy: (random() - 0.5) * 260, life: 0.4 });
        }
        return EVENT_SCRAPE;
      }
    }
    car.scrapeCooldown = Math.max(0, car.scrapeCooldown - dt);

    // Drift: hard steering at speed leaves a mark and a sound.
    car.sliding = Math.abs(input.steer) > 0.7 && Math.abs(car.speed) > 240 && !car.offTrack;
    if (car.sliding && state.skids.length < 240) {
      state.skids.push({ x: car.x, y: car.y, angle: car.angle, life: 1.6 });
    }
    if (wasOff !== car.offTrack && car.offTrack && car.speed > 120) {
      for (let i = 0; i < 4; i += 1) {
        state.sparks.push({ x: car.x, y: car.y, vx: (random() - 0.5) * 120, vy: (random() - 0.5) * 120, life: 0.3 });
      }
    }
    return 0;
  }

  function stepLaps(car, dt) {
    if (car.finished) return 0;
    const s = track.distance(car.sample);
    let delta = s - (car.lastS ?? s);
    if (delta < -track.length / 2) delta += track.length;
    if (delta > track.length / 2) delta -= track.length;
    car.lastS = s;
    car.lapDist += delta;
    const lapProgress = car.lapDist - car.lapStart;
    // Checkpoints: a lap only counts if the car passed each quarter of the circuit.
    const nextCp = CHECKPOINTS[car.checkpoints];
    let events = 0;
    if (nextCp !== undefined && lapProgress >= nextCp * track.length) {
      car.checkpoints += 1;
      if (car.isPlayer) events |= EVENT_CHECKPOINT;
    }
    if (lapProgress >= track.length) {
      if (car.checkpoints >= CHECKPOINTS.length) {
        const lapTime = state.raceTime - car.lapStartTime;
        car.lapTimes.push(lapTime);
        if (car.isPlayer && (state.bestLap === 0 || lapTime < state.bestLap)) state.bestLap = lapTime;
        car.lapStart = car.lapDist;
        car.lapStartTime = state.raceTime;
        car.lap += 1;
        car.checkpoints = 0;
        if (car.lap > LAPS) {
          car.finished = true;
          car.finishTime = state.raceTime;
          return events | EVENT_FINISH;
        }
      } else {
        // Cut the corner past the line without the checkpoints: the lap does not count.
        car.lapDist = car.lapStart;
        car.checkpoints = 0;
      }
    }
    return events;
  }

  /**
   * Advance the race one fixed step. `playerInput` drives the player's car; the rivals
   * drive themselves. Returns event flags (finish, scrape, checkpoint).
   */
  function step(dt, playerInput) {
    let events = 0;
    if (state.running) state.raceTime += dt;
    for (const car of cars) {
      let input = playerInput;
      if (!car.isPlayer) {
        const band = 1 + Math.max(-0.04, Math.min(0.05, (state.player.lapDist - car.lapDist) / 1200));
        input = autopilotInput(track, car, band);
      }
      events |= stepCar(car, input, dt);
      events |= stepLaps(car, dt);
    }
    // Fade the marks and sparks.
    for (let i = state.skids.length - 1; i >= 0; i -= 1) {
      state.skids[i].life -= dt;
      if (state.skids[i].life <= 0) state.skids.splice(i, 1);
    }
    for (let i = state.sparks.length - 1; i >= 0; i -= 1) {
      const p = state.sparks[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) state.sparks.splice(i, 1);
    }
    updatePlaces();
    if (state.player.finished) state.over = true;
    return events;
  }

  reset();
  return { state, reset, step };
}
