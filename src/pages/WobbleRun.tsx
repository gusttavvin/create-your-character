import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import Icon from '../components/Icon';
import GameHead from '../games/older/GameHead';
import WobbleScene, { type Pad } from '../games/wobble/Scene';
import { Earnings, PassHome, PassTrack, Wardrobe, WordBonus, useShots } from '../games/wobble/PassUI';
import { STARS, botWear, drawQuestion, earn, further, levelOf, loadAccount, loadProgress, newThings, saveAccount, saveProgress, type Item, type Look, type Progress, type Question, type Tally } from '../games/wobble/pass';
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
 *
 * Playing earns stars for the Wobble Pass, which opens things to wear, each with its English
 * name; there are missions, and a word to name after every round (games/wobble/pass.ts, drawn
 * by games/wobble/PassUI.tsx).
 */
const PLAYERS = 16;
const ROUNDS = POOLS.length;
const BOT_COLORS = ['#ff6b4a', '#ffc23d', '#2ec4a6', '#4fc3ff', '#b69ce0', '#ff8fc7', '#7ed957', '#ff8a2a', '#f2545b', '#3d9be9', '#f7a9d0', '#8bd3c7', '#c9b037', '#9b6fd6', '#59c36a', '#ffb07c'];
const NAMES = ['Max', 'Lily', 'Sam', 'Zoe', 'Ben', 'Mia', 'Leo', 'Ana', 'Tom', 'Eva', 'Dan', 'Ivy', 'Rex', 'Kim', 'Jay'];

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;

