import { Quaternion, Vector3 } from 'three';
import { botThink } from './bots';
import type { Built } from './levels';
import type { Wear } from './pass';

/**
 * Wobble Run's little world: the runners, the things they run on and the things that knock
 * them over. No physics library: a runner is a ball (with a second, smaller one for its head)
 * pushed out of boxes, balls and cylinders, some of which move. Everything here is plain
 * numbers changed in place, sixty times a second; React only draws it (Scene.tsx).
 *
 * The course runs towards -z, y is up. A runner's `pos` is the spot under its feet.
 */

export const BODY_R = 0.45;
const HEAD_Y = 0.98;
const HEAD_R = 0.36;
const GRAVITY = 26;
const JUMP = 9.4;
export const RUN = 6.2;
const DIVE = 9.4;
export const STEP = 1 / 60;

export type Shape = 'box' | 'sphere' | 'cyl';
/** floor: stood on; wall: in the way; hazard: knocks over when it moves; bumper: bounces; ghost: only seen. */
export type Role = 'floor' | 'wall' | 'hazard' | 'bumper' | 'ghost';
/** What the bots know it as. */
export type Tag = 'bar' | 'pendulum' | 'ball' | 'slider' | 'disc' | 'block';
export type Look = 'top' | 'plain' | 'stripes' | 'checker' | 'pie' | 'halves';

export interface Solid {
  shape: Shape;
  role: Role;
  tag?: Tag;
  look: Look;
  pos: Vector3;
  quat: Quaternion;
  /** Where it was a step ago: how fast any point of it moves comes from the two. */
  prevPos: Vector3;
  prevQuat: Quaternion;
  /** box: half sizes; sphere: x is its radius; cyl (standing on local y): x radius, y half height. */
  half: Vector3;
  bound: number;
  color: string;
  /** Moves it: `t` never stops, `clock` only runs while the round is being played. */
  move?: (s: Solid, t: number, clock: number) => void;
  /** A tile that drops: how many seconds after it is first stepped on. */
  fuse?: number;
  /** When it was first stepped on (the round's clock), -1 until then. */
  lit?: number;
  /** Dropped: nothing stands on it any more. */
  gone?: boolean;
}

export function makeSolid(shape: Shape, role: Role, x: number, y: number, z: number, hx: number, hy: number, hz: number, color: string, extra: Partial<Solid> = {}): Solid {
  const pos = new Vector3(x, y, z);
  const half = new Vector3(hx, hy, hz);
  const bound = shape === 'sphere' ? hx : shape === 'cyl' ? Math.hypot(hx, hy) : half.length();
  return { shape, role, look: 'plain', pos, quat: new Quaternion(), prevPos: pos.clone(), prevQuat: new Quaternion(), half, bound, color, ...extra };
}

export interface Entrant {
  id: number;
  name: string;
  color: string;
  /** What it has on (pass.ts). */
  wear: Wear;
  isPlayer: boolean;
  /** 0..1: how often a bot does the right thing. */
  skill: number;
}

export interface Runner extends Entrant {
  pos: Vector3;
  vel: Vector3;
  /** The way it faces: (sin, 0, cos). */
  heading: number;
  grounded: boolean;
  ground: Solid | null;
  /** How the ground under it moves (a sliding platform, a turning disc): it is carried along. */
  groundVel: Vector3;
  coyote: number;
  buffer: number;
  dived: boolean;
  /** run: in control; dive: thrown forward in the air; down: lying after a dive; tumble: knocked over. */
  state: 'run' | 'dive' | 'down' | 'tumble';
  stateT: number;
  /** Just knocked: not knocked again for a moment. */
  safeT: number;
  /** What it wants to do this step: the player's keys, or the bot's mind. */
  ix: number;
  iz: number;
  jump: boolean;
  cp: number;
  finished: boolean;
  place: number;
  out: boolean;
  outAt: number;
  qualified: boolean;
  /** The ground under it, for its shadow (-Infinity over the void). */
  shadowY: number;
  /** Squashed on landing: 1 right after, fading to 0 (for the drawing). */
  squash: number;
  // a bot's mind
  wp: number;
  lane: number;
  pace: number;
  committed: boolean;
  think: number;
  careful: boolean;
  cool: number;
  stuck: number;
  bestZ: number;
  wanderT: number;
  wx: number;
  wz: number;
}

