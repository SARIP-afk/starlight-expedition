// The game's rules and state, with no drawing and no browser in it: the ship, the charted
// bodies, the asteroids, scanning, mining, selling, fuel and hull. step() advances one fixed
// step and returns what happened as bit flags, so the caller can react without the world
// knowing about screens or sound. Nothing here allocates after createWorld returns.
import { ASTEROIDS, BODIES, FIELD, KIND_BEACON, KIND_STATION, KIND_WORLD, MINE, RESOURCE_VALUES, SCAN, SHIP, STATION, WORLDS_TO_CHART } from './config.js';
import { createRandom } from './random.js';

export const EVENT_HIT = 1;
export const EVENT_MINE = 2;
export const EVENT_SCAN = 4;
export const EVENT_SELL = 8;
export const EVENT_OVER = 16;
export const EVENT_COMPLETE = 32;

const MAX_LOG = 12;

function edgeDistance(x, y, body) {
  return Math.hypot(x - body.def.x, y - body.def.y) - body.def.radius;
}

export function createWorld(random) {
  const seed = random.seed;
  const state = {
    elapsed: 0,
    ship: { x: 0, y: 0, vx: 0, vy: 0, angle: 0, fuel: SHIP.fuelMax, hull: SHIP.hullMax, thrusting: false },
    bodies: [],
    asteroids: [],
    scanning: null,
    scanProgress: 0,
    /** The body the last "Scanning …" log line was written for: restarts are not re-logged. */
    scanLogBody: null,
    miningBody: null,
    docked: false,
    hitCooldown: 0,
    log: [],
    cargo: {},
    credits: 0,
    totalEarned: 0,
    beaconFound: false,
    chartedWorlds: 0,
    complete: false,
    over: false,
    overReason: null,
  };

  function logLine(text) {
    state.log.push(`[${Math.floor(state.elapsed)}s] ${text}`);
    if (state.log.length > MAX_LOG) state.log.splice(0, state.log.length - MAX_LOG);
  }

  function buildAsteroids(rng) {
    const rocks = [];
    let guard = 0;
    while (rocks.length < ASTEROIDS.count && guard < 400) {
      guard += 1;
      const x = rng.range(60, FIELD.width - 60);
      const y = rng.range(60, FIELD.height - 60);
      let clear = true;
      for (const body of state.bodies) {
        if (Math.hypot(x - body.def.x, y - body.def.y) < body.def.radius + 55) { clear = false; break; }
      }
      if (!clear) continue;
      const angle = rng.range(0, Math.PI * 2);
      const speed = rng.range(3, ASTEROIDS.maxSpeed);
      const radius = rng.range(ASTEROIDS.minRadius, ASTEROIDS.maxRadius);
      const verts = [];
      for (let i = 0; i < 8; i += 1) verts.push(rng.range(0.7, 1.15));
      rocks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: radius, verts });
    }
    return rocks;
  }

  function reset() {
    state.elapsed = 0;
    state.ship.x = 240;
    state.ship.y = 360;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.ship.angle = 0;
    state.ship.fuel = SHIP.fuelMax;
    state.ship.hull = SHIP.hullMax;
    state.ship.thrusting = false;
    state.bodies = BODIES.map((def) => ({ def, charted: def.kind === KIND_STATION, amount: def.amount }));
    state.asteroids = buildAsteroids(createRandom(seed));
    state.scanning = null;
    state.scanProgress = 0;
    state.scanLogBody = null;
    state.miningBody = null;
    state.docked = false;
    state.hitCooldown = 0;
    state.log = [];
    state.cargo = {};
    state.credits = 0;
    state.totalEarned = 0;
    state.beaconFound = false;
    state.chartedWorlds = 0;
    state.complete = false;
    state.over = false;
    state.overReason = null;
    logLine('Launched from Haven Station.');
    logLine('Mission: chart 7 worlds, find the Ancient Beacon.');
  }

  function cargoTotal() {
    let total = 0;
    for (const key of Object.keys(state.cargo)) total += state.cargo[key];
    return total;
  }

  function nearestBody(predicate, maxEdge) {
    let best = null;
    let bestDist = Infinity;
    for (const body of state.bodies) {
      if (!predicate(body)) continue;
      const d = edgeDistance(state.ship.x, state.ship.y, body);
      if (d < maxEdge && d < bestDist) {
        bestDist = d;
        best = body;
      }
    }
    return best;
  }

  /**
   * One fixed step. `control` is the thrust vector (-1..1 each axis), `mine` holds the mining
   * laser, `sell` is a one-shot sell request. With `attract` set (the title screen's
   * backdrop) the ship drifts in a slow circle by the station and nothing can hurt it.
   */
  function step(dt, control, mine, sell, attract) {
    let events = 0;
    state.elapsed += dt;
    const ship = state.ship;
    const station = state.bodies[0];

    for (const rock of state.asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      if (rock.x < -24) rock.x += FIELD.width + 48;
      else if (rock.x > FIELD.width + 24) rock.x -= FIELD.width + 48;
      if (rock.y < -24) rock.y += FIELD.height + 48;
      else if (rock.y > FIELD.height + 24) rock.y -= FIELD.height + 48;
    }

    if (attract) {
      const angle = state.elapsed * 0.25;
      const tx = station.def.x + Math.cos(angle) * 120;
      const ty = station.def.y + Math.sin(angle) * 90;
      const dx = tx - ship.x;
      const dy = ty - ship.y;
      const dist = Math.hypot(dx, dy) || 1;
      const want = Math.min(70, dist * 1.2);
      ship.vx += ((dx / dist) * want - ship.vx) * Math.min(1, dt * 3);
      ship.vy += ((dy / dist) * want - ship.vy) * Math.min(1, dt * 3);
      ship.x += ship.vx * dt;
      ship.y += ship.vy * dt;
      if (Math.hypot(ship.vx, ship.vy) > 20) ship.angle = Math.atan2(ship.vy, ship.vx);
      ship.thrusting = false;
      return 0;
    }

    if (state.over) return 0;

    const thrusting = (control.tx !== 0 || control.ty !== 0) && ship.fuel > 0;
    ship.thrusting = thrusting;
    if (thrusting) {
      ship.vx += control.tx * SHIP.accel * dt;
      ship.vy += control.ty * SHIP.accel * dt;
      ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * dt);
    }
    const drag = Math.max(0, 1 - SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    // Scanning holds the ship steady: strong damping so it stops promptly instead of
    // overshooting through the body it is scanning and cancelling the scan.
    if (state.scanning !== null) {
      const damp = Math.max(0, 1 - 4 * dt);
      ship.vx *= damp;
      ship.vy *= damp;
    }
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    if (ship.x < SHIP.radius) { ship.x = SHIP.radius; ship.vx = Math.abs(ship.vx) * 0.4; }
    else if (ship.x > FIELD.width - SHIP.radius) { ship.x = FIELD.width - SHIP.radius; ship.vx = -Math.abs(ship.vx) * 0.4; }
    if (ship.y < SHIP.radius) { ship.y = SHIP.radius; ship.vy = Math.abs(ship.vy) * 0.4; }
    else if (ship.y > FIELD.height - SHIP.radius) { ship.y = FIELD.height - SHIP.radius; ship.vy = -Math.abs(ship.vy) * 0.4; }
    if (Math.hypot(ship.vx, ship.vy) > 20) ship.angle = Math.atan2(ship.vy, ship.vx);

    if (state.hitCooldown > 0) state.hitCooldown = Math.max(0, state.hitCooldown - dt);
    if (state.hitCooldown === 0) {
      for (const rock of state.asteroids) {
        const dx = ship.x - rock.x;
        const dy = ship.y - rock.y;
        const d = Math.hypot(dx, dy);
        if (d < SHIP.radius + rock.r && d > 0.01) {
          ship.hull = Math.max(0, ship.hull - SHIP.hitDamage);
          state.hitCooldown = SHIP.hitCooldown;
          ship.vx += (dx / d) * 160;
          ship.vy += (dy / d) * 160;
          events |= EVENT_HIT;
          logLine(`Hull hit by asteroid — ${Math.round(ship.hull)}% integrity left.`);
          break;
        }
      }
    }

    state.docked = edgeDistance(ship.x, ship.y, station) < STATION.dockRange;
    if (state.docked) {
      ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + STATION.refuelRate * dt);
      ship.hull = Math.min(SHIP.hullMax, ship.hull + STATION.repairRate * dt);
    }

    // Scanning: start on the nearest uncharted body in range, finish after SCAN.seconds.
    if (state.scanning === null) {
      const target = nearestBody((body) => !body.charted && body.def.kind !== KIND_STATION, SCAN.range);
      if (target !== null) {
        state.scanning = target;
        state.scanProgress = 0;
        if (state.scanLogBody !== target) {
          state.scanLogBody = target;
          logLine(`Scanning ${target.def.name}…`);
        }
      }
    } else {
      const target = state.scanning;
      if (edgeDistance(ship.x, ship.y, target) > SCAN.range + 30) {
        state.scanning = null;
        state.scanProgress = 0;
      } else {
        state.scanProgress += dt;
        if (state.scanProgress >= SCAN.seconds) {
          target.charted = true;
          state.scanning = null;
          state.scanProgress = 0;
          state.scanLogBody = null;
          events |= EVENT_SCAN;
          if (target.def.kind === KIND_BEACON) {
            state.beaconFound = true;
            logLine('ANCIENT BEACON FOUND — Xenocrystal signal!');
          } else if (target.def.kind === KIND_WORLD) {
            state.chartedWorlds += 1;
            logLine(`Charted ${target.def.name} — ${target.def.resource} detected.`);
          } else {
            logLine(`Charted ${target.def.name} — ${target.def.resource} detected.`);
          }
          if (state.chartedWorlds >= WORLDS_TO_CHART && state.beaconFound) {
            state.complete = true;
            events |= EVENT_COMPLETE;
            logLine('MISSION COMPLETE — all worlds charted, beacon found!');
          }
        }
      }
    }

    // Mining: hold the laser on a charted body with stock, inside MINE.range. The loop
    // stops stepping once the mission completes, so this also runs during the discover
    // scene's settle, when the ship keeps mining the beacon after finding it.
    const wasMining = state.miningBody;
    state.miningBody = null;
    if (mine) {
      const target = nearestBody(
        (body) => body.charted && body.def.resource !== null && body.amount > 0,
        MINE.range,
      );
      if (target !== null && cargoTotal() < MINE.cargoMax) {
        const take = Math.min(MINE.rate * dt, target.amount, MINE.cargoMax - cargoTotal());
        if (take > 0) {
          if (wasMining !== target) logLine(`Mining ${target.def.resource} at ${target.def.name}.`);
          target.amount -= take;
          state.cargo[target.def.resource] = (state.cargo[target.def.resource] ?? 0) + take;
          state.miningBody = target;
          events |= EVENT_MINE;
        }
      }
    }

    // Selling: one shot, only while docked, only with cargo aboard. The value is the exact
    // cargo times its prices, rounded once at the end, and the hold is emptied even when the
    // total rounds to 0: a dust of less than one unit must never wedge the hold above zero.
    if (sell && state.docked && cargoTotal() > 0) {
      let value = 0;
      for (const key of Object.keys(state.cargo)) {
        value += state.cargo[key] * (RESOURCE_VALUES[key] ?? 0);
      }
      value = Math.round(value);
      state.cargo = {};
      if (value > 0) {
        state.credits += value;
        state.totalEarned += value;
        events |= EVENT_SELL;
        logLine(`Sold cargo for ${value} credits at Haven Station.`);
      }
    }

    if (ship.fuel <= 0 && !state.docked) {
      state.over = true;
      state.overReason = 'stranded';
      events |= EVENT_OVER;
      logLine('Out of fuel — stranded in deep space.');
    } else if (ship.hull <= 0) {
      state.over = true;
      state.overReason = 'destroyed';
      events |= EVENT_OVER;
      logLine('Hull destroyed.');
    }
    return events;
  }

  reset();
  return { state, reset, step, cargoTotal };
}
