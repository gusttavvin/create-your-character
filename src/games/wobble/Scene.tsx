import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { STEP, makeRunner, type Runner, type Sim, type Solid } from './sim';
import type { Built, Prop } from './levels';
import { BodyWear, FaceWear, Hat } from './Outfit';
import { BEHIND, type Item, type Wear } from './pass';

/**
 * Wobble Run drawn: the course, the runners, the sky and water, and the camera behind the
 * player. The world itself is in sim.ts; here every mesh copies its place from it each frame
 * (nothing of it is kept in React state).
 */

/** What the player is pressing: filled by the keys and the touch stick (WobbleRun.tsx). */
export interface Pad {
  x: number;
  z: number;
  jump: boolean;
}

const INK = '#3b1e54';
const SKY = '#aee4ff';

/* ------------------------------------------------------------------ painted textures */

const TEXTURES = new Map<string, THREE.CanvasTexture>();
function painted(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  let t = TEXTURES.get(key);
  if (!t) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext('2d')!);
    t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    TEXTURES.set(key, t);
  }
  return t;
}
const shade = (color: string, k: number) => `#${new THREE.Color(color).multiplyScalar(k).getHexString()}`;
const tint = (color: string, k: number) => `#${new THREE.Color(color).lerp(new THREE.Color('#ffffff'), k).getHexString()}`;

const stripes = (color: string) =>
  painted(`stripes-${color}`, 512, 64, (c) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 512, 64);
    c.fillStyle = color;
    for (let x = -64; x < 512; x += 64) {
      c.beginPath();
      c.moveTo(x, 64);
      c.lineTo(x + 32, 64);
      c.lineTo(x + 96, 0);
      c.lineTo(x + 64, 0);
      c.fill();
    }
  });
const pie = (color: string) =>
  painted(`pie-${color}`, 512, 512, (c) => {
    for (let i = 0; i < 12; i++) {
      c.fillStyle = i % 2 ? color : tint(color, 0.35);
      c.beginPath();
      c.moveTo(256, 256);
      c.arc(256, 256, 256, (i * Math.PI) / 6, ((i + 1) * Math.PI) / 6);
      c.fill();
    }
    c.fillStyle = tint(color, 0.7);
    c.beginPath();
    c.arc(256, 256, 40, 0, Math.PI * 2);
    c.fill();
  });
const halves = (color: string) =>
  painted(`halves-${color}`, 256, 128, (c) => {
    for (let i = 0; i < 4; i++) {
      c.fillStyle = i % 2 ? '#ffffff' : color;
      c.fillRect(i * 64, 0, 64, 128);
    }
  });
const checker = () =>
  painted('checker', 512, 64, (c) => {
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 2; j++) {
        c.fillStyle = (i + j) % 2 ? '#ffffff' : INK;
        c.fillRect(i * 32, j * 32, 32, 32);
      }
  });
const banner = (text: string, color: string) =>
  painted(`banner-${text}-${color}`, 1024, 192, (c) => {
    c.fillStyle = color;
    c.fillRect(0, 0, 1024, 192);
    for (let i = 0; i < 32; i++) {
      c.fillStyle = i % 2 ? '#ffffff' : INK;
      c.fillRect(i * 32, 0, 32, 24);
      c.fillStyle = i % 2 ? INK : '#ffffff';
      c.fillRect(i * 32, 168, 32, 24);
    }
    c.font = '700 110px Grandstander, "Baloo 2", system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = 16;
    c.strokeStyle = INK;
    c.strokeText(text, 512, 102);
    c.fillStyle = '#ffffff';
    c.fillText(text, 512, 102);
  });

/* ------------------------------------------------------------------ the course */

const mat = (color: string, map?: THREE.Texture) => new THREE.MeshStandardMaterial(map ? { map, roughness: 0.78, metalness: 0 } : { color, roughness: 0.78, metalness: 0 });

