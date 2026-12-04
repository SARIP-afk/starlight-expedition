// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** localStorage key for the best credits total across visits. */
export const BEST_KEY = 'starlight-expedition-best';

export const SHIP = {
  radius: 11,
  accel: 430,
  maxSpeed: 300,
  drag: 0.55,
  fuelMax: 100,
  /** Fuel burned per second while any thrust key is held. */
  fuelBurn: 4,
  hullMax: 100,
  /** Hull lost per asteroid hit. */
  hitDamage: 18,
  /** Seconds of invulnerability after a hit, so one rock cannot shred the hull. */
  hitCooldown: 0.9,
};

export const SCAN = {
  /** Edge-to-edge distance from a body at which a scan can start. */
  range: 150,
  /** Seconds a scan takes to finish. */
  seconds: 2.5,
};

export const MINE = {
  /** Edge-to-edge distance from a body at which mining works. */
  range: 95,
  /** Resource units pulled per second while mining. */
  rate: 12,
  /** Total cargo units the hold can carry. */
  cargoMax: 80,
};

export const STATION = {
  /** Edge-to-edge distance from the station that counts as docked. */
  dockRange: 70,
  /** Fuel restored per second while docked. */
  refuelRate: 25,
  /** Hull repaired per second while docked. */
  repairRate: 6,
};

export const ASTEROIDS = {
  count: 26,
  minRadius: 8,
  maxRadius: 18,
  maxSpeed: 12,
};

/** Credits paid per unit of cargo when sold at the station. */
export const RESOURCE_VALUES = {
  Titanium: 12,
  'Helium-3': 18,
  Xenocrystal: 30,
  'Water Ice': 8,
  Salvage: 10,
};

export const KIND_STATION = 0;
export const KIND_WORLD = 1;
export const KIND_BEACON = 2;
export const KIND_DERELICT = 3;

/**
 * The bodies of the star chart. bodies[0] is always the station: the autopilot and the
 * world both treat the first entry as home. Seven worlds must be charted and the Ancient
 * Beacon found to complete the mission; the derelict hulk is an optional salvage site.
 */
export const BODIES = [
  { name: 'Haven Station', kind: KIND_STATION, x: 150, y: 360, radius: 34, resource: null, amount: 0, color: '#8fd3ff', color2: '#2e6ea8', ring: false },
  { name: 'Aurelia Prime', kind: KIND_WORLD, x: 420, y: 170, radius: 46, resource: 'Titanium', amount: 120, color: '#e8a34c', color2: '#8a5a1d', ring: true },
  { name: 'Thalassa Deep', kind: KIND_WORLD, x: 700, y: 150, radius: 40, resource: 'Water Ice', amount: 120, color: '#6fc3e8', color2: '#1d5a8a', ring: false },
  { name: 'Kryos-9', kind: KIND_WORLD, x: 1010, y: 180, radius: 38, resource: 'Helium-3', amount: 110, color: '#c9d6e8', color2: '#5a6a80', ring: true },
  { name: 'Vexar Ruins', kind: KIND_WORLD, x: 1150, y: 480, radius: 42, resource: 'Salvage', amount: 100, color: '#b08ae8', color2: '#4d2a80', ring: false },
  { name: 'Emberfall', kind: KIND_WORLD, x: 880, y: 540, radius: 44, resource: 'Titanium', amount: 120, color: '#e85c4c', color2: '#7a1d12', ring: false },
  { name: 'Zephyr Gardens', kind: KIND_WORLD, x: 560, y: 560, radius: 36, resource: 'Xenocrystal', amount: 90, color: '#7ce8a8', color2: '#1d7a4a', ring: true },
  { name: 'Nyx Hollow', kind: KIND_WORLD, x: 330, y: 540, radius: 34, resource: 'Helium-3', amount: 110, color: '#8a94b8', color2: '#2e3450', ring: false },
  { name: 'Ancient Beacon', kind: KIND_BEACON, x: 1120, y: 625, radius: 22, resource: 'Xenocrystal', amount: 120, color: '#ffe066', color2: '#a8821d', ring: false },
  { name: 'Derelict Hulk', kind: KIND_DERELICT, x: 760, y: 330, radius: 30, resource: 'Salvage', amount: 80, color: '#9a8a7a', color2: '#4a3a2a', ring: false },
];

/** Mission goal: how many worlds must be charted (the beacon is extra, and required too). */
export const WORLDS_TO_CHART = 7;
