// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. The island is drawn from its own materials — sea, sand, coral rock, palm, fire —
// and the HUD is driftwood panels with amber text, the same art as the world. Numbers use
// tabular digits so the clock never shifts.
import { CLOCK, FIELD, FIRE, FONT, ISLAND, PALETTE, PLAYER, RECIPES } from './config.js';
import { hourOf, lightLevel, phaseLabel } from './daynight.js';
import { nearestResource, nearestUsable } from './player.js';
import { nearestFire } from './crafting.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const INV_ORDER = [
  { id: 'kayu', label: 'Kayu', color: '#8a6242' },
  { id: 'kelapa', label: 'Kelapa', color: '#7a5230' },
  { id: 'ikan', label: 'Ikan', color: '#c8d8dc' },
  { id: 'ikanMasak', label: 'Ikan bakar', color: '#e07840' },
  { id: 'batu', label: 'Batu', color: '#9aa0a8' },
  { id: 'air', label: 'Air', color: '#6fc3d8' },
  { id: 'mutiara', label: 'Mutiara', color: '#d8f4ff' },
];

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mixHex(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(lerp(v, pb[i], t))).join(',')})`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight ?? 400}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ?? 400} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function panel(x, y, w, h, radius) {
    const r = radius ?? 10;
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
    context.fillStyle = 'rgba(42,31,22,0.82)';
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.stroke();
  }

  function drawSea(state, light) {
    const grad = context.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, mixHex(PALETTE.seaDeep, PALETTE.dusk, 1 - light));
    grad.addColorStop(1, mixHex(PALETTE.sea, PALETTE.night, 1 - light));
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Slow swell rings around the island, drawn from the clock so they never flicker.
    const t = state.time;
    context.strokeStyle = 'rgba(191,230,221,0.20)';
    context.lineWidth = 2;
    for (let ring = 0; ring < 3; ring += 1) {
      const phase = ((t * 0.12 + ring / 3) % 1) * Math.PI * 2;
      const swell = 1 + 0.03 * Math.sin(phase);
      context.beginPath();
      context.ellipse(ISLAND.cx, ISLAND.cy, (ISLAND.rx + 26 + ring * 22) * swell, (ISLAND.ry + 22 + ring * 18) * swell, 0, 0, Math.PI * 2);
      context.stroke();
    }
    // Sunset band on the water at dusk.
    if (light < 0.95 && light > 0.3) {
      context.fillStyle = `rgba(224,120,64,${(0.95 - light) * 0.25})`;
      context.fillRect(0, ISLAND.cy - ISLAND.ry - 40, FIELD.width, 26);
    }
  }

  function drawIsland(state, light) {
    // Wet sand rim, then dry sand.
    context.fillStyle = mixHex(PALETTE.sandWet, PALETTE.dusk, (1 - light) * 0.5);
    context.beginPath();
    context.ellipse(ISLAND.cx, ISLAND.cy, ISLAND.rx + 14, ISLAND.ry + 12, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = mixHex(PALETTE.sand, PALETTE.sandDark, (1 - light) * 0.45);
    context.beginPath();
    context.ellipse(ISLAND.cx, ISLAND.cy, ISLAND.rx, ISLAND.ry, 0, 0, Math.PI * 2);
    context.fill();
    // Coral rock clusters.
    for (const rock of state.features.rocks) {
      context.fillStyle = mixHex('#a88a70', PALETTE.dusk, (1 - light) * 0.4);
      context.beginPath();
      context.arc(rock.x, rock.y, rock.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = mixHex('#c9a582', PALETTE.dusk, (1 - light) * 0.4);
      context.beginPath();
      context.arc(rock.x - rock.r * 0.25, rock.y - rock.r * 0.25, rock.r * 0.55, 0, Math.PI * 2);
      context.fill();
    }
    // Tide pools: the fish live here.
    for (const pool of state.features.pools) {
      context.fillStyle = mixHex('#2e7d8c', PALETTE.night, (1 - light) * 0.55);
      context.beginPath();
      context.ellipse(pool.x, pool.y, pool.rx, pool.ry, 0, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = 'rgba(191,230,221,0.5)';
      context.lineWidth = 2;
      context.stroke();
    }
    // Palms.
    for (const palm of state.features.palms) {
      const lean = palm.lean * 26;
      context.strokeStyle = mixHex(PALETTE.driftwood, PALETTE.dusk, (1 - light) * 0.4);
      context.lineWidth = 7 * palm.size;
      context.beginPath();
      context.moveTo(palm.x, palm.y);
      context.quadraticCurveTo(palm.x + lean * 0.5, palm.y - 34 * palm.size, palm.x + lean, palm.y - 52 * palm.size);
      context.stroke();
      context.fillStyle = mixHex(PALETTE.palm, PALETTE.palmDark, (1 - light) * 0.4);
      for (let frond = 0; frond < 5; frond += 1) {
        const angle = -Math.PI / 2 + (frond - 2) * 0.5;
        context.beginPath();
        context.ellipse(
          palm.x + lean + Math.cos(angle) * 20 * palm.size,
          palm.y - 52 * palm.size + Math.sin(angle) * 12 * palm.size,
          22 * palm.size, 7 * palm.size, angle, 0, Math.PI * 2,
        );
        context.fill();
      }
    }
    drawLighthouse(state, light);
  }

  function drawLighthouse(state, light) {
    const x = ISLAND.cx;
    const y = ISLAND.cy - ISLAND.ry + 46;
    // Stone base and the little tower Sari keeps.
    context.fillStyle = mixHex('#e8dcc8', PALETTE.dusk, (1 - light) * 0.4);
    context.fillRect(x - 26, y - 58, 52, 58);
    context.fillStyle = mixHex(PALETTE.coralDeep, PALETTE.dusk, (1 - light) * 0.4);
    context.fillRect(x - 26, y - 58, 52, 10);
    context.fillRect(x - 26, y - 30, 52, 8);
    context.fillStyle = light < 0.6 ? PALETTE.fireCore : '#3a2b52';
    context.beginPath();
    context.arc(x, y - 66, 9, 0, Math.PI * 2);
    context.fill();
    // The lamp sweeps the sea at night.
    if (light < 0.6) {
      const angle = state.time * 0.5;
      const grad = context.createLinearGradient(x, y - 66, x + Math.cos(angle) * 260, y - 66 + Math.sin(angle) * 260);
      grad.addColorStop(0, 'rgba(255,233,168,0.35)');
      grad.addColorStop(1, 'rgba(255,233,168,0)');
      context.fillStyle = grad;
      context.beginPath();
      context.moveTo(x, y - 66);
      context.lineTo(x + Math.cos(angle - 0.12) * 260, y - 66 + Math.sin(angle - 0.12) * 260);
      context.lineTo(x + Math.cos(angle + 0.12) * 260, y - 66 + Math.sin(angle + 0.12) * 260);
      context.closePath();
      context.fill();
    }
  }

  function drawResource(resource, time) {
    const bob = Math.sin(time * 2 + resource.bob) * 2;
    const y = resource.y + bob;
    if (resource.kind === 'kayu') {
      context.save();
      context.translate(resource.x, y);
      context.rotate(0.5);
      context.fillStyle = PALETTE.driftwood;
      context.fillRect(-18, -5, 36, 10);
      context.fillStyle = PALETTE.driftwoodLight;
      context.fillRect(-18, -5, 36, 4);
      context.restore();
    } else if (resource.kind === 'kelapa') {
      context.fillStyle = '#6b4423';
      context.beginPath();
      context.arc(resource.x, y, 11, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#8a6242';
      context.beginPath();
      context.arc(resource.x - 3, y - 3, 5, 0, Math.PI * 2);
      context.fill();
    } else if (resource.kind === 'ikan') {
      context.save();
      context.translate(resource.x, y);
      context.fillStyle = '#c8d8dc';
      context.beginPath();
      context.ellipse(0, 0, 12, 5, 0.3, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.moveTo(-10, 0);
      context.lineTo(-17, -5);
      context.lineTo(-17, 5);
      context.closePath();
      context.fill();
      context.restore();
    } else {
      context.fillStyle = '#9aa0a8';
      context.beginPath();
      context.moveTo(resource.x - 12, resource.y + 6);
      context.lineTo(resource.x - 4, resource.y - 9);
      context.lineTo(resource.x + 10, resource.y - 5);
      context.lineTo(resource.x + 12, resource.y + 7);
      context.closePath();
      context.fill();
    }
  }

  function drawStructure(structure, time) {
    if (structure.kind === 'api') {
      // Stone ring, crossed logs, and a flame that never holds still.
      context.fillStyle = '#8a8f96';
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * Math.PI * 2;
        context.beginPath();
        context.arc(structure.x + Math.cos(a) * 22, structure.y + Math.sin(a) * 16, 6, 0, Math.PI * 2);
        context.fill();
      }
      context.strokeStyle = PALETTE.driftwood;
      context.lineWidth = 6;
      context.beginPath();
      context.moveTo(structure.x - 14, structure.y + 6);
      context.lineTo(structure.x + 14, structure.y - 6);
      context.moveTo(structure.x + 14, structure.y + 6);
      context.lineTo(structure.x - 14, structure.y - 6);
      context.stroke();
      if (structure.lit) {
        const flick = Math.sin(time * 9 + structure.flicker * 7) * 3 + Math.sin(time * 23) * 2;
        const h = 30 + flick;
        context.fillStyle = PALETTE.ember;
        context.beginPath();
        context.moveTo(structure.x - 12, structure.y);
        context.quadraticCurveTo(structure.x - 6, structure.y - h * 0.7, structure.x, structure.y - h);
        context.quadraticCurveTo(structure.x + 6, structure.y - h * 0.7, structure.x + 12, structure.y);
        context.closePath();
        context.fill();
        context.fillStyle = PALETTE.fireCore;
        context.beginPath();
        context.moveTo(structure.x - 6, structure.y);
        context.quadraticCurveTo(structure.x - 3, structure.y - h * 0.45, structure.x, structure.y - h * 0.62);
        context.quadraticCurveTo(structure.x + 3, structure.y - h * 0.45, structure.x + 6, structure.y);
        context.closePath();
        context.fill();
      }
    } else if (structure.kind === 'dinding') {
      context.fillStyle = '#b8a894';
      context.fillRect(structure.x - 24, structure.y - 12, 48, 24);
      context.fillStyle = '#8a7a66';
      context.fillRect(structure.x - 24, structure.y - 12, 48, 7);
      context.strokeStyle = '#6b5d4c';
      context.lineWidth = 2;
      context.strokeRect(structure.x - 24, structure.y - 12, 48, 24);
      context.beginPath();
      context.moveTo(structure.x, structure.y - 12);
      context.lineTo(structure.x, structure.y + 12);
      context.stroke();
      if (structure.hp < 3) {
        context.fillStyle = PALETTE.danger;
        text(`${structure.hp}`, structure.x, structure.y - 18, 16, PALETTE.danger, 'center', 700);
      }
    } else {
      // Rain catcher: bamboo poles and a clay jar that fills with rain.
      context.strokeStyle = PALETTE.driftwood;
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(structure.x - 14, structure.y + 10);
      context.lineTo(structure.x - 14, structure.y - 16);
      context.moveTo(structure.x + 14, structure.y + 10);
      context.lineTo(structure.x + 14, structure.y - 16);
      context.stroke();
      context.fillStyle = '#a87a4e';
      context.beginPath();
      context.ellipse(structure.x, structure.y + 6, 13, 10, 0, 0, Math.PI * 2);
      context.fill();
      const fill = structure.water / 5;
      if (fill > 0) {
        context.fillStyle = '#6fc3d8';
        context.beginPath();
        context.ellipse(structure.x, structure.y + 6, 13 * fill, 10 * fill, 0, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function drawCreature(creature, time) {
    if (creature.kind === 'siluman') {
      // Tide-wraith: a pale, waving shape with two cold eyes.
      const wob = Math.sin(time * 3 + creature.wobble) * 4;
      context.fillStyle = 'rgba(168,216,232,0.85)';
      context.beginPath();
      context.moveTo(creature.x - 14, creature.y + 16 + wob);
      context.quadraticCurveTo(creature.x - 18, creature.y - 14, creature.x, creature.y - 24);
      context.quadraticCurveTo(creature.x + 18, creature.y - 14, creature.x + 14, creature.y + 16 + wob);
      context.quadraticCurveTo(creature.x + 7, creature.y + 8, creature.x, creature.y + 16 + wob);
      context.quadraticCurveTo(creature.x - 7, creature.y + 8, creature.x - 14, creature.y + 16 + wob);
      context.fill();
      context.fillStyle = '#eafcff';
      context.beginPath();
      context.arc(creature.x - 5, creature.y - 8, 3.4, 0, Math.PI * 2);
      context.arc(creature.x + 5, creature.y - 8, 3.4, 0, Math.PI * 2);
      context.fill();
    } else {
      // Coral monitor lizard: low, long, dark green-brown, red eyes.
      context.save();
      context.translate(creature.x, creature.y);
      context.fillStyle = PALETTE.biawak;
      context.beginPath();
      context.ellipse(0, 0, 22, 10, 0, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.ellipse(-26, 2, 16, 5, 0.2, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.arc(22, -2, 9, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.biawakBelly;
      context.beginPath();
      context.ellipse(0, 4, 16, 5, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#ff5a3c';
      context.beginPath();
      context.arc(25, -4, 2.2, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
  }

  function drawPlayer(state, time) {
    const player = state.player;
    const blink = player.invulnerable > 0 && Math.floor(player.invulnerable * 10) % 2 === 0;
    if (blink) return;
    const bob = player.moving ? Math.sin(time * 12) * 2 : 0;
    const x = player.x;
    const y = player.y + bob;
    // A soft ring of light at her feet, so the keeper reads at a glance even in the dark.
    context.strokeStyle = 'rgba(255,233,168,0.55)';
    context.lineWidth = 2;
    context.beginPath();
    context.ellipse(x, player.y + 15, 20, 8, 0, 0, Math.PI * 2);
    context.stroke();
    // Shadow.
    context.fillStyle = 'rgba(20,16,10,0.35)';
    context.beginPath();
    context.ellipse(x, player.y + 14, 16, 6, 0, 0, Math.PI * 2);
    context.fill();
    // Spear, held in the facing direction.
    if (player.hasSpear) {
      const sx = Math.cos(player.facing);
      const sy = Math.sin(player.facing);
      const swing = player.swingT > 0 ? (0.18 - player.swingT) * 160 : 0;
      context.strokeStyle = '#8a6242';
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(x - sx * 12, y - sy * 12);
      context.lineTo(x + sx * (30 + swing), y + sy * (30 + swing));
      context.stroke();
      context.fillStyle = '#c8d8dc';
      context.beginPath();
      context.moveTo(x + sx * (40 + swing), y + sy * (40 + swing));
      context.lineTo(x + sx * (30 + swing) - sy * 4, y + sy * (30 + swing) + sx * 4);
      context.lineTo(x + sx * (30 + swing) + sy * 4, y + sy * (30 + swing) - sx * 4);
      context.closePath();
      context.fill();
    }
    // Sarong, teal shirt, head, straw hat.
    context.fillStyle = '#c96f4a';
    context.fillRect(x - 9, y + 2, 18, 12);
    context.fillStyle = '#2e7d8c';
    context.beginPath();
    context.arc(x, y - 2, 11, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#e8b98a';
    context.beginPath();
    context.arc(x, y - 14, 8, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#d9b380';
    context.beginPath();
    context.moveTo(x - 13, y - 16);
    context.quadraticCurveTo(x, y - 30, x + 13, y - 16);
    context.quadraticCurveTo(x, y - 11, x - 13, y - 16);
    context.fill();
  }

  function drawParticles(state) {
    for (const particle of state.particles) {
      const alpha = 1 - particle.t / particle.life;
      context.globalAlpha = alpha;
      context.fillStyle = particle.color;
      context.beginPath();
      context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawRain(state, rainField) {
    if (state.weather.kind === 'clear') return;
    context.strokeStyle = 'rgba(191,230,221,0.45)';
    context.lineWidth = 1.5;
    context.beginPath();
    for (const drop of rainField) {
      const y = ((drop.y + state.time * drop.speed) % FIELD.height);
      context.moveTo(drop.x, y);
      context.lineTo(drop.x - 4, y + drop.len);
    }
    context.stroke();
  }

  function drawNight(state, light) {
    // Darkness settles over the island, then every lit fire punches a warm hole in it.
    const darkness = 1 - light;
    if (darkness < 0.03) return;
    context.fillStyle = `rgba(8,12,38,${darkness * 0.78})`;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const structure of state.structures) {
      if (structure.kind !== 'api' || !structure.lit) continue;
      const grad = context.createRadialGradient(structure.x, structure.y, 10, structure.x, structure.y, FIRE.radius);
      grad.addColorStop(0, 'rgba(255,179,71,0.55)');
      grad.addColorStop(0.55, 'rgba(255,122,47,0.22)');
      grad.addColorStop(1, 'rgba(255,122,47,0)');
      context.globalCompositeOperation = 'lighter';
      context.fillStyle = grad;
      context.beginPath();
      context.arc(structure.x, structure.y, FIRE.radius, 0, Math.PI * 2);
      context.fill();
      context.globalCompositeOperation = 'source-over';
    }
    // The lighthouse lamp is a second, cooler hole in the dark.
    const lx = ISLAND.cx;
    const ly = ISLAND.cy - ISLAND.ry + 46 - 66;
    const lamp = context.createRadialGradient(lx, ly, 4, lx, ly, 70);
    lamp.addColorStop(0, 'rgba(255,233,168,0.4)');
    lamp.addColorStop(1, 'rgba(255,233,168,0)');
    context.globalCompositeOperation = 'lighter';
    context.fillStyle = lamp;
    context.beginPath();
    context.arc(lx, ly, 70, 0, Math.PI * 2);
    context.fill();
    context.globalCompositeOperation = 'source-over';
  }

  function clockText(state) {
    const hour = hourOf(state.time);
    const h = Math.floor(hour) % 24;
    const m = Math.floor((hour - Math.floor(hour)) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  function drawHud(state, screen) {
    const light = lightLevel(state.time);
    // Top-left: day, phase, clock.
    panel(20, 14, 268, 66, 10);
    text(`HARI ${state.day}`, 36, 42, 22, PALETTE.text, 'left', 700);
    text(phaseLabel(state.time), 150, 42, 20, PALETTE.fire, 'left', 700);
    text(clockText(state), 36, 66, 17, PALETTE.muted, 'left');
    text(state.weather.kind === 'clear' ? 'Cerah' : state.weather.kind === 'rain' ? 'Hujan' : 'BADAI', 150, 66, 17, PALETTE.muted, 'left');
    // Clock dial: a small arc that fills through the day and night.
    const progress = state.time / (CLOCK.daySeconds + CLOCK.nightSeconds);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 4;
    context.beginPath();
    context.arc(258, 47, 18, -Math.PI / 2, Math.PI * 1.5);
    context.stroke();
    context.strokeStyle = light > 0.5 ? PALETTE.fire : PALETTE.wraith;
    context.beginPath();
    context.arc(258, 47, 18, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
    context.stroke();

    // Top-right: health as shells, hunger as a bar.
    panel(FIELD.width - 268, 14, 248, 66, 10);
    const hearts = Math.ceil(state.player.health / 20);
    for (let i = 0; i < 5; i += 1) {
      const cx = FIELD.width - 240 + i * 26;
      const cy = 40;
      context.fillStyle = i < hearts ? PALETTE.coral : 'rgba(255,255,255,0.14)';
      context.beginPath();
      context.arc(cx, cy, 9, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = i < hearts ? '#ffd9c2' : 'rgba(255,255,255,0.08)';
      context.beginPath();
      context.arc(cx - 3, cy - 3, 4, 0, Math.PI * 2);
      context.fill();
    }
    text('Lapar', FIELD.width - 240, 66, 15, PALETTE.muted, 'left');
    context.fillStyle = 'rgba(255,255,255,0.14)';
    context.fillRect(FIELD.width - 190, 54, 150, 10);
    context.fillStyle = state.player.hunger > 30 ? PALETTE.leaf : PALETTE.danger;
    context.fillRect(FIELD.width - 190, 54, 150 * (state.player.hunger / PLAYER.maxHunger), 10);
    text(`${Math.round(state.player.hunger)}`, FIELD.width - 34, 66, 15, PALETTE.text, 'right', 700);

    // Bottom-left: the crafting list, with costs the keeper can read at a glance.
    panel(20, FIELD.height - 206, 300, 192, 10);
    text('BUAT  [1-4]', 36, FIELD.height - 178, 15, PALETTE.muted, 'left', 700);
    RECIPES.forEach((recipe, index) => {
      const y = FIELD.height - 152 + index * 38;
      const affordable = Object.entries(recipe.cost).every(([item, count]) => (state.inv[item] ?? 0) >= count);
      text(recipe.key, 36, y, 17, affordable ? PALETTE.fire : PALETTE.muted, 'left', 700);
      text(recipe.name, 58, y, 17, affordable ? PALETTE.text : PALETTE.muted, 'left', 600);
      const cost = Object.entries(recipe.cost).map(([item, count]) => `${count} ${item}`).join(' + ');
      text(cost, 58, y + 17, 13, PALETTE.muted, 'left');
    });

    // Bottom-centre: inventory slots.
    const slot = 52;
    const total = INV_ORDER.length * slot + (INV_ORDER.length - 1) * 8;
    const startX = (FIELD.width - total) / 2;
    const invY = FIELD.height - 80;
    INV_ORDER.forEach((item, index) => {
      const x = startX + index * (slot + 8);
      panel(x, invY, slot, slot, 8);
      drawInvIcon(item.id, x + slot / 2, invY + 22);
      const count = state.inv[item.id] ?? 0;
      text(String(count), x + slot / 2, invY + 46, 16, count > 0 ? PALETTE.text : PALETTE.muted, 'center', 700);
    });
    text('Q makan · F masak di api · R minum · E ambil/pakai · Spasi tombak · P jeda', FIELD.width / 2, FIELD.height - 10, 13, PALETTE.muted, 'center');

    // Context prompt: what E does right where the keeper stands.
    const resource = nearestResource(state);
    const usable = resource ? null : nearestUsable(state);
    const fire = nearestFire(state);
    let prompt = null;
    if (resource) prompt = `E — Ambil ${{ kayu: 'kayu hanyut', kelapa: 'kelapa', ikan: 'ikan', batu: 'batu karang' }[resource.kind]}`;
    else if (usable && usable.kind === 'api') prompt = usable.lit ? 'E — Tambah kayu ke api' : 'E — Nyalakan api (1 kayu)';
    else if (usable && usable.kind === 'penangkap') prompt = usable.water > 0 ? 'E — Ambil air hujan' : 'Penangkap hujan — tunggu hujan';
    else if (fire && fire.distance < 130 && state.inv.ikan > 0) prompt = 'F — Bakar ikan di api';
    if (prompt && screen === SCREEN_PLAY) {
      text(prompt, FIELD.width / 2, FIELD.height - 100, 17, PALETTE.fireCore, 'center', 700);
    }

    // Toasts, newest last, fading with age.
    state.toasts.forEach((toastItem, index) => {
      const alpha = toastItem.t > 2.6 ? Math.max(0, 1 - (toastItem.t - 2.6) / 0.6) : 1;
      context.globalAlpha = alpha;
      text(toastItem.text, FIELD.width / 2, FIELD.height - 128 - index * 24, 16, PALETTE.text, 'center', 600);
      context.globalAlpha = 1;
    });
  }

  function drawInvIcon(id, x, y) {
    if (id === 'kayu') {
      context.fillStyle = PALETTE.driftwoodLight;
      context.fillRect(x - 12, y - 3, 24, 7);
    } else if (id === 'kelapa') {
      context.fillStyle = '#6b4423';
      context.beginPath();
      context.arc(x, y, 9, 0, Math.PI * 2);
      context.fill();
    } else if (id === 'ikan') {
      context.fillStyle = '#c8d8dc';
      context.beginPath();
      context.ellipse(x, y, 11, 5, 0.3, 0, Math.PI * 2);
      context.fill();
    } else if (id === 'ikanMasak') {
      context.fillStyle = PALETTE.coral;
      context.beginPath();
      context.ellipse(x, y, 11, 5, 0.3, 0, Math.PI * 2);
      context.fill();
    } else if (id === 'batu') {
      context.fillStyle = '#9aa0a8';
      context.beginPath();
      context.moveTo(x - 9, y + 5);
      context.lineTo(x - 3, y - 7);
      context.lineTo(x + 8, y - 4);
      context.lineTo(x + 9, y + 6);
      context.closePath();
      context.fill();
    } else if (id === 'air') {
      context.fillStyle = '#6fc3d8';
      context.beginPath();
      context.moveTo(x, y - 9);
      context.quadraticCurveTo(x + 8, y + 2, x, y + 8);
      context.quadraticCurveTo(x - 8, y + 2, x, y - 9);
      context.fill();
    } else {
      context.fillStyle = '#d8f4ff';
      context.beginPath();
      context.arc(x, y, 8, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(x - 2, y - 2, 3, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPanelScreen(title, lines, prompt, accent, width) {
    context.fillStyle = 'rgba(10,18,28,0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const w = width ?? 720;
    const h = 150 + lines.length * 32 + 70;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    panel(x, y, w, h, 14);
    text(title, FIELD.width / 2, y + 74, 52, accent ?? PALETTE.text, 'center', 800);
    lines.forEach((line, index) => {
      text(line.text, FIELD.width / 2, y + 122 + index * 32, line.size ?? 20, line.color ?? PALETTE.muted, 'center', line.weight ?? 400);
    });
    text(prompt, FIELD.width / 2, y + h - 30, 20, PALETTE.fire, 'center', 700);
  }

  /** Paint one frame: the island, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, rainField) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    const light = lightLevel(state.time);
    drawSea(state, light);
    drawIsland(state, light);
    for (const resource of state.resources) drawResource(resource, state.time);
    // Draw order: structures under the keeper, creatures over the sand, the keeper on top
    // of them all so she is never hidden behind her own campfire.
    for (const structure of state.structures) drawStructure(structure, state.time);
    for (const creature of state.creatures) drawCreature(creature, state.time);
    drawPlayer(state, state.time);
    drawParticles(state);
    drawRain(state, rainField);
    drawNight(state, light);
    if (screen === SCREEN_TITLE) {
      drawPanelScreen('KARANG SENJA', [
        { text: 'Penjaga Terakhir Pulau Karang', size: 24, color: PALETTE.fire, weight: 700 },
        { text: 'Sari menjaga mercusuar kecil di pulau karang. Siang hari ia mengumpulkan', size: 20 },
        { text: 'kayu hanyut, kelapa dan ikan. Malam hari Siluman Air datang dari laut.', size: 20 },
        { text: 'KUMPUL  →  BANGUN  →  BERTAHAN', size: 22, color: PALETTE.text, weight: 700 },
        { text: 'Api unggun menahan siluman · Tombak mengusir biawak', size: 18 },
        { text: 'Dinding karang menahan mereka · Hujan mengisi penangkap air', size: 18 },
        { text: 'Makan kelapa sekarang, atau simpan untuk umpan? Bakar kayu untuk cahaya,', size: 18 },
        { text: 'atau bangun dinding? Bertahanlah 3 malam.', size: 18 },
        { text: 'WASD / panah bergerak · E ambil & pakai · 1-4 buat · Q makan · F masak · Spasi tombak', size: 17 },
        { text: best > 0 ? `Perjalanan terbaik: ${best} malam` : '', size: 17, color: PALETTE.muted },
      ], 'Tekan Spasi atau klik untuk mulai', undefined, 880);
      return;
    }
    drawHud(state, screen);
    if (screen === SCREEN_PAUSED) {
      drawPanelScreen('Jeda', [
        { text: 'Pulau menunggu. Api tetap menyala.', size: 20 },
        { text: `Hari ke-${state.day} · ${phaseLabel(state.time)} ${clockText(state)}`, size: 20 },
      ], 'Tekan P untuk lanjut');
    } else if (screen === SCREEN_OVER) {
      drawPanelScreen('Pulau Mengambil Sari', [
        { text: `Bertahan ${state.day - 1} malam · Skor ${state.score}`, size: 22, color: PALETTE.text, weight: 600 },
        { text: `Dikumpulkan ${state.gathered} · Dibangun ${state.built} · Makhluk diusir ${state.banished}`, size: 18 },
        { text: best > 0 ? `Perjalanan terbaik: ${best} malam` : '', size: 18 },
      ], 'Tekan Spasi atau klik untuk mencoba lagi', PALETTE.danger);
    } else if (screen === SCREEN_WIN) {
      drawPanelScreen('PULAU KARANG BERTAHAN', [
        { text: `Sari menjaga mercusuar melewati ${state.wonDay} malam.`, size: 22, color: PALETTE.text, weight: 600 },
        { text: `Skor ${state.score} · Dikumpulkan ${state.gathered} · Dibangun ${state.built} · Diusir ${state.banished}`, size: 18 },
        { text: 'Fajar keempat terbit. Pulau ini aman — untuk sekarang.', size: 18 },
      ], 'Tekan Spasi untuk terus berjaga', PALETTE.fire);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view };
}
