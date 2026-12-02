import { Vector3 } from 'three';
import { makeSolid, type Solid } from './sim';

/**
 * Wobble Run's three rounds, each built from a few kinds of pieces: floors and ramps, sliding
 * platforms, turning discs, spinning bars, swinging hammers, bumpers and rolling balls.
 *
 *   spin   Spin Street   a race: 16 run, the first 10 go on
 *   beam   Beam Party    last ones standing on a round floor two beams sweep: 5 go on
 *   crown  Crown Climb   the final: the first to the crown wins
 *
 * A course runs towards -z from its start at z = 0; y is up. Each also tells the bots the way
 * (`path`), where a fallen runner comes back (`checkpoints`) and what to tell the player, in
 * English, as they reach each part (`hints`).
 */
export type LevelId = 'spin' | 'beam' | 'crown';
export const ROUNDS: LevelId[] = ['spin', 'beam', 'crown'];

export interface Waypoint {
  x: number;
  z: number;
  /** How far to either side the bots' lanes go. */
  spread?: number;
  /** A platform to get onto (the bot aims at it, wherever it is). */
  on?: Solid;
  /** The edge it is jumped from: the bot waits a step before it. */
  edge?: number;
  /** It slides: wait until it comes near. */
  sync?: boolean;
}

export type Prop =
  | { kind: 'arch'; x: number; y: number; z: number; w: number; text: string; color: string }
  | { kind: 'line'; x: number; y: number; z: number; w: number }
  | { kind: 'crown'; x: number; y: number; z: number };

export interface Built {
  id: LevelId;
  name: string;
  kind: 'race' | 'survival';
  /** What to do, said on the round's card. */
  goal: string;
  solids: Solid[];
  props: Prop[];
  spawn: (i: number, n: number) => Vector3;
  /** How many of `n` runners go on. */
  qualify: (n: number) => number;
  checkpoints: { x: number; y: number; z: number; wp: number }[];
  finishZ: number;
  finishY: number;
  /** Below this a runner has fallen. */
  killY: number;
  waterY: number;
  cam: { up: number; back: number; ahead: number };
  path: Waypoint[];
  /** Said when the player passes `z` (a race) or at `t` seconds (the round floor). */
  hints: { z?: number; t?: number; text: string }[];
  /** Seconds before the round is called. */
  limit: number;
  /** The round floor's radius (0 for a race). */
  arena: number;
  /** How fast the bots run here, against their usual pace (the final is kinder: one winner only). */
  botPace: number;
  /** How far the course goes, for the clouds. */
  length: number;
}

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

const CORAL = '#ff6b4a';
const SUN = '#ffc23d';
const MINT = '#2ec4a6';
const LILAC = '#b69ce0';
const BLUE = '#4fc3ff';
const PINK = '#ff8fc7';
const CREAM = '#fff3d6';
const PLUM = '#7b5a9e';

/** A floor whose top is at `top`, `w` wide and `d` long, about (x, z). */
function floor(list: Solid[], x: number, top: number, z: number, w: number, d: number, color: string) {
  const s = makeSolid('box', 'floor', x, top - 0.5, z, w / 2, 0.5, d / 2, color, { look: 'top' });
  list.push(s);
  return s;
}

/** A ramp whose top goes from (z0, y0) to (z1, y1). */
function ramp(list: Solid[], x: number, z0: number, y0: number, z1: number, y1: number, w: number, color: string) {
  const dz = z1 - z0;
  const dy = y1 - y0;
  const a = Math.atan2(dy, -dz);
  const s = makeSolid('box', 'floor', x, (y0 + y1) / 2 - Math.cos(a) * 0.5, (z0 + z1) / 2 - Math.sin(a) * 0.5, w / 2, 0.5, Math.hypot(dz, dy) / 2, color, { look: 'top' });
  s.quat.setFromAxisAngle(X, a);
  s.prevQuat.copy(s.quat);
  list.push(s);
  return s;
}