export function makeRunner(e: Entrant, at: Vector3, heading = Math.PI): Runner {
  return {
    ...e,
    pos: at.clone(),
    vel: new Vector3(),
    heading,
    grounded: false,
    ground: null,
    groundVel: new Vector3(),
    coyote: 0,
    buffer: 0,
    dived: false,
    state: 'run',
    stateT: 0,
    safeT: 0,
    ix: 0,
    iz: 0,
    jump: false,
    cp: 0,
    finished: false,
    place: 0,
    out: false,
    outAt: 0,
    qualified: false,
    shadowY: at.y,
    squash: 0,
    wp: 0,
    lane: Math.random() * 2 - 1,
    // (a bot is a little slower than the player, who has to find the way)
    pace: 0.7 + e.skill * 0.16 + Math.random() * 0.03,
    committed: false,
    think: Math.random() * 0.3,
    careful: true,
    cool: 0,
    stuck: 0,
    bestZ: at.z,
    wanderT: 0,
    wx: at.x,
    wz: at.z,
  };
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/** Turns angle `a` towards `b` by at most `step`. */
function turn(a: number, b: number, step: number) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + clamp(d, -step, step);
}

const _iq = new Quaternion();
const _l = new Vector3();
const _q = new Vector3();
const _n = new Vector3();
const _a = new Vector3();
const _b = new Vector3();

interface Hit {
  /** How deep the ball is in. */
  pen: number;
  /** Out of the solid, towards the ball. */
  n: Vector3;
  /** How fast the touched point of the solid moves. */
  vel: Vector3;
}
const HIT: Hit = { pen: 0, n: new Vector3(), vel: new Vector3() };

/** Does a ball touch a solid? Fills `out` if so. */
function hitSphere(s: Solid, cx: number, cy: number, cz: number, rad: number, dt: number, out: Hit): boolean {
  const dx = cx - s.pos.x;
  const dy = cy - s.pos.y;
  const dz = cz - s.pos.z;
  const reach = s.bound + rad;
  if (dx * dx + dy * dy + dz * dz > reach * reach) return false;
  // in the solid's own space, where it stands straight
  _iq.copy(s.quat).invert();
  _l.set(dx, dy, dz).applyQuaternion(_iq);
  const h = s.half;
  let pen = 0;
  if (s.shape === 'box') {
    _q.set(clamp(_l.x, -h.x, h.x), clamp(_l.y, -h.y, h.y), clamp(_l.z, -h.z, h.z));
    _n.subVectors(_l, _q);
    const d2 = _n.lengthSq();
    if (d2 > rad * rad) return false;
    if (d2 < 1e-10) {
      // its middle is inside: out through the nearest face
      const ex = h.x - Math.abs(_l.x);
      const ey = h.y - Math.abs(_l.y);
      const ez = h.z - Math.abs(_l.z);
      if (ey <= ex && ey <= ez) {
        _n.set(0, _l.y < 0 ? -1 : 1, 0);
        _q.y = _n.y * h.y;
        pen = ey + rad;
      } else if (ex <= ez) {
        _n.set(_l.x < 0 ? -1 : 1, 0, 0);
        _q.x = _n.x * h.x;
        pen = ex + rad;
      } else {
        _n.set(0, 0, _l.z < 0 ? -1 : 1);
        _q.z = _n.z * h.z;
        pen = ez + rad;
      }
    } else {
      const d = Math.sqrt(d2);
      _n.multiplyScalar(1 / d);
      pen = rad - d;
    }
  } else if (s.shape === 'sphere') {
    const d = _l.length();
    if (d > h.x + rad) return false;
    if (d < 1e-6) _n.set(0, 1, 0);
    else _n.copy(_l).multiplyScalar(1 / d);
    _q.copy(_n).multiplyScalar(h.x);
    pen = h.x + rad - d;
  } else {
    const radial = Math.hypot(_l.x, _l.z);
    const inside = radial <= h.x && Math.abs(_l.y) <= h.y;
    if (inside) {
      const er = h.x - radial;
      const ey = h.y - Math.abs(_l.y);
      if (ey <= er) {
        _n.set(0, _l.y < 0 ? -1 : 1, 0);
        _q.set(_l.x, _n.y * h.y, _l.z);
        pen = ey + rad;
      } else {
        const k = radial < 1e-6 ? 0 : 1 / radial;
        _n.set(radial < 1e-6 ? 1 : _l.x * k, 0, _l.z * k);
        _q.set(_n.x * h.x, _l.y, _n.z * h.x);
        pen = er + rad;
      }
    } else {
      const k = radial > h.x ? h.x / radial : 1;
      _q.set(_l.x * k, clamp(_l.y, -h.y, h.y), _l.z * k);
      _n.subVectors(_l, _q);
      const d2 = _n.lengthSq();
      if (d2 > rad * rad) return false;
      const d = Math.sqrt(d2) || 1e-6;
      _n.multiplyScalar(1 / d);
      pen = rad - d;
    }
  }
  out.pen = pen;
  out.n.copy(_n).applyQuaternion(s.quat);
  _a.copy(_q).applyQuaternion(s.quat).add(s.pos);
  _b.copy(_q).applyQuaternion(s.prevQuat).add(s.prevPos);
  out.vel.subVectors(_a, _b).multiplyScalar(1 / dt);
  return true;
}