function entrantsFor(name: string, look: Look): Entrant[] {
  const names = [...NAMES].sort(() => Math.random() - 0.5);
  const you: Entrant = { id: 0, name, color: look.color, wear: { hat: look.hat, face: look.face, body: look.body }, isPlayer: true, skill: 1 };
  const bots = Array.from({ length: PLAYERS - 1 }, (_, i): Entrant => {
    return { id: i + 1, name: names[i], color: BOT_COLORS[(i + 1 + Math.floor(Math.random() * 3)) % BOT_COLORS.length], wear: botWear(), isPlayer: false, skill: 0.5 + Math.random() * 0.42 };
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
function Stick({ onMove, turned }: { onMove: (x: number, z: number) => void; turned: boolean }) {
  const [knob, setKnob] = useState<{ x: number; y: number } | null>(null);
  const from = useRef({ x: 0, y: 0 });
  const move = (e: ReactPointerEvent) => {
    let dx = e.clientX - from.current.x;
    let dy = e.clientY - from.current.y;
    // (the game drawn a quarter turn round, on a phone held upright: down the glass is its right)
    if (turned) [dx, dy] = [dy, -dx];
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

function Round({ id, no, entrants, touch, turned, onCount, onDone }: { id: LevelId; no: number; entrants: Entrant[]; touch: boolean; turned: boolean; onCount: (what: 'jump' | 'dive') => void; onDone: (r: RoundResult) => void }) {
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
    if (e === 'jump' || e === 'dive') onCount(e);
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
          <Stick onMove={setStick} turned={turned} />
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

/** Is the screen taller than it is wide (a phone held upright)? */
function useUpright() {
  const [upright, setUpright] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(orientation: portrait)').matches);
  useEffect(() => {
    const m = matchMedia('(orientation: portrait)');
    const on = () => setUpright(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return upright;
}

/** How a game ended, and what it brought. */
interface End {
  won: boolean;
  round: number;
  place: number;
  stars: number;
  missions: string[];
  things: Item[];
}

/** What this player has, as the browser keeps it (while working on it, ?stars=40 gives that many). */
function opened(owner: string): Progress {
  const p = loadProgress(owner);
  const stars = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('stars')) : 0;
  return stars > 0 ? { ...p, stars } : p;
}

export default function WobbleRun() {
  const { displayName, role, user } = useAuth();
  const userId = user?.id;
  const owner = userId ?? 'guest';
  const stage = useRef<HTMLDivElement>(null);
  /** What the player has: the stars, the wobbler's look and the missions (pass.ts). */
  const [prog, setProg] = useState(() => opened(owner));
  /** (the same, for what happens later than the picture on the screen: a round's end, an answer) */
  const P = useRef(prog);
  const [view, setView] = useState<'home' | 'wardrobe' | 'pass'>('home');
  const [game, setGame] = useState<{ round: number; maps: LevelId[]; entrants: Entrant[]; run: number } | null>(null);
  /** The word to name after a round, and the round's result waiting for the answer. */
  const [bonus, setBonus] = useState<{ q: Question; result: RoundResult } | null>(null);
  const [end, setEnd] = useState<End | null>(null);
  /** This game so far: the jumps and dives of the round being played, what the game has earned, the words asked. */
  const run = useRef({ tally: {} as Tally, stars: 0, missions: [] as string[], asked: [] as string[] });
  const touch = useMemo(() => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches, []);
  const upright = useUpright();
  /** The game over the whole screen (the browser's own full screen where there is one). */
  const [full, setFull] = useState(false);
  // the game is played sideways. Over the whole screen on a phone held upright, where the phone
  // would not be turned for it (an iPhone, or one locked upright), the game is drawn a quarter
  // turn round instead: the child turns the phone, not the picture
  const turned = full && upright;
  const [shots, booth] = useShots(!game);

  /** What the player has changed: kept in the browser at once, and in the account a moment later. */
  const saving = useRef(0);
  const commit = useCallback(
    (next: Progress) => {
      P.current = next;
      setProg(next);
      saveProgress(owner, next);
      if (!userId) return;
      window.clearTimeout(saving.current);
      saving.current = window.setTimeout(() => void saveAccount(userId, P.current), 1500);
    },
    [owner, userId],
  );

  // another player signed in (or out): theirs. With an account, the copy that is further on of
  // the browser's and the account's is the one that counts, and both are made the same
  useEffect(() => {
    const mine = opened(owner);
    P.current = mine;
    setProg(mine);
    if (!userId) return;
    let live = true;
    void loadAccount(userId).then((kept) => {
      if (!live) return;
      const now = P.current;
      if (kept && further(now, kept) === kept) {
        P.current = kept;
        setProg(kept);
        saveProgress(owner, kept);
      } else if (now.stars > 0 || now.at > 0) void saveAccount(userId, now);
    });
    return () => {
      live = false;
    };
  }, [owner, userId]);

  const setLook = (look: Look) => commit({ ...P.current, look, at: Date.now() });
  /** Stars and counts for the missions, added to what the player has and to this game's sum. */
  const gain = (stars: number, tally: Tally) => {
    const { now, earned } = earn(P.current, stars, tally);
    run.current.stars += earned.stars;
    run.current.missions.push(...earned.missions.map((m) => m.text));
    commit(now);
  };

  const start = () => {
    setEnd(null);
    setBonus(null);
    setView('home');
    run.current = { tally: {}, stars: 0, missions: [], asked: [] };
    const all = entrantsFor(role === 'guest' ? 'You' : displayName, P.current.look);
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
  // a round is over: its stars, what it counts for the missions, and a word to name
  const done = (r: RoundResult) => {
    if (!game) return;
    const last = game.round === ROUNDS - 1;
    const won = r.through && last;
    const tally: Tally = {
      ...run.current.tally,
      qualify: r.through ? 1 : 0,
      top3: r.through && r.place <= 3 ? 1 : 0,
      final: r.through && game.round === ROUNDS - 2 ? 1 : 0,
      win: won ? 1 : 0,
      play: !r.through || last ? 1 : 0,
    };
    run.current.tally = {};
    gain(won ? STARS.win : r.through ? STARS.through : STARS.out, tally);
    const q = drawQuestion(run.current.asked);
    run.current.asked.push(q.id);
    setBonus({ q, result: r });
  };
  // the word is answered: on to the next round, or the game is over
  const answered = (right: boolean) => {
    if (!game || !bonus) return;
    const r = bonus.result;
    setBonus(null);
    if (right) gain(STARS.word, { word: 1 });
    const last = game.round === ROUNDS - 1;
    if (r.through && !last) {
      setGame({ ...game, round: game.round + 1, entrants: r.qualified });
      return;
    }
    const won = r.through && last;
    // what the pass has opened since the player was last told
    const things = newThings(P.current);
    if (things.length) commit({ ...P.current, told: levelOf(P.current.stars) });
    const stars = run.current.stars;
    setEnd({ won, round: game.round + 1, place: r.place, stars, missions: run.current.missions, things });
    setGame(null);
    const more = `You earned ${stars} stars.${things.length ? ` New: ${things.slice(-3).map((t) => t.a).join(' and ')}!` : ''}`;
    if (won) {
      playTada();
      burstConfetti(220);
      speak(`You win! You are the champion! ${more}`);
    } else speak(`You finished ${ordinal(r.place)}. ${more}`);
  };
  /** The browser's own full screen is on (Esc, or the phone's back, can take it off). */
  const native = useRef(false);
  const enter = async () => {
    const el = stage.current;
    if (!el) return;
    setFull(true);
    try {
      // (an iPhone has no full screen for a page: the game then covers the page itself)
      await el.requestFullscreen?.({ navigationUI: 'hide' });
      native.current = document.fullscreenElement === el;
    } catch {
      /* not allowed: the game still covers the page */
    }
    try {
      // the screen itself is turned sideways, where a phone lets a page do that (Android)
      await (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape');
    } catch {
      /* it does not: the game is drawn turned instead (see `turned`) */
    }
  };
  const leave = () => {
    setFull(false);
    try {
      screen.orientation.unlock?.();
    } catch {
      /* nothing was locked */
    }
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    native.current = false;
  };
  // the browser's full screen was left by its own way out: the game goes back into the page
  useEffect(() => {
    const changed = () => {
      if (native.current && !document.fullscreenElement) {
        native.current = false;
        setFull(false);
      }
    };
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);
  // over the whole screen, the page under the game does not slide
  useEffect(() => {
    if (!full) return;
    document.documentElement.classList.add('wobble-locked');
    return () => document.documentElement.classList.remove('wobble-locked');
  }, [full]);
  // a touch screen: the game is played over the whole screen, sideways; until then, a card says so
  const waiting = touch && !full;
  const menu = !game && !waiting;

  return (
    <div className="wobble">
      <GameHead first="Wobble" second="Run" sub="Run, jump and dive through the obstacle course. Don't fall, and grab the crown!" />
      <div className={`wobble-stage${full ? ' is-full' : ''}${turned ? ' is-turned' : ''}${waiting ? ' is-waiting' : ''}`} ref={stage}>
        {/* (everything is in this, which is what is drawn turned: the browser does not let its
            own full screen be turned) */}
        <div className="wobble-turn">
          {game && !bonus && (
            <Round
              key={`${game.run}-${game.round}`}
              id={game.maps[game.round]}
              no={game.round + 1}
              entrants={game.entrants}
              touch={touch}
              turned={turned}
              onCount={(what) => {
                run.current.tally[what] = (run.current.tally[what] ?? 0) + 1;
              }}
              onDone={done}
            />
          )}
          {game && bonus && !waiting && <WordBonus key={bonus.q.id} q={bonus.q} onDone={answered} />}
          {waiting && (
            <div className="wobble-sideways">
              <svg viewBox="0 0 96 72" aria-hidden>
                <rect className="wobble-phone" x="34" y="8" width="28" height="56" rx="6" />
                <path d="M70 20 A30 30 0 0 1 84 44" />
                <path d="M88 36 L84 46 L75 40" />
              </svg>
              <h2>{upright ? 'Turn your phone sideways' : 'Play in full screen'}</h2>
              <p>{upright ? 'Wobble Run is played with the phone lying down. Full screen turns the game for you.' : 'The game fills the whole screen.'}</p>
              <button type="button" className="btn btn-fun" onClick={() => void enter()}>
                Full screen
              </button>
            </div>
          )}
          {menu && view === 'wardrobe' && <Wardrobe prog={prog} shots={shots} onLook={setLook} onBack={() => setView('home')} />}
          {menu && view === 'pass' && <PassTrack prog={prog} shots={shots} onBack={() => setView('home')} />}
          {menu && view === 'home' && (
            <div className={`wobble-menu${end ? ' is-end' : ''}`}>
              {end ? (
                <>
                  <h2 className={end.won ? 'is-win' : ''}>{end.won ? 'You win!' : end.round === ROUNDS ? `${ordinal(end.place)} place!` : 'Eliminated!'}</h2>
                  <p>{end.won ? 'The crown is yours. You are the champion!' : end.round === ROUNDS ? 'The crown got away. So close!' : `You finished ${ordinal(end.place)} in round ${end.round}. Try again!`}</p>
                  <Earnings
                    stars={end.stars}
                    missions={end.missions}
                    things={end.things}
                    level={levelOf(prog.stars)}
                    shots={shots}
                    wearingNow={prog.look}
                    onWear={(item) => {
                      setLook({ ...P.current.look, [item.slot]: item.id });
                      speak(item.name);
                    }}
                  />
                </>
              ) : (
                <>
                  <h2>16 wobblers · 3 rounds · 1 crown</h2>
                  <p>Play, earn stars and open new things to wear!</p>
                </>
              )}
              <PassHome prog={prog} shots={shots} onOpen={setView} />
              <button type="button" className="btn btn-fun wobble-play" onClick={start}>
                <Icon name={end ? 'again' : 'play'} />
                {end ? 'Play again' : 'Play'}
              </button>
              <p className="wobble-how">{touch ? 'Move with the stick · tap JUMP · tap JUMP again in the air to dive' : 'Move: arrow keys or W A S D · Jump: Space · Dive: Space again in the air'}</p>
            </div>
          )}
          {booth}
          <button type="button" className="wobble-full" onClick={() => (full ? leave() : void enter())} title={full ? 'Leave full screen' : 'Full screen'} aria-label={full ? 'Leave full screen' : 'Full screen'}>
            {full ? '✕' : '⛶'}
          </button>
        </div>
      </div>
    </div>
  );
}
