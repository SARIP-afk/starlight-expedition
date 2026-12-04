// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between five screens: title, play, paused, game over and mission complete.
//
// ?seed=N fixes the starfield and asteroid scatter. ?shot=start|play|discover|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_COMPLETE, EVENT_HIT, EVENT_MINE, EVENT_OVER, EVENT_SCAN, EVENT_SELL } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_SELL, createInput } from './input.js';
import { createRenderer, SCREEN_COMPLETE, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

/** Tiny WebAudio bleeps: no audio files, just oscillators. Created on the first gesture. */
const sound = (() => {
  let audio = null;
  let thrustOsc = null;
  let thrustGain = null;
  let muted = false;
  function ensure() {
    if (audio !== null) return;
    try {
      const Ctor = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctor) return;
      audio = new Ctor();
      thrustOsc = audio.createOscillator();
      thrustGain = audio.createGain();
      thrustOsc.type = 'sawtooth';
      thrustOsc.frequency.value = 52;
      thrustGain.gain.value = 0;
      thrustOsc.connect(thrustGain).connect(audio.destination);
      thrustOsc.start();
    } catch {
      audio = null;
    }
  }
  function blip(freq, seconds, type, volume) {
    if (audio === null || muted) return;
    try {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(volume, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + seconds);
      osc.connect(gain).connect(audio.destination);
      osc.start();
      osc.stop(audio.currentTime + seconds);
    } catch {
      // Sound is garnish: a failure here must never break the game.
    }
  }
  return {
    unlock() { ensure(); if (audio !== null && audio.state === 'suspended') audio.resume().catch(() => {}); },
    toggleMute() { muted = !muted; return muted; },
    isMuted() { return muted; },
    setThrust(on) {
      if (audio === null || thrustGain === null) return;
      try {
        thrustGain.gain.setTargetAtTime(on && !muted ? 0.035 : 0, audio.currentTime, 0.05);
      } catch {
        // Ignore.
      }
    },
    scan() { blip(660, 0.12, 'sine', 0.12); setTimeout(() => blip(880, 0.16, 'sine', 0.12), 90); },
    mine() { blip(440, 0.07, 'triangle', 0.06); },
    hit() { blip(110, 0.22, 'sawtooth', 0.16); },
    sell() { blip(880, 0.1, 'sine', 0.1); setTimeout(() => blip(1318, 0.14, 'sine', 0.1), 80); },
    complete() {
      [523, 659, 784, 1046].forEach((freq, i) => setTimeout(() => blip(freq, 0.2, 'sine', 0.12), i * 110));
    },
  };
})();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, false, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let muted = false;
  let accumulator = 0;
  let last = performance.now();
  let sellRequested = false;
  let autopilotPoint = null;
  let autopilotBody = null;
  /** Fixed hold point near the clicked body, set once at the click (see below). */
  let autopilotStandoff = null;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    sellRequested = false;
    autopilotPoint = null;
    autopilotBody = null;
    autopilotStandoff = null;
    input.clearAutopilot();
    screen = SCREEN_PLAY;
    announce('Playing. Chart all 7 worlds and find the Ancient Beacon.');
  }

  function endGame(reason) {
    screen = SCREEN_OVER;
    if (world.state.totalEarned > best) {
      best = world.state.totalEarned;
      saveBest(best);
    }
    announce(reason === 'stranded' ? 'Stranded. Out of fuel.' : 'Game over. Ship destroyed.');
  }

  function completeGame() {
    screen = SCREEN_COMPLETE;
    if (world.state.totalEarned > best) {
      best = world.state.totalEarned;
      saveBest(best);
    }
    sound.complete();
    announce(`Mission complete. ${world.state.totalEarned} credits earned.`);
  }

  /** The point to hold at near a body: outside its edge, on the ship's side of it. */
  function standoffPoint(body) {
    const ship = world.state.ship;
    const dx = ship.x - body.def.x;
    const dy = ship.y - body.def.y;
    const dist = Math.hypot(dx, dy) || 1;
    const gap = body.def.radius + 55;
    return { x: body.def.x + (dx / dist) * gap, y: body.def.y + (dy / dist) * gap };
  }

  /** Steer the ship toward a point, the same arrive behaviour the screenshot pilot uses. */
  function steerToward(x, y) {
    const ship = world.state.ship;
    const dx = x - ship.x;
    const dy = y - ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 26) return { tx: 0, ty: 0 };
    const want = Math.min(280, dist * 1.6);
    let ax = (dx / dist) * want - ship.vx;
    let ay = (dy / dist) * want - ship.vy;
    // Same rule as the screenshot pilot: no asteroid shove close to the target.
    if (dist > 140) {
      for (const rock of world.state.asteroids) {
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

  function handleActions() {
    const actions = input.takeActions();
    if (actions & (ACTION_CONFIRM | ACTION_SELL | ACTION_MUTE)) sound.unlock();
    if (actions & ACTION_MUTE) {
      muted = sound.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_COMPLETE)) {
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      sound.setThrust(false);
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (actions & ACTION_SELL) sellRequested = true;
    // A fresh click on the map (while playing) becomes the autopilot target. A click on a
    // body fixes its hold point once, from the ship's side at the click: recomputing it
    // every frame would swing the target across the body as the ship passes it.
    const point = input.autopilotTarget();
    if (point !== null && screen === SCREEN_PLAY) {
      autopilotPoint = point;
      autopilotBody = null;
      autopilotStandoff = null;
      for (const body of world.state.bodies) {
        if (Math.hypot(point.x - body.def.x, point.y - body.def.y) < body.def.radius + 55) {
          autopilotBody = body;
          autopilotStandoff = standoffPoint(body);
          break;
        }
      }
      input.clearAutopilot();
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { tx: 0, ty: 0 }, false, false, true);
      return;
    }
    const keys = input.vector();
    let control = keys;
    if ((keys.tx !== 0 || keys.ty !== 0) && autopilotPoint !== null) {
      autopilotPoint = null;
      autopilotBody = null;
      autopilotStandoff = null;
    }
    if (autopilotPoint !== null && keys.tx === 0 && keys.ty === 0) {
      const target = autopilotBody !== null
        ? autopilotStandoff
        : autopilotPoint;
      control = steerToward(target.x, target.y);
      if (Math.hypot(target.x - world.state.ship.x, target.y - world.state.ship.y) < 26) {
        autopilotPoint = null;
        autopilotBody = null;
        autopilotStandoff = null;
      }
    }
    const mine = input.mining();
    const events = world.step(STEP, control, mine, sellRequested, false);
    sellRequested = false;
    sound.setThrust(world.state.ship.thrusting);
    if (events & EVENT_SCAN) sound.scan();
    if (events & EVENT_MINE) sound.mine();
    if (events & EVENT_HIT) {
      sound.hit();
      announce(`Hull hit. ${Math.max(0, Math.round(world.state.ship.hull))}% integrity left.`);
    }
    if (events & EVENT_SELL) sound.sell();
    if (events & EVENT_OVER) {
      sound.setThrust(false);
      endGame(world.state.overReason);
    } else if (events & EVENT_COMPLETE) {
      sound.setThrust(false);
      completeGame();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const marker = screen === SCREEN_PLAY && autopilotPoint !== null
      ? (autopilotBody !== null ? autopilotStandoff : autopilotPoint)
      : null;
    renderer.draw(world.state, screen, best, muted, marker);
  }

  // Leaving the tab pauses a running game rather than letting the ship drift unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      sound.setThrust(false);
      announce('Paused.');
    }
  });

  announce('Starlight Expedition. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
