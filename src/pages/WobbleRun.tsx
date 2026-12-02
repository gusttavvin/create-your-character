import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import GameHead from '../games/older/GameHead';
import WobbleScene, { WobblerPreview, type Pad } from '../games/wobble/Scene';
import { POOLS, buildLevel, drawRounds, type LevelId } from '../games/wobble/levels';
import { Sim, type Entrant, type Runner, type SimEvent } from '../games/wobble/sim';
import { useAuth } from '../lib/auth';
import { burstConfetti } from '../lib/confetti';
import { playBuzz, playPop, playTada, playTick } from '../lib/sounds';
import { speak } from '../lib/speech';

/**
 * Wobble Run: a knockout obstacle race. Sixteen wobblers start (the player and fifteen bots);
 * each round the slowest, or the ones that fall, are out, and the last round is a race to a
 * crown. Run, jump, and jump again in the air to dive.
 *
 * The world is in games/wobble/sim.ts and is drawn by games/wobble/Scene.tsx; this page is the
 * rest: choosing a wobbler, the keys and the touch stick, the countdown, what is on the screen
 * during a round (all in English, and said aloud: it is a listening game too) and going from
 * one round to the next.
 */
const PLAYERS = 16;
const ROUNDS = POOLS.length;
const COLORS = ['#ff6b4a', '#ffc23d', '#2ec4a6', '#4fc3ff', '#b69ce0', '#ff8fc7', '#7ed957', '#ff8a2a'];
const BOT_COLORS = [...COLORS, '#f2545b', '#3d9be9', '#f7a9d0', '#8bd3c7', '#c9b037', '#9b6fd6', '#59c36a', '#ffb07c'];
const HATS = ['None', 'Antenna', 'Cap', 'Tuft', 'Band'];
const NAMES = ['Max', 'Lily', 'Sam', 'Zoe', 'Ben', 'Mia', 'Leo', 'Ana', 'Tom', 'Eva', 'Dan', 'Ivy', 'Rex', 'Kim', 'Jay'];
const LOOK_KEY = 'wobble-look';

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;

function savedLook(): { color: string; hat: number } {
  try {
    const l = JSON.parse(localStorage.getItem(LOOK_KEY) ?? '');
    if (COLORS.includes(l.color) && l.hat >= 0 && l.hat < HATS.length) return l;
  } catch {
    /* nothing kept yet */
  }
  return { color: COLORS[0], hat: 1 };
}

function entrantsFor(name: string, color: string, hat: number): Entrant[] {
  const names = [...NAMES].sort(() => Math.random() - 0.5);
  const you: Entrant = { id: 0, name, color, hat, isPlayer: true, skill: 1 };
  const bots = Array.from({ length: PLAYERS - 1 }, (_, i): Entrant => {
    return { id: i + 1, name: names[i], color: BOT_COLORS[(i + 1 + Math.floor(Math.random() * 3)) % BOT_COLORS.length], hat: Math.floor(Math.random() * HATS.length), isPlayer: false, skill: 0.5 + Math.random() * 0.42 };
  });
  return [you, ...bots];
}

interface RoundResult {
  qualified: Entrant[];
  /** The player went through (or, in the final, won). */
  through: boolean;
  /** The player's place in this round, and out of how many. */
  place: number;
  of: number;
}

/* ------------------------------------------------------------------ the controls */

/** The keys held down and the touch stick, written into the pad the world reads. */
function useControls(pad: Pad, on: boolean) {
  const stick = useRef({ x: 0, z: 0 });
  const keys = useRef(new Set<string>());
  const sync = () => {
    const k = keys.current;
    const kx = (k.has('right') ? 1 : 0) - (k.has('left') ? 1 : 0);
    const kz = (k.has('down') ? 1 : 0) - (k.has('up') ? 1 : 0);
    pad.x = kx || stick.current.x;
    pad.z = kz || stick.current.z;
  };
  useEffect(() => {
    if (!on) return;
    const MAP: Record<string, string> = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down' };
    const down = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.code === 'Space') {
        if (!e.repeat) pad.jump = true;
        e.preventDefault();
        return;
      }
      const m = MAP[e.key];
      if (!m) return;
      keys.current.add(m);
      sync();
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      const m = MAP[e.key];
      if (!m) return;
      keys.current.delete(m);
      sync();
    };
    const held = keys.current;
    const blur = () => {
      held.clear();
      sync();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      blur();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, pad]);
  return {
    setStick: (x: number, z: number) => {
      stick.current.x = x;
      stick.current.z = z;
      sync();
    },
  };
}

