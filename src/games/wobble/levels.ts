import { Vector3 } from 'three';
import { makeSolid, type Solid } from './sim';

/**
 * Wobble Run's maps, each built from a few kinds of pieces: floors and ramps, sliding platforms,
 * turning discs, spinning bars, swinging hammers, bumpers, rolling balls, tiles that drop and
 * walls that come sliding. A game is three rounds, one map drawn for each (POOLS):
 *
 *   round 1, a race, 16 run and the first 10 go on
 *     spin      Spin Street     bars, sliding platforms, hammers, bumpers, rolling balls
 *     lava      Lava Leap       a climb with the lava rising behind
 *     disc      Disc Dash       turning discs, bars and bumpers, platforms, a bridge under hammers
 *   round 2, last ones standing, 5 go on
 *     beam      Beam Party      a round floor two beams sweep
 *     tiles     Tile Drop       tiles that fall after they are stepped on, two floors of them
 *     walls     Wall Dash       walls sliding over a platform: find the gap, jump the low blocks
 *   round 3, the final, one winner
 *     crown     Crown Climb     discs, a narrow bridge, steps, the crown
 *     mountain  Ball Mountain   up two slopes the balls roll down, to the crown
 *     tiles     Tile Drop       (the last one standing wins)
 *
 * A course runs towards -z from its start at z = 0; y is up. Each also tells the bots the way
 * (`path`), where a fallen runner comes back (`checkpoints`) and what to tell the player, in
 * English, as they reach each part (`hints`).
 */
export type LevelId = 'spin' | 'lava' | 'disc' | 'beam' | 'tiles' | 'walls' | 'crown' | 'mountain';
export const POOLS: LevelId[][] = [
  ['spin', 'lava', 'disc'],
  ['beam', 'tiles', 'walls'],
  ['crown', 'mountain', 'tiles'],
];

/** The three maps of one game: one drawn from each round's pool, none twice. */
export function drawRounds(): LevelId[] {
  const out: LevelId[] = [];
  for (const pool of POOLS) {
    const free = pool.filter((id) => !out.includes(id));
    out.push(free[Math.floor(Math.random() * free.length)]);
  }
  return out;
}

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
  /** The camera: behind the runner looking down the course, or (a round floor) in at its middle. */
  camera?: 'chase' | 'orbit';
  /** How the bots play it, when not along `path` (a race) or about a round floor. */
  bots?: 'tiles' | 'walls';
  /** Lava that rises: where from, how fast (a second), and how long after "go" it waits. */
  lava?: { from: number; speed: number; wait: number };
  /** Tile Drop's floors: `size` tiles each way, `step` apart, about the middle; one list a floor, row by row. */
  tiles?: { size: number; step: number; tops: number[]; floors: Solid[][] };
  /** Wall Dash's lanes (x of each). */
  lanes?: number[];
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
  // faster and faster for a minute, then steady (the square stopped growing after a minute, and
  // they fell back to their first speed all at once)
  const turned = (clock: number, speed: number, gain: number) => (clock < 60 ? speed * clock + gain * clock * clock : speed * 60 + gain * 3600 + (speed + gain * 120) * (clock - 60));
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
      move: (s, _t, clock) => s.quat.setFromAxisAngle(Y, -from - turned(clock, 1, 0.013)),
    }),
  );
  L[L.length - 1].quat.setFromAxisAngle(Y, -from);
  L[L.length - 1].prevQuat.setFromAxisAngle(Y, -from);
  // a second, shorter beam over the outer half of the floor, the other way round: jumped too
  // (it was a high beam to run under: where the two met there was no way through)
  // (it starts between two other runners)
  const arm = (clock: number) => -from - (6 * Math.PI) / n + turned(clock, 0.7, 0.008);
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
    camera: 'orbit',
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

/** A disc turning on the spot, to stand on. */
function disc(list: Solid[], x: number, top: number, z: number, r: number, speed: number, color: string) {
  const s = makeSolid('cyl', 'floor', x, top - 0.4, z, r, 0.4, r, color, {
    tag: 'disc',
    look: 'pie',
    move: (s, t) => s.quat.setFromAxisAngle(Y, speed * t),
  });
  list.push(s);
  return s;
}