/** A low bar turning about a post: jumped over. */
function spinner(list: Solid[], x: number, top: number, z: number, len: number, speed: number, phase: number, color: string) {
  list.push(makeSolid('cyl', 'wall', x, top + 0.6, z, 0.55, 0.6, 0.55, CREAM));
  const s = makeSolid('box', 'hazard', x, top + 0.5, z, len / 2, 0.28, 0.28, color, {
    tag: 'bar',
    look: 'stripes',
    move: (s, t) => s.quat.setFromAxisAngle(Y, phase + speed * t),
  });
  s.quat.setFromAxisAngle(Y, phase);
  s.prevQuat.copy(s.quat);
  list.push(s);
}

/** A platform sliding from side to side. */
function slider(list: Solid[], x: number, top: number, z: number, w: number, d: number, amp: number, speed: number, phase: number, color: string) {
  const s = makeSolid('box', 'floor', x + amp * Math.sin(phase), top - 0.3, z, w / 2, 0.3, d / 2, color, {
    tag: 'slider',
    look: 'top',
    move: (s, t) => {
      s.pos.x = x + amp * Math.sin(t * speed + phase);
    },
  });
  s.prevPos.copy(s.pos);
  list.push(s);
  return s;
}

/** A hammer swinging across the way from a frame over it. */
function pendulum(list: Solid[], x: number, top: number, z: number, pivot: number, len: number, r: number, amp: number, speed: number, phase: number, color: string) {
  const py = top + pivot;
  const at = (t: number) => amp * Math.sin(t * speed + phase);
  const ball = makeSolid('sphere', 'hazard', x, py - len, z, r, r, r, color, {
    tag: 'pendulum',
    look: 'halves',
    move: (s, t) => {
      const a = at(t);
      s.pos.set(x + Math.sin(a) * len, py - Math.cos(a) * len, z);
      s.quat.setFromAxisAngle(Z, a);
    },
  });
  const arm = makeSolid('box', 'ghost', x, py - len / 2, z, 0.1, len / 2, 0.1, PLUM, {
    move: (s, t) => {
      const a = at(t);
      s.pos.set(x + (Math.sin(a) * len) / 2, py - (Math.cos(a) * len) / 2, z);
      s.quat.setFromAxisAngle(Z, a);
    },
  });
  const side = Math.sin(amp) * len + r + 0.6;
  for (const k of [-1, 1]) list.push(makeSolid('box', 'ghost', x + k * side, py / 2 + top / 2 - 2, z, 0.22, (py - top) / 2 + 2, 0.22, PLUM));
  list.push(makeSolid('box', 'ghost', x, py, z, side + 0.22, 0.22, 0.22, PLUM));
  list.push(arm, ball);
}

/** A post that bounces whoever touches it. */
function bumper(list: Solid[], x: number, top: number, z: number, r: number, color: string) {
  list.push(makeSolid('cyl', 'bumper', x, top + 0.6, z, r, 0.6, r, color));
}

/** A ball that drops at the top of a ramp, rolls down it and sinks into the floor at the bottom, again and again. */
function roller(list: Solid[], x: number, zTop: number, yTop: number, zBot: number, yBot: number, r: number, speed: number, phase: number, color: string) {
  const drop = 6;
  const run = Math.hypot(zBot - zTop, yBot - yTop);
  const sink = 2.4;
  const total = drop + run + sink;
  let last = 0;
  const place = (s: Solid, t: number) => {
    const u = (t * speed + phase * total) % total;
    if (u < drop) s.pos.set(x, yTop + r + drop - u, zTop);
    else if (u < drop + run) {
      const k = (u - drop) / run;
      s.pos.set(x, yTop + (yBot - yTop) * k + r, zTop + (zBot - zTop) * k);
    } else {
      const k = (u - drop - run) / sink;
      s.pos.set(x, yBot + r - k * 2.3 * r, zBot + (u - drop - run) * 0.8);
    }
    s.quat.setFromAxisAngle(X, u / r);
    // (back at the top: it did not fly there)
    if (u < last) {
      s.prevPos.copy(s.pos);
      s.prevQuat.copy(s.quat);
    }
    last = u;
  };
  const s = makeSolid('sphere', 'hazard', x, yTop, zTop, r, r, r, color, { tag: 'ball', look: 'halves', move: place });
  place(s, 0);
  s.prevPos.copy(s.pos);
  list.push(s);
}

