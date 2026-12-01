// The day-night clock: one cycle is a day and a night, and the hour it shows drives the
// light, the sky and what is safe. Daylight is gathering time; night is when the sea sends
// its creatures, and only firelight holds them back.
import { CLOCK } from './config.js';

export const PHASE_DAY = 'day';
export const PHASE_NIGHT = 'night';

export function cycleLength() {
  return CLOCK.daySeconds + CLOCK.nightSeconds;
}

/** Hour of day (0-24) for a time `t` seconds into the cycle. Day runs 06:00-18:30, night 18:30-06:00. */
export function hourOf(t) {
  if (t < CLOCK.daySeconds) return 6 + (12.5 * t) / CLOCK.daySeconds;
  return 18.5 + (11.5 * (t - CLOCK.daySeconds)) / CLOCK.nightSeconds;
}

/** Phase name for the clock: SIANG, SENJA, MALAM, FAJAR. */
export function phaseLabel(t) {
  const hour = hourOf(t);
  if (hour < 11) return 'PAGI';
  if (hour < 16.5) return 'SIANG';
  if (hour < 18.5) return 'SENJA';
  if (hour < 22) return 'MALAM';
  return 'LARUT';
}

/** 1 in full daylight, about 0.16 in the deep night; dusk and dawn blend between. */
export function lightLevel(t) {
  if (t < CLOCK.daySeconds) {
    const dusk = (CLOCK.daySeconds - t) / 14;
    if (dusk > 1) return 1;
    return 0.34 + 0.66 * dusk;
  }
  const nightT = t - CLOCK.daySeconds;
  if (nightT < 8) return 0.34 - (0.18 * nightT) / 8;
  if (t > cycleLength() - 8) return 0.16 + (0.84 * (t - (cycleLength() - 8))) / 8;
  return 0.16;
}

export function isNight(t) {
  return t >= CLOCK.daySeconds;
}

/** Advance the clock; returns true when a new day dawns. */
export function advanceClock(state, dt) {
  state.time += dt;
  if (state.time >= cycleLength()) {
    state.time -= cycleLength();
    state.day += 1;
    return true;
  }
  return false;
}
