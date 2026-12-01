// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.
//
// The world is KARANG SENJA: a small coral island at dusk. The palette is the island's own
// materials — deep sea teal, coral sunset orange, fire amber, driftwood brown, wet sand — never
// a generic dark theme with a neon accent. The HUD is drawn from the same materials.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The island is an ellipse; everything the player walks on lives inside it. */
export const ISLAND = { cx: 640, cy: 402, rx: 512, ry: 252 };

export const PLAYER = {
  radius: 15,
  speed: 178,
  invulnerable: 1.4,
  maxHealth: 100,
  maxHunger: 100,
};

export const CLOCK = {
  /** Seconds of daylight in one cycle, then seconds of night. */
  daySeconds: 72,
  nightSeconds: 54,
  /** The game opens at 11:00 on day 1: a morning to gather, then dusk, then the first night. */
  startTime: 28.8,
  /** Nights the keeper must survive before the island is held. */
  nightsToWin: 3,
};

export const HUNGER = {
  /** Hunger points drained per second. */
  drain: 0.42,
  coconut: 26,
  fishRaw: 9,
  fishCooked: 46,
  water: 12,
};

export const FIRE = {
  radius: 196,
  /** Seconds of burn a fresh campfire carries. */
  fuel: 70,
  /** Seconds one driftwood log adds when fed to a lit fire. */
  logFuel: 32,
};

export const WALL = { radius: 26, hits: 3 };

export const CATCHER = { radius: 22, capacity: 5 };

export const CREATURE = {
  wraith: { speed: 46, hp: 2, damage: 12, score: 25 },
  biawak: { speed: 96, hp: 3, damage: 10, score: 15 },
};

export const SPEAR = { range: 64, arc: 1.25, cooldown: 0.45, damage: 1 };

export const RECIPES = [
  { key: '1', id: 'api', name: 'Api Unggun', cost: { kayu: 3 }, hint: 'Cahaya menahan Siluman Air' },
  { key: '2', id: 'tombak', name: 'Tombak', cost: { kayu: 2, batu: 1 }, hint: 'Spasi: tusuk biawak & siluman' },
  { key: '3', id: 'dinding', name: 'Dinding Karang', cost: { batu: 4 }, hint: 'Menahan gerak makhluk' },
  { key: '4', id: 'penangkap', name: 'Penangkap Hujan', cost: { kayu: 2, kelapa: 1 }, hint: 'Menampung air saat hujan' },
];

export const PALETTE = {
  backdrop: '#0a1a24',
  seaDeep: '#0d2b36',
  sea: '#14505c',
  seaFoam: '#bfe6dd',
  sand: '#d9b380',
  sandWet: '#b98d5e',
  sandDark: '#8a6a44',
  coral: '#e07840',
  coralDeep: '#b4502e',
  dusk: '#3a2b52',
  duskSky: '#7a4a6b',
  night: '#0b1026',
  fire: '#ffb347',
  fireCore: '#ffe9a8',
  ember: '#ff7a2f',
  driftwood: '#6b4a2f',
  driftwoodLight: '#8a6242',
  palm: '#2e6b4f',
  palmDark: '#1e4d38',
  wraith: '#a8d8e8',
  wraithGlow: '#d8f4ff',
  biawak: '#4a5d3a',
  biawakBelly: '#8a9a6a',
  panel: '#2a1f16',
  panelEdge: '#8a6242',
  text: '#ffe9c4',
  muted: '#c9a87e',
  danger: '#ff6b4a',
  leaf: '#7fb069',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'karang-senja.best-days';