/** Runners in rows across the start, the first of them (the player) in the middle of the back row. */
function rows(zBack: number, y: number): Built['spawn'] {
  const cols = [2, 3, 1, 4, 0, 5];
  return (i) => new Vector3((cols[i % 6] - 2.5) * 2, y + 0.1, zBack - Math.floor(i / 6) * 1.7);
}

function spinStreet(): Built {
  const L: Solid[] = [];
  floor(L, 0, 0, -3, 16, 18, MINT);
  // spinning bars
  floor(L, 0, 0, -28, 10, 32, SUN);
  spinner(L, 0, 0, -19, 9.4, 1.7, 0, CORAL);
  spinner(L, 0, 0, -28, 9.4, -2, 1, CORAL);
  spinner(L, 0, 0, -37, 9.4, 2.3, 2, CORAL);
  // sliding platforms over the gap
  const s1 = slider(L, 0, 0, -47.5, 4.4, 4.4, 3, 0.8, 0, LILAC);
  const s2 = slider(L, 0, 0, -53.5, 4.4, 4.4, 3, 1, 2, PINK);
  const s3 = slider(L, 0, 0, -59.5, 4.4, 4.4, 3, 1.2, 4, LILAC);
  // hammers
  floor(L, 0, 0, -77.5, 9, 29, BLUE);
  pendulum(L, 0, 0, -70, 7.5, 6.2, 1.15, 1, 1.6, 0, CORAL);
  pendulum(L, 0, 0, -78, 7.5, 6.2, 1.15, 1, 1.6, 2.1, SUN);
  pendulum(L, 0, 0, -86, 7.5, 6.2, 1.15, 1, 1.6, 4.2, CORAL);
  // bumpers
  floor(L, 0, 0, -103, 14, 22, PINK);
  for (const [z, xs] of [
    [-97, [-4.4, 0, 4.4]],
    [-102, [-2.2, 2.2]],
    [-107, [-4.4, 0, 4.4]],
  ] as [number, number[]][])
    for (const x of xs) bumper(L, x, 0, z, 0.85, x === 0 ? SUN : MINT);
  // rolling balls down the last ramp
  ramp(L, 0, -114, 0, -138, 6, 10, SUN);
  [-3.6, -1.2, 1.2, 3.6].forEach((x, i) => roller(L, x, -137.2, 6, -114.5, 0.1, 1, 8, [0, 0.5, 0.25, 0.75][i], i % 2 ? LILAC : CORAL));
  floor(L, 0, 6, -146, 12, 16, MINT);
  return {
    id: 'spin',
    name: 'Spin Street',
    kind: 'race',
    goal: 'Race to the finish line!',
    solids: L,
    props: [
      { kind: 'arch', x: 0, y: 0, z: -10, w: 12, text: 'START', color: CORAL },
      { kind: 'line', x: 0, y: 6, z: -147, w: 12 },
      { kind: 'arch', x: 0, y: 6, z: -147, w: 12, text: 'FINISH', color: LILAC },
    ],
    spawn: rows(3.6, 0),
    qualify: (n) => Math.max(1, Math.round(n * 0.625)),
    checkpoints: [
      { x: 0, y: 0, z: 2, wp: 0 },
      { x: 0, y: 0, z: -41, wp: 1 },
      { x: 0, y: 0, z: -65, wp: 6 },
      { x: 0, y: 0, z: -93, wp: 7 },
      { x: 0, y: 0, z: -113, wp: 8 },
    ],
    finishZ: -147,
    finishY: 6,
    killY: -7,
    waterY: -4.5,
    cam: { up: 4.6, back: 9, ahead: 3 },
    path: [
      { x: 0, z: -12, spread: 3.5 },
      { x: 0, z: -42, spread: 3 },
      { x: 0, z: -47.5, on: s1, edge: -44, sync: true, spread: 2 },
      { x: 0, z: -53.5, on: s2, sync: true },
      { x: 0, z: -59.5, on: s3, sync: true },
      { x: 0, z: -65, spread: 2.5 },
      { x: 0, z: -91, spread: 3 },
      { x: 0, z: -113, spread: 5 },
      { x: 0, z: -138.5, spread: 4 },
      { x: 0, z: -152, spread: 3 },
    ],
    hints: [
      { z: 3, text: 'Run to the finish line!' },
      { z: -12, text: 'Jump over the spinning bars!' },
      { z: -40, text: 'Wait for the platforms!' },
      { z: -63, text: 'Watch out for the hammers!' },
      { z: -92, text: "Don't touch the bumpers!" },
      { z: -113, text: 'Dodge the rolling balls!' },
    ],
    limit: 150,
    arena: 0,
    botPace: 1,
    length: 155,
  };
}