/** A little rand that gives the same numbers every time for the same seed. */
function seeded(seed: number) {
  let s = (seed % 2147483646) + 1;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

function lavaLeap(): Built {
  const L: Solid[] = [];
  floor(L, 0, 0, -2, 14, 16, MINT);
  // stones over the lava, each a step higher than the last
  const stones: Waypoint[] = [];
  for (let i = 0; i < 6; i++) {
    const x = i % 2 ? 2.2 : -2.2;
    const z = -13.4 - i * 5.2;
    floor(L, x, 0.8 * (i + 1), z, 4.2, 4.2, i % 2 ? SUN : PINK);
    stones.push({ x, z, spread: 1.1 });
  }
  // a slope the fire balls roll down
  floor(L, 0, 4.8, -44.3, 10, 3.6, LILAC);
  ramp(L, 0, -46, 4.8, -64, 9.6, 10, SUN);
  [-3, 0, 3].forEach((x, i) => roller(L, x, -63.4, 9.6, -46.5, 4.9, 0.95, 7, [0, 0.4, 0.75][i], CORAL));
  // spinning bars
  floor(L, 0, 9.6, -73, 10, 18, BLUE);
  spinner(L, 0, 9.6, -69, 9.4, 1.9, 0, CORAL);
  spinner(L, 0, 9.6, -77, 9.4, -2.2, 1.5, CORAL);
  // sliding platforms, each a little higher
  const s1 = slider(L, 0, 10.2, -85.5, 4.4, 4.4, 2.8, 0.8, 0, LILAC);
  const s2 = slider(L, 0, 10.8, -91.5, 4.4, 4.4, 2.8, 1, 2, PINK);
  const s3 = slider(L, 0, 11.4, -97.5, 4.4, 4.4, 2.8, 1.2, 4, LILAC);
  floor(L, 0, 12, -105, 10, 8, MINT);
  // the last slope, under two hammers
  ramp(L, 0, -109, 12, -127, 16.5, 8, SUN);
  pendulum(L, 0, 13.25, -114, 7, 5.7, 1, 0.9, 1.6, 0, CORAL);
  pendulum(L, 0, 15, -121, 7, 5.7, 1, 0.9, 1.6, 2.4, CORAL);
  floor(L, 0, 16.5, -134, 12, 14, MINT);
  return {
    id: 'lava',
    name: 'Lava Leap',
    kind: 'race',
    goal: 'Climb! The lava is rising!',
    solids: L,
    props: [
      // (no arch over the start: the way goes up at once, and it hid the first stones)
      { kind: 'line', x: 0, y: 16.5, z: -134, w: 12 },
      { kind: 'arch', x: 0, y: 16.5, z: -134, w: 12, text: 'FINISH', color: LILAC },
    ],
    spawn: rows(3.6, 0),
    qualify: (n) => Math.max(1, Math.round(n * 0.625)),
    checkpoints: [
      { x: 0, y: 0, z: 2, wp: 0 },
      { x: 0, y: 4.8, z: -44.3, wp: 7 },
      { x: 0, y: 9.6, z: -66, wp: 9 },
      { x: 0, y: 12, z: -104.5, wp: 13 },
    ],
    finishZ: -134,
    finishY: 16.5,
    killY: -9,
    waterY: -5,
    cam: { up: 4.6, back: 9, ahead: 3 },
    path: [
      { x: 0, z: -9, spread: 4 },
      ...stones,
      { x: 0, z: -45, spread: 2.5 },
      { x: 0, z: -63.5, spread: 3.5 },
      { x: 0, z: -81, spread: 3 },
      { x: 0, z: -85.5, on: s1, edge: -82, sync: true, spread: 2 },
      { x: 0, z: -91.5, on: s2, sync: true },
      { x: 0, z: -97.5, on: s3, sync: true },
      { x: 0, z: -103, spread: 3 },
      { x: 0, z: -126, spread: 2 },
      { x: 0, z: -139, spread: 3 },
    ],
    hints: [
      { z: 3, text: 'Climb! The lava is rising!' },
      { z: -9, text: 'Jump from stone to stone!' },
      { z: -44, text: 'Dodge the fire balls!' },
      { z: -64, text: 'Jump over the spinning bars!' },
      { z: -80, text: 'Wait for the platforms!' },
      { z: -108, text: 'Watch out for the hammers!' },
    ],
    limit: 110,
    arena: 0,
    botPace: 1,
    length: 145,
    // (at a quarter of a metre a second it never caught anyone: the round was over first)
    lava: { from: -5, speed: 0.33, wait: 4 },
  };
}

function discDash(): Built {
  const L: Solid[] = [];
  floor(L, 0, 0, -2, 14, 16, MINT);
  // four turning discs over the gap
  const discs = [
    [-3, -15.5, 1.1],
    [3, -22.9, -1.3],
    [-3, -30.3, 1.2],
    [3, -37.7, -1.4],
  ].map(([x, z, speed], i) => disc(L, x, 0, z, 3.8, speed, [SUN, PINK, BLUE, LILAC][i]));
  floor(L, 0, 0, -47.6, 10, 8.8, LILAC);
  // two long bars with a row of bumpers between them
  floor(L, 0, 0, -64, 12, 24, SUN);
  spinner(L, 0, 0, -58, 11, 1.8, 0, CORAL);
  for (const x of [-3.5, 0, 3.5]) bumper(L, x, 0, -64, 0.85, x ? MINT : PINK);
  spinner(L, 0, 0, -70, 11, -2.1, 1, CORAL);
  // sliding platforms
  const s1 = slider(L, 0, 0, -79.5, 4.4, 4.4, 3, 0.9, 1, LILAC);
  const s2 = slider(L, 0, 0, -85.5, 4.4, 4.4, 3, 1.1, 3, PINK);
  const s3 = slider(L, 0, 0, -91.5, 4.4, 4.4, 3, 1.3, 5, LILAC);
  floor(L, 0, 0, -99, 10, 8, MINT);
  // a bridge under three hammers
  floor(L, 0, 0, -115, 6, 24, BLUE);
  pendulum(L, 0, 0, -109, 7.5, 6.2, 1.1, 1, 1.6, 0, CORAL);
  pendulum(L, 0, 0, -115, 7.5, 6.2, 1.1, 1, 1.6, 2.1, SUN);
  pendulum(L, 0, 0, -121, 7.5, 6.2, 1.1, 1, 1.6, 4.2, CORAL);
  // steps up to the finish
  floor(L, -1, 1, -130.5, 6, 4, PINK);
  floor(L, 1, 2, -135.5, 6, 4, LILAC);
  floor(L, -1, 3, -140.5, 6, 4, SUN);
  floor(L, 0, 4, -151, 12, 15, MINT);
  return {
    id: 'disc',
    name: 'Disc Dash',
    kind: 'race',
    goal: 'Race to the finish line!',
    solids: L,
    props: [
      { kind: 'arch', x: 0, y: 0, z: -8, w: 12, text: 'START', color: SUN },
      { kind: 'line', x: 0, y: 4, z: -151.5, w: 12 },
      { kind: 'arch', x: 0, y: 4, z: -151.5, w: 12, text: 'FINISH', color: CORAL },
    ],
    spawn: rows(3.6, 0),
    qualify: (n) => Math.max(1, Math.round(n * 0.625)),
    checkpoints: [
      { x: 0, y: 0, z: 2, wp: 0 },
      { x: 0, y: 0, z: -46.5, wp: 5 },
      { x: 0, y: 0, z: -98, wp: 10 },
      { x: 0, y: 4, z: -146, wp: 15 },
    ],
    finishZ: -151.5,
    finishY: 4,
    killY: -7,
    waterY: -4.5,
    cam: { up: 4.6, back: 9, ahead: 3 },
    path: [
      { x: 0, z: -8, spread: 3 },
      { x: -3, z: -15.5, on: discs[0], edge: -10, spread: 1.5 },
      { x: 3, z: -22.9, on: discs[1] },
      { x: -3, z: -30.3, on: discs[2] },
      { x: 3, z: -37.7, on: discs[3] },
      { x: 0, z: -45, spread: 2.5 },
      { x: 0, z: -75, spread: 4 },
      { x: 0, z: -79.5, on: s1, edge: -76, sync: true, spread: 2 },
      { x: 0, z: -85.5, on: s2, sync: true },
      { x: 0, z: -91.5, on: s3, sync: true },
      { x: 0, z: -97, spread: 3 },
      { x: 0, z: -126, spread: 1.8 },
      { x: -1, z: -130.5, spread: 1.5 },
      { x: 1, z: -135.5, spread: 1.5 },
      { x: -1, z: -140.5, spread: 1.5 },
      { x: 0, z: -146, spread: 3 },
      { x: 0, z: -157, spread: 3 },
    ],
    hints: [
      { z: 3, text: 'Run to the finish line!' },
      { z: -8, text: 'Jump onto the spinning discs!' },
      { z: -50, text: 'Jump over the bars!' },
      { z: -74, text: 'Wait for the platforms!' },
      { z: -101, text: 'Watch out for the hammers!' },
      { z: -126, text: 'Climb the steps!' },
    ],
    limit: 150,
    arena: 0,
    botPace: 1,
    length: 160,
  };
}

function tileDrop(n: number, final: boolean): Built {
  const L: Solid[] = [];
  // (fewer runners, a smaller floor)
  const size = n > 6 ? 11 : 9;
  const step = 2.4;
  const mid = (size - 1) / 2;
  const tops = [0, -7];
  const floors = tops.map((top, k) => {
    const list: Solid[] = [];
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const light = (i + j) % 2 === 0;
        const s = makeSolid('box', 'floor', (i - mid) * step, top - 0.3, (j - mid) * step, 1.14, 0.3, 1.14, k ? (light ? '#8fe0d0' : MINT) : light ? '#ffe08a' : SUN, { look: 'top', fuse: 0.9, lit: -1 });
        L.push(s);
        list.push(s);
      }
    return list;
  });
  const ring = Math.min(mid * step - 1.2, 7.2);
  return {
    id: 'tiles',
    name: 'Tile Drop',
    kind: 'survival',
    goal: 'The tiles fall! Keep moving!',
    solids: L,
    props: [],
    spawn: (i, count) => {
      const a = Math.PI / 2 + (i / count) * Math.PI * 2;
      return new Vector3(Math.cos(a) * ring, 0.1, Math.sin(a) * ring);
    },
    qualify: (count) => (final ? 1 : Math.max(1, Math.round(count / 2))),
    checkpoints: [{ x: 0, y: 0, z: 0, wp: 0 }],
    finishZ: 0,
    finishY: 0,
    killY: -15,
    waterY: -12,
    cam: { up: 7.5, back: 8, ahead: 1 },
    path: [],
    hints: [
      { t: 0.2, text: 'The tiles fall! Keep moving!' },
      { t: 7, text: 'Jump over the holes!' },
      { t: 16, text: "Don't fall into the water!" },
    ],
    limit: 150,
    arena: mid * step + 1.2,
    botPace: 1,
    length: 30,
    bots: 'tiles',
    tiles: { size, step, tops, floors },
  };
}

