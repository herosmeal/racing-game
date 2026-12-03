// Sunset Loop: a closed circuit built from a Catmull-Rom spline through the control
// points in config.js, sampled into a dense centreline. Everything the race needs —
// where a car is on the track, how far along it is, how tight the next corner is —
// comes from these samples, so a lap can never be cut across the grass.

import { TRACK } from './config.js';

/** Spacing between centreline samples, in pixels. */
const SPACING = 6;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Sample the closed spline into evenly spaced centreline points. */
function sampleCentreline(points) {
  const raw = [];
  const n = points.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let t = 0; t < 1; t += 0.05) raw.push(catmullRom(p0, p1, p2, p3, t));
  }
  // Walk the raw polyline and keep one sample every SPACING pixels.
  const samples = [];
  let carry = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    let seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let x = a[0];
    let y = a[1];
    while (seg + carry >= SPACING) {
      const step = SPACING - carry;
      const f = step / seg;
      x += (b[0] - x) * f;
      y += (b[1] - y) * f;
      samples.push({ x, y, angle: 0, curve: 0 });
      seg -= step;
      carry = 0;
    }
    carry += seg;
  }
  return samples;
}

export function createTrack() {
  const samples = sampleCentreline(TRACK.points);
  const count = samples.length;
  const length = count * SPACING;
  // Heading per sample, from its neighbours — all headings first, then curvature, since
  // a curvature reading looks four samples ahead.
  for (let i = 0; i < count; i += 1) {
    const prev = samples[(i - 1 + count) % count];
    const next = samples[(i + 1) % count];
    samples[i].angle = Math.atan2(next.y - prev.y, next.x - prev.x);
  }
  for (let i = 0; i < count; i += 1) {
    let turn = samples[(i + 4) % count].angle - samples[(i - 4 + count) % count].angle;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    samples[i].curve = turn;
  }
  // The start/finish line sits on the left straight, at the first control point.
  let startIndex = 0;
  let best = Infinity;
  for (let i = 0; i < count; i += 1) {
    const d = Math.hypot(samples[i].x - TRACK.points[0][0], samples[i].y - TRACK.points[0][1]);
    if (d < best) {
      best = d;
      startIndex = i;
    }
  }
  // Rotate the samples so index 0 is the start line and distance grows forward.
  const ordered = samples.slice(startIndex).concat(samples.slice(0, startIndex));

  /** Index of the sample nearest (x, y), searching a window around a hint index. */
  function nearest(x, y, hint) {
    let bestIndex = hint;
    let bestDist = Infinity;
    for (let d = -48; d <= 48; d += 1) {
      const i = (hint + d + count) % count;
      const s = ordered[i];
      const dist = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (dist < bestDist) {
        bestDist = dist;
        bestIndex = i;
      }
    }
    return { index: bestIndex, dist: Math.sqrt(bestDist) };
  }

  /** The sharpest bend within `ahead` pixels after sample `index` (radians per sample). */
  function maxCurveAhead(index, ahead) {
    const steps = Math.ceil(ahead / SPACING);
    let worst = 0;
    for (let i = 0; i <= steps; i += 1) {
      const c = Math.abs(ordered[(index + i) % count].curve);
      if (c > worst) worst = c;
    }
    return worst;
  }

  return {
    samples: ordered,
    count,
    length,
    halfWidth: TRACK.halfWidth,
    barrier: TRACK.barrier,
    nearest,
    maxCurveAhead,
    /** Distance along the track of sample `index`, in pixels. */
    distance(index) {
      return index * SPACING;
    },
  };
}
