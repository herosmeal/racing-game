// Everything on screen: the circuit and its kerbs, the cars, the skid marks and sparks,
// the HUD (lap, speed, position, times, minimap) and the title, countdown, pause and
// results screens. The canvas is a fixed 1280x720 logical area scaled to the window.

import { CAR, LAPS, PALETTE, VIEW, WORLD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const ORDINALS = ['1st', '2nd', '3rd', '4th'];

function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.--';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas, track, random) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;

  // Seeded decoration: grass tufts and a sandy run-off, fixed for the life of the page.
  const tufts = [];
  for (let i = 0; i < 260; i += 1) {
    tufts.push({ x: random() * WORLD.width, y: random() * WORLD.height, r: 3 + random() * 9 });
  }
  const patches = [];
  for (let i = 0; i < 26; i += 1) {
    patches.push({ x: random() * WORLD.width, y: random() * WORLD.height, r: 40 + random() * 90 });
  }

  function tracePath(scale = 1, offsetX = 0, offsetY = 0) {
    ctx.beginPath();
    const s = track.samples;
    ctx.moveTo(s[0].x * scale + offsetX, s[0].y * scale + offsetY);
    for (let i = 1; i < s.length; i += 1) ctx.lineTo(s[i].x * scale + offsetX, s[i].y * scale + offsetY);
    ctx.closePath();
  }

  function drawGrass(camera) {
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(camera.x, camera.y, VIEW.width / camera.scale, VIEW.height / camera.scale);
    ctx.fillStyle = PALETTE.grassLight;
    for (const p of patches) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.grassDark;
    for (const t of tufts) {
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTrack() {
    // Asphalt.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    tracePath();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = track.halfWidth * 2;
    ctx.stroke();
    // Red/white kerbs where the circuit bends hardest.
    const n = track.count;
    for (let i = 0; i < n; i += 10) {
      if (Math.abs(track.samples[i].curve) < 0.1) continue;
      const s = track.samples[i];
      const nx = Math.cos(s.angle + Math.PI / 2);
      const ny = Math.sin(s.angle + Math.PI / 2);
      for (const side of [-1, 1]) {
        ctx.strokeStyle = (Math.floor(i / 8) % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite);
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(s.x + nx * side * (track.halfWidth - 2), s.y + ny * side * (track.halfWidth - 2));
        ctx.lineTo(s.x + nx * side * (track.halfWidth + 5), s.y + ny * side * (track.halfWidth + 5));
        ctx.stroke();
      }
    }
    // White edge lines.
    tracePath();
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Centre dashes.
    ctx.setLineDash([26, 34]);
    tracePath();
    ctx.strokeStyle = 'rgba(242,240,230,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
    // Direction chevrons, one every ~200 px.
    ctx.fillStyle = 'rgba(255,176,58,0.85)';
    for (let i = 0; i < n; i += 34) {
      const s = track.samples[i];
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.beginPath();
      ctx.moveTo(10, -8);
      ctx.lineTo(20, 0);
      ctx.lineTo(10, 8);
      ctx.lineTo(14, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    drawStartLine();
  }

  function drawStartLine() {
    const s = track.samples[0];
    const nx = Math.cos(s.angle + Math.PI / 2);
    const ny = Math.sin(s.angle + Math.PI / 2);
    const rows = 2;
    const cols = 8;
    const cell = (track.halfWidth * 2) / cols;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f2e8' : '#16181d';
        const along = (r - 1) * 7;
        const across = -track.halfWidth + c * cell;
        ctx.save();
        ctx.translate(s.x + Math.cos(s.angle) * along + nx * across, s.y + Math.sin(s.angle) * along + ny * across);
        ctx.rotate(s.angle);
        ctx.fillRect(0, 0, 7, cell);
        ctx.restore();
      }
    }
  }

  function drawCar(car, showTag, index) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    roundRect(ctx, -CAR.length / 2 + 2, -CAR.width / 2 + 3, CAR.length, CAR.width, 6);
    ctx.fill();
    // Body.
    ctx.fillStyle = car.color;
    roundRect(ctx, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 6);
    ctx.fill();
    ctx.strokeStyle = car.isPlayer ? '#fff6d8' : 'rgba(0,0,0,0.45)';
    ctx.lineWidth = car.isPlayer ? 2.5 : 1.5;
    ctx.stroke();
    // Nose stripe, cabin and rear wing.
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(CAR.length / 2 - 9, -CAR.width / 2 + 3, 5, CAR.width - 6);
    ctx.fillStyle = '#20242e';
    roundRect(ctx, -6, -CAR.width / 2 + 3, 13, CAR.width - 6, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(-CAR.length / 2 - 2, -CAR.width / 2 - 1, 4, CAR.width + 2);
    // Headlights.
    ctx.fillStyle = '#fff8c9';
    ctx.fillRect(CAR.length / 2 - 1, -CAR.width / 2 + 2, 2, 3);
    ctx.fillRect(CAR.length / 2 - 1, CAR.width / 2 - 5, 2, 3);
    ctx.restore();
    // Number tag above the car, so the rivals are told apart at a glance (hidden on
    // the title screen, where the four cars sit bumper to bumper on the grid). Each car
    // gets its own height, so two cars nose to tail never cover each other's tag.
    if (!showTag) return;
    const tagLift = 12 + index * 13;
    ctx.save();
    ctx.translate(car.x, car.y - CAR.width / 2 - tagLift);
    ctx.font = 'bold 13px ' + 'system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(16,19,26,0.75)';
    const label = `${car.name} · ${ORDINALS[car.place - 1] ?? ''}`;
    const w = ctx.measureText(label).width + 12;
    roundRect(ctx, -w / 2, -11, w, 17, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(label, 0, 2);
    ctx.restore();
  }

  function drawMinimap(state) {
    const scale = 0.115;
    const w = WORLD.width * scale;
    const h = WORLD.height * scale;
    const x = VIEW.width - w - 18;
    const y = VIEW.height - h - 18;
    ctx.fillStyle = 'rgba(16,19,26,0.72)';
    roundRect(ctx, x - 8, y - 8, w + 16, h + 16, 10);
    ctx.fill();
    ctx.save();
    ctx.translate(x, y);
    tracePath(scale);
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = track.halfWidth * 2 * scale;
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
    for (const car of state.cars) {
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(car.x * scale, car.y * scale, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#10131a';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHud(state, screen) {
    const player = state.player;
    const kmh = Math.round(Math.abs(player.speed) * 0.6);
    // Top bar.
    ctx.fillStyle = 'rgba(16,19,26,0.78)';
    roundRect(ctx, 14, 12, 430, 64, 12);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'left';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 30, 40);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`TIME ${formatTime(state.raceTime)}`, 30, 62);
    ctx.fillText(`BEST ${formatTime(state.bestLap)}`, 190, 62);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(ORDINALS[player.place - 1] ?? '', 330, 42);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('POSITION', 330, 62);
    // Speed, bottom left, big and clear of the road.
    ctx.fillStyle = 'rgba(16,19,26,0.78)';
    roundRect(ctx, 14, VIEW.height - 78, 210, 64, 12);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'left';
    const speedText = String(kmh);
    const speedWidth = ctx.measureText(speedText).width;
    ctx.fillText(speedText, 30, VIEW.height - 32);
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('km/h', 30 + speedWidth + 10, VIEW.height - 32);
    // Speed bar.
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(30, VIEW.height - 24, 178, 5);
    ctx.fillStyle = player.offTrack ? '#e84a4a' : PALETTE.accent;
    ctx.fillRect(30, VIEW.height - 24, 178 * Math.min(1, Math.abs(player.speed) / CAR.topSpeed), 5);
    if (player.offTrack) {
      ctx.fillStyle = '#ffb03a';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillText('OFF TRACK — SLOWING', 240, VIEW.height - 34);
    }
    if (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN) drawMinimap(state);
    // Controls hint, small and out of the way.
    ctx.fillStyle = 'rgba(245,242,232,0.75)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('↑/W accelerate · ↓/S brake · ←→/AD steer · R restart · P pause', 14, VIEW.height - 92);
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(16,19,26,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('GOLDEN HOUR GP', VIEW.width / 2, 150);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText('Sunset Loop  ·  3 laps  ·  4 cars  ·  first past the line wins', VIEW.width / 2, 192);
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Brake early for the S-bends, keep it on the asphalt, and mind the tyre wall.', VIEW.width / 2, 224);
    ctx.fillStyle = 'rgba(16,19,26,0.8)';
    roundRect(ctx, VIEW.width / 2 - 330, 262, 660, 92, 12);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText('↑ / W  accelerate      ↓ / S  brake      ← → / A D  steer', VIEW.width / 2, 296);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('R  restart      P  pause      Enter / click  to race', VIEW.width / 2, 326);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('—  PRESS ENTER TO RACE  —', VIEW.width / 2, 420);
    if (best > 0) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = '17px system-ui, sans-serif';
      ctx.fillText(`Best race: ${formatTime(best)}`, VIEW.width / 2, 458);
    }
  }

  function drawCountdown(count) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(16,19,26,0.45)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = count === 'GO!' ? '#7ddc5a' : PALETTE.accent;
    ctx.font = 'bold 130px system-ui, sans-serif';
    ctx.fillText(count, VIEW.width / 2, VIEW.height / 2 + 46);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Sunset Loop — 3 laps', VIEW.width / 2, VIEW.height / 2 + 96);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(16,19,26,0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('P or Enter to keep racing  ·  R to restart', VIEW.width / 2, VIEW.height / 2 + 40);
  }

  function drawResults(state, best) {
    ctx.fillStyle = 'rgba(16,19,26,0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const px = VIEW.width / 2 - 300;
    const py = 110;
    ctx.fillStyle = 'rgba(16,19,26,0.92)';
    roundRect(ctx, px, py, 600, 470, 16);
    ctx.fill();
    ctx.strokeStyle = PALETTE.accent;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = state.player.place === 1 ? '#7ddc5a' : PALETTE.accent;
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText(state.player.place === 1 ? 'YOU WIN!' : `FINISHED ${ORDINALS[state.player.place - 1] ?? ''}`, VIEW.width / 2, py + 58);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillText(`Your time  ${formatTime(state.player.finishTime)}     Best lap  ${formatTime(state.bestLap)}`, VIEW.width / 2, py + 96);
    const order = [...state.cars].sort((a, b) => a.place - b.place);
    ctx.font = '18px system-ui, sans-serif';
    order.forEach((car, i) => {
      const y = py + 140 + i * 44;
      ctx.textAlign = 'left';
      ctx.fillStyle = car.color;
      ctx.fillRect(px + 40, y - 14, 16, 16);
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(`${ORDINALS[i]}   ${car.name}${car.isPlayer ? '  (you)' : ''}`, px + 68, y);
      ctx.textAlign = 'right';
      ctx.fillText(car.finished ? formatTime(car.finishTime) : `Lap ${Math.min(car.lap, LAPS)}/${LAPS}`, px + 560, y);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Press R or Enter to race again', VIEW.width / 2, py + 140 + 4 * 44 + 30);
    if (best > 0) ctx.fillText(`Best race ever: ${formatTime(best)}`, VIEW.width / 2, py + 140 + 4 * 44 + 58);
  }

  /** Camera: follow the player in a race, show the whole circuit on the title screen. */
  function cameraFor(screen, state) {
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      const scale = Math.min((VIEW.width - 80) / WORLD.width, (VIEW.height - 200) / WORLD.height);
      return {
        scale,
        x: (WORLD.width - VIEW.width / scale) / 2,
        y: (WORLD.height - VIEW.height / scale) / 2 - 20,
      };
    }
    const p = state.player;
    const scale = 1.0;
    const w = VIEW.width / scale;
    const h = VIEW.height / scale;
    return {
      scale,
      x: Math.max(-40, Math.min(WORLD.width + 40 - w, p.x - w / 2)),
      y: Math.max(-40, Math.min(WORLD.height + 40 - h, p.y - h / 2)),
    };
  }

  function draw(state, screen, best, countdownText) {
    const camera = cameraFor(screen, state);
    ctx.save();
    ctx.scale(camera.scale, camera.scale);
    ctx.translate(-camera.x, -camera.y);
    drawGrass(camera);
    drawTrack();
    // Skid marks, fading.
    for (const s of state.skids) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.fillStyle = `rgba(20,20,24,${0.35 * s.life})`;
      ctx.fillRect(-14, -7, 28, 3);
      ctx.fillRect(-14, 4, 28, 3);
      ctx.restore();
    }
    for (let i = 0; i < state.cars.length; i += 1) drawCar(state.cars[i], screen !== SCREEN_TITLE, i);
    // Sparks.
    for (const p of state.sparks) {
      ctx.fillStyle = `rgba(255,200,80,${Math.min(1, p.life * 3)})`;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    ctx.restore();
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
      return;
    }
    drawHud(state, screen);
    if (screen === SCREEN_COUNTDOWN) drawCountdown(countdownText);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawResults(state, best);
  }

  return { draw, formatTime };
}