function wallDash(): Built {
  const L: Solid[] = [];
  const lanes = [-6, -3, 0, 3, 6];
  floor(L, 0, 0, 0, 15, 14, MINT);
  // four rows of walls come down the lanes, one after the other, again and again, faster and
  // faster for a minute. Each trip a row is made anew: in every lane a wall, a low block or nothing.
  const START = -42;
  const SPAN = 52;
  const ROWS = 4;
  const GAP = SPAN / ROWS;
  const seed = Math.floor(Math.random() * 1e6);
  const gone = (clock: number) => (clock < 60 ? 5 * clock + 0.05 * clock * clock : 480 + 11 * (clock - 60));
  const made = new Map<number, number[]>();
  const pattern = (k: number, trip: number) => {
    const key = trip * ROWS + k;
    let p = made.get(key);
    if (!p) {
      // (the rows that would start over the platform, or nearly, come empty the first time)
      if (trip === 0 && k >= 2) p = lanes.map(() => 0);
      else {
        const rand = seeded(seed + key * 7919);
        p = lanes.map(() => 2);
        p[Math.floor(rand() * lanes.length)] = 0;
        const other = Math.floor(rand() * lanes.length);
        if (p[other]) p[other] = rand() < 0.55 ? 1 : 0;
        // (the first rows are kinder: one more lane to jump)
        if (trip < 2) {
          const third = Math.floor(rand() * lanes.length);
          if (p[third] === 2) p[third] = 1;
        }
      }
      made.set(key, p);
    }
    return p;
  };
  for (let k = 0; k < ROWS; k++)
    lanes.forEach((x, i) => {
      for (const kind of [1, 2]) {
        const tall = kind === 2;
        const y = tall ? 1.2 : 0.35;
        let wasOn = false;
        let wasTrip = -1;
        L.push(
          makeSolid('box', 'hazard', x, -60, START, 1.45, y, 0.6, tall ? (k % 2 ? LILAC : CORAL) : SUN, {
            tag: tall ? 'block' : 'bar',
            look: tall ? 'plain' : 'stripes',
            move: (s, _t, clock) => {
              const u = gone(clock) + k * GAP;
              const trip = Math.floor(u / SPAN);
              const on = pattern(k, trip)[i] === kind;
              // (past the platform it drops into the water: it stood between the camera and the runners)
              const z = START + (u % SPAN);
              s.pos.set(x, on ? y - Math.max(0, z - 7.4) * 3 : -60, z);
              // (back at the start, or changed for the new trip: it did not fly there)
              if (on !== wasOn || trip !== wasTrip) {
                s.prevPos.copy(s.pos);
                wasOn = on;
                wasTrip = trip;
              }
            },
          }),
        );
      }
    });
  return {
    id: 'walls',
    name: 'Wall Dash',
    kind: 'survival',
    goal: "Dodge the walls! Don't fall off!",
    solids: L,
    props: [],
    spawn: rows(1.6, 0),
    qualify: (n) => Math.max(1, Math.round(n / 2)),
    checkpoints: [{ x: 0, y: 0, z: 0, wp: 0 }],
    finishZ: 0,
    finishY: 0,
    killY: -6,
    waterY: -4,
    cam: { up: 6.5, back: 10, ahead: 5 },
    path: [],
    hints: [
      { t: 0.2, text: 'Find the gap in the wall!' },
      { t: 7, text: 'Jump over the low blocks!' },
      { t: 20, text: 'Faster and faster!' },
    ],
    limit: 80,
    arena: 0,
    botPace: 1,
    length: 50,
    bots: 'walls',
    lanes,
  };
}

