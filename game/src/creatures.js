// The creatures of the island: the Siluman Air, a tide-wraith that drifts in from the sea at
// night and will not cross lit firelight, and the biawak karang, a coral monitor lizard that
// charges and chews through walls. Both are named, both read apart at a glance.
import { CREATURE, FIRE, ISLAND, WALL } from './config.js';

export const KIND_SILUMAN = 'siluman';
export const KIND_BIAWAK = 'biawak';

/** Spawn one creature at the sea's edge, on the far side from the player. */
export function spawnCreature(state, kind, random) {
  const angle = Math.atan2(state.player.y - ISLAND.cy, state.player.x - ISLAND.cx) + Math.PI + (random() - 0.5) * 1.6;
  const x = ISLAND.cx + Math.cos(angle) * (ISLAND.rx + 60 + random() * 80);
  const y = ISLAND.cy + Math.sin(angle) * (ISLAND.ry + 60 + random() * 60);
  const spec = CREATURE[kind === KIND_SILUMAN ? 'wraith' : 'biawak'];
  state.creatures.push({
    kind,
    x,
    y,
    hp: spec.hp,
    speed: spec.speed,
    damage: spec.damage,
    score: spec.score,
    attackCooldown: 0,
    retreat: 0,
    strafe: random() > 0.5 ? 1 : -1,
    wobble: random() * Math.PI * 2,
  });
}

/** How many of each creature a night of `day` sends. The sea grows bolder every night. */
export function nightRoster(day) {
  return { siluman: 1 + day, biawak: day };
}

function nearestWall(state, x, y, range) {
  let best = null;
  let bestD = Infinity;
  for (const structure of state.structures) {
    if (structure.kind !== 'dinding') continue;
    const d = Math.hypot(structure.x - x, structure.y - y);
    if (d < range && d < bestD) {
      bestD = d;
      best = structure;
    }
  }
  return best;
}

function nearestLitFire(state, x, y) {
  let bestD = Infinity;
  for (const structure of state.structures) {
    if (structure.kind !== 'api' || !structure.lit) continue;
    bestD = Math.min(bestD, Math.hypot(structure.x - x, structure.y - y));
  }
  return bestD;
}

/** One creature's step. Returns 'hit-player' when it lands a bite, else null. */
export function stepCreature(state, creature, dt, random) {
  const player = state.player;
  creature.wobble += dt * 2;
  if (creature.attackCooldown > 0) creature.attackCooldown -= dt;
  if (creature.retreat > 0) {
    creature.retreat -= dt;
    creature.x += Math.cos(creature.retreatAngle) * creature.speed * 1.6 * dt;
    creature.y += Math.sin(creature.retreatAngle) * creature.speed * 1.6 * dt;
    return null;
  }
  const dx = player.x - creature.x;
  const dy = player.y - creature.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = dx / dist;
  const ny = dy / dist;

  if (creature.kind === KIND_SILUMAN) {
    // A wraith will not cross firelight: it circles the edge of the glow, waiting for the
    // flame to die. Without a fire it drifts straight for the keeper.
    const fireD = nearestLitFire(state, creature.x, creature.y);
    if (fireD < FIRE.radius + 26) {
      const fire = state.structures.find((s) => s.kind === 'api' && s.lit);
      if (fire) {
        const fx = creature.x - fire.x;
        const fy = creature.y - fire.y;
        const fd = Math.hypot(fx, fy) || 1;
        const want = FIRE.radius + 26;
        const radial = (want - fd) * 0.5;
        creature.x += (fx / fd) * radial * dt * 8 + (-fy / fd) * creature.strafe * 26 * dt;
        creature.y += (fy / fd) * radial * dt * 8 + (fx / fd) * creature.strafe * 26 * dt;
        if (random() < dt * 0.2) creature.strafe *= -1;
        return null;
      }
    }
    creature.x += nx * creature.speed * dt + Math.sin(creature.wobble) * 8 * dt;
    creature.y += ny * creature.speed * dt + Math.cos(creature.wobble) * 8 * dt;
  } else {
    // A biawak charges. A coral wall in its path gets chewed instead of the keeper.
    const wall = nearestWall(state, creature.x, creature.y, WALL.radius + 22);
    if (wall && dist > 60) {
      const wx = wall.x - creature.x;
      const wy = wall.y - creature.y;
      const wd = Math.hypot(wx, wy) || 1;
      creature.x += (wx / wd) * creature.speed * dt;
      creature.y += (wy / wd) * creature.speed * dt;
      if (wd < WALL.radius + 18 && creature.attackCooldown <= 0) {
        creature.attackCooldown = 1.1;
        wall.hp -= 1;
        if (wall.hp <= 0) state.structures.splice(state.structures.indexOf(wall), 1);
        return 'hit-wall';
      }
      return null;
    }
    creature.x += nx * creature.speed * dt;
    creature.y += ny * creature.speed * dt;
  }

  if (dist < 30 && creature.attackCooldown <= 0 && player.invulnerable <= 0) {
    creature.attackCooldown = 1.2;
    return 'hit-player';
  }
  return null;
}

/** Drive a creature back from a spear thrust; returns true when it is banished. */
export function spearHit(state, creature, fromX, fromY) {
  creature.hp -= 1;
  const angle = Math.atan2(creature.y - fromY, creature.x - fromX);
  creature.retreat = 0.7;
  creature.retreatAngle = angle;
  if (creature.hp <= 0) {
    state.creatures.splice(state.creatures.indexOf(creature), 1);
    state.banished += 1;
    state.score += creature.score;
    if (creature.kind === KIND_SILUMAN) {
      state.inv.mutiara += 1;
      state.score += 25;
    }
    return true;
  }
  return false;
}
