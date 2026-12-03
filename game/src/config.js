// Every tuning number and colour for Golden Hour GP in one place. The world is a fixed
// 1600x1000 circuit; the renderer follows the player's car, so no rule below depends on
// the screen size. Speeds are pixels per second; the HUD shows km/h (1 px/s = 0.6 km/h).

export const STEP = 1 / 60;
export const LAPS = 3;
export const WORLD = { width: 1600, height: 1000 };
export const VIEW = { width: 1280, height: 720 };

export const TRACK = {
  /** Half the asphalt width, in pixels. */
  halfWidth: 52,
  /** Distance past the asphalt edge where the tyre barrier bites. */
  barrier: 34,
  /** Control points of the closed centreline, in order around Sunset Loop. */
  points: [
    [240, 640], [240, 360], [360, 220], [700, 180], [1050, 200],
    [1300, 300], [1380, 520], [1300, 740], [1080, 830], [820, 820],
    [640, 760], [520, 840], [360, 800],
  ],
};

export const CAR = {
  length: 34,
  width: 18,
  /** Top speed on asphalt, px/s (about 165 km/h on the HUD). */
  topSpeed: 275,
  /** Top speed on the grass, px/s. */
  grassSpeed: 120,
  accel: 300,
  brake: 520,
  /** Steering rate at full lock, radians per second, scaled by speed. */
  steerRate: 2.9,
  /** How fast the velocity direction catches the heading (drift lives here). */
  grip: 7.5,
};

export const PALETTE = {
  grass: '#3f7a37',
  grassDark: '#386b31',
  grassLight: '#47873e',
  asphalt: '#3a3d44',
  asphaltEdge: '#f2f0e6',
  kerbRed: '#d8443c',
  kerbWhite: '#f2f0e6',
  sand: '#cbb37a',
  player: '#ffcf3f',
  rivals: ['#e84a4a', '#3f8cff', '#9b5de5'],
  rivalNames: ['Blaze', 'Nova', 'Pip'],
  playerName: 'Comet',
  hud: '#10131a',
  text: '#f5f2e8',
  muted: '#b9b3a4',
  accent: '#ffb03a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best race time is kept between visits (this browser only). */
export const BEST_KEY = 'golden-hour-gp.best';