function ballMountain(): Built {
  const L: Solid[] = [];
  const xs = [-5.2, -2.6, 0, 2.6, 5.2];
  floor(L, 0, 0, -1, 14, 14, MINT);
  // the first slope, and the balls rolling down it
  ramp(L, 0, -8, 0, -40, 7, 14, SUN);
  xs.forEach((x, i) => roller(L, x, -39.3, 7, -8.6, 0.1, 1, 7.5, [0, 0.6, 0.2, 0.8, 0.4][i], i % 2 ? LILAC : CORAL));
  // a rest, with a long bar across it
  floor(L, 0, 7, -46, 14, 12, LILAC);
  spinner(L, 0, 7, -46, 12, 1.9, 0, CORAL);
  // the second slope: bigger balls, faster
  ramp(L, 0, -52, 7, -84, 14, 14, PINK);
  xs.forEach((x, i) => roller(L, x, -83.3, 14, -52.6, 7.1, 1.1, 9, [0.5, 0.1, 0.7, 0.3, 0.9][i], i % 2 ? CORAL : SUN));
  // the top: a hammer, and the crown
  floor(L, 0, 14, -92, 12, 16, SUN);
  pendulum(L, 0, 14, -89, 7, 5.7, 1, 0.9, 1.7, 0, CORAL);
  L.push(makeSolid('cyl', 'wall', 0, 14.35, -97, 0.9, 0.35, 0.9, CREAM));
  return {
    id: 'mountain',
    name: 'Ball Mountain',
    kind: 'race',
    goal: 'Be the first to grab the crown!',
    solids: L,
    props: [
      { kind: 'arch', x: 0, y: 0, z: -7, w: 12, text: 'FINAL', color: SUN },
      { kind: 'line', x: 0, y: 14, z: -94.8, w: 12 },
      { kind: 'crown', x: 0, y: 15.5, z: -97 },
    ],
    spawn: rows(3.2, 0),
    qualify: () => 1,
    checkpoints: [
      { x: 0, y: 0, z: 1, wp: 0 },
      { x: 0, y: 7, z: -42, wp: 2 },
      { x: 0, y: 14, z: -86, wp: 4 },
    ],
    finishZ: -94.6,
    finishY: 14,
    killY: -7,
    waterY: -4.5,
    cam: { up: 4.6, back: 9, ahead: 3 },
    path: [
      { x: 0, z: -7, spread: 5 },
      { x: 0, z: -39.5, spread: 5.5 },
      { x: 0, z: -51, spread: 4.5 },
      { x: 0, z: -83.5, spread: 5.5 },
      { x: 0, z: -93, spread: 2.5 },
      { x: 0, z: -97, spread: 0.8 },
    ],
    hints: [
      { z: 2, text: 'Be the first to grab the crown!' },
      { z: -7, text: 'Dodge the rolling balls!' },
      { z: -40, text: 'Jump over the bar!' },
      { z: -52, text: 'Faster balls! Watch out!' },
      { z: -84, text: 'Grab the crown!' },
    ],
    limit: 150,
    arena: 0,
    botPace: 0.9,
    length: 105,
  };
}

/** `n`: how many runners start it; `final`: it is the last round (one winner). */
export function buildLevel(id: LevelId, n: number, final = false): Built {
  switch (id) {
    case 'spin':
      return spinStreet();
    case 'lava':
      return lavaLeap();
    case 'disc':
      return discDash();
    case 'beam':
      return beamParty(n);
    case 'tiles':
      return tileDrop(n, final);
    case 'walls':
      return wallDash();
    case 'mountain':
      return ballMountain();
    default:
      return crownClimb();
  }
}
