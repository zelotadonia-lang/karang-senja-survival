// The screenshot scenes behind ?shot=title|day|build|cover. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (walk to the nearest thing the scene needs, gather it, craft what the scene needs), so the
// frame is what a short game really looks like and the same seed always gives the same frame.
import { CLOCK, FIRE, STEP } from './config.js';
import { createRandom } from './random.js';
import { spawnCreature } from './creatures.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 5;
const DAY_SECONDS = 30;
const BUILD_SECONDS = 150;
const COVER_NIGHT_SECONDS = 3;

function emptyInput() {
  return { mx: 0, my: 0, interact: false, attack: false, eat: false, cook: false, drink: false, craftKey: null, aimX: undefined, aimY: undefined };
}

/** Walk toward `target`; gather it when close. Returns the input for one step. */
function autopilotInput(state, target) {
  const input = emptyInput();
  if (!target) return input;
  const dx = target.x - state.player.x;
  const dy = target.y - state.player.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 30) {
    input.mx = dx / dist;
    input.my = dy / dist;
  } else {
    input.interact = true;
  }
  return input;
}

function nearestResourceOf(state, kinds) {
  let best = null;
  let bestD = Infinity;
  for (const resource of state.resources) {
    if (!kinds.includes(resource.kind)) continue;
    const d = Math.hypot(resource.x - state.player.x, resource.y - state.player.y);
    if (d < bestD) {
      bestD = d;
      best = resource;
    }
  }
  return best;
}

/** Gather until the inventory holds `want` of each kind, or the step budget runs out. */
function gatherUntil(world, want, maxSteps) {
  const state = world.state;
  for (let step = 0; step < maxSteps; step += 1) {
    const done = Object.entries(want).every(([kind, count]) => (state.inv[kind] ?? 0) >= count);
    if (done) return true;
    const missing = Object.entries(want).find(([kind, count]) => (state.inv[kind] ?? 0) < count);
    const target = missing ? nearestResourceOf(state, [missing[0]]) : null;
    const input = autopilotInput(state, target);
    if (world.step(STEP, input, false) & EVENT_OVER) return false;
  }
  return false;
}

function craftKey(world, key) {
  for (let step = 0; step < 6; step += 1) {
    const input = emptyInput();
    if (step === 0) input.craftKey = key;
    world.step(STEP, input, false);
  }
}

function runSteps(world, seconds, inputFn) {
  for (let step = 0; step < seconds / STEP; step += 1) {
    const input = inputFn ? inputFn(world.state) : emptyInput();
    if (world.step(STEP, input, false) & EVENT_OVER) break;
  }
}

/** Stage the build scene: gather, craft fire + wall + spear, walk into the dusk. */
function stageBuild(world) {
  world.reset();
  const state = world.state;
  gatherUntil(world, { kayu: 5, batu: 5 }, 60 / STEP);
  craftKey(world, '1');
  craftKey(world, '3');
  craftKey(world, '2');
  // Walk toward the fire so the keeper stands in its light at dusk.
  runSteps(world, 20, (s) => {
    const fire = s.structures.find((structure) => structure.kind === 'api');
    return fire ? autopilotInput(s, fire) : emptyInput();
  });
  state.time = CLOCK.daySeconds - 4;
  runSteps(world, 4);
  // Frame the build: the keeper beside her fire, the coral wall standing below it.
  const fire = state.structures.find((structure) => structure.kind === 'api');
  const wall = state.structures.find((structure) => structure.kind === 'dinding');
  if (fire) {
    // A campfire in a tide pool reads wrong: pull it onto open sand.
    const inPool = state.features.pools.some((pool) => {
      const dx = (fire.x - pool.x) / pool.rx;
      const dy = (fire.y - pool.y) / pool.ry;
      return dx * dx + dy * dy < 1.4;
    });
    if (inPool) {
      fire.x -= 150;
      fire.y -= 40;
    }
    state.player.x = fire.x - 70;
    state.player.y = fire.y + 64;
    state.player.facing = Math.atan2(fire.y - state.player.y, fire.x - state.player.x);
    if (wall) {
      wall.x = fire.x - 135;
      wall.y = fire.y + 55;
    }
  }
  state.toasts = [];
  return { screen: SCREEN_PLAY, best: 0 };
}

/**
 * Set `world` to the named scene (title, day, build or cover; any other name is title) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  const state = world.state;
  world.reset();
  if (name === 'day') {
    // Bright morning, mid-gather: the keeper in open sand with something to pick up.
    state.time = 8;
    runSteps(world, DAY_SECONDS, (s) => autopilotInput(s, nearestResourceOf(s, ['kayu', 'kelapa', 'ikan', 'batu'])));
    state.player.x = 640;
    state.player.y = 400;
    state.player.facing = 0.6;
    state.resources.push({ kind: 'kayu', x: 700, y: 428, bob: 0 });
    state.toasts = [];
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'build') {
    return stageBuild(world);
  }
  if (name === 'cover') {
    stageBuild(world);
    // Night falls: the fire is lit, and the sea sends its creatures to the edge of the light.
    state.time = CLOCK.daySeconds + 8;
    const fire = state.structures.find((structure) => structure.kind === 'api');
    const random = createRandom(7);
    for (let i = 0; i < 2; i += 1) {
      spawnCreature(state, 'siluman', random);
      const wraith = state.creatures[state.creatures.length - 1];
      const angle = -0.6 + i * 1.4;
      wraith.x = fire.x + Math.cos(angle) * (FIRE.radius + 30);
      wraith.y = fire.y + Math.sin(angle) * (FIRE.radius + 30);
    }
    spawnCreature(state, 'biawak', random);
    const lizard = state.creatures[state.creatures.length - 1];
    lizard.x = fire.x + 180;
    lizard.y = fire.y + 110;
    // The keeper stands in her fire's light, facing the nearest wraith.
    state.player.x = fire.x - 70;
    state.player.y = fire.y + 64;
    const wraith = state.creatures.find((c) => c.kind === 'siluman');
    if (wraith) state.player.facing = Math.atan2(wraith.y - state.player.y, wraith.x - state.player.x);
    state.toasts = [];
    runSteps(world, COVER_NIGHT_SECONDS);
    state.toasts = [];
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // Title: dusk over the island, the keeper idle by the lighthouse.
  state.time = CLOCK.daySeconds - 10;
  for (let step = 0; step < TITLE_SECONDS / STEP; step += 1) world.step(STEP, emptyInput(), true);
  return { screen: SCREEN_TITLE, best: 0 };
}