/** The top of the highest floor under (x, z) that is not above `y` (a little step up counts). */
export function groundHeight(solids: Solid[], x: number, y: number, z: number): number {
  let best = -Infinity;
  for (const s of solids) {
    if (s.role !== 'floor') continue;
    const dx = x - s.pos.x;
    const dz = z - s.pos.z;
    if (dx * dx + dz * dz > s.bound * s.bound) continue;
    if (s.shape === 'cyl') {
      if (dx * dx + dz * dz <= s.half.x * s.half.x) {
        const top = s.pos.y + s.half.y;
        if (top <= y + 0.6 && top > best) best = top;
      }
      continue;
    }
    if (s.shape !== 'box') continue;
    // a ray straight down, in the box's own space
    _iq.copy(s.quat).invert();
    _a.set(dx, y + 0.6 - s.pos.y, dz).applyQuaternion(_iq);
    _b.set(0, -1, 0).applyQuaternion(_iq);
    let t0 = 0;
    let t1 = Infinity;
    let miss = false;
    for (let i = 0; i < 3 && !miss; i++) {
      const o = _a.getComponent(i);
      const d = _b.getComponent(i);
      const hh = s.half.getComponent(i);
      if (Math.abs(d) < 1e-6) {
        if (Math.abs(o) > hh) miss = true;
      } else {
        let ta = (-hh - o) / d;
        let tb = (hh - o) / d;
        if (ta > tb) [ta, tb] = [tb, ta];
        if (ta > t0) t0 = ta;
        if (tb < t1) t1 = tb;
        if (t0 > t1) miss = true;
      }
    }
    if (miss) continue;
    const top = y + 0.6 - t0;
    if (top > best) best = top;
  }
  return best;
}

export type SimEvent = 'jump' | 'dive' | 'hit' | 'bounce' | 'fall' | 'finish' | 'out' | 'over';

export class Sim {
  t = 0;
  /** Seconds played of this round. */
  clock = 0;
  running = false;
  over = false;
  finished = 0;
  limit: number;
  /** The round called early (the player is through, or out): the clock on the screen keeps its own time. */
  cut = Infinity;
  readonly solids: Solid[];
  private readonly tiles: Solid[];
  readonly runners: Runner[];
  /** How many go on to the next round. */
  readonly qualify: number;
  readonly player: Runner | undefined;
  /** When it is over: everyone, best first. */
  order: Runner[] = [];