/** A solid's materials, made once for each look and colour and shared by all of that kind (Tile Drop alone has 242 tiles). */
const MATERIALS = new Map<string, THREE.Material[]>();
function materialsFor(s: Solid, color = s.color): THREE.Material[] {
  const key = `${s.shape}-${s.look}-${s.role === 'bumper'}-${color}`;
  let m = MATERIALS.get(key);
  if (!m) {
    if (s.shape === 'box') {
      if (s.look === 'top') {
        const side = mat(shade(color, 0.72));
        m = [side, side, mat(color), side, side, side];
      } else m = [s.look === 'stripes' ? mat(color, stripes(color)) : mat(color)];
    } else if (s.shape === 'cyl') {
      const side = mat(s.role === 'bumper' ? color : shade(color, 0.72));
      m = [side, s.look === 'pie' ? mat(color, pie(color)) : mat(s.role === 'bumper' ? '#ffffff' : color), side];
    } else m = [s.look === 'halves' ? mat(color, halves(color)) : mat(color)];
    MATERIALS.set(key, m);
  }
  return m;
}

function SolidMesh({ s }: { s: Solid }) {
  const ref = useRef<THREE.Mesh>(null);
  const mats = useMemo(() => materialsFor(s), [s]);
  // a tile that drops goes white as soon as it is stepped on, shakes, and falls
  const lit = useMemo(() => (s.fuse === undefined ? null : materialsFor(s, '#ffffff')), [s]);
  const shown = useRef(false);
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    if (s.move) {
      m.position.copy(s.pos);
      m.quaternion.copy(s.quat);
    } else if (lit) {
      const on = s.lit! >= 0;
      if (on !== shown.current) {
        shown.current = on;
        m.material = on ? lit : mats;
      }
      m.visible = s.pos.y > -40;
      m.position.copy(s.pos);
      if (on && !s.gone) m.position.x += Math.sin(clock.elapsedTime * 55) * 0.05;
    }
  });
  return (
    <mesh ref={ref} position={s.pos} quaternion={s.quat} material={mats.length === 1 ? mats[0] : mats}>
      {s.shape === 'box' && <boxGeometry args={[s.half.x * 2, s.half.y * 2, s.half.z * 2]} />}
      {s.shape === 'sphere' && <sphereGeometry args={[s.half.x, 28, 20]} />}
      {s.shape === 'cyl' && <cylinderGeometry args={[s.half.x, s.half.x, s.half.y * 2, 40]} />}
    </mesh>
  );
}

