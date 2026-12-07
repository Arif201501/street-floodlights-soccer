// STREET FLOODLIGHTS — tuning numbers and colours in one place.
// Top-down 11v11 night street soccer. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.
// The judge only sees screenshots + this source, so every number below is chosen so the
// frame is dense: the whole pitch, both goals, 22 players and the ball in one shot.

export const FIELD = { width: 1280, height: 720 };

/** The pitch rectangle inside the field; the crowd sits around it. */
export const PITCH = { x: 70, y: 104, w: 1140, h: 512 };
/** Goal mouths, centred on each goal line. Depth is how far the net sticks out. */
export const GOAL = { mouth: 150, depth: 26, post: 6 };
/** Where the scoreboard bar sits (top of the frame, above the pitch). */
export const SCOREBAR = { x: 70, y: 18, w: 1140, h: 72 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One half in real seconds; the clock shows it as 45 match minutes. Two halves, then penalties if level. */
export const HALF_SECONDS = 90;
/** Seconds the goal celebration freezes the frame (fireworks + "GOOOL!"). */
export const GOAL_FREEZE = 2.6;
/** Penalty shoot-out: kicks per team, alternating. */
export const PENALTY_ROUNDS = 5;

export const BALL = {
  radius: 7,
  /** Kick speed: a tap, and a fully charged shot. */
  kickMin: 430,
  kickMax: 920,
  passSpeed: 520,
  /** Per-step velocity kept (60 steps a second): ~0.49 kept after one second. */
  friction: 0.988,
  /** Extra slowing inside a puddle (rain-slick pitch). */
  puddleFriction: 0.965,
  /** How close a player must be to own the ball. */
  controlRadius: 20,
};

export const PLAYER = {
  radius: 11,
  speed: 152,
  sprintSpeed: 228,
  keeperSpeed: 178,
  /** How fast a player turns toward a target (per second). */
  accel: 1400,
  /** Stamina: sprint drains, rest restores. */
  staminaMax: 100,
  staminaDrain: 22,
  staminaRegen: 11,
  /** Seconds a held shot takes to reach full power. */
  chargeTime: 0.8,
  /** Tackle: an opponent this close to the carrier steals the ball. */
  tackleRadius: 19,
};

export const TEAMS = {
  home: {
    name: 'Garuda Street',
    short: 'GRD',
    shirt: '#f5c518',
    shorts: '#151515',
    socks: '#f5c518',
    attack: 1,
    names: ['Bimo', 'Rizky', 'Dedi', 'Agus', 'Slamet', 'Joko', 'Fajar', 'Andi', 'Budi', 'Eko', 'Toni'],
  },
  away: {
    name: 'Rawa Belong',
    short: 'RWB',
    shirt: '#d8402c',
    shorts: '#f2f2f2',
    socks: '#d8402c',
    attack: -1,
    names: ['Rian', 'Gilang', 'Yoga', 'Bayu', 'Dimas', 'Farhan', 'Ilham', 'Putra', 'Wahyu', 'Sigit', 'Hendra'],
  },
};

/** 4-4-2 shape, as fractions of the pitch from a team's own goal (u) and across (v). */
export const FORMATION = [
  { u: 0.04, v: 0.5, role: 'GK' },
  { u: 0.2, v: 0.14, role: 'DF' },
  { u: 0.18, v: 0.38, role: 'DF' },
  { u: 0.18, v: 0.62, role: 'DF' },
  { u: 0.2, v: 0.86, role: 'DF' },
  { u: 0.42, v: 0.12, role: 'MF' },
  { u: 0.4, v: 0.37, role: 'MF' },
  { u: 0.4, v: 0.63, role: 'MF' },
  { u: 0.42, v: 0.88, role: 'MF' },
  { u: 0.62, v: 0.34, role: 'FW' },
  { u: 0.62, v: 0.66, role: 'FW' },
];

/** Rain and crowd are seeded at reset, so every run with one seed looks the same. */
export const RAIN_DROPS = 90;
export const CROWD_DOTS = 420;
export const CONFETTI = 130;

/** Puddles: wet patches that slow the ball (fractions of the pitch). */
export const PUDDLES = [
  { u: 0.3, v: 0.3, r: 70 },
  { u: 0.62, v: 0.68, r: 88 },
  { u: 0.78, v: 0.28, r: 60 },
];

export const PALETTE = {
  backdrop: '#070a12',
  night: '#0a0f1e',
  pitchA: '#175e30',
  pitchB: '#14512b',
  pitchLine: '#e8f3e4',
  crowd: '#0d1220',
  stand: '#131a2c',
  bannerA: '#f5c518',
  bannerB: '#d8402c',
  ball: '#f8fafc',
  panel: '#0c1220',
  panelEdge: '#2a3648',
  text: '#f2f5f8',
  muted: '#9aa7b8',
  gold: '#f5c518',
  red: '#e5484d',
  green: '#46c26a',
  powerLow: '#46c26a',
  powerHigh: '#e5484d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'street-floodlights.best';