/** The stick for a touch screen: drag from where the thumb lands. */
function Stick({ onMove }: { onMove: (x: number, z: number) => void }) {
  const [knob, setKnob] = useState<{ x: number; y: number } | null>(null);
  const from = useRef({ x: 0, y: 0 });
  const move = (e: ReactPointerEvent) => {
    const dx = e.clientX - from.current.x;
    const dy = e.clientY - from.current.y;
    const d = Math.hypot(dx, dy);
    const k = d > 48 ? 48 / d : 1;
    setKnob({ x: dx * k, y: dy * k });
    onMove((dx * k) / 48, (dy * k) / 48);
  };
  const end = () => {
    setKnob(null);
    onMove(0, 0);
  };
  return (
    <div
      className="wobble-stick"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        const b = e.currentTarget.getBoundingClientRect();
        from.current = { x: b.left + b.width / 2, y: b.top + b.height / 2 };
        move(e);
      }}
      onPointerMove={(e) => knob && move(e)}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <span style={knob ? { translate: `${knob.x}px ${knob.y}px` } : undefined} />
    </div>
  );
}

/* ------------------------------------------------------------------ one round */

function Round({ id, no, entrants, touch, onDone }: { id: LevelId; no: number; entrants: Entrant[]; touch: boolean; onDone: (r: RoundResult) => void }) {
  const pad = useRef<Pad>({ x: 0, z: 0, jump: false }).current;
  const [phase, setPhase] = useState<'intro' | 'count' | 'play' | 'over'>('intro');
  const [count, setCount] = useState(3);
  const [hud, setHud] = useState({ place: 1, done: 0, alive: entrants.length, clock: 0 });
  const [hint, setHint] = useState('');
  const [flash, setFlash] = useState('');
  const events = useRef<(e: SimEvent, r: Runner | null) => void>(() => {});
  const final = no === ROUNDS;
  const sim = useMemo(() => new Sim(buildLevel(id, entrants.length, final), entrants, (e, r) => events.current(e, r)), [id, entrants, final]);
  const { setStick } = useControls(pad, phase === 'count' || phase === 'play');

  events.current = (e, r) => {
    if (e === 'over') {
      setPhase('over');
      return;
    }
    if (!r?.isPlayer) return;
    if (e === 'jump' || e === 'bounce') playPop();
    else if (e === 'hit' || e === 'fall') playBuzz();
    else if (e === 'finish') {
      playTada();
      if (!final) {
        setFlash('Qualified!');
        speak('Qualified!');
      }
    } else if (e === 'out') {
      setFlash('Eliminated!');
      speak('Eliminated!');
    }
  };

  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __wobble?: unknown }).__wobble = { sim, pad };
  }, [sim, pad]);

  // the round's card, then three, two, one, go
  useEffect(() => {
    if (phase === 'intro') {
      speak(`Round ${no}. ${sim.level.name}. ${sim.level.goal}`);
      const t = setTimeout(() => setPhase('count'), 3200);
      return () => clearTimeout(t);
    }
    if (phase === 'count') {
      if (count === 0) {
        sim.running = true;
        speak('Go!');
        const t = setTimeout(() => setPhase('play'), 700);
        return () => clearTimeout(t);
      }
      playTick();
      const t = setTimeout(() => setCount((c) => c - 1), 800);
      return () => clearTimeout(t);
    }
    if (phase === 'over') {
      const order = sim.order;
      const me = order.findIndex((r) => r.isPlayer);
      const through = order[me]?.qualified ?? false;
      setFlash(final ? (through ? 'You win!' : 'So close!') : through ? 'Qualified!' : 'Eliminated!');
      const byId = new Map(entrants.map((e) => [e.id, e]));
      const t = setTimeout(() => onDone({ qualified: order.filter((r) => r.qualified).map((r) => byId.get(r.id)!), through, place: me + 1, of: order.length }), 3200);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, count]);

  // what is on the screen: the places, the clock and what to do next
  useEffect(() => {
    if (phase !== 'play' && phase !== 'over') return;
    let next = 0;
    const tick = () => {
      const p = sim.player;
      setHud({ place: p ? sim.placeOf(p) : 1, done: sim.finished, alive: sim.runners.filter((r) => !r.out).length, clock: sim.clock });
      const h = sim.level.hints[next];
      if (h && p && !p.out && (h.z !== undefined ? p.pos.z < h.z : sim.clock > (h.t ?? 0))) {
        next++;
        setHint(h.text);
        speak(h.text);
      }
    };
    tick();
    const t = setInterval(tick, 150);
    return () => clearInterval(t);
  }, [phase, sim]);

  useEffect(() => {
    if (!hint) return;
    const t = setTimeout(() => setHint(''), 3600);
    return () => clearTimeout(t);
  }, [hint]);

  const race = sim.level.kind === 'race';
  const left = Math.max(0, Math.ceil(sim.limit - hud.clock));
  return (
    <>
      <WobbleScene sim={sim} pad={pad} />
      <div className="wobble-hud">
        <span className="wobble-chip">
          Round {no}/{ROUNDS} · <b>{sim.level.name}</b>
        </span>
        {(phase === 'play' || phase === 'over') && (
          <>
            <span className="wobble-chip is-goal">
              {race ? (final ? 'First to the crown wins!' : `Qualified ${Math.min(hud.done, sim.qualify)}/${sim.qualify}`) : final ? `${hud.alive} left · the last one wins!` : `${hud.alive} left · ${sim.qualify} go on`}
            </span>
            {/* a race has its clock; a round of last ones standing ends when enough have fallen,
                whatever the time (its clock ran to nothing and jumped: "o tempo tá desregulado") */}
            {race && (
              <span className="wobble-chip">
                {sim.player && !sim.player.finished && !sim.player.out && <b>{ordinal(hud.place)} · </b>}⏱ {left}s
              </span>
            )}
          </>
        )}
      </div>
      {phase === 'intro' && (
        <div className="wobble-card">
          <span className="wobble-card-round">Round {no}</span>
          <h2>{sim.level.name}</h2>
          <p>{sim.level.goal}</p>
          <span className="wobble-card-tag">{final ? 'Only one winner' : race ? `The first ${sim.qualify} qualify` : `The last ${sim.qualify} qualify`}</span>
        </div>
      )}
      {phase === 'count' && (
        <div className="wobble-banner" key={count}>
          {count || 'GO!'}
        </div>
      )}
      {flash && (phase === 'play' || phase === 'over') && (
        <div className={`wobble-banner is-flash${flash.startsWith('Elim') || flash.startsWith('So') ? ' is-out' : ''}`} key={flash}>
          {flash}
        </div>
      )}
      {hint && phase === 'play' && <div className="wobble-hint">{hint}</div>}
      {touch && (phase === 'count' || phase === 'play') && (
        <>
          <Stick onMove={setStick} />
          <button
            type="button"
            className="wobble-jump"
            onPointerDown={(e) => {
              e.preventDefault();
              pad.jump = true;
            }}
          >
            JUMP
          </button>
        </>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ the page */

export default function WobbleRun() {
  const { displayName, role } = useAuth();
  const stage = useRef<HTMLDivElement>(null);
  const [look, setLook] = useState(savedLook);
  const [game, setGame] = useState<{ round: number; maps: LevelId[]; entrants: Entrant[]; run: number } | null>(null);
  const [end, setEnd] = useState<{ won: boolean; round: number; place: number } | null>(null);
  const touch = useMemo(() => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches, []);

  useEffect(() => {
    try {
      localStorage.setItem(LOOK_KEY, JSON.stringify(look));
    } catch {
      /* not kept */
    }
  }, [look]);

  const start = () => {
    setEnd(null);
    const all = entrantsFor(role === 'guest' ? 'You' : displayName, look.color, look.hat);
    // a map drawn for each round
    const maps = drawRounds();
    // (while working on it: ?round=2 or ?round=3 starts at that round, with as many as reach
    // it, and ?map=tiles puts that map there)
    const q = new URLSearchParams(location.search);
    const from = import.meta.env.DEV ? Math.min(ROUNDS, Math.max(1, Number(q.get('round')) || 1)) - 1 : 0;
    const map = import.meta.env.DEV ? (q.get('map') as LevelId | null) : null;
    if (map && POOLS[from].includes(map)) maps[from] = map;
    setGame((g) => ({ round: from, maps, entrants: all.slice(0, [PLAYERS, 10, 5][from]), run: (g?.run ?? 0) + 1 }));
  };
  const done = (r: RoundResult) => {
    if (!game) return;
    const last = game.round === ROUNDS - 1;
    if (r.through && !last) {
      setGame({ ...game, round: game.round + 1, entrants: r.qualified });
      return;
    }
    setEnd({ won: r.through && last, round: game.round + 1, place: r.place });
    setGame(null);
    if (r.through && last) {
      playTada();
      burstConfetti(220);
      speak('You win! You are the champion!');
    } else speak(`You finished ${ordinal(r.place)}. Try again!`);
  };
  const full = () => {
    const el = stage.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.().catch(() => {});
  };

  return (
    <div className="wobble">
      <GameHead first="Wobble" second="Run" sub="Run, jump and dive through the obstacle course. Don't fall, and grab the crown!" />
      <div className="wobble-stage" ref={stage}>
        {game && <Round key={`${game.run}-${game.round}`} id={game.maps[game.round]} no={game.round + 1} entrants={game.entrants} touch={touch} onDone={done} />}
        {!game && (
          <div className="wobble-menu">
            {end ? (
              <>
                <h2 className={end.won ? 'is-win' : ''}>{end.won ? '👑 You win!' : end.round === ROUNDS ? `${ordinal(end.place)} place!` : 'Eliminated!'}</h2>
                <p>{end.won ? 'The crown is yours. You are the champion!' : end.round === ROUNDS ? 'The crown got away. So close!' : `You finished ${ordinal(end.place)} in round ${end.round}. Try again!`}</p>
              </>
            ) : (
              <>
                <h2>16 wobblers · 3 rounds · 1 crown</h2>
                <p>Choose your wobbler and run!</p>
              </>
            )}
            <div className="wobble-pick">
              <div className="wobble-pick-me">
                <WobblerPreview color={look.color} hat={look.hat} />
              </div>
              <div className="wobble-pick-rows">
                <span className="wobble-label">Colour</span>
                <div className="wobble-swatches">
                  {COLORS.map((c) => (
                    <button key={c} type="button" className={c === look.color ? 'is-on' : ''} style={{ background: c }} aria-label={`Colour ${c}`} onClick={() => setLook({ ...look, color: c })} />
                  ))}
                </div>
                <span className="wobble-label">Hat</span>
                <div className="wobble-hats">
                  {HATS.map((h, i) => (
                    <button key={h} type="button" className={i === look.hat ? 'is-on' : ''} onClick={() => setLook({ ...look, hat: i })}>
                      {h}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <button type="button" className="btn btn-fun wobble-play" onClick={start}>
              {end ? '↻ Play again' : '▶ Play'}
            </button>
            <p className="wobble-how">{touch ? 'Move with the stick · tap JUMP · tap JUMP again in the air to dive' : 'Move: arrow keys or W A S D · Jump: Space · Dive: Space again in the air'}</p>
          </div>
        )}
        <button type="button" className="wobble-full" onClick={full} title="Full screen" aria-label="Full screen">
          ⛶
        </button>
      </div>
    </div>
  );
}
