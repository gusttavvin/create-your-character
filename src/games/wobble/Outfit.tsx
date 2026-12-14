import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';

/**
 * What a wobbler wears: a thing on its head, one on its face and one on its body, each made of
 * a few plain shapes like the wobbler itself. They are placed in the wobbler's own frame: feet
 * at 0, eyes at 0.92 and 0.3 forward, the top of its head at 1.25, its sides at 0.4.
 * The list of them, their names and what opens each are in pass.ts.
 */
const INK = '#3b1e54';
const GOLD = '#ffc23d';
const RED = '#f2545b';
const PINK = '#ff8fc7';
const BLACK = '#34303d';
const TURN = Math.PI / 2;

const M = ({ c, r = 0.75 }: { c: string; r?: number }) => <meshStandardMaterial color={c} roughness={r} />;

/** `dark` and `belly` are the wobbler's own colour, darker and lighter. */
export function Hat({ id, dark, belly }: { id: string; dark: string; belly: string }) {
  switch (id) {
    case 'antenna':
      return (
        <group position-y={1.22}>
          <mesh position-y={0.12}>
            <cylinderGeometry args={[0.02, 0.02, 0.26, 8]} />
            <M c={INK} />
          </mesh>
          <mesh position-y={0.28}>
            <sphereGeometry args={[0.08, 12, 10]} />
            <M c={GOLD} r={0.5} />
          </mesh>
        </group>
      );
    case 'cap':
      return (
        <group position-y={1.08}>
          <mesh>
            <sphereGeometry args={[0.36, 18, 10, 0, Math.PI * 2, 0, TURN]} />
            <M c={dark} />
          </mesh>
          <mesh position={[0, 0.02, 0.32]} scale={[1, 0.2, 1]}>
            <sphereGeometry args={[0.2, 14, 8]} />
            <M c={dark} />
          </mesh>
        </group>
      );
    case 'horn':
      return (
        <mesh position-y={1.33} rotation-z={0.25}>
          <coneGeometry args={[0.12, 0.32, 10]} />
          <M c={belly} />
        </mesh>
      );
    case 'headband':
      return (
        <mesh position-y={1.08} rotation-x={TURN}>
          <torusGeometry args={[0.36, 0.05, 8, 24]} />
          <M c="#ffffff" />
        </mesh>
      );
    case 'party':
      return (
        <group position-y={1.2} rotation-z={-0.12}>
          <mesh position-y={0.2}>
            <coneGeometry args={[0.2, 0.44, 16]} />
            <M c={PINK} />
          </mesh>
          <mesh rotation-x={TURN}>
            <torusGeometry args={[0.2, 0.03, 8, 20]} />
            <M c={GOLD} />
          </mesh>
          <mesh position-y={0.44}>
            <sphereGeometry args={[0.065, 10, 8]} />
            <M c={GOLD} />
          </mesh>
        </group>
      );
    case 'bunny':
      return (
        <>
          {[-1, 1].map((k) => (
            <group key={k} position={[k * 0.14, 1.2, 0]} rotation-z={-k * 0.18}>
              <mesh position-y={0.24}>
                <capsuleGeometry args={[0.07, 0.3, 6, 10]} />
                <M c="#ffffff" />
              </mesh>
              <mesh position={[0, 0.24, 0.045]} scale={[0.6, 0.85, 0.5]}>
                <capsuleGeometry args={[0.07, 0.3, 6, 10]} />
                <M c={PINK} />
              </mesh>
            </group>
          ))}
        </>
      );
    case 'cowboy':
      return (
        <group position-y={1.16}>
          <mesh scale={[1, 1, 0.86]}>
            <cylinderGeometry args={[0.52, 0.5, 0.035, 24]} />
            <M c="#a8693a" />
          </mesh>
          <mesh position-y={0.15}>
            <cylinderGeometry args={[0.2, 0.27, 0.28, 18]} />
            <M c="#a8693a" />
          </mesh>
          <mesh position-y={0.05}>
            <cylinderGeometry args={[0.268, 0.282, 0.06, 18]} />
            <M c="#5d3418" />
          </mesh>
        </group>
      );
    case 'chef':
      return (
        <group position-y={1.2}>
          <mesh position-y={0.1}>
            <cylinderGeometry args={[0.2, 0.2, 0.22, 18]} />
            <M c="#ffffff" />
          </mesh>
          <mesh position-y={0.3} scale={[1, 0.72, 1]}>
            <sphereGeometry args={[0.29, 16, 12]} />
            <M c="#ffffff" />
          </mesh>
        </group>
      );
    case 'cat':
      return (
        <>
          {[-1, 1].map((k) => (
            <group key={k} position={[k * 0.21, 1.15, 0]} rotation-z={-k * 0.4}>
              <mesh position-y={0.11}>
                <coneGeometry args={[0.12, 0.24, 10]} />
                <M c={dark} />
              </mesh>
              <mesh position={[0, 0.09, 0.05]} scale={[0.55, 0.6, 0.55]}>
                <coneGeometry args={[0.12, 0.24, 10]} />
                <M c={PINK} />
              </mesh>
            </group>
          ))}
        </>
      );
    case 'wizard':
      return (
        <group position-y={1.17} rotation-z={0.08}>
          <mesh>
            <cylinderGeometry args={[0.46, 0.46, 0.03, 24]} />
            <M c="#5b3bb0" />
          </mesh>
          <mesh position-y={0.33}>
            <coneGeometry args={[0.27, 0.66, 18]} />
            <M c="#7a4fd6" />
          </mesh>
          <mesh position-y={0.06}>
            <cylinderGeometry args={[0.25, 0.275, 0.07, 18]} />
            <M c={GOLD} />
          </mesh>
          <mesh position={[0, 0.3, 0.15]}>
            <sphereGeometry args={[0.045, 8, 6]} />
            <M c={GOLD} />
          </mesh>
        </group>
      );
    case 'pirate':
      return (
        <group position-y={1.1}>
          <mesh scale={[1.25, 0.8, 0.95]}>
            <sphereGeometry args={[0.36, 18, 10, 0, Math.PI * 2, 0, TURN]} />
            <M c={BLACK} />
          </mesh>
          {/* the brim, turned up at the front, and the white mark on it */}
          <mesh position={[0, 0.02, 0.3]} rotation-x={-0.2} scale={[1.3, 1, 0.2]}>
            <sphereGeometry args={[0.3, 16, 10, 0, Math.PI * 2, 0, TURN]} />
            <M c={BLACK} />
          </mesh>
          <mesh position={[0, 0.16, 0.34]}>
            <sphereGeometry args={[0.06, 10, 8]} />
            <M c="#ffffff" />
          </mesh>
        </group>
      );
    case 'tophat':
      return (
        <group position-y={1.18} rotation-z={-0.06}>
          <mesh>
            <cylinderGeometry args={[0.38, 0.38, 0.03, 24]} />
            <M c={BLACK} />
          </mesh>
          <mesh position-y={0.21}>
            <cylinderGeometry args={[0.24, 0.23, 0.4, 20]} />
            <M c={BLACK} />
          </mesh>
          <mesh position-y={0.06}>
            <cylinderGeometry args={[0.238, 0.238, 0.08, 20]} />
            <M c={RED} />
          </mesh>
        </group>
      );
    case 'headphones':
      return (
        <group position-y={0.93}>
          <mesh scale={[1, 0.8, 1]}>
            <torusGeometry args={[0.41, 0.03, 8, 24, Math.PI]} />
            <M c={INK} />
          </mesh>
          {[-1, 1].map((k) => (
            <mesh key={k} position={[k * 0.43, 0, 0]} rotation-z={TURN}>
              <cylinderGeometry args={[0.12, 0.12, 0.09, 16]} />
              <M c="#ff6b4a" />
            </mesh>
          ))}
        </group>
      );
    case 'crown':
      return (
        <group position-y={1.2}>
          <mesh position-y={0.07}>
            <cylinderGeometry args={[0.22, 0.2, 0.14, 20]} />
            <meshStandardMaterial color={GOLD} roughness={0.35} emissive="#a86a00" emissiveIntensity={0.25} />
          </mesh>
          {[0, 1, 2, 3, 4].map((i) => {
            const a = (i / 5) * Math.PI * 2;
            return (
              <group key={i} position={[Math.sin(a) * 0.19, 0.14, Math.cos(a) * 0.19]}>
                <mesh position-y={0.07}>
                  <coneGeometry args={[0.06, 0.15, 8]} />
                  <meshStandardMaterial color={GOLD} roughness={0.35} emissive="#a86a00" emissiveIntensity={0.25} />
                </mesh>
                <mesh position-y={0.155}>
                  <sphereGeometry args={[0.032, 8, 6]} />
                  <M c={RED} r={0.3} />
                </mesh>
              </group>
            );
          })}
        </group>
      );
    default:
      return null;
  }
}

