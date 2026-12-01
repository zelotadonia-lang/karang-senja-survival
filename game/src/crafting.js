// Crafting: the recipes from config, their costs, and what building one puts in the world.
// Gathering leads to crafting, and crafting answers a danger: fire holds the wraiths, a wall
// blocks them, a spear drives them off, a catcher saves rain.
import { CATCHER, FIRE, RECIPES, WALL } from './config.js';

export function recipeFor(key) {
  return RECIPES.find((recipe) => recipe.key === key) ?? null;
}

export function canAfford(inv, recipe) {
  return Object.entries(recipe.cost).every(([item, count]) => (inv[item] ?? 0) >= count);
}

export function missingCost(inv, recipe) {
  return Object.entries(recipe.cost)
    .filter(([item, count]) => (inv[item] ?? 0) < count)
    .map(([item, count]) => `${count - (inv[item] ?? 0)} ${item}`)
    .join(', ');
}

function pay(inv, recipe) {
  for (const [item, count] of Object.entries(recipe.cost)) inv[item] -= count;
}

/**
 * Craft recipe `id` at the player's feet. Structures land in the world; the spear goes into
 * the player's hand. Returns a short message for the toast line, or null when it cannot be built.
 */
export function craft(state, recipe) {
  const player = state.player;
  if (!canAfford(state.inv, recipe)) return null;
  pay(state.inv, recipe);
  state.built += 1;
  state.score += 10;
  if (recipe.id === 'tombak') {
    player.hasSpear = true;
    return 'Tombak selesai — Spasi untuk menusuk';
  }
  const spot = { x: player.x + Math.cos(player.facing) * 44, y: player.y + Math.sin(player.facing) * 44 };
  if (recipe.id === 'api') {
    state.structures.push({ kind: 'api', x: spot.x, y: spot.y, fuel: FIRE.fuel, lit: true, flicker: 0 });
    return 'Api unggun menyala — cahayanya menahan Siluman Air';
  }
  if (recipe.id === 'dinding') {
    state.structures.push({ kind: 'dinding', x: spot.x, y: spot.y, hp: WALL.hits });
    return 'Dinding karang berdiri';
  }
  state.structures.push({ kind: 'penangkap', x: spot.x, y: spot.y, water: 0 });
  return 'Penangkap hujan terpasang — tunggu hujan';
}

/** The nearest lit campfire, or null. */
export function nearestFire(state) {
  let best = null;
  let bestD = Infinity;
  for (const structure of state.structures) {
    if (structure.kind !== 'api' || !structure.lit) continue;
    const d = Math.hypot(structure.x - state.player.x, structure.y - state.player.y);
    if (d < bestD) {
      bestD = d;
      best = structure;
    }
  }
  return best === null ? null : { structure: best, distance: bestD };
}

/** Is the player standing inside any lit fire's light? */
export function insideFirelight(state) {
  for (const structure of state.structures) {
    if (structure.kind !== 'api' || !structure.lit) continue;
    if (Math.hypot(structure.x - state.player.x, structure.y - state.player.y) < FIRE.radius) return true;
  }
  return false;
}
