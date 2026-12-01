// The game's rules and state, with no drawing and no browser in it: the keeper, the island's
// resources, the structures she builds, the night's creatures, the clock and the weather.
// step() advances one fixed step from one input object and returns what happened as bit flags,
// so the caller can react without the world knowing about screens or sound. The input object
// carries movement, one-shot presses and the frame's mouse aim.
import { CLOCK, FIRE, HUNGER, ISLAND, PLAYER } from './config.js';
import { createRandom, islandPoint } from './random.js';
import { advanceClock, isNight, lightLevel } from './daynight.js';
import { stepWeather, WEATHER_RAIN, WEATHER_STORM } from './weather.js';
import { craft as doCraft, nearestFire, recipeFor } from './crafting.js';
import { nightRoster, spawnCreature, stepCreature } from './creatures.js';
import { clampToIsland, drink, eat, gather, movePlayer, nearestResource, nearestUsable, spearAttack } from './player.js';

export const EVENT_PICKUP = 1;
export const EVENT_HIT = 2;
export const EVENT_CRAFT = 4;
export const EVENT_BANISH = 8;
export const EVENT_OVER = 16;
export const EVENT_WIN = 32;
export const EVENT_DAY = 64;
export const EVENT_COOK = 128;

/** Three tide pools where fish gather, and the palms that drop coconuts. */
function fixedFeatures(random) {
  const pools = [
    { x: ISLAND.cx - 330, y: ISLAND.cy + 96, rx: 74, ry: 30 },
    { x: ISLAND.cx + 300, y: ISLAND.cy - 128, rx: 66, ry: 28 },
    { x: ISLAND.cx + 120, y: ISLAND.cy + 150, rx: 60, ry: 26 },
  ];
  const palms = [];
  for (let i = 0; i < 7; i += 1) {
    const p = islandPoint(random, ISLAND.cx, ISLAND.cy, ISLAND.rx, ISLAND.ry, 0.22);
    palms.push({ x: p.x, y: p.y, lean: (random() - 0.5) * 0.5, size: 0.8 + random() * 0.5 });
  }
  const rocks = [];
  for (let i = 0; i < 9; i += 1) {
    const p = islandPoint(random, ISLAND.cx, ISLAND.cy, ISLAND.rx, ISLAND.ry, 0.08);
    rocks.push({ x: p.x, y: p.y, r: 8 + random() * 16 });
  }
  return { pools, palms, rocks };
}