  constructor(
    readonly level: Built,
    entrants: Entrant[],
    private emit: (e: SimEvent, r: Runner | null) => void,
  ) {
    this.solids = level.solids;
    this.tiles = level.solids.filter((s) => s.fuse !== undefined);
    this.limit = level.limit;
    this.qualify = level.qualify(entrants.length);
    this.runners = entrants.map((e, i) => {
      const at = level.spawn(i, entrants.length);
      const r = makeRunner(e, at, level.kind === 'survival' && !level.lanes ? Math.atan2(-at.x, -at.z) : Math.PI);
      r.pace *= level.botPace;
      return r;
    });
    this.player = this.runners.find((r) => r.isPlayer);
  }

  step(dt: number) {
    this.t += dt;
    if (this.running && !this.over) this.clock += dt;
    for (const s of this.solids) {
      if (!s.move) continue;
      s.prevPos.copy(s.pos);
      s.prevQuat.copy(s.quat);
      s.move(s, this.t, this.clock);
    }
    for (const s of this.tiles) {
      if (s.gone) {
        if (s.pos.y > -80) s.pos.y -= dt * 14;
      } else if (s.lit! >= 0 && this.clock - s.lit! > s.fuse!) {
        s.gone = true;
        s.role = 'ghost';
      }
    }
    const playing = this.running && !this.over;
    for (const r of this.runners) {
      if (r.out) continue;
      if (!playing || r.finished) {
        r.ix = 0;
        r.iz = 0;
        r.jump = false;
      } else if (!r.isPlayer) botThink(this, r, dt);
      this.move(r, dt);
    }
    this.bump();
    if (playing) this.rules();
  }

  private move(r: Runner, dt: number) {
    r.stateT -= dt;
    r.safeT -= dt;
    r.squash = Math.max(0, r.squash - dt * 5);
    if ((r.state === 'tumble' || r.state === 'down') && r.stateT <= 0 && r.grounded) r.state = 'run';
    const control = r.state === 'run';
    const v = r.vel;
    if (control) {
      let ix = r.ix;
      let iz = r.iz;
      const m = Math.hypot(ix, iz);
      if (m > 1) {
        ix /= m;
        iz /= m;
      }
      const acc = (r.grounded ? 48 : 20) * dt;
      const ex = ix * RUN - v.x;
      const ez = iz * RUN - v.z;
      const e = Math.hypot(ex, ez);
      if (e <= acc) {
        v.x = ix * RUN;
        v.z = iz * RUN;
      } else {
        v.x += (ex / e) * acc;
        v.z += (ez / e) * acc;
      }
      if (m > 0.1) r.heading = turn(r.heading, Math.atan2(ix, iz), 14 * dt);
    } else if (r.grounded) {
      const f = Math.max(0, 1 - (r.state === 'down' ? 4 : 3) * dt);
      v.x *= f;
      v.z *= f;
    }
    if (r.jump) r.buffer = 0.13;
    else r.buffer -= dt;
    r.jump = false;
    if (control && r.buffer > 0) {
      if (r.coyote > 0) {
        // a jump (off a moving floor, with the floor's own speed)
        v.y = JUMP;
        v.x += r.groundVel.x;
        v.z += r.groundVel.z;
        r.coyote = 0;
        r.buffer = 0;
        r.grounded = false;
        r.groundVel.set(0, 0, 0);
        this.emit('jump', r);
      } else if (!r.grounded && !r.dived) {
        // jump again in the air: a dive, thrown forward the way it faces
        r.dived = true;
        r.buffer = 0;
        r.state = 'dive';
        const s = Math.max(DIVE, Math.hypot(v.x, v.z) + 2);
        v.x = Math.sin(r.heading) * s;
        v.z = Math.cos(r.heading) * s;
        v.y = Math.max(v.y, 2.5);
        this.emit('dive', r);
      }
    }
    v.y = Math.max(v.y - GRAVITY * dt, -32);
    r.pos.x += (v.x + r.groundVel.x) * dt;
    r.pos.y += v.y * dt;
    r.pos.z += (v.z + r.groundVel.z) * dt;
    const was = r.grounded;
    r.grounded = false;
    r.ground = null;
    r.groundVel.set(0, 0, 0);
    // (past the finish line nothing knocks them any more: only the floor holds them)
    for (const s of this.solids) if (r.finished ? s.role === 'floor' : s.role !== 'ghost') this.touch(r, s, dt);
    if (!r.grounded && was && v.y <= 0 && r.state === 'run') {
      // down a slope the ground falls away a little at every step: kept on it, not hopping down it
      const under = groundHeight(this.solids, r.pos.x, r.pos.y, r.pos.z);
      if (r.pos.y - under < 0.3) {
        r.pos.y = under;
        v.y = 0;
        r.grounded = true;
      }
    }
    if (r.grounded) {
      r.coyote = 0.1;
      r.dived = false;
      if (r.state === 'dive') {
        r.state = 'down';
        r.stateT = 0.4;
      }
      if (!was && v.y <= 0.01) r.squash = 1;
    } else r.coyote -= dt;
    r.shadowY = r.grounded ? r.pos.y : groundHeight(this.solids, r.pos.x, r.pos.y, r.pos.z);
  }

