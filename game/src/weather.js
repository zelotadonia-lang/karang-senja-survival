// Weather: clear skies, rain, and the night storm. Rain fills the rain catcher and doubles
// how fast a campfire burns down; a storm brings more creatures with it.
import { CLOCK } from './config.js';
import { createRandom } from './random.js';

export const WEATHER_CLEAR = 'clear';
export const WEATHER_RAIN = 'rain';
export const WEATHER_STORM = 'storm';

/**
 * Roll the next weather. `night` makes storms possible; a seeded random keeps the screenshot
 * scenes repeatable. Returns the weather object for the state.
 */
export function rollWeather(random, night, current) {
  const roll = random();
  if (night) {
    if (roll < 0.22) return { kind: WEATHER_STORM, t: 0, duration: 16 + random() * 10 };
    if (roll < 0.45) return { kind: WEATHER_RAIN, t: 0, duration: 14 + random() * 10 };
  } else if (roll < 0.3) {
    return { kind: WEATHER_RAIN, t: 0, duration: 12 + random() * 10 };
  }
  return { kind: WEATHER_CLEAR, t: 0, duration: 18 + random() * 14 };
}

/** Advance the weather clock; returns the new weather when it changes. */
export function stepWeather(state, dt, random) {
  state.weather.t += dt;
  if (state.weather.t < state.weather.duration) return null;
  const next = rollWeather(random, state.time >= CLOCK.daySeconds, state.weather);
  state.weather = next;
  return next;
}

/** Rain drops for the renderer: deterministic positions from a seeded stream. */
export function createRainField(seed) {
  const random = createRandom(seed ^ 0x5eed);
  const drops = [];
  for (let i = 0; i < 90; i += 1) {
    drops.push({ x: random() * 1280, y: random() * 720, speed: 520 + random() * 260, len: 12 + random() * 10 });
  }
  return drops;
}
