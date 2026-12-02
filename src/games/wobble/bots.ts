import { Vector3 } from 'three';
import { groundHeight, type Runner, type Sim, type Solid } from './sim';

/**
 * What a bot wants to do this step: which way to run and whether to jump. It follows the
 * course's waypoints in its own lane, waits for a sliding platform to come, jumps gaps and
 * spinning bars, waits for a hammer to pass and steps away from rolling balls. On a round floor
 * it walks about and runs at the beams to jump them; on the dropping tiles it stands on one until
 * it shakes and steps to a whole one; before the sliding walls it goes to the nearest gap. How
 * often it does the right thing is its `skill`: the rest of the time it runs straight in, as a
 * child would.
 */
const _dir = new Vector3();
const _now = new Vector3();
const _was = new Vector3();

export function botThink(sim: Sim, r: Runner, dt: number) {
  r.jump = false;
  r.cool -= dt;
  r.think -= dt;
  if (r.think <= 0) {
    r.think = 0.25 + Math.random() * 0.2;
    r.careful = Math.random() < r.skill;
    if (Math.random() < 0.05) r.lane = Math.random() * 2 - 1;
  }
  if (r.state !== 'run') {
    r.ix = 0;
    r.iz = 0;
    return;
  }
  const L = sim.level;
  const mode = L.bots ?? (L.kind === 'race' ? 'path' : 'arena');
  let tx: number;
  let tz: number;
  let wait = false;
  if (mode === 'tiles') {
    const T = L.tiles!;
    const mid = (T.size - 1) / 2;
    // the floor it stands on, or is falling to
    let k = T.tops.findIndex((top) => r.pos.y > top - 1);
    if (k < 0) k = T.tops.length - 1;
    const at = (i: number, j: number): Solid | undefined => (i < 0 || j < 0 || i >= T.size || j >= T.size ? undefined : T.floors[k][j * T.size + i]);
    const whole = (s: Solid | undefined) => !!s && !s.gone && s.lit! < 0;
    const ci = Math.round(r.pos.x / T.step + mid);
    const cj = Math.round(r.pos.z / T.step + mid);
    const here = at(ci, cj);
    // it stays on its tile until that has shaken for a while (the best wait the least)
    const hurry = !here || here.gone || (here.lit! >= 0 && sim.clock - here.lit! > 0.2 + (1 - r.skill) * 0.5);
    r.wanderT -= dt;
    const goal = at(Math.round(r.wx / T.step + mid), Math.round(r.wz / T.step + mid));
    if (hurry && (r.wanderT <= 0 || !goal || goal.gone || goal === here)) {
      // the next one: a tile nobody has stepped on, with the most like it around; two away
      // (a jump over a hole) only if it must
      let best = -Infinity;
      let bi = ci;
      let bj = cj;
      for (let dj = -2; dj <= 2; dj++)
        for (let di = -2; di <= 2; di++) {
          if (!di && !dj) continue;
          const far = Math.max(Math.abs(di), Math.abs(dj)) === 2;
          if (far && (di % 2 || dj % 2)) continue;
          if (!whole(at(ci + di, cj + dj))) continue;
          let score = Math.random() * 2 - (far ? 4 : 0);
          for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (whole(at(ci + di + a, cj + dj + b))) score++;
          if (score > best) {
            best = score;
            bi = ci + di;
            bj = cj + dj;
          }
        }
      r.wx = (bi - mid) * T.step;
      r.wz = (bj - mid) * T.step;
      r.wanderT = 0.5;
    }
    if (hurry) {
      tx = r.wx;
      tz = r.wz;
    } else {
      tx = here!.pos.x;
      tz = here!.pos.z;
      wait = Math.hypot(tx - r.pos.x, tz - r.pos.z) < 0.5;
    }
  } else if (mode === 'walls') {
    // the nearest row of walls still coming, and the nearest lane of it that is not a wall
    let row = -Infinity;
    for (const s of sim.solids) if ((s.tag === 'block' || s.tag === 'bar') && s.pos.y > -10 && s.pos.z < r.pos.z - 0.4 && s.pos.z > row) row = s.pos.z;
    if (row > -Infinity && r.careful) {
      let best = Infinity;
      for (const lane of L.lanes!) {
        let wall = false;
        let low = false;
        for (const s of sim.solids) {
          if (s.pos.y < -10 || Math.abs(s.pos.z - row) > 0.5 || Math.abs(s.pos.x - lane) > 0.5) continue;
          if (s.tag === 'block') wall = true;
          else if (s.tag === 'bar') low = true;
        }
        const cost = Math.abs(lane - r.pos.x) + (low ? 1.5 : 0);
        if (!wall && cost < best) {
          best = cost;
          r.wx = lane;
        }
      }
    }
    tx = r.wx + r.lane * 0.5;
    tz = r.lane * 2.5;
    wait = Math.hypot(tx - r.pos.x, tz - r.pos.z) < 0.4;
  } else if (mode === 'arena') {
    // nowhere to go: a walk about the floor, away from its edge
    r.wanderT -= dt;
    const far = Math.hypot(r.pos.x, r.pos.z) > L.arena - 1.6;
    if (r.wanderT <= 0 || far) {
      r.wanderT = 1.5 + Math.random() * 2.5;
      // (round the post in the middle, never across it: they walked into it and stayed there)
      const a = Math.atan2(r.pos.z, r.pos.x) + (Math.random() * 2 - 1) * 1.3;
      const d = 3.6 + Math.random() * (L.arena - 6.1);
      r.wx = Math.cos(a) * d;
      r.wz = Math.sin(a) * d;
    }
    tx = r.wx;
    tz = r.wz;
    if (Math.hypot(tx - r.pos.x, tz - r.pos.z) < 0.6) wait = true;
  } else {
    // stuck somewhere for too long: back to the last checkpoint
    if (r.pos.z < r.bestZ - 0.5) {
      r.bestZ = r.pos.z;
      r.stuck = 0;
    } else if ((r.stuck += dt) > 9) {
      sim.respawn(r);
      return;
    }
    const wp = L.path[Math.min(r.wp, L.path.length - 1)];
    if (wp.on) {
      const on = wp.on;
      if (r.grounded && r.ground === on) {
        r.wp++;
        r.committed = false;
        return;
      }
      if (r.committed) {
        tx = on.pos.x;
        tz = on.pos.z;
      } else {
        // where it waits: before the edge, or in the middle of the platform it stands on
        const prev = L.path[r.wp - 1];
        if (wp.edge !== undefined) {
          tx = wp.x + r.lane * (wp.spread ?? 1);
          tz = wp.edge + 1.1;
        } else if (prev?.on) {
          tx = prev.on.pos.x;
          tz = prev.on.pos.z;
        } else {
          tx = r.pos.x;
          tz = r.pos.z;
        }
        const near = Math.hypot(tx - r.pos.x, tz - r.pos.z) < 0.8;
        const speed = (on.pos.x - on.prevPos.x) / dt;
        const aligned = !wp.sync || Math.abs(on.pos.x + speed * 0.35 - r.pos.x) < 1.1;
        if (near && aligned) r.committed = true;
        wait = near;
      }
    } else {
      tx = wp.x + r.lane * (wp.spread ?? 2);
      tz = wp.z;
      if (r.pos.z < wp.z + 0.4 && r.wp < L.path.length - 1) r.wp++;
    }
  }
  let dx = tx - r.pos.x;
  let dz = tz - r.pos.z;
  const d = Math.hypot(dx, dz) || 1;
  dx /= d;
  dz /= d;
  for (const s of sim.solids) {
    const ox = s.pos.x - r.pos.x;
    const oz = s.pos.z - r.pos.z;
    if (s.role === 'bumper') {
      // a bumper in the way: round it, on the side the bot is already on
      if (r.careful && -oz > 0 && -oz < 3.2 && Math.abs(ox) < s.half.x + 0.75) dx += ox > 0 ? -1.4 : 1.4;
      continue;
    }
    if (!s.tag) continue;
    if (s.tag === 'bar') {
      if (ox * ox + oz * oz > (s.half.x + 3) * (s.half.x + 3)) continue;
      if (Math.abs(s.pos.y - s.half.y - r.pos.y) > 2) continue;
      // the point of the bar (a line along its own x) nearest to the bot, and how fast it comes
      _dir.set(1, 0, 0).applyQuaternion(s.quat);
      const along = Math.min(s.half.x, Math.max(-s.half.x, -(ox * _dir.x + oz * _dir.z)));
      _now.copy(_dir).multiplyScalar(along).add(s.pos);
      const gx = r.pos.x - _now.x;
      const gz = r.pos.z - _now.z;
      const gap = Math.hypot(gx, gz) || 1e-3;
      if (r.cool > 0 || !r.grounded) continue;
      _was.set(1, 0, 0).applyQuaternion(s.prevQuat).multiplyScalar(along).add(s.prevPos);
      const bx = (_now.x - _was.x) / dt;
      const bz = (_now.z - _was.z) / dt;
      const closing = ((bx - r.vel.x) * gx + (bz - r.vel.z) * gz) / gap;
      const coming = (bx * gx + bz * gz) / gap;
      if (mode === 'arena' && coming > 0.5 && gap < 3.2) {
        // on the round floor: run at the beam and over it (near the middle it comes slowly,
        // and a jump on the spot comes down on it)
        const b = Math.hypot(bx, bz) || 1;
        dx = -bx / b;
        dz = -bz / b;
        wait = false;
        r.wx = r.pos.x + dx * 2.5;
        r.wz = r.pos.z + dz * 2.5;
        const far = Math.hypot(r.wx, r.wz) / (L.arena - 2.5);
        if (far > 1) {
          r.wx /= far;
          r.wz /= far;
        }
        r.wanderT = 0.8;
      }
      if (closing > 0.5 && gap < 0.75 + closing * 0.17) {
        r.cool = 0.7;
        // (a bar is easy to see coming: it is seldom missed)
        if (Math.random() < 0.86 + r.skill * 0.135) r.jump = true;
      }
    } else if (s.tag === 'pendulum') {
      const ahead = r.pos.z - s.pos.z;
      if (r.careful && ahead > 0.9 && ahead < 3.4 && Math.abs(ox) < 2.4 && s.pos.y - r.pos.y < 3) wait = true;
    } else if (s.tag === 'ball') {
      const ahead = r.pos.z - s.pos.z;
      if (r.careful && ahead > 0 && ahead < 7 && Math.abs(ox) < 1.7 && Math.abs(s.pos.y - r.pos.y) < 4) dx += ox > 0 ? -1.3 : 1.3;
    }
  }
  if (wait) {
    r.ix = 0;
    r.iz = 0;
    return;
  }
  const n = Math.hypot(dx, dz) || 1;
  dx /= n;
  dz /= n;
  r.ix = dx * r.pace;
  r.iz = dz * r.pace;
  if (r.grounded && (mode === 'path' || mode === 'tiles')) {
    // no floor ahead: a gap to jump
    const gh = groundHeight(sim.solids, r.pos.x + dx * 0.8, r.pos.y, r.pos.z + dz * 0.8);
    if (gh < r.pos.y - 1.3) r.jump = true;
  }
}