  private touch(r: Runner, s: Solid, dt: number) {
    let got = hitSphere(s, r.pos.x, r.pos.y + BODY_R, r.pos.z, BODY_R, dt, HIT);
    let head = false;
    if (!got && s.role === 'hazard') {
      got = hitSphere(s, r.pos.x, r.pos.y + HEAD_Y, r.pos.z, HEAD_R, dt, HIT);
      head = got;
    }
    if (!got) return;
    const n = HIT.n;
    const vc = HIT.vel;
    const v = r.vel;
    if (s.role === 'bumper') {
      r.pos.addScaledVector(n, HIT.pen);
      // thrown straight out from its middle, wherever it was touched: landing on top of it, the
      // push was only up, and they bounced there for ever with no way to steer
      let bx = r.pos.x - s.pos.x;
      let bz = r.pos.z - s.pos.z;
      const h = Math.hypot(bx, bz);
      if (h < 0.05) {
        bx = Math.sin(r.heading);
        bz = Math.cos(r.heading);
      } else {
        bx /= h;
        bz /= h;
      }
      // ...and round it, on the side they were going: running straight at it came straight back
      // into it, again and again
      const side = v.x * -bz + v.z * bx >= 0 ? 1 : -1;
      v.set((bx * 0.75 - bz * side * 0.65) * 6.5, n.y > 0.6 ? 5 : 3.2, (bz * 0.75 + bx * side * 0.65) * 6.5);
      r.state = 'tumble';
      r.stateT = 0.2;
      r.safeT = 0.2;
      this.emit('bounce', r);
      return;
    }
    if (n.y > 0.6 && !head) {
      // ground: lifted straight up, so nobody slides down a ramp
      r.pos.y += HIT.pen / n.y;
      if (v.y < vc.y) v.y = vc.y;
      r.grounded = true;
      r.ground = s;
      r.groundVel.set(vc.x, 0, vc.z);
      if (s.fuse !== undefined && s.lit! < 0 && this.running && !this.over) s.lit = this.clock;
      return;
    }
    r.pos.addScaledVector(n, HIT.pen);
    const speed = Math.hypot(vc.x, vc.z);
    const closing = (vc.x - v.x) * n.x + (vc.y - v.y) * n.y + (vc.z - v.z) * n.z;
    if (s.role === 'hazard' && speed > 2.5 && closing > 3 && r.safeT <= 0) {
      // something coming at them: knocked over, thrown the way it was going
      let kx = n.x * 0.6 + vc.x / speed;
      let kz = n.z * 0.6 + vc.z / speed;
      const k = Math.hypot(kx, kz) || 1;
      kx /= k;
      kz /= k;
      const power = clamp(speed * 0.9 + 4, 7, 15);
      v.set(kx * power, 6, kz * power);
      r.state = 'tumble';
      r.stateT = 1;
      r.safeT = 0.4;
      r.grounded = false;
      this.emit('hit', r);
      return;
    }
    const vn = (v.x - vc.x) * n.x + (v.y - vc.y) * n.y + (v.z - vc.z) * n.z;
    if (vn < 0) v.addScaledVector(n, -vn);
  }