function PropMesh({ p }: { p: Prop }) {
  const crown = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const g = crown.current;
    if (!g) return;
    g.rotation.y = clock.elapsedTime * 1.5;
    g.position.y = p.y + Math.sin(clock.elapsedTime * 2.2) * 0.15;
  });
  if (p.kind === 'line')
    return (
      <mesh position={[p.x, p.y + 0.02, p.z]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[p.w, 1.2]} />
        <meshBasicMaterial map={checker()} />
      </mesh>
    );
  if (p.kind === 'arch') {
    const flat = <meshStandardMaterial attach="material-0" color={p.color} roughness={0.8} />;
    return (
      <group position={[p.x, p.y, p.z]}>
        {[-1, 1].map((k) => (
          <mesh key={k} position={[(k * (p.w + 0.6)) / 2, 2.6, 0]}>
            <cylinderGeometry args={[0.28, 0.28, 5.2, 16]} />
            <meshStandardMaterial color="#fff3d6" roughness={0.8} />
          </mesh>
        ))}
        <mesh position={[0, 5.4, 0]}>
          <boxGeometry args={[p.w + 1.6, 1.5, 0.4]} />
          {flat}
          <meshStandardMaterial attach="material-1" color={p.color} roughness={0.8} />
          <meshStandardMaterial attach="material-2" color={p.color} roughness={0.8} />
          <meshStandardMaterial attach="material-3" color={p.color} roughness={0.8} />
          <meshBasicMaterial attach="material-4" map={banner(p.text, p.color)} />
          <meshBasicMaterial attach="material-5" map={banner(p.text, p.color)} />
        </mesh>
      </group>
    );
  }
  return (
    <group ref={crown} position={[p.x, p.y, p.z]}>
      <mesh>
        <cylinderGeometry args={[0.55, 0.5, 0.36, 24, 1, true]} />
        <meshStandardMaterial color="#ffc23d" emissive="#a86a00" emissiveIntensity={0.5} roughness={0.35} metalness={0.3} side={THREE.DoubleSide} />
      </mesh>
      {[0, 1, 2, 3, 4].map((i) => {
        const a = (i / 5) * Math.PI * 2;
        return (
          <group key={i} position={[Math.cos(a) * 0.52, 0.36, Math.sin(a) * 0.52]}>
            <mesh>
              <coneGeometry args={[0.16, 0.4, 12]} />
              <meshStandardMaterial color="#ffc23d" emissive="#a86a00" emissiveIntensity={0.5} roughness={0.35} metalness={0.3} />
            </mesh>
            <mesh position-y={0.24}>
              <sphereGeometry args={[0.08, 12, 10]} />
              <meshStandardMaterial color="#ff6b4a" roughness={0.4} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/** A little rand that gives the same clouds every time for the same course. */
function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** The water under the course, or the lava, which rises. */
function Liquid({ sim }: { sim: Sim }) {
  const ref = useRef<THREE.Mesh>(null);
  const level = sim.level;
  useFrame(() => {
    if (ref.current && level.lava) ref.current.position.y = sim.lavaY;
  });
  return (
    <mesh ref={ref} position={[0, level.waterY, -level.length / 2]} rotation-x={-Math.PI / 2}>
      <circleGeometry args={[420, 48]} />
      {level.lava ? <meshStandardMaterial color="#ff6a1f" emissive="#ff3b00" emissiveIntensity={0.55} roughness={0.5} /> : <meshStandardMaterial color="#43b9f2" roughness={0.35} />}
    </mesh>
  );
}

function Sky({ sim }: { sim: Sim }) {
  const level: Built = sim.level;
  const clouds = useMemo(() => {
    const rand = seeded(level.length * 7 + 3);
    return Array.from({ length: 18 }, (_, i) => {
      const side = i % 2 ? 1 : -1;
      return { x: side * (16 + rand() * 30), y: 1 + rand() * 14, z: 20 - rand() * (level.length + 50), s: 1.6 + rand() * 2.4 };
    });
  }, [level]);
  return (
    <>
      <color attach="background" args={[SKY]} />
      <fog attach="fog" args={[SKY, 70, 230]} />
      <ambientLight intensity={1.05} />
      <hemisphereLight args={['#ffffff', '#ffe9c9', 0.5]} />
      <directionalLight position={[8, 16, 10]} intensity={1.5} />
      <Liquid sim={sim} />
      {clouds.map((c, i) => (
        <group key={i} position={[c.x, c.y, c.z]} scale={c.s}>
          {[
            [0, 0, 0, 1],
            [0.9, -0.1, 0.1, 0.75],
            [-0.9, -0.15, -0.1, 0.7],
            [0.3, 0.45, 0, 0.7],
          ].map(([x, y, z, r], j) => (
            <mesh key={j} position={[x, y, z]}>
              <sphereGeometry args={[r, 14, 10]} />
              <meshStandardMaterial color="#ffffff" roughness={1} />
            </mesh>
          ))}
        </group>
      ))}
    </>
  );
}

/* ------------------------------------------------------------------ a runner */

const wrap = (a: number) => {
  a %= Math.PI * 2;
  return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a;
};

/**
 * A wobbler: a round body on two little legs, with two arms and big eyes. It runs with its legs
 * and arms swinging and its body rocking, throws its arms up in the air, lies flat in a dive
 * and spins when it is knocked over.
 */
export function Wobbler({ r, you }: { r: Runner; you?: boolean }) {
  const root = useRef<THREE.Group>(null);
  const tilt = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const marker = useRef<THREE.Mesh>(null);
  const anim = useRef({ phase: r.id * 1.7, lie: 0, spin: 0, up: 0 });
  const belly = useMemo(() => tint(r.color, 0.55), [r.color]);
  const dark = useMemo(() => shade(r.color, 0.6), [r.color]);

  useFrame(({ clock }, dt) => {
    const g = root.current;
    const tl = tilt.current;
    const sh = shadow.current;
    if (!g || !tl || !sh) return;
    g.visible = !r.out;
    sh.visible = !r.out && r.shadowY > -100;
    if (r.out) return;
    const a = anim.current;
    const t = clock.elapsedTime;
    g.position.copy(r.pos);
    g.rotation.y = r.heading;
    const speed = Math.min(1, Math.hypot(r.vel.x, r.vel.z) / 3);
    let swing = 0;
    let bob = Math.sin(t * 3 + r.id) * 0.015;
    let up = 0;
    if (r.finished) {
      // made it: jumping for joy
      bob = Math.abs(Math.sin(t * 7 + r.id)) * 0.35;
      up = 1;
    } else if (r.state === 'run') {
      if (r.grounded) {
        a.phase += Math.hypot(r.vel.x, r.vel.z) * dt * 2.4;
        swing = Math.sin(a.phase) * speed;
        bob += Math.abs(Math.sin(a.phase)) * 0.07 * speed;
      } else up = 1;
    }
    a.up += (up - a.up) * Math.min(1, dt * 12);
    a.lie += ((r.state === 'dive' || r.state === 'down' ? 1 : 0) - a.lie) * Math.min(1, dt * 14);
    if (r.state === 'tumble') a.spin += dt * 13;
    else a.spin = wrap(a.spin) * Math.max(0, 1 - dt * 12);
    tl.rotation.x = a.lie * 1.45 + a.spin;
    tl.rotation.z = r.state === 'tumble' ? Math.sin(a.spin * 0.7) * 0.5 : swing * 0.1;
    tl.position.y = 0.45 + bob;
    tl.scale.set(1 + r.squash * 0.14, 1 - r.squash * 0.22, 1 + r.squash * 0.14);
    if (legL.current && legR.current) {
      legL.current.rotation.x = swing * 1.05 + a.up * 0.35;
      legR.current.rotation.x = -swing * 1.05 - a.up * 0.35;
    }
    if (armL.current && armR.current) {
      armL.current.rotation.x = -swing * 0.9 - a.lie * 2.7;
      armR.current.rotation.x = swing * 0.9 - a.lie * 2.7;
      armL.current.rotation.z = 0.3 + a.up * 2.1;
      armR.current.rotation.z = -0.3 - a.up * 2.1;
    }
    // its shadow on the ground under it, smaller the higher it is
    const high = Math.max(0, r.pos.y - r.shadowY);
    sh.position.set(r.pos.x, r.shadowY + 0.03, r.pos.z);
    sh.scale.setScalar(Math.max(0.4, 1 - high * 0.07));
    if (marker.current) marker.current.position.y = 1.85 + Math.sin(t * 5) * 0.08;
  });

  const skin = <meshStandardMaterial color={r.color} roughness={0.7} />;
  return (
    <>
      <group ref={root} position={r.pos}>
        <group ref={tilt} position-y={0.45}>
          <group position-y={-0.45}>
            <mesh position-y={0.68}>
              <capsuleGeometry args={[0.4, 0.34, 8, 20]} />
              {skin}
            </mesh>
            <mesh position={[0, 0.56, 0.2]} scale={[1, 1.05, 0.62]}>
              <sphereGeometry args={[0.3, 18, 14]} />
              <meshStandardMaterial color={belly} roughness={0.8} />
            </mesh>
            {[-1, 1].map((k) => (
              <group key={k} position={[k * 0.15, 0.92, 0.3]}>
                <mesh>
                  <sphereGeometry args={[0.115, 16, 12]} />
                  <meshStandardMaterial color="#ffffff" roughness={0.4} />
                </mesh>
                <mesh position={[0, 0, 0.075]}>
                  <sphereGeometry args={[0.06, 12, 10]} />
                  <meshStandardMaterial color={INK} roughness={0.4} />
                </mesh>
                <mesh position={[0.025, 0.03, 0.125]}>
                  <sphereGeometry args={[0.018, 8, 6]} />
                  <meshBasicMaterial color="#ffffff" />
                </mesh>
              </group>
            ))}
            <mesh position={[0, 0.76, 0.385]} rotation-z={Math.PI}>
              <torusGeometry args={[0.07, 0.02, 8, 14, Math.PI]} />
              <meshStandardMaterial color={INK} roughness={0.6} />
            </mesh>
            <group ref={armL} position={[0.4, 0.8, 0]}>
              <mesh position-y={-0.17}>
                <capsuleGeometry args={[0.085, 0.2, 6, 10]} />
                {skin}
              </mesh>
            </group>
            <group ref={armR} position={[-0.4, 0.8, 0]}>
              <mesh position-y={-0.17}>
                <capsuleGeometry args={[0.085, 0.2, 6, 10]} />
                {skin}
              </mesh>
            </group>
            {[legL, legR].map((ref, i) => (
              <group key={i} ref={ref} position={[i ? -0.17 : 0.17, 0.32, 0]}>
                <mesh position-y={-0.13}>
                  <capsuleGeometry args={[0.1, 0.12, 6, 10]} />
                  {skin}
                </mesh>
                <mesh position={[0, -0.26, 0.05]} scale={[1, 0.6, 1.4]}>
                  <sphereGeometry args={[0.12, 12, 10]} />
                  <meshStandardMaterial color={dark} roughness={0.8} />
                </mesh>
              </group>
            ))}
            <Hat id={r.wear.hat} dark={dark} belly={belly} />
            <FaceWear id={r.wear.face} />
            <BodyWear id={r.wear.body} dark={dark} belly={belly} />
          </group>
        </group>
        {you && (
          <mesh ref={marker} position-y={1.85} rotation-x={Math.PI}>
            <coneGeometry args={[0.24, 0.42, 4]} />
            <meshBasicMaterial color="#ffc23d" />
          </mesh>
        )}
      </group>
      <mesh ref={shadow} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.42, 20]} />
        <meshBasicMaterial color="#1b0f2b" transparent opacity={0.28} depthWrite={false} />
        {/* the player's own: a yellow ring round its shadow, to find it in the crowd */}
        {you && (
          <mesh position-z={0.01}>
            <ringGeometry args={[0.52, 0.66, 28]} />
            <meshBasicMaterial color="#ffc23d" />
          </mesh>
        )}
      </mesh>
    </>
  );
}

/* ------------------------------------------------------------------ the round */

const UNDER = { up: 4.4, back: 7, ahead: 2 };

function World({ sim, pad }: { sim: Sim; pad: Pad }) {
  const { camera } = useThree();
  const acc = useRef(0);
  const first = useRef(true);
  const look = useMemo(() => new THREE.Vector3(), []);
  const want = useMemo(() => new THREE.Vector3(), []);
  const wantLook = useMemo(() => new THREE.Vector3(), []);
  const floorY = useRef(0);
  /** On the round floor: where round its middle the camera stands (it looks in from there). */
  const yaw = useRef(Math.PI / 2);
  const orbit = sim.level.camera === 'orbit';

  useFrame((_, delta) => {
    acc.current += Math.min(delta, 0.1);
    for (let n = 0; acc.current >= STEP && n < 6; n++) {
      const p = sim.player;
      if (p && !p.out) {
        if (orbit) {
          // the camera looks at the middle from behind the player and turns with them, so the
          // keys go by the picture: up is towards the middle, left and right go round it
          const c = Math.cos(yaw.current);
          const s = Math.sin(yaw.current);
          p.ix = s * pad.x + c * pad.z;
          p.iz = -c * pad.x + s * pad.z;
        } else {
          p.ix = pad.x;
          p.iz = pad.z;
        }
        if (pad.jump) {
          p.jump = true;
          pad.jump = false;
        }
      }
      sim.step(STEP);
      acc.current -= STEP;
    }
    // the camera: behind the player; once they are out, behind whoever is ahead
    let f: Runner | undefined = sim.player && !sim.player.out ? sim.player : undefined;
    if (!f) f = sim.runners.find((r) => !r.out && !r.finished) ?? sim.runners.find((r) => !r.out);
    if (!f) return;
    // (Tile Drop's lower floor: under the upper one, lower and nearer, or the tiles above hid it)
    const tiles = sim.level.tiles;
    const cam = tiles && floorY.current < tiles.tops[1] + 3 ? UNDER : sim.level.cam;
    const k = first.current ? 1 : 1 - Math.exp(-delta * 6);
    // (it follows the ground under them, not every jump)
    const ground = f.grounded ? f.pos.y : Math.min(f.pos.y, Math.max(floorY.current, f.shadowY));
    floorY.current += (ground - floorY.current) * (first.current ? 1 : 1 - Math.exp(-delta * 4));
    if (orbit) {
      // behind them, on the line from the middle through them, looking in: the beams are seen
      // coming. (It was high over the whole floor and still: the player was small, and a low beam
      // seen from above is hard to time.) It turns gently, and not at all right by the post,
      // where a step would swing it half way round.
      if (Math.hypot(f.pos.x, f.pos.z) > 2.2) yaw.current += wrap(Math.atan2(f.pos.z, f.pos.x) - yaw.current) * (first.current ? 1 : 1 - Math.exp(-delta * 2.5));
      const c = Math.cos(yaw.current);
      const s = Math.sin(yaw.current);
      want.set(f.pos.x + c * cam.back, cam.up, f.pos.z + s * cam.back);
      wantLook.set(f.pos.x - c * cam.ahead, 0.9, f.pos.z - s * cam.ahead);
    } else {
      want.set(f.pos.x * 0.8, floorY.current + cam.up, f.pos.z + cam.back);
      wantLook.set(f.pos.x * 0.9, floorY.current + 1.2, f.pos.z - cam.ahead);
    }
    camera.position.lerp(want, k);
    look.lerp(wantLook, k);
    camera.lookAt(look);
    first.current = false;
  });

  return (
    <>
      <Sky sim={sim} />
      {sim.solids.map((s, i) => (
        <SolidMesh key={i} s={s} />
      ))}
      {sim.level.props.map((p, i) => (
        <PropMesh key={i} p={p} />
      ))}
      {sim.runners.map((r) => (
        <Wobbler key={r.id} r={r} you={r.isPlayer} />
      ))}
    </>
  );
}

/** A canvas sized by its own box, whatever way round it is drawn. */
const SIZED = { offsetSize: true };

export default function WobbleScene({ sim, pad }: { sim: Sim; pad: Pad }) {
  return (
    // (measured as it is laid out, not as it is seen: on a phone held upright the game is drawn a
    // quarter turn round, and measured as seen the picture came out with its sides swapped)
    <Canvas className="wobble-canvas" flat dpr={[1, 1.75]} resize={SIZED} camera={{ fov: 55, near: 0.3, far: 420, position: [0, 6, 14] }}>
      <World sim={sim} pad={pad} />
    </Canvas>
  );
}

/** One wobbler turning on the spot, to see how it looks (its back, for what is worn there). */
function PreviewOne({ color, wear, back }: { color: string; wear: Wear; back?: boolean }) {
  const r = useMemo(() => {
    const one = makeRunner({ id: 0, name: '', color, wear, isPlayer: false, skill: 1 }, new THREE.Vector3(0, 0, 0), 0);
    one.grounded = true;
    return one;
  }, [color, wear]);
  const turn = useRef(0);
  useFrame(({ clock }, dt) => {
    turn.current += ((back ? Math.PI : 0) - turn.current) * Math.min(1, dt * 6);
    r.heading = turn.current + Math.sin(clock.elapsedTime * 1.2) * 0.7;
  });
  return <Wobbler r={r} />;
}

export function WobblerPreview({ color, wear, back }: { color: string; wear: Wear; back?: boolean }) {
  return (
    <Canvas className="wobble-preview" flat dpr={[1, 2]} resize={SIZED} gl={{ alpha: true }} camera={{ fov: 30, position: [0, 1.1, 4.1] }} onCreated={({ camera }) => camera.lookAt(0, 0.8, 0)}>
      <ambientLight intensity={1.1} />
      <directionalLight position={[3, 5, 6]} intensity={1.4} />
      <directionalLight position={[-3, 4, -6]} intensity={0.5} />
      <PreviewOne color={color} wear={wear} back={back} />
    </Canvas>
  );
}

/* ------------------------------------------------------------------ pictures of what is worn */

/** Where the camera stands for the picture of a thing: x, y, z, and the height it looks at. */
const SHOTS = {
  hat: [0.9, 1.6, 2.7, 1.32],
  face: [0.45, 1, 1.9, 0.9],
  body: [0.6, 0.9, 2.2, 0.62],
  behind: [1.25, 1.05, -2.3, 0.66],
} as const;

/** A wobbler wearing each thing in turn, and a picture taken of each. */
function Shooter({ things, onShot }: { things: Item[]; onShot: (id: string, picture: string) => void }) {
  const [i, setI] = useState(0);
  const ready = useRef(-1);
  const thing = things[i];
  const r = useMemo(() => {
    if (!thing) return null;
    const one = makeRunner({ id: 0, name: '', color: '#4fc3ff', wear: { hat: '', face: '', body: '', [thing.slot]: thing.id }, isPlayer: false, skill: 1 }, new THREE.Vector3(0, 0, 0), 0);
    one.grounded = true;
    // (no shadow under it in the picture)
    one.shadowY = -1000;
    return one;
  }, [thing]);
  // (this one's shapes are in the scene from here on: the next frame is its picture)
  useLayoutEffect(() => {
    ready.current = i;
  }, [i]);
  useFrame(({ gl, scene, camera }) => {
    if (!thing || ready.current !== i) return;
    ready.current = -1;
    const [x, y, z, at] = SHOTS[BEHIND.includes(thing.id) ? 'behind' : thing.slot];
    camera.position.set(x, y, z);
    camera.lookAt(0, at, 0);
    gl.render(scene, camera);
    onShot(thing.id, gl.domElement.toDataURL('image/png'));
    setI(i + 1);
  }, 1);
  return r && thing ? <Wobbler key={thing.id} r={r} /> : null;
}

/**
 * The pictures of the things to wear, for the wardrobe and the pass: taken once, out of sight,
 * of the very shapes the game draws (one small canvas, one thing after another).
 */
export function OutfitBooth({ things, onShot }: { things: Item[]; onShot: (id: string, picture: string) => void }) {
  return (
    <Canvas className="wobble-booth" flat dpr={1.5} resize={SIZED} gl={{ alpha: true }} camera={{ fov: 30, position: [0, 1, 3] }}>
      <ambientLight intensity={1.15} />
      <directionalLight position={[3, 5, 6]} intensity={1.3} />
      <directionalLight position={[2, 4, -6]} intensity={1.1} />
      <Shooter things={things} onShot={onShot} />
    </Canvas>
  );
}
