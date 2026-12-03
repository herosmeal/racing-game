// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, countdown, play, paused and results.
//
// ?seed=N fixes the race. ?shot=start|race|finish (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot, with window.__shotInfo carrying the lap, speed and place it shows.

import { BEST_KEY, CAR, STEP } from './config.js';
import { createRandom } from './random.js';
import { createTrack } from './track.js';
import { createWorld, EVENT_FINISH, EVENT_SCRAPE } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;
/** Countdown seconds, and how long GO! stays on screen. */
const COUNTDOWN = 3.2;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 7;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = createTrack();
const world = createWorld(track, createRandom(seed));
const renderer = createRenderer(canvas, track, createRandom(seed + 101));

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world, track);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, readBest(), '');
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotInfo = scene;
      window.__shotReady = true;
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput();
  const audio = createAudio();
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let countdown = 0;
  let countdownShown = '';
  let lastBeep = -1;
  // Read-only handle for automated checks: the live race state.
  window.__race = {
    state: world.state,
    track,
    get screen() {
      return screen;
    },
    get countdown() {
      return countdownShown;
    },
  };

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    world.reset();
    accumulator = 0;
    countdown = COUNTDOWN;
    countdownShown = '3';
    lastBeep = 3;
    audio.countdownBeep(false);
    screen = SCREEN_COUNTDOWN;
    announce('Get ready. Three, two, one.');
  }

  function endRace() {
    screen = SCREEN_OVER;
    audio.fanfare();
    const time = world.state.player.finishTime;
    if (time > 0 && (best === 0 || time < best)) {
      best = time;
      saveBest(best);
    }
    announce(`Finished ${world.state.player.place === 1 ? 'first' : `in place ${world.state.player.place}`}. Time ${renderer.formatTime(time)}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_OVER || screen === SCREEN_COUNTDOWN)) {
      startRace();
      return;
    }
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) startRace();
    else if (actions & ACTION_CONFIRM && screen === SCREEN_OVER) startRace();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function step() {
    if (screen === SCREEN_COUNTDOWN) {
      countdown -= STEP;
      const shown = countdown > 2.2 ? '3' : countdown > 1.2 ? '2' : countdown > 0.2 ? '1' : 'GO!';
      if (shown !== countdownShown) {
        countdownShown = shown;
        if (shown === 'GO!') {
          world.state.running = true;
          audio.countdownBeep(true);
        } else if (shown !== lastBeep) {
          lastBeep = shown;
          audio.countdownBeep(false);
        }
      }
      if (countdown <= -0.6) screen = SCREEN_PLAY;
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const events = world.step(STEP, input.drive());
    if (events & EVENT_SCRAPE) audio.scrape();
    if (events & EVENT_FINISH && world.state.over) endRace();
    audio.update(
      Math.abs(world.state.player.speed) / CAR.topSpeed,
      input.drive().throttle,
      world.state.player.sliding,
    );
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    audio.unlock();
    handleActions();
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, countdownShown);
  }

  // Leaving the tab pauses a running race rather than letting it run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Golden Hour GP. Press Enter or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