export function FaceWear({ id }: { id: string }) {
  switch (id) {
    case 'glasses':
      return (
        <group position={[0, 0.92, 0.39]}>
          {[-1, 1].map((k) => (
            <mesh key={k} position-x={k * 0.15}>
              <torusGeometry args={[0.125, 0.022, 8, 20]} />
              <M c={INK} r={0.4} />
            </mesh>
          ))}
        </group>
      );
    case 'sunglasses':
      return (
        <group position={[0, 0.92, 0.46]}>
          {[-1, 1].map((k) => (
            <mesh key={k} position-x={k * 0.15} rotation-x={TURN} scale={[1, 1, 0.85]}>
              <cylinderGeometry args={[0.135, 0.135, 0.03, 20]} />
              <M c="#241536" r={0.2} />
            </mesh>
          ))}
          <mesh>
            <boxGeometry args={[0.1, 0.035, 0.03]} />
            <M c="#241536" r={0.2} />
          </mesh>
        </group>
      );
    case 'moustache':
      return (
        <group position={[0, 0.8, 0.41]}>
          {[-1, 1].map((k) => (
            <mesh key={k} position-x={k * 0.075} rotation-z={-k * 0.3} scale={[1.7, 0.7, 0.7]}>
              <sphereGeometry args={[0.055, 10, 8]} />
              <M c="#6b3f22" />
            </mesh>
          ))}
        </group>
      );
    case 'eyepatch':
      return (
        <>
          <mesh position={[-0.15, 0.92, 0.445]} rotation-x={TURN}>
            <cylinderGeometry args={[0.13, 0.13, 0.03, 18]} />
            <M c={BLACK} />
          </mesh>
          <mesh position-y={0.95} rotation={[TURN, 0.2, 0]}>
            <torusGeometry args={[0.397, 0.014, 6, 28]} />
            <M c={BLACK} />
          </mesh>
        </>
      );
    case 'nose':
      return (
        <mesh position={[0, 0.84, 0.43]}>
          <sphereGeometry args={[0.065, 12, 10]} />
          <M c={RED} r={0.35} />
        </mesh>
      );
    default:
      return null;
  }
}

