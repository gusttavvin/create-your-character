import { useEffect, useMemo, useState, type ReactNode } from 'react';
import Icon from '../../components/Icon';
import TileArt from '../../components/TileArt';
import { playBuzz, playTada } from '../../lib/sounds';
import { speak } from '../../lib/speech';
import { OutfitBooth, WobblerPreview } from './Scene';
import { BEHIND, COLORS, ITEMS, LEVELS, NEED, REWARDS, SLOTS, STARS, has, itemsOf, missionOf, standing, wearing, type Item, type Look, type Progress, type Question, type Slot } from './pass';

/**
 * The Wobble Pass on the screen: the pass and the missions on the game's first screen, the
 * wardrobe, the levels of the pass, and the word bonus after a round. What they show and the
 * rules are in pass.ts; pages/WobbleRun.tsx puts them where they go.
 */

export const Star = () => (
  <svg className="wobble-star" viewBox="0 0 24 24" aria-hidden>
    <path d="M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3L2.8 9.5l6.4-.9z" />
  </svg>
);

export const Stars = ({ n, plus }: { n: number; plus?: boolean }) => (
  <span className="wobble-stars">
    <Star />
    {plus ? '+' : ''}
    {n}
  </span>
);

const Bar = ({ into, of }: { into: number; of: number }) => (
  <span className="wobble-bar">
    <i style={{ width: `${Math.round((Math.min(into, of) / of) * 100)}%` }} />
  </span>
);

/* ------------------------------------------------------------------ pictures of the things */

export type Shots = Record<string, string>;
/** Taken once for as long as the page is open. */
const TAKEN: Shots = {};

/** The pictures of the things to wear, and the booth that takes them (to put on the page while it does). */
export function useShots(on: boolean): [Shots, ReactNode] {
  const [shots, setShots] = useState<Shots>(() => ({ ...TAKEN }));
  const todo = useMemo(() => ITEMS.filter((i) => !TAKEN[i.id]), []);
  const left = todo.some((i) => !shots[i.id]);
  const booth =
    on && left ? (
      <OutfitBooth
        things={todo}
        onShot={(id, picture) => {
          TAKEN[id] = picture;
          setShots((s) => ({ ...s, [id]: picture }));
        }}
      />
    ) : null;
  return [shots, booth];
}

/** A thing's picture (a plain round while it is not taken yet; an empty ring for nothing). */
function Thing({ id, shots }: { id: string; shots: Shots }) {
  return <span className={`wobble-thing${id ? '' : ' is-none'}`}>{id && shots[id] ? <img src={shots[id]} alt="" draggable={false} /> : null}</span>;
}

/* ------------------------------------------------------------------ the first screen */