export function createWorld(random) {
  const features = fixedFeatures(random);
  const state = {
    random,
    time: 0,
    day: 1,
    weather: { kind: 'clear', t: 0, duration: 20 },
    player: {
      x: ISLAND.cx, y: ISLAND.cy + 60, facing: -Math.PI / 2, moving: false,
      health: PLAYER.maxHealth, hunger: PLAYER.maxHunger,
      invulnerable: 0, spearCooldown: 0, swingT: 0, hasSpear: false,
    },
    inv: { kayu: 0, kelapa: 0, ikan: 0, ikanMasak: 0, batu: 0, air: 0, mutiara: 0 },
    resources: [],
    structures: [],
    creatures: [],
    particles: [],
    toasts: [],
    score: 0,
    gathered: 0,
    built: 0,
    banished: 0,
    spawnTimer: 0,
    resourceTimer: 4,
    nightSpawned: { siluman: 0, biawak: 0 },
    over: false,
    won: false,
    wonDay: 0,
    message: '',
    features,
  };

  function toast(text) {
    state.toasts.push({ text, t: 0 });
    if (state.toasts.length > 3) state.toasts.shift();
    state.message = text;
  }

  function spawnResource(kind, near) {
    const point = near ?? islandPoint(random, ISLAND.cx, ISLAND.cy, ISLAND.rx, ISLAND.ry, 0.1);
    state.resources.push({ kind, x: point.x, y: point.y, bob: random() * Math.PI * 2 });
  }

  function seedResources() {
    for (let i = 0; i < 6; i += 1) spawnResource('kayu');
    for (let i = 0; i < 5; i += 1) spawnResource('kelapa');
    for (let i = 0; i < 5; i += 1) spawnResource('batu');
    for (const pool of features.pools) {
      for (let i = 0; i < 2; i += 1) {
        state.resources.push({
          kind: 'ikan',
          x: pool.x + (random() - 0.5) * pool.rx,
          y: pool.y + (random() - 0.5) * pool.ry,
          bob: random() * Math.PI * 2,
        });
      }
    }
  }

  function reset() {
    state.time = CLOCK.startTime;
    state.day = 1;
    state.weather = { kind: 'clear', t: 0, duration: 20 };
    state.player.x = ISLAND.cx;
    state.player.y = ISLAND.cy + 60;
    state.player.facing = -Math.PI / 2;
    state.player.health = PLAYER.maxHealth;
    state.player.hunger = PLAYER.maxHunger;
    state.player.invulnerable = 0;
    state.player.spearCooldown = 0;
    state.player.hasSpear = false;
    state.inv = { kayu: 0, kelapa: 0, ikan: 0, ikanMasak: 0, batu: 0, air: 0, mutiara: 0 };
    state.resources = [];
    state.structures = [];
    state.creatures = [];
    state.particles = [];
    state.toasts = [];
    state.score = 0;
    state.gathered = 0;
    state.built = 0;
    state.banished = 0;
    state.spawnTimer = 0;
    state.resourceTimer = 4;
    state.nightSpawned = { siluman: 0, biawak: 0 };
    state.over = false;
    state.won = false;
    state.wonDay = 0;
    state.message = '';
    seedResources();
  }

  function burst(x, y, color, count) {
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const speed = 40 + random() * 120;
      state.particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, t: 0, life: 0.4 + random() * 0.3, color, size: 2 + random() * 3 });
    }
  }

  /** Use the nearest structure: feed a fire, or collect water from a catcher. */
  function useStructure() {
    const structure = nearestUsable(state);
    if (!structure) return null;
    if (structure.kind === 'api') {
      if (!structure.lit) {
        if (state.inv.kayu <= 0) return 'Api padam — butuh 1 kayu untuk menyalakan';
        state.inv.kayu -= 1;
        structure.lit = true;
        structure.fuel = FIRE.logFuel;
        return 'Api menyala lagi';
      }
      if (state.inv.kayu <= 0) return 'Tidak ada kayu untuk api';
      state.inv.kayu -= 1;
      structure.fuel += FIRE.logFuel;
      return 'Kayu masuk ke api — nyala makin lama';
    }
    if (structure.kind === 'penangkap') {
      if (structure.water <= 0) return 'Penangkap masih kosong — tunggu hujan';
      state.inv.air += structure.water;
      const got = structure.water;
      structure.water = 0;
      return `${got} air hujan ditampung`;
    }
    return null;
  }

  function cookFish() {
    const fire = nearestFire(state);
    if (!fire || fire.distance > 130) return 'Masak ikan butuh api unggun yang menyala di dekatmu';
    if (state.inv.ikan <= 0) return 'Tidak ada ikan mentah';
    state.inv.ikan -= 1;
    state.inv.ikanMasak += 1;
    return 'Ikan dibakar di api — siap dimakan (Q)';
  }

  /**
   * One fixed step. `input` is { mx, my, interact, attack, eat, cook, drink, craftKey, aimX, aimY }.
   * With `harmless` set (the title screen's backdrop) the clock turns but nothing can hurt the
   * keeper and nothing scores.
   */
  function step(dt, input, harmless) {
    let events = 0;
    const player = state.player;
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.spearCooldown > 0) player.spearCooldown -= dt;
    if (player.swingT > 0) player.swingT -= dt;

    const dawned = advanceClock(state, dt);
    if (dawned) {
      events |= EVENT_DAY;
      state.nightSpawned = { siluman: 0, biawak: 0 };
      if (!state.won && state.day > CLOCK.nightsToWin) {
        state.won = true;
        state.wonDay = state.day - 1;
        events |= EVENT_WIN;
        toast(`Hari ke-${state.wonDay} selesai — Pulau Karang bertahan!`);
      } else {
        toast(`Hari ke-${state.day} — fajar di Pulau Karang`);
      }
    }

    const weatherChanged = stepWeather(state, dt, random);
    if (weatherChanged) {
      if (weatherChanged.kind === 'storm') toast('Badai datang — laut mengirim lebih banyak Siluman');
      else if (weatherChanged.kind === 'rain') toast('Hujan turun — penangkap hujan mulai terisi');
      else toast('Langit cerah lagi');
    }

    if (harmless) {
      movePlayer(player, input.mx, input.my, dt);
      return events;
    }

    // Hunger drains; a full keeper near a fire slowly recovers.
    player.hunger = Math.max(0, player.hunger - HUNGER.drain * dt);
    if (player.hunger > 60 && player.health < PLAYER.maxHealth) {
      player.health = Math.min(PLAYER.maxHealth, player.health + 0.8 * dt);
    }
    if (player.hunger <= 0 || player.health <= 0) {
      state.over = true;
      return events | EVENT_OVER;
    }

    if (input.aimX !== undefined) {
      player.facing = Math.atan2(input.aimY - player.y, input.aimX - player.x);
    }
    movePlayer(player, input.mx, input.my, dt);

    if (input.interact) {
      const resource = nearestResource(state);
      if (resource) {
        toast(gather(state, resource));
        burst(resource.x, resource.y, '#ffe9a8', 8);
        events |= EVENT_PICKUP;
      } else {
        const used = useStructure();
        if (used) toast(used);
      }
    }
    if (input.eat) toast(eat(state));
    if (input.drink) toast(drink(state));
    if (input.cook) {
      toast(cookFish());
      events |= EVENT_COOK;
    }
    if (input.craftKey) {
      const recipe = recipeFor(input.craftKey);
      if (recipe) {
        const made = doCraft(state, recipe);
        if (made) {
          toast(made);
          burst(player.x, player.y, '#ffb347', 10);
          events |= EVENT_CRAFT;
        } else {
          toast(`Butuh ${Object.entries(recipe.cost).map(([k, v]) => `${v} ${k}`).join(' + ')} untuk ${recipe.name}`);
        }
      }
    }
    if (input.attack) {
      const outcome = spearAttack(state);
      if (outcome === 'no-spear') toast('Buat tombak dulu (tombol 2)');
      else if (outcome === 'banish') {
        toast('Siluman Air terusir — mutiara air didapat');
        burst(player.x + Math.cos(player.facing) * 50, player.y + Math.sin(player.facing) * 50, '#d8f4ff', 16);
        events |= EVENT_BANISH;
      } else if (outcome === 'hit') {
        events |= EVENT_HIT;
      }
    }

    // Resources drift back in: the tide always brings more driftwood.
    state.resourceTimer -= dt;
    if (state.resourceTimer <= 0) {
      state.resourceTimer = 12;
      const counts = { kayu: 0, kelapa: 0, batu: 0, ikan: 0 };
      for (const r of state.resources) counts[r.kind] += 1;
      if (counts.kayu < 6) spawnResource('kayu');
      else if (counts.kelapa < 5) spawnResource('kelapa');
      else if (counts.batu < 5) spawnResource('batu');
      else if (counts.ikan < 6) {
        const pool = features.pools[Math.floor(random() * features.pools.length)];
        state.resources.push({ kind: 'ikan', x: pool.x + (random() - 0.5) * pool.rx, y: pool.y + (random() - 0.5) * pool.ry, bob: 0 });
      }
    }

    // Structures: fires burn down (twice as fast in rain), catchers fill in rain.
    const raining = state.weather.kind === WEATHER_RAIN || state.weather.kind === WEATHER_STORM;
    for (const structure of state.structures) {
      if (structure.kind === 'api' && structure.lit) {
        structure.fuel -= dt * (raining ? 2 : 1);
        structure.flicker += dt;
        if (structure.fuel <= 0) {
          structure.lit = false;
          toast('Api unggun padam! Nyalakan lagi dengan kayu (E)');
        }
      }
      if (structure.kind === 'penangkap' && raining && structure.water < 5) {
        structure.water = Math.min(5, structure.water + dt / 6);
      }
    }

    // Night spawns: the roster for this night arrives a few at a time.
    if (isNight(state.time)) {
      const roster = nightRoster(state.day);
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        state.spawnTimer = 7;
        if (state.nightSpawned.siluman < roster.siluman) {
          spawnCreature(state, 'siluman', random);
          state.nightSpawned.siluman += 1;
        } else if (state.nightSpawned.biawak < roster.biawak) {
          spawnCreature(state, 'biawak', random);
          state.nightSpawned.biawak += 1;
        }
      }
    } else if (state.time > CLOCK.daySeconds - 6 && state.nightSpawned.biawak === 0 && state.day >= 1) {
      // One biawak pads in at dusk, ahead of the night.
      spawnCreature(state, 'biawak', random);
      state.nightSpawned.biawak = 1;
    }

    for (const creature of [...state.creatures]) {
      const outcome = stepCreature(state, creature, dt, random);
      if (outcome === 'hit-player') {
        player.health -= creature.damage;
        player.invulnerable = PLAYER.invulnerable;
        const angle = Math.atan2(player.y - creature.y, player.x - creature.x);
        player.x += Math.cos(angle) * 26;
        player.y += Math.sin(angle) * 26;
        clampToIsland(player);
        burst(player.x, player.y, '#ff6b4a', 12);
        toast(creature.kind === 'siluman' ? 'Siluman Air menyentuhmu!' : 'Biawak karang menggigit!');
        events |= EVENT_HIT;
        if (player.health <= 0) {
          state.over = true;
          return events | EVENT_OVER;
        }
      }
    }

    for (const particle of [...state.particles]) {
      particle.t += dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      if (particle.t >= particle.life) state.particles.splice(state.particles.indexOf(particle), 1);
    }
    for (const toastItem of [...state.toasts]) {
      toastItem.t += dt;
      if (toastItem.t > 3.2) state.toasts.splice(state.toasts.indexOf(toastItem), 1);
    }
    return events;
  }

  reset();
  return { state, reset, step, toast, burst, lightLevel: () => lightLevel(state.time) };
}