function beamParty(n: number): Built {
  const L: Solid[] = [];
  const R = 10;
  // (the low beam starts half way between two runners, and nothing turns before "go")
  const from = Math.PI / 2 + Math.PI / n;
  L.push(makeSolid('cyl', 'floor', 0, -0.5, 0, R, 0.5, R, MINT, { look: 'pie' }));
  L.push(makeSolid('cyl', 'wall', 0, 1.3, 0, 1.2, 1.3, 1.2, CREAM));
  // the low beam, across the whole floor: jumped over. It turns faster and faster.
  L.push(
    makeSolid('box', 'hazard', 0, 0.5, 0, R + 0.4, 0.26, 0.3, CORAL, {
      tag: 'bar',
      look: 'stripes',
      // (away from the player, who stands first: it was on them a third of a second after "go")
      move: (s, _t, clock) => s.quat.setFromAxisAngle(Y, -from - 1 * clock - 0.013 * Math.min(clock, 60) ** 2),
    }),
  );
  L[L.length - 1].quat.setFromAxisAngle(Y, -from);
  L[L.length - 1].prevQuat.setFromAxisAngle(Y, -from);
  // a second, shorter beam over the outer half of the floor, the other way round: jumped too
  // (it was a high beam to run under: where the two met there was no way through)
  // (it starts between two other runners)
  const arm = (clock: number) => -from - (6 * Math.PI) / n + 0.7 * clock + 0.008 * Math.min(clock, 60) ** 2;
  L.push(
    makeSolid('box', 'ghost', 2.4, 0.5, 0, 2.4, 0.1, 0.1, PLUM, {
      move: (s, _t, clock) => {
        const a = arm(clock);
        s.quat.setFromAxisAngle(Y, a);
        s.pos.set(Math.cos(a) * 2.4, 0.5, -Math.sin(a) * 2.4);
      },
    }),
    makeSolid('box', 'hazard', 7.6, 0.5, 0, 2.8, 0.26, 0.3, LILAC, {
      tag: 'bar',
      look: 'stripes',
      move: (s, _t, clock) => {
        const a = arm(clock);
        s.quat.setFromAxisAngle(Y, a);
        s.pos.set(Math.cos(a) * 7.6, 0.5, -Math.sin(a) * 7.6);
      },
    }),
  );
  return {
    id: 'beam',
    name: 'Beam Party',
    kind: 'survival',
    goal: "Don't fall off!",
    solids: L,
    props: [],
    spawn: (i, n) => {
      const a = Math.PI / 2 + (i / n) * Math.PI * 2;
      return new Vector3(Math.cos(a) * 6.5, 0.1, Math.sin(a) * 6.5);
    },
    qualify: (n) => Math.max(1, Math.round(n / 2)),
    checkpoints: [{ x: 0, y: 0, z: 6, wp: 0 }],
    finishZ: 0,
    finishY: 0,
    killY: -6,
    waterY: -4,
    cam: { up: 5.5, back: 8, ahead: 3 },
    path: [],
    hints: [
      { t: 0.2, text: 'Jump over the beams!' },
      { t: 8, text: "Don't fall off!" },
      { t: 20, text: 'Faster and faster!' },
    ],
    limit: 75,
    arena: R,
    botPace: 1,
    length: 20,
  };
}

