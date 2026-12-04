// The screenshot scenes behind ?shot=start|play|discover|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps (or until a real milestone), steered by
// an autopilot that flies, scans, mines and sells exactly like a player would, so the frame is
// what a short game really looks like and the same seed always gives the same frame.
//
// The autopilot never flies into a planet's centre: it stops at a standoff point outside the
// body's edge (radius + 55), close enough to scan and mine from, far enough to look like a
// ship in orbit. The discover scene keeps flying for ~6 seconds after the beacon is found,
// so its frame shows the ship mining the beacon's Xenocrystal, not the moment of the find.

import { FIELD, KIND_BEACON, KIND_DERELICT, KIND_STATION, KIND_WORLD, MINE, SCAN, SHIP, STATION } from './config.js';
import { SCREEN_COMPLETE, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const DISCOVER_LIMIT_SECONDS = 240;
const END_LIMIT_SECONDS = 600;
const SAMPLE = 1 / 60;
/** How many units the autopilot pulls from one body before moving on. */
const MINE_PER_BODY = 30;
/** Fly back to the station when fuel drops below this, or cargo rises above this. Kept high
 * enough that the long flight home from the far worlds still has fuel in reserve. */
const FUEL_LOW = 55;
const CARGO_HIGH = 55;
/** Seconds the discover scene keeps playing after the beacon is found. */
const DISCOVER_SETTLE_SECONDS = 6;
/** Gap between a body's edge and the point the autopilot holds at. */
const STANDOFF_GAP = 55;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** The point to hold at near a body: outside its edge, on the ship's side of it. */
function standoffPoint(ship, body) {
  const dx = ship.x - body.def.x;
  const dy = ship.y - body.def.y;
  const dist = Math.hypot(dx, dy) || 1;
  const gap = body.def.radius + STANDOFF_GAP;
  return { x: body.def.x + (dx / dist) * gap, y: body.def.y + (dy / dist) * gap };
}

/**
 * The autopilot's brain: a small state machine over the world. It returns the control for one
 * step — a thrust vector plus mine/sell — and keeps its own notes (which body it is working) in
 * `pilot`, which the caller creates fresh per scene.
 */
function autopilot(world, pilot) {
  const state = world.state;
  const ship = state.ship;
  const bodies = state.bodies;
  const station = bodies[0];
  const stationDist = Math.hypot(ship.x - station.def.x, ship.y - station.def.y) - station.def.radius;
  const docked = stationDist < STATION.dockRange;
  const cargo = world.cargoTotal();

  // Where to go: the station when fuel is low or the hold is full, else the nearest uncharted
  // world, then the beacon, then the derelict hulk.
  function pickDestination() {
    if (ship.fuel < FUEL_LOW || cargo >= CARGO_HIGH) return station;
    let best = null;
    let bestDist = Infinity;
    const kinds = [KIND_WORLD, KIND_BEACON, KIND_DERELICT];
    for (const kind of kinds) {
      for (const body of bodies) {
        if (body.def.kind !== kind || body.charted) continue;
        const d = Math.hypot(ship.x - body.def.x, ship.y - body.def.y);
        if (d < bestDist) {
          bestDist = d;
          best = body;
        }
      }
      if (best !== null) return best;
    }
    return station;
  }

  // Docked and still refuelling or holding cargo: stay put and sell.
  if (docked && (ship.fuel < 96 || cargo > 0)) {
    return { tx: 0, ty: 0, mine: false, sell: cargo > 0 };
  }

  // A scan is running: hold still so it finishes.
  if (state.scanning !== null) {
    pilot.working = state.scanning;
    pilot.minedHere = 0;
    return steer(ship, ship.x, ship.y, state.asteroids, 0);
  }

  // Work the body we just scanned: close in until it is in mining range, then mine it up
  // to the per-body cap. The scan stops the ship at the edge of scan range, which is
  // outside mining range, so without this the ship would fly on without ever mining.
  // While settling on the beacon (discover scene) the cap and the fuel guard are lifted,
  // so the settle ends with the laser on the beacon.
  const working = pilot.working;
  if (working !== null && working.charted && working.amount > 0 && working.def.resource !== null) {
    if ((pilot.minedHere < MINE_PER_BODY || pilot.settle) && cargo < MINE.cargoMax && (pilot.settle || ship.fuel > FUEL_LOW)) {
      const inRange = Math.hypot(ship.x - working.def.x, ship.y - working.def.y) - working.def.radius < MINE.range;
      if (pilot.mineBody !== working) {
        pilot.mineBody = working;
        pilot.minePoint = standoffPoint(ship, working);
      }
      if (inRange) {
        pilot.minedHere += MINE.rate * SAMPLE;
        return { ...steer(ship, pilot.minePoint.x, pilot.minePoint.y, state.asteroids, 0.35), mine: true, sell: false };
      }
      return { ...steer(ship, pilot.minePoint.x, pilot.minePoint.y, state.asteroids, 1), mine: false, sell: false };
    }
    // Cap reached, hold full, or fuel low: forget this body and move on.
    pilot.working = null;
    pilot.mineBody = null;
  }

  // Fly to the destination's standoff point, never to its centre. The point is fixed when
  // the destination is picked, for the same reason as the mining hold point: a target that
  // moves with the ship makes the ship ping-pong around the body and burn its fuel.
  const destination = pickDestination();
  pilot.working = destination.charted ? destination : null;
  pilot.minedHere = 0;
  if (pilot.targetBody !== destination) {
    pilot.targetBody = destination;
    pilot.targetPoint = standoffPoint(ship, destination);
  }
  const control = steer(ship, pilot.targetPoint.x, pilot.targetPoint.y, state.asteroids, 1);
  return { ...control, mine: false, sell: false };
}

/**
 * Steer toward a point with an arrive behaviour: desired velocity shrinks as the ship closes
 * in, and nearby asteroids push the thrust away. `pace` scales the approach speed (slow while
 * mining, full while travelling). Returns { tx, ty } in -1..1.
 */
function steer(ship, tx, ty, asteroids, pace) {
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy) || 1;
  const want = Math.min(SHIP.maxSpeed * 0.92 * pace, dist * 1.6);
  let ax = (dx / dist) * want - ship.vx;
  let ay = (dy / dist) * want - ship.vy;
  // Asteroids push the thrust away — except close to the target, where a rock parked
  // beside the hold point would otherwise shove the ship off it forever and burn its fuel.
  if (dist > 140) {
    for (const rock of asteroids) {
      const rx = ship.x - rock.x;
      const ry = ship.y - rock.y;
      const d = Math.hypot(rx, ry);
      if (d < 85 && d > 0.01) {
        const push = ((85 - d) / 85) * 320;
        ax += (rx / d) * push;
        ay += (ry / d) * push;
      }
    }
  }
  const len = Math.hypot(ax, ay);
  if (len < 1) return { tx: 0, ty: 0 };
  const scale = Math.min(1, len / 430);
  return { tx: (ax / len) * scale, ty: (ay / len) * scale };
}