  /** Runners push each other apart, as a crowd does. */
  private bump() {
    const rs = this.runners;
    const D = 0.84;
    for (let i = 0; i < rs.length; i++) {
      const a = rs[i];
      if (a.out || a.finished) continue;
      for (let j = i + 1; j < rs.length; j++) {
        const b = rs[j];
        if (b.out || b.finished) continue;
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > D * D || d2 < 1e-8 || Math.abs(b.pos.y - a.pos.y) > 0.9) continue;
        const d = Math.sqrt(d2);
        const push = (D - d) / 2;
        const nx = dx / d;
        const nz = dz / d;
        a.pos.x -= nx * push;
        a.pos.z -= nz * push;
        b.pos.x += nx * push;
        b.pos.z += nz * push;
      }
    }
  }

  /** How high the lava is (a course where it rises), or -Infinity. */
  get lavaY() {
    const l = this.level.lava;
    return l ? l.from + Math.max(0, this.clock - l.wait) * l.speed : -Infinity;
  }

  private rules() {
    const L = this.level;
    const race = L.kind === 'race';
    const lava = this.lavaY;
    const kill = Math.max(L.killY, lava - 0.25);
    let alive = 0;
    for (const r of this.runners) {
      if (r.out || r.finished) continue;
      if (race) while (r.cp + 1 < L.checkpoints.length && r.grounded && r.pos.z < L.checkpoints[r.cp + 1].z) r.cp++;
      if (r.pos.y < kill) {
        // a race: back to the last checkpoint, unless the lava has taken it too
        if (race && L.checkpoints[r.cp].y > lava + 0.6) this.respawn(r);
        else {
          r.out = true;
          r.outAt = this.clock;
          this.emit('out', r);
          // (the rest is only watched: not for long)
          if (r.isPlayer) this.cut = Math.min(this.cut, this.clock + 2.5);
          continue;
        }
      } else if (race && r.pos.z < L.finishZ && r.pos.y > L.finishY - 0.6) {
        r.finished = true;
        r.place = ++this.finished;
        r.vel.set(0, 0, 0);
        this.emit('finish', r);
        if (r.isPlayer) this.cut = Math.min(this.cut, this.clock + 8);
        continue;
      }
      alive++;
    }
    const late = this.clock > Math.min(this.limit, this.cut);
    if (race ? this.finished >= this.qualify || alive === 0 || late : alive <= this.qualify || late) this.end();
  }

  respawn(r: Runner) {
    const c = this.level.checkpoints[r.cp];
    this.emit('fall', r);
    r.pos.set(c.x + (Math.random() - 0.5) * 3, c.y + 1.5, c.z + (Math.random() - 0.5));
    r.vel.set(0, 0, 0);
    r.state = 'run';
    r.stateT = 0;
    r.safeT = 0.6;
    r.wp = c.wp;
    r.committed = false;
    r.stuck = 0;
    r.bestZ = r.pos.z;
  }

  /** How far along a runner is, for the places during a race (bigger is further). */
  progress(r: Runner) {
    return r.finished ? 1e6 - r.place : -r.pos.z;
  }

  /** The player's place right now (1 = first). */
  placeOf(r: Runner) {
    if (this.level.kind !== 'race') return this.runners.filter((o) => !o.out).length;
    const p = this.progress(r);
    let place = 1;
    for (const o of this.runners) if (o !== r && !o.out && this.progress(o) > p) place++;
    return place;
  }

  private end() {
    this.over = true;
    const race = this.level.kind === 'race';
    // best first: those through the finish, those still running by how far they are, and those
    // out, the last to go out first
    const rank = (r: Runner) => (r.out ? -1e6 + r.outAt : race ? this.progress(r) : 0);
    const rs = [...this.runners].sort((a, b) => rank(b) - rank(a));
    // a race takes its number; a round of last ones standing takes whoever stands (one, in a final)
    const room = race || this.qualify === 1 ? this.qualify : Infinity;
    let through = 0;
    for (const r of rs) {
      r.qualified = !r.out && through < room;
      if (r.qualified) through++;
    }
    // last ones standing: when the last few fell at the same moment and too few are left, the
    // last to fall go on (or win)
    if (!race)
      for (const r of rs)
        if (through < this.qualify && !r.qualified) {
          r.qualified = true;
          through++;
        }
    this.order = rs;
    this.emit('over', null);
  }
}