function crownClimb(): Built {
  const L: Solid[] = [];
  floor(L, 0, 0, -1, 12, 14, MINT);
  // three turning discs over the gap
  const discs = [
    [-2.5, -13.5, 1],
    [2.5, -21, -1.2],
    [-2.5, -28.5, 1.4],
  ].map(([x, z, speed], i) => {
    const d = makeSolid('cyl', 'floor', x, -0.4, z, 3.6, 0.4, 3.6, [SUN, PINK, BLUE][i], {
      tag: 'disc',
      look: 'pie',
      move: (s, t) => s.quat.setFromAxisAngle(Y, speed * t),
    });
    L.push(d);
    return d;
  });
  floor(L, 0, 0, -39, 8, 10, LILAC);
  // a narrow bridge under two hammers
  floor(L, 0, 0, -54, 2.8, 20, SUN);
  pendulum(L, 0, 0, -50, 7, 5.7, 1, 0.9, 1.7, 0, CORAL);
  pendulum(L, 0, 0, -58, 7, 5.7, 1, 0.9, 1.7, 2.4, CORAL);
  floor(L, 0, 0, -68, 8, 8, MINT);
  // steps up
  floor(L, -1.5, 1, -75.5, 5, 4, PINK);
  floor(L, 1.5, 2, -80.5, 5, 4, BLUE);
  floor(L, -1.5, 3, -85.5, 5, 4, LILAC);
  // the top, a last bar, and the crown
  floor(L, 0, 4, -97.5, 10, 17, SUN);
  spinner(L, 0, 4, -95.5, 9, 2.2, 0, CORAL);
  L.push(makeSolid('cyl', 'wall', 0, 4.35, -104, 0.9, 0.35, 0.9, CREAM));
  return {
    id: 'crown',
    name: 'Crown Climb',
    kind: 'race',
    goal: 'Be the first to grab the crown!',
    solids: L,
    props: [
      { kind: 'arch', x: 0, y: 0, z: -7, w: 10, text: 'FINAL', color: SUN },
      { kind: 'line', x: 0, y: 4, z: -101.8, w: 10 },
      { kind: 'crown', x: 0, y: 5.5, z: -104 },
    ],
    spawn: rows(3.2, 0),
    qualify: () => 1,
    checkpoints: [
      { x: 0, y: 0, z: 1, wp: 0 },
      { x: 0, y: 0, z: -36.5, wp: 5 },
      { x: 0, y: 0, z: -66.5, wp: 7 },
      { x: 0, y: 4, z: -92, wp: 10 },
    ],
    finishZ: -101.6,
    finishY: 4,
    killY: -7,
    waterY: -4.5,
    cam: { up: 4.6, back: 9, ahead: 3 },
    path: [
      { x: 0, z: -6, spread: 3 },
      { x: -2.5, z: -13.5, on: discs[0], edge: -8, spread: 1.5 },
      { x: 2.5, z: -21, on: discs[1] },
      { x: -2.5, z: -28.5, on: discs[2] },
      { x: 0, z: -35.5, spread: 2 },
      { x: 0, z: -44, spread: 0.6 },
      { x: 0, z: -65, spread: 0.6 },
      { x: -1.5, z: -75.5, spread: 1.2 },
      { x: 1.5, z: -80.5, spread: 1.2 },
      { x: -1.5, z: -85.5, spread: 1.2 },
      { x: 0, z: -92, spread: 2.5 },
      { x: 0, z: -104, spread: 1 },
    ],
    hints: [
      { z: 2, text: 'Be the first to grab the crown!' },
      { z: -6, text: 'Jump onto the spinning discs!' },
      { z: -36, text: 'Cross the narrow bridge!' },
      { z: -66, text: 'Climb the steps!' },
      { z: -91, text: 'Grab the crown!' },
    ],
    limit: 150,
    arena: 0,
    botPace: 0.9,
    length: 110,
  };
}

/** `n`: how many runners start it. */
export function buildLevel(id: LevelId, n: number): Built {
  return id === 'spin' ? spinStreet() : id === 'beam' ? beamParty(n) : crownClimb();
}
