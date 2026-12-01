// Sari, the lighthouse keeper: movement, gathering, eating, cooking and the spear.
// One job: turn the frame's input into what the keeper does, and report what happened.
import { HUNGER, ISLAND, PLAYER, SPEAR } from './config.js';
import { spearHit } from './creatures.js';

export const EVENT_PICKUP = 1;
export const EVENT_HIT = 2;
export const EVENT_CRAFT = 4;
export const EVENT_BANISH = 8;

/** Keep the keeper on the island: clamp inside the ellipse, sliding along its edge. */
export function clampToIsland(player) {
  const dx = (player.x - ISLAND.cx) / ISLAND.rx;
  const dy = (player.y - ISLAND.cy) / ISLAND.ry;
  const d = Math.hypot(dx, dy);
  if (d > 0.96) {
    player.x = ISLAND.cx + (dx / d) * ISLAND.rx * 0.96;
    player.y = ISLAND.cy + (dy / d) * ISLAND.ry * 0.96;
  }
}

export function movePlayer(player, mx, my, dt) {
  const len = Math.hypot(mx, my);
  if (len < 0.01) {
    player.moving = false;
    return;
  }
  player.moving = true;
  player.x += (mx / len) * PLAYER.speed * dt;
  player.y += (my / len) * PLAYER.speed * dt;
  player.facing = Math.atan2(my, mx);
  clampToIsland(player);
}

/** The nearest gatherable resource within reach, or null. */
export function nearestResource(state) {
  let best = null;
  let bestD = Infinity;
  for (const resource of state.resources) {
    const d = Math.hypot(resource.x - state.player.x, resource.y - state.player.y);
    if (d < 46 && d < bestD) {
      bestD = d;
      best = resource;
    }
  }
  return best;
}

/** The nearest structure the keeper can use, or null. */
export function nearestUsable(state) {
  let best = null;
  let bestD = Infinity;
  for (const structure of state.structures) {
    const d = Math.hypot(structure.x - state.player.x, structure.y - state.player.y);
    if (d < 64 && d < bestD) {
      bestD = d;
      best = structure;
    }
  }
  return best;
}

/** Gather a resource into the inventory. Returns the pickup message. */
export function gather(state, resource) {
  state.resources.splice(state.resources.indexOf(resource), 1);
  state.inv[resource.kind] += 1;
  state.gathered += 1;
  state.score += 2;
  const names = { kayu: 'Kayu hanyut', kelapa: 'Kelapa', ikan: 'Ikan', batu: 'Batu karang' };
  return `${names[resource.kind]} didapat`;
}

/** Eat a coconut right now, or a cooked fish when one is carried. */
export function eat(state) {
  const player = state.player;
  if (state.inv.ikanMasak > 0) {
    state.inv.ikanMasak -= 1;
    player.hunger = Math.min(PLAYER.maxHunger, player.hunger + HUNGER.fishCooked);
    return 'Ikan bakar dimakan — lapar hilang';
  }
  if (state.inv.kelapa > 0) {
    state.inv.kelapa -= 1;
    player.hunger = Math.min(PLAYER.maxHunger, player.hunger + HUNGER.coconut);
    return 'Kelapa dimakan — segar';
  }
  if (state.inv.ikan > 0) {
    state.inv.ikan -= 1;
    player.hunger = Math.min(PLAYER.maxHunger, player.hunger + HUNGER.fishRaw);
    return 'Ikan mentah dimakan — lumayan';
  }
  return 'Tidak ada makanan — cari kelapa atau ikan';
}

/** Drink the water carried from the rain catcher. */
export function drink(state) {
  if (state.inv.air <= 0) return 'Tidak ada air — pasang penangkap hujan';
  state.inv.air -= 1;
  state.player.hunger = Math.min(PLAYER.maxHunger, state.player.hunger + HUNGER.water);
  state.player.health = Math.min(PLAYER.maxHealth, state.player.health + 5);
  return 'Air hujan diminum';
}

/** Thrust the spear in the facing direction. Returns 'banish' | 'hit' | 'none'. */
export function spearAttack(state) {
  const player = state.player;
  if (!player.hasSpear) return 'no-spear';
  if (player.spearCooldown > 0) return 'none';
  player.spearCooldown = SPEAR.cooldown;
  player.swingT = 0.18;
  let outcome = 'none';
  for (const creature of [...state.creatures]) {
    const dx = creature.x - player.x;
    const dy = creature.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > SPEAR.range + 18) continue;
    const angle = Math.atan2(dy, dx) - player.facing;
    const wrapped = Math.atan2(Math.sin(angle), Math.cos(angle));
    if (Math.abs(wrapped) > SPEAR.arc) continue;
    const banished = spearHit(state, creature, player.x, player.y);
    outcome = banished ? 'banish' : 'hit';
  }
  return outcome;
}
