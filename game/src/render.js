// Drawing only: the world's state and the current screen in, pixels out. The playfield is a
// fixed 1280x720 canvas; CSS scales it to the window. Text is big and high-contrast so a
// screenshot reads at a glance: the HUD carries FUEL, HULL, CREDITS and CARGO, and the right
// panel carries the DISCOVERY LOG. Every animation is driven by state.elapsed, never by
// Date.now(), so the same step count always paints the same frame.
import { BODIES, FIELD, KIND_BEACON, KIND_WORLD } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_COMPLETE = 'complete';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const INK = '#eef1f5';
const MUTED = '#9aa7bd';
const GOLD = '#ffd76a';
const CYAN = '#7ce8ff';
const PANEL_BG = 'rgba(6, 10, 22, 0.78)';
const HUD_BG = 'rgba(6, 10, 22, 0.82)';

/** The fixed starfield and nebulae, from a fixed seed: the same sky every run. */
const SKY = (() => {
  const rng = createRandom(20261204);
  const stars = [];
  for (let i = 0; i < 240; i += 1) {
    stars.push({ x: rng.range(0, FIELD.width), y: rng.range(0, FIELD.height), r: rng.range(0.6, 2.2), phase: rng.range(0, Math.PI * 2), speed: rng.range(0.4, 1.6) });
  }
  const nebulae = [
    { x: 300, y: 180, r: 260, color: 'rgba(88, 60, 160, 0.20)' },
    { x: 1020, y: 520, r: 300, color: 'rgba(20, 90, 140, 0.18)' },
    { x: 640, y: 620, r: 220, color: 'rgba(160, 60, 90, 0.13)' },
  ];
  return { stars, nebulae };
})();

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;

  function text(value, x, y, size, color, align, weight) {
    context.font = `${weight ?? 400} ${size}px ${FONT}`;
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function bar(x, y, width, height, fraction, fill, back) {
    context.fillStyle = back;
    context.fillRect(x, y, width, height);
    context.fillStyle = fill;
    context.fillRect(x, y, Math.max(0, Math.min(1, fraction)) * width, height);
    context.strokeStyle = 'rgba(255,255,255,0.35)';
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, width, height);
  }

  function drawSky(state) {
    context.fillStyle = '#04060f';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const nebula of SKY.nebulae) {
      const gradient = context.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.r);
      gradient.addColorStop(0, nebula.color);
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      context.fillStyle = gradient;
      context.fillRect(nebula.x - nebula.r, nebula.y - nebula.r, nebula.r * 2, nebula.r * 2);
    }
    for (const star of SKY.stars) {
      const alpha = 0.3 + 0.65 * Math.abs(Math.sin(state.elapsed * star.speed + star.phase));
      context.globalAlpha = alpha;
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawBody(state, body) {
    const def = body.def;
    const x = def.x;
    const y = def.y;
    if (def.kind === KIND_BEACON) {
      const pulse = 30 + 6 * Math.sin(state.elapsed * 3);
      const glow = context.createRadialGradient(x, y, 0, x, y, pulse + 26);
      glow.addColorStop(0, 'rgba(255, 224, 102, 0.55)');
      glow.addColorStop(1, 'rgba(255, 224, 102, 0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(x, y, pulse + 26, 0, Math.PI * 2);
      context.fill();
      context.save();
      context.translate(x, y);
      context.rotate(state.elapsed * 0.5);
      context.fillStyle = def.color;
      context.beginPath();
      context.moveTo(0, -def.radius);
      context.lineTo(def.radius * 0.7, 0);
      context.lineTo(0, def.radius);
      context.lineTo(-def.radius * 0.7, 0);
      context.closePath();
      context.fill();
      context.restore();
      context.strokeStyle = '#fff2b0';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(x, y, pulse, 0, Math.PI * 2);
      context.stroke();
    } else if (def.kind === 0) {
      // Haven Station: a hexagonal hub with docking arms and a blinking beacon light.
      context.fillStyle = def.color2;
      context.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        const px = x + Math.cos(a) * def.radius;
        const py = y + Math.sin(a) * def.radius;
        if (i === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fill();
      context.strokeStyle = def.color;
      context.lineWidth = 3;
      context.stroke();
      context.strokeStyle = def.color;
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(x - def.radius - 18, y);
      context.lineTo(x - def.radius + 6, y);
      context.moveTo(x + def.radius - 6, y);
      context.lineTo(x + def.radius + 18, y);
      context.moveTo(x, y - def.radius - 14);
      context.lineTo(x, y - def.radius + 6);
      context.stroke();
      if (Math.sin(state.elapsed * 2) > 0) {
        context.fillStyle = '#ff5c5c';
        context.beginPath();
        context.arc(x, y - def.radius - 16, 4, 0, Math.PI * 2);
        context.fill();
      }
      context.fillStyle = '#0a1420';
      context.beginPath();
      context.arc(x, y, 12, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = CYAN;
      context.beginPath();
      context.arc(x, y, 6, 0, Math.PI * 2);
      context.fill();
    } else if (def.kind === 3) {
      // Derelict Hulk: a broken dark hull, tilted, with a jagged edge.
      context.save();
      context.translate(x, y);
      context.rotate(-0.4);
      context.fillStyle = def.color2;
      context.beginPath();
      context.moveTo(-def.radius, -10);
      context.lineTo(def.radius * 0.5, -16);
      context.lineTo(def.radius, 0);
      context.lineTo(def.radius * 0.4, 12);
      context.lineTo(-def.radius * 0.6, 14);
      context.closePath();
      context.fill();
      context.strokeStyle = def.color;
      context.lineWidth = 2;
      context.stroke();
      context.strokeStyle = '#ff8c5c';
      context.beginPath();
      context.moveTo(-8, -12);
      context.lineTo(4, 10);
      context.stroke();
      context.restore();
    } else if (def.kind === KIND_WORLD) {
      const gradient = context.createRadialGradient(x - def.radius * 0.35, y - def.radius * 0.4, def.radius * 0.1, x, y, def.radius);
      gradient.addColorStop(0, def.color);
      gradient.addColorStop(1, def.color2);
      context.fillStyle = gradient;
      context.beginPath();
      context.arc(x, y, def.radius, 0, Math.PI * 2);
      context.fill();
      if (def.ring) {
        context.strokeStyle = 'rgba(220, 230, 255, 0.55)';
        context.lineWidth = 3;
        context.beginPath();
        context.ellipse(x, y, def.radius * 1.6, def.radius * 0.45, -0.35, 0, Math.PI * 2);
        context.stroke();
      }
      // A soft atmosphere rim.
      context.strokeStyle = 'rgba(255,255,255,0.25)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(x, y, def.radius, 0, Math.PI * 2);
      context.stroke();
    }
    // Uncharted bodies wear a dashed ring so the player can spot what is left to find.
    if (!body.charted && def.kind !== 0) {
      context.save();
      context.strokeStyle = 'rgba(255, 215, 106, 0.75)';
      context.lineWidth = 2;
      context.setLineDash([8, 8]);
      context.lineDashOffset = -state.elapsed * 12;
      context.beginPath();
      context.arc(x, y, def.radius + 12, 0, Math.PI * 2);
      context.stroke();
      context.restore();
    }
    // Labels: name above, status below. Uncharted worlds hide their resource.
    text(def.name, x, y - def.radius - 26, 15, INK, 'center', 700);
    if (def.kind === 0) {
      text('HOME · dock to refuel & sell', x, y + def.radius + 20, 13, MUTED, 'center');
    } else if (!body.charted) {
      text('UNCHARTED — fly close to scan', x, y + def.radius + 20, 13, GOLD, 'center', 700);
    } else if (def.resource !== null) {
      text(`${def.resource} · ${Math.floor(body.amount)} left`, x, y + def.radius + 20, 13, CYAN, 'center', 700);
    }
  }

  function drawAsteroids(state) {
    for (const rock of state.asteroids) {
      context.fillStyle = '#6a6f7a';
      context.beginPath();
      for (let i = 0; i < rock.verts.length; i += 1) {
        const a = (Math.PI * 2 * i) / rock.verts.length;
        const px = rock.x + Math.cos(a) * rock.r * rock.verts[i];
        const py = rock.y + Math.sin(a) * rock.r * rock.verts[i];
        if (i === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fill();
      context.strokeStyle = '#3a3f4a';
      context.lineWidth = 1.5;
      context.stroke();
    }
  }

  function drawShip(state) {
    const ship = state.ship;
    const x = ship.x;
    const y = ship.y;
    // Blink while invulnerable after a hit.
    if (state.hitCooldown > 0 && Math.floor(state.elapsed * 10) % 2 === 0) return;
    context.save();
    context.translate(x, y);
    context.rotate(ship.angle);
    if (ship.thrusting) {
      const flicker = 14 + 5 * Math.sin(state.elapsed * 40);
      context.fillStyle = '#ff9a3c';
      context.beginPath();
      context.moveTo(-10, 6);
      context.lineTo(-10 - flicker, 0);
      context.lineTo(-10, -6);
      context.closePath();
      context.fill();
    }
    context.fillStyle = '#f2f6ff';
    context.beginPath();
    context.moveTo(16, 0);
    context.lineTo(-10, 9);
    context.lineTo(-5, 0);
    context.lineTo(-10, -9);
    context.closePath();
    context.fill();
    context.strokeStyle = CYAN;
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = CYAN;
    context.beginPath();
    context.arc(2, 0, 3.5, 0, Math.PI * 2);
    context.fill();
    context.restore();
    // Mining beam to the body being mined.
    if (state.miningBody !== null) {
      const target = state.miningBody.def;
      context.strokeStyle = 'rgba(255, 190, 80, 0.9)';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(target.x, target.y);
      context.stroke();
      context.fillStyle = GOLD;
      context.beginPath();
      context.arc(target.x, target.y, 5 + 2 * Math.sin(state.elapsed * 10), 0, Math.PI * 2);
      context.fill();
    }
    // Scan progress ring over the body being scanned.
    if (state.scanning !== null) {
      const target = state.scanning.def;
      const fraction = state.scanning === null ? 0 : Math.min(1, state.scanProgress / 2.5);
      context.strokeStyle = 'rgba(124, 232, 255, 0.25)';
      context.lineWidth = 5;
      context.beginPath();
      context.arc(target.x, target.y, target.radius + 22, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = CYAN;
      context.beginPath();
      context.arc(target.x, target.y, target.radius + 22, -Math.PI / 2, -Math.PI / 2 + fraction * Math.PI * 2);
      context.stroke();
      text('SCANNING…', target.x, target.y - target.radius - 44, 14, CYAN, 'center', 700);
    }
  }

  function drawMarker(state, marker) {
    if (marker === null) return;
    // The pulse is driven by state.elapsed, so a screenshot scene is deterministic.
    const pulse = 16 + 3 * Math.sin(state.elapsed * 5);
    context.strokeStyle = GOLD;
    context.lineWidth = 2;
    context.setLineDash([6, 6]);
    context.beginPath();
    context.arc(marker.x, marker.y, pulse, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    context.beginPath();
    context.moveTo(marker.x - pulse - 8, marker.y);
    context.lineTo(marker.x - pulse + 4, marker.y);
    context.moveTo(marker.x + pulse - 4, marker.y);
    context.lineTo(marker.x + pulse + 8, marker.y);
    context.moveTo(marker.x, marker.y - pulse - 8);
    context.lineTo(marker.x, marker.y - pulse + 4);
    context.moveTo(marker.x, marker.y + pulse - 4);
    context.lineTo(marker.x, marker.y + pulse + 8);
    context.stroke();
  }

  function drawHud(state, muted) {
    context.fillStyle = HUD_BG;
    context.fillRect(0, 0, FIELD.width, 56);
    context.fillStyle = 'rgba(255,255,255,0.12)';
    context.fillRect(0, 56, FIELD.width, 1);
    text('FUEL', 18, 35, 16, MUTED, 'left', 700);
    bar(72, 20, 130, 16, state.ship.fuel / 100, state.ship.fuel < 25 ? '#ff5c5c' : '#5ce88a', '#1c2733');
    text(`${Math.round(state.ship.fuel)}%`, 210, 35, 20, INK, 'left', 700);
    text('HULL', 268, 35, 16, MUTED, 'left', 700);
    bar(322, 20, 130, 16, state.ship.hull / 100, state.ship.hull < 30 ? '#ff5c5c' : '#5ca8e8', '#1c2733');
    text(`${Math.round(state.ship.hull)}%`, 460, 35, 20, INK, 'left', 700);
    text('CREDITS', 540, 35, 16, MUTED, 'left', 700);
    text(`${state.credits.toLocaleString('en-US')}`, 628, 36, 26, GOLD, 'left', 700);
    let cargoTotal = 0;
    const cargoBits = [];
    for (const key of Object.keys(state.cargo)) {
      const units = Math.floor(state.cargo[key]);
      if (units > 0) {
        cargoTotal += units;
        cargoBits.push(`${key} ${units}`);
      }
    }
    text('CARGO', 790, 35, 16, MUTED, 'left', 700);
    text(`${cargoTotal}/80`, 858, 36, 26, INK, 'left', 700);
    if (cargoBits.length > 0) text(cargoBits.join(' · '), 948, 35, 15, CYAN, 'left', 700);
    else text('hold empty', 948, 35, 15, MUTED, 'left');
    if (muted) text('MUTED (M)', 1230, 35, 14, MUTED, 'right', 700);
  }

  function wrapLines(value, maxChars) {
    const words = value.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      if ((line + ' ' + word).trim().length > maxChars && line !== '') {
        lines.push(line);
        line = word;
      } else line = (line + ' ' + word).trim();
    }
    if (line !== '') lines.push(line);
    return lines;
  }

  function drawLogPanel(state) {
    const x = 968;
    const y = 68;
    const width = 296;
    context.fillStyle = PANEL_BG;
    context.fillRect(x, y, width, 300);
    context.strokeStyle = 'rgba(255,255,255,0.18)';
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, width, 300);
    text('DISCOVERY LOG', x + 14, y + 26, 16, GOLD, 'left', 700);
    const beacon = state.beaconFound ? 'BEACON: FOUND' : 'BEACON: ???';
    text(`CHARTED ${state.chartedWorlds}/7  ·  ${beacon}`, x + 14, y + 50, 14, INK, 'left', 700);
    context.fillStyle = 'rgba(255,255,255,0.12)';
    context.fillRect(x + 14, y + 60, width - 28, 1);
    const entries = state.log.slice(-6);
    let lineY = y + 84;
    for (const entry of entries) {
      for (const line of wrapLines(entry, 34)) {
        text(line, x + 14, lineY, 13, INK, 'left');
        lineY += 17;
        if (lineY > y + 292) break;
      }
      if (lineY > y + 292) break;
    }
    if (state.docked) {
      text('DOCKED — press S to sell cargo', 640, 668, 18, GOLD, 'center', 700);
    }
  }

  function drawControlsHint() {
    text('WASD / Arrows thrust  ·  E mine  ·  S sell (docked)  ·  Click autopilot  ·  P pause  ·  M mute', 16, 700, 14, MUTED, 'left');
  }

  function drawPanel(title, lines, prompt, state) {
    const width = 780;
    const height = 150 + lines.length * 30 + 70;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(4, 7, 16, 0.88)';
    context.fillRect(x, y, width, height);
    context.strokeStyle = 'rgba(255, 215, 106, 0.5)';
    context.lineWidth = 2;
    context.strokeRect(x + 1, y + 1, width - 2, height - 2);
    text(title, FIELD.width / 2, y + 72, 48, GOLD, 'center', 800);
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 122 + i * 30, 20, INK, 'center');
    }
    if (state !== null && Math.floor(state.elapsed * 2) % 2 === 0) {
      text(prompt, FIELD.width / 2, y + height - 34, 22, CYAN, 'center', 700);
    }
  }

  function drawField(state) {
    drawSky(state);
    for (const body of state.bodies) drawBody(state, body);
    drawAsteroids(state);
    drawShip(state);
  }

  /** Paint one frame: the field, the HUD and log, the autopilot marker, then the screen overlay. */
  function draw(state, screen, best, muted, marker) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, FIELD.width, FIELD.height);
    drawField(state);
    if (screen === SCREEN_TITLE) {
      const lines = [
        'Chart 7 worlds. Find the Ancient Beacon. Bring the riches home.',
        'Fly close to a world to scan it, hold E to mine it, dock at Haven Station',
        'and press S to sell your cargo for credits. Watch your fuel and hull.',
        '',
        `BEST HAUL: ${best.toLocaleString('en-US')} credits`,
      ];
      drawPanel('STARLIGHT EXPEDITION', lines, 'Press SPACE or click to launch', state);
      return;
    }
    drawHud(state, muted);
    // The log panel stays off the game-over and mission-complete screens: the overlay
    // panel covers its left edge and would cut its lines mid-word.
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawLogPanel(state);
    drawMarker(state, marker);
    drawControlsHint();
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The stars will wait for you.'], 'Press P to resume', state);
    } else if (screen === SCREEN_OVER) {
      const reason = state.overReason === 'stranded' ? 'Out of fuel — stranded in deep space.' : 'Hull destroyed by asteroids.';
      drawPanel('MISSION FAILED', [
        reason,
        `Worlds charted: ${state.chartedWorlds}/7   ·   Credits earned: ${state.totalEarned.toLocaleString('en-US')}`,
        `Best haul: ${best.toLocaleString('en-US')} credits`,
      ], 'Press SPACE or click to try again', state);
    } else if (screen === SCREEN_COMPLETE) {
      drawPanel('MISSION COMPLETE', [
        'All 7 worlds charted. The Ancient Beacon found.',
        `Credits earned: ${state.totalEarned.toLocaleString('en-US')}   ·   Best haul: ${best.toLocaleString('en-US')} credits`,
      ], 'Press SPACE or click to fly again', state);
    }
  }

  return { draw };
}