/** The wobbler with the way to its wardrobe, and beside it the pass and the three missions. */
export function PassHome({ prog, shots, onOpen }: { prog: Progress; shots: Shots; onOpen: (view: 'wardrobe' | 'pass') => void }) {
  const at = standing(prog.stars);
  return (
    <div className="wobble-home">
      <div className="wobble-me">
        <div className="wobble-me-view">
          <WobblerPreview color={prog.look.color} wear={prog.look} />
        </div>
        <button type="button" className="btn btn-small" onClick={() => onOpen('wardrobe')}>
          <Icon name="shirt" />
          Wardrobe
        </button>
      </div>
      <div className="wobble-side">
        <button type="button" className="wobble-passcard" onClick={() => onOpen('pass')} title="See the whole pass">
          <span className="wobble-passcard-top">
            <b>Wobble Pass</b>
            <span>
              Level {at.level}/{LEVELS}
            </span>
            <Stars n={prog.stars} />
          </span>
          <Bar into={at.into} of={at.of} />
          <span className="wobble-passcard-next">
            {at.next ? (
              <>
                <Thing id={at.next.id} shots={shots} />
                <span>
                  {at.left} more {at.left === 1 ? 'star' : 'stars'} for <b>{at.next.a}</b>
                </span>
              </>
            ) : (
              <span>You have everything. Well done!</span>
            )}
          </span>
        </button>
        <div className="wobble-missions">
          <span className="wobble-label">Missions</span>
          {prog.missions.map((m) => {
            const def = missionOf(m.id);
            if (!def) return null;
            return (
              <button type="button" key={m.id} className="wobble-mission" onClick={() => speak(def.text)} title="Listen">
                <span className="wobble-mission-text">{def.text}</span>
                <Bar into={m.n} of={def.goal} />
                <span className="wobble-mission-n">
                  {m.n}/{def.goal}
                </span>
                <Stars n={def.stars} plus />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ the wardrobe */

type Tab = 'colour' | Slot;
const TABS: { tab: Tab; title: string }[] = [{ tab: 'colour', title: 'Colour' }, ...SLOTS.map((s) => ({ tab: s.slot as Tab, title: s.title }))];

function Top({ title, stars, onBack, children }: { title: string; stars: number; onBack: () => void; children?: ReactNode }) {
  return (
    <div className="wobble-top">
      <button type="button" className="btn btn-small" onClick={onBack}>
        <Icon name="back" />
        Back
      </button>
      <h2>{title}</h2>
      {children}
      <Stars n={stars} />
    </div>
  );
}

/** Choosing a colour and a thing for the head, the face and the body, each called by its name. */
export function Wardrobe({ prog, shots, onLook, onBack }: { prog: Progress; shots: Shots; onLook: (look: Look) => void; onBack: () => void }) {
  const [tab, setTab] = useState<Tab>('hat');
  /** A locked thing that was tapped: it shakes its head. */
  const [no, setNo] = useState('');
  const look = prog.look;
  const colour = COLORS.find((c) => c.hex === look.color)?.name ?? '';
  const sentence = `My wobbler is ${colour}. ${wearing(look)}`;

  useEffect(() => {
    if (!no) return;
    const t = setTimeout(() => setNo(''), 500);
    return () => clearTimeout(t);
  }, [no]);

  const choose = (slot: Slot, item: Item | null) => {
    if (item && !has(prog.stars, item)) {
      setNo(item.id);
      speak(`${item.name}. Level ${item.level}.`);
      return;
    }
    onLook({ ...look, [slot]: item?.id ?? '' });
    speak(item ? item.name : 'Nothing');
  };

  return (
    <div className="wobble-menu is-panel">
      <Top title="Wardrobe" stars={prog.stars} onBack={onBack} />
      <div className="wobble-home">
        <div className="wobble-me">
          <div className="wobble-me-view">
            <WobblerPreview color={look.color} wear={look} back={tab === 'body' && BEHIND.includes(look.body)} />
          </div>
        </div>
        <div className="wobble-side">
          <div className="wobble-tabs" role="tablist">
            {TABS.map((t) => (
              <button type="button" key={t.tab} role="tab" aria-selected={t.tab === tab} className={t.tab === tab ? 'is-on' : ''} onClick={() => setTab(t.tab)}>
                {t.title}
              </button>
            ))}
          </div>
          <div className="wobble-tiles">
            {tab === 'colour'
              ? COLORS.map((c) => (
                  <button
                    type="button"
                    key={c.hex}
                    className={`wobble-tile${c.hex === look.color ? ' is-on' : ''}`}
                    onClick={() => {
                      onLook({ ...look, color: c.hex });
                      speak(c.name);
                    }}
                  >
                    <span className="wobble-thing is-colour" style={{ background: c.hex }} />
                    <span className="wobble-tile-name">{c.name}</span>
                  </button>
                ))
              : [null, ...itemsOf(tab)].map((item) => {
                  const locked = !!item && !has(prog.stars, item);
                  const on = (item?.id ?? '') === look[tab];
                  return (
                    <button type="button" key={item?.id ?? 'none'} className={`wobble-tile${on ? ' is-on' : ''}${locked ? ' is-locked' : ''}${item && no === item.id ? ' is-no' : ''}`} onClick={() => choose(tab, item)}>
                      <Thing id={item?.id ?? ''} shots={shots} />
                      <span className="wobble-tile-name">{item?.name ?? 'nothing'}</span>
                      {locked && (
                        <span className="wobble-tile-lock">
                          <Icon name="lock" />
                          Level {item.level}
                        </span>
                      )}
                    </button>
                  );
                })}
          </div>
          <button type="button" className="wobble-say" onClick={() => speak(sentence)} title="Listen">
            <Icon name="sound" />
            {sentence}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ the levels of the pass */

/** Every level and what it opens: had, next, or still locked. A tap says its name. */
export function PassTrack({ prog, shots, onBack }: { prog: Progress; shots: Shots; onBack: () => void }) {
  const at = standing(prog.stars);
  return (
    <div className="wobble-menu is-panel">
      <Top title="Wobble Pass" stars={prog.stars} onBack={onBack}>
        <span className="wobble-top-note">
          {at.next ? (
            <>
              Level {at.level} · {at.left} more {at.left === 1 ? 'star' : 'stars'} for <b>{at.next.a}</b>
            </>
          ) : (
            'You have everything. Well done!'
          )}
        </span>
      </Top>
      <div className="wobble-track">
        {REWARDS.map((r) => {
          const state = r.level <= at.level ? 'is-had' : r.level === at.level + 1 ? 'is-next' : 'is-locked';
          return (
            <button type="button" key={r.id} className={`wobble-level ${state}`} onClick={() => speak(r.name)} title="Listen">
              <b className="wobble-level-no">{r.level}</b>
              <Thing id={r.id} shots={shots} />
              <span className="wobble-tile-name">{r.name}</span>
              <span className="wobble-level-state">
                {state === 'is-had' ? (
                  <Icon name="check" />
                ) : state === 'is-next' ? (
                  <Stars n={at.left} />
                ) : (
                  <>
                    <Icon name="lock" />
                    <Stars n={NEED[r.level - 1]} />
                  </>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <p className="wobble-how">
        Stars: play a round {STARS.out} · qualify {STARS.through} · win the crown {STARS.win} · a word right {STARS.word} · and the missions
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ the word bonus */

const NOTHING = { hat: '', face: '', body: '' };

/** After a round: one thing to name, three answers. Right gives stars; either way the answer is said. */
export function WordBonus({ q, onDone }: { q: Question; onDone: (right: boolean) => void }) {
  const [chosen, setChosen] = useState('');
  const right = chosen === q.answer;
  const worn = useMemo(() => (q.item ? { ...NOTHING, [q.item.slot]: q.item.id } : NOTHING), [q]);

  useEffect(() => {
    speak(q.hear ? `Listen. ${q.hear}.` : q.ask);
  }, [q]);

  useEffect(() => {
    if (!chosen) return;
    const t = setTimeout(() => onDone(right), 2300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen]);

  const choose = (key: string) => {
    if (chosen) return;
    setChosen(key);
    if (key === q.answer) {
      playTada();
      speak(`Yes! ${q.say}`);
    } else {
      playBuzz();
      speak(q.say);
    }
  };

  return (
    <div className="wobble-menu is-bonus">
      <div className="wobble-bonus-head">
        <span className="wobble-card-round">Word bonus</span>
        <Stars n={STARS.word} plus />
      </div>
      <h2>{q.ask}</h2>
      <div className="wobble-bonus">
        <div className="wobble-bonus-show">
          {q.art && <TileArt name={q.art} />}
          {q.color && <WobblerPreview color={q.color} wear={NOTHING} />}
          {q.item && <WobblerPreview color="#4fc3ff" wear={worn} back={BEHIND.includes(q.item.id)} />}
          {q.hear && (
            <button type="button" className="wobble-hear" onClick={() => speak(q.hear ?? '')} aria-label="Listen again">
              <Icon name="sound" />
            </button>
          )}
        </div>
        <div className={`wobble-answers${q.hear ? ' is-pictures' : ''}`}>
          {q.options.map((o) => (
            <button type="button" key={o.key} className={`wobble-answer${chosen && o.key === q.answer ? ' is-right' : ''}${chosen === o.key && !right ? ' is-wrong' : ''}`} disabled={!!chosen} onClick={() => choose(o.key)}>
              {o.art ? <TileArt name={o.art} /> : o.label}
            </button>
          ))}
        </div>
      </div>
      <p className={`wobble-bonus-say${chosen ? '' : ' is-waiting'}`}>
        {chosen ? (
          <>
            {right ? 'Yes! ' : ''}
            {q.say}
            {right && <Stars n={STARS.word} plus />}
          </>
        ) : (
          '.'
        )}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ what a game brought */

/** Under the result: the stars of this game, the missions it finished, and what the pass opened. */
export function Earnings({ stars, missions, things, level, shots, wearingNow, onWear }: { stars: number; missions: string[]; things: Item[]; level: number; shots: Shots; wearingNow: Look; onWear: (item: Item) => void }) {
  return (
    <div className="wobble-earned">
      <span className="wobble-earned-line">
        <Stars n={stars} plus />
        {stars === 1 ? 'star' : 'stars'}
        {missions.map((m) => (
          <span key={m} className="wobble-earned-mission">
            <Icon name="check" />
            {m}
          </span>
        ))}
      </span>
      {things.length > 0 && (
        <span className="wobble-new">
          <b>Level {level}! New:</b>
          {/* (the last three, when a game opened more: the rest are in the wardrobe) */}
          {things.slice(-3).map((t) => (
            <button type="button" key={t.id} className={wearingNow[t.slot] === t.id ? 'is-on' : ''} onClick={() => onWear(t)} title="Wear it">
              <Thing id={t.id} shots={shots} />
              {t.name}
            </button>
          ))}
        </span>
      )}
    </div>
  );
}