export function BodyWear({ id, dark, belly }: { id: string; dark: string; belly: string }) {
  switch (id) {
    case 'scarf':
      return (
        <>
          <mesh position-y={0.62} rotation-x={TURN}>
            <torusGeometry args={[0.39, 0.065, 8, 24]} />
            <M c={RED} />
          </mesh>
          <mesh position={[0.17, 0.49, 0.41]} rotation-z={0.15}>
            <boxGeometry args={[0.13, 0.26, 0.05]} />
            <M c={RED} />
          </mesh>
        </>
      );
    case 'backpack':
      return (
        <group position={[0, 0.66, -0.43]}>
          <RoundedBox args={[0.44, 0.46, 0.22]} radius={0.07} smoothness={3}>
            <M c="#3fae4a" />
          </RoundedBox>
          <RoundedBox args={[0.3, 0.2, 0.08]} radius={0.035} smoothness={3} position={[0, -0.08, -0.11]}>
            <M c={GOLD} />
          </RoundedBox>
        </group>
      );
    case 'cape':
      return (
        <>
          {/* (the back of a cone, open at both ends: seen from inside too) */}
          <mesh position-y={0.52}>
            <cylinderGeometry args={[0.43, 0.6, 0.72, 20, 1, true, Math.PI - 1, 2]} />
            <meshStandardMaterial color="#e23b4e" roughness={0.8} side={THREE.DoubleSide} />
          </mesh>
          {[-1, 1].map((k) => (
            <mesh key={k} position={[k * 0.36, 0.87, -0.23]}>
              <sphereGeometry args={[0.045, 10, 8]} />
              <M c={GOLD} r={0.4} />
            </mesh>
          ))}
        </>
      );
    case 'bowtie':
      return (
        <group position={[0, 0.63, 0.42]}>
          {[-1, 1].map((k) => (
            <mesh key={k} position-x={k * 0.075} rotation-z={k * TURN} scale={[1, 1, 0.6]}>
              <coneGeometry args={[0.075, 0.14, 10]} />
              <M c={RED} />
            </mesh>
          ))}
          <mesh>
            <sphereGeometry args={[0.04, 10, 8]} />
            <M c="#b8323d" />
          </mesh>
        </group>
      );
    case 'wings':
      return (
        <>
          {[-1, 1].map((k) => (
            <group key={k} position={[k * 0.2, 0.82, -0.36]} rotation={[0, k * 0.5, k * 0.3]}>
              <mesh position={[k * 0.2, 0.08, 0]} scale={[1, 1.35, 0.14]}>
                <sphereGeometry args={[0.2, 14, 10]} />
                <M c="#ffffff" r={0.5} />
              </mesh>
              <mesh position={[k * 0.15, -0.16, 0]} scale={[0.8, 1, 0.14]}>
                <sphereGeometry args={[0.14, 12, 8]} />
                <M c="#dff3ff" r={0.5} />
              </mesh>
            </group>
          ))}
        </>
      );
    case 'tail':
      return (
        <group position={[0, 0.62, -0.5]}>
          {/* straight out of its back, then three quarters of half a ring: round and up */}
          <mesh position={[0, -0.22, 0.08]} rotation-x={TURN}>
            <capsuleGeometry args={[0.055, 0.16, 6, 8]} />
            <M c={dark} />
          </mesh>
          <mesh rotation={[0, TURN, -TURN]}>
            <torusGeometry args={[0.22, 0.055, 8, 16, Math.PI * 0.75]} />
            <M c={dark} />
          </mesh>
          <mesh position={[0, 0.156, -0.156]}>
            <sphereGeometry args={[0.085, 10, 8]} />
            <M c={belly} />
          </mesh>
        </group>
      );
    default:
      return null;
  }
}
