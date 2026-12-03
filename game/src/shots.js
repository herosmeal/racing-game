// The screenshot scenes behind ?shot=start|race|finish. Each one plays the real rules
// forward from a fresh race for a fixed number of steps, steered by the same autopilot
// the AI rivals use, so the frame is what a real race looks like and the same seed
// always gives the same frame.

import { STEP } from './config.js';
import { autopilotInput } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Seconds of autopilot driving before the mid-race shot (lap 2 of a ~33 s race). */
const RACE_SECONDS = 18;
/** Longest a finish shot may simulate, in seconds (three laps take far less). */
const FINISH_LIMIT_SECONDS = 300;

/**
 * Set `world` to the named scene (start, race or finish; any other name is start) and
 * return the screen to draw over it, plus the numbers the shot is checked against.
 */
export function stageShot(name, world, track) {
  world.reset();
  const state = world.state;
  if (name !== 'race' && name !== 'finish') {
    return { screen: SCREEN_TITLE, lap: 1, speed: 0, place: 1 };
  }
  state.running = true;
  const limit = name === 'finish' ? FINISH_LIMIT_SECONDS : RACE_SECONDS;
  for (let index = 0; index < limit / STEP; index += 1) {
    const input = autopilotInput(track, state.player, 1);
    world.step(STEP, input);
    if (state.over) break;
  }
  const player = state.player;
  return {
    screen: state.over ? SCREEN_OVER : SCREEN_PLAY,
    lap: player.lap,
    speed: Math.round(Math.abs(player.speed) * 0.6),
    place: player.place,
    finished: state.over,
  };
}