/**
 * Set `world` to the named scene (start, play, discover or end; any other name is start) and
 * return the screen to draw over it and the best credits to show.
 */
export function stageShot(name, world) {
  world.reset();
  const pilot = { working: null, minedHere: 0, targetBody: null, targetPoint: null, mineBody: null, minePoint: null, settle: false };
  if (name !== 'play' && name !== 'discover' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / SAMPLE; index += 1) {
      world.step(SAMPLE, { tx: 0, ty: 0 }, false, false, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : name === 'discover' ? DISCOVER_LIMIT_SECONDS : PLAY_SECONDS;
  const steps = Math.floor(limit / SAMPLE);
  let settle = -1;
  for (let index = 0; index < steps; index += 1) {
    const control = autopilot(world, pilot);
    const events = world.step(SAMPLE, { tx: control.tx, ty: control.ty }, control.mine, control.sell, false);
    if (name === 'discover' && world.state.beaconFound && settle < 0) {
      // Beacon found: keep playing ~6 seconds so the frame shows mining in progress.
      // The settle lifts the mining cap and fuel guard, so the laser stays on the beacon.
      settle = Math.floor(DISCOVER_SETTLE_SECONDS / SAMPLE);
      pilot.settle = true;
    }
    if (settle >= 0) {
      settle -= 1;
      // End the settle once the ship has been mining the beacon for a second: the frame
      // must catch the laser on the beacon, and a full hold would stop the mining first.
      if (world.state.miningBody !== null && world.state.miningBody.def.kind === KIND_BEACON
        && settle <= Math.floor(DISCOVER_SETTLE_SECONDS / SAMPLE) - 60) break;
      if (settle < 0) break;
    }
    if (name === 'end' && (world.state.complete || world.state.over)) break;
    if (world.state.over) break;
  }
  const state = world.state;
  if (state.over) return { screen: SCREEN_OVER, best: state.credits };
  // The discover scene ends on the play screen even when the mission just completed, so
  // its frame shows the ship mining the beacon rather than the complete overlay.
  if (state.complete && name !== 'discover') return { screen: SCREEN_COMPLETE, best: state.credits };
  return { screen: SCREEN_PLAY, best: state.credits };
}
