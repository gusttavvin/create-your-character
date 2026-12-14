import type { ArtName } from '../../components/TileArt';
import { supabase } from '../../lib/supabase';

/**
 * The Wobble Pass: what a player earns by playing Wobble Run, and what it opens.
 *
 * Playing gives stars; stars raise the pass a level at a time, and each level opens a thing to
 * wear, called by its English name (a party hat, sunglasses, a cape). Three missions at a time,
 * each an order in English (Jump 20 times), give more stars; so does the word bonus after every
 * round: a picture, a colour, a thing worn or a word heard, and three answers to choose from.
 * Nothing is bought: it is all earned by playing and by knowing the words.
 *
 * This file is the rules and what is kept; the wardrobe, the pass and the bonus are drawn by
 * pages/WobbleRun.tsx, and the things themselves by Outfit.tsx.
 */

/* ------------------------------------------------------------------ what a wobbler wears */

export type Slot = 'hat' | 'face' | 'body';

/** One thing in each place ('' is nothing there). */
export interface Wear {
  hat: string;
  face: string;
  body: string;
}

export interface Look extends Wear {
  color: string;
}

export interface Item {
  id: string;
  slot: Slot;
  /** Its name, and its name as said in a sentence: "a party hat", "glasses". */
  name: string;
  a: string;
  /** The level of the pass that opens it (0: everybody's from the start). */
  level: number;
}

export const SLOTS: { slot: Slot; title: string }[] = [
  { slot: 'hat', title: 'Head' },
  { slot: 'face', title: 'Face' },
  { slot: 'body', title: 'Body' },
];

/** The colours a wobbler can be, each with the word for it. */
export const COLORS = [
  { hex: '#ff6b4a', name: 'red' },
  { hex: '#ffc23d', name: 'yellow' },
  { hex: '#2ec4a6', name: 'green' },
  { hex: '#4fc3ff', name: 'blue' },
  { hex: '#b69ce0', name: 'purple' },
  { hex: '#ff8fc7', name: 'pink' },
  { hex: '#7ed957', name: 'light green' },
  { hex: '#ff8a2a', name: 'orange' },
];

const FREE: Item[] = [
  { id: 'antenna', slot: 'hat', name: 'antenna', a: 'an antenna', level: 0 },
  { id: 'cap', slot: 'hat', name: 'cap', a: 'a cap', level: 0 },
  { id: 'horn', slot: 'hat', name: 'horn', a: 'a horn', level: 0 },
  { id: 'headband', slot: 'hat', name: 'headband', a: 'a headband', level: 0 },
];

/** What the pass opens, a level each, in this order (a head, a face and a body thing in turn). */
const PASS: [id: string, slot: Slot, name: string, a: string][] = [
  ['party', 'hat', 'party hat', 'a party hat'],
  ['glasses', 'face', 'glasses', 'glasses'],
  ['scarf', 'body', 'scarf', 'a scarf'],
  ['bunny', 'hat', 'bunny ears', 'bunny ears'],
  ['nose', 'face', 'red nose', 'a red nose'],
  ['backpack', 'body', 'backpack', 'a backpack'],
  ['cowboy', 'hat', 'cowboy hat', 'a cowboy hat'],
  ['moustache', 'face', 'moustache', 'a moustache'],
  ['bowtie', 'body', 'bow tie', 'a bow tie'],
  ['chef', 'hat', 'chef hat', 'a chef hat'],
  ['sunglasses', 'face', 'sunglasses', 'sunglasses'],
  ['cape', 'body', 'cape', 'a cape'],
  ['cat', 'hat', 'cat ears', 'cat ears'],
  ['tail', 'body', 'tail', 'a tail'],
  ['wizard', 'hat', 'wizard hat', 'a wizard hat'],
  ['eyepatch', 'face', 'eye patch', 'an eye patch'],
  ['pirate', 'hat', 'pirate hat', 'a pirate hat'],
  ['wings', 'body', 'wings', 'wings'],
  ['tophat', 'hat', 'top hat', 'a top hat'],
  ['headphones', 'hat', 'headphones', 'headphones'],
  ['crown', 'hat', 'crown', 'a crown'],
];

/** Worn on its back: seen from behind. */
export const BEHIND = ['backpack', 'cape', 'wings', 'tail'];

export const REWARDS: Item[] = PASS.map(([id, slot, name, a], i) => ({ id, slot, name, a, level: i + 1 }));
export const ITEMS: Item[] = [...FREE, ...REWARDS];
const BY_ID = new Map(ITEMS.map((i) => [i.id, i]));
export const itemOf = (id: string) => BY_ID.get(id);
export const itemsOf = (slot: Slot) => ITEMS.filter((i) => i.slot === slot);

/** "It is wearing a party hat, glasses and a cape." */
export function wearing(w: Wear) {
  const worn = [w.hat, w.face, w.body].map((id) => itemOf(id)?.a).filter((a): a is string => !!a);
  if (!worn.length) return 'It is not wearing anything.';
  return `It is wearing ${worn.length > 1 ? `${worn.slice(0, -1).join(', ')} and ${worn[worn.length - 1]}` : worn[0]}.`;
}

/** What the bots wear: any of it (the player sees what there is to earn, and hears its name later). */
export function botWear(): Wear {
  const any = (slot: Slot, chance: number) => {
    const all = itemsOf(slot);
    return Math.random() < chance ? all[Math.floor(Math.random() * all.length)].id : '';
  };
  return { hat: any('hat', 0.75), face: any('face', 0.22), body: any('body', 0.22) };
}

/* ------------------------------------------------------------------ stars and levels */

/** The stars a round gives: fallen or too slow, through to the next, and the crown. */
export const STARS = { out: 2, through: 4, win: 12, word: 2 };

/** The stars each level costs: the first is had in one game, whatever happens in it. */
const COST = [2, 4, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 15];
export const LEVELS = COST.length;
/** All the stars it takes to be at each level (NEED[0] is level 1). */
export const NEED = COST.map((_, i) => COST.slice(0, i + 1).reduce((a, b) => a + b, 0));

export const levelOf = (stars: number) => NEED.filter((n) => stars >= n).length;
export const has = (stars: number, item: Item) => item.level <= levelOf(stars);

/** Where the pass stands: the level, and how far along to the next one. */
export function standing(stars: number) {
  const level = levelOf(stars);
  if (level >= LEVELS) return { level, next: null, into: 1, of: 1, left: 0 };
  const from = level ? NEED[level - 1] : 0;
  return { level, next: REWARDS[level], into: stars - from, of: NEED[level] - from, left: NEED[level] - stars };
}

/* ------------------------------------------------------------------ missions */

/** What is counted for the missions: jumps and dives in a round, rounds, games, answers. */
export type Count = 'jump' | 'dive' | 'play' | 'qualify' | 'word' | 'top3' | 'final' | 'win';
export type Tally = Partial<Record<Count, number>>;

export interface Mission {
  id: string;
  /** The order, in English: a verb first. */
  text: string;
  count: Count;
  goal: number;
  stars: number;
}

/** Handed out in this order, three at a time, and round again. */
export const MISSIONS: Mission[] = [
  { id: 'jump-20', text: 'Jump 20 times', count: 'jump', goal: 20, stars: 4 },
  { id: 'play-2', text: 'Play 2 games', count: 'play', goal: 2, stars: 3 },
  { id: 'word-3', text: 'Get 3 words right', count: 'word', goal: 3, stars: 5 },
  { id: 'dive-6', text: 'Dive 6 times', count: 'dive', goal: 6, stars: 4 },
  { id: 'qualify-2', text: 'Qualify 2 times', count: 'qualify', goal: 2, stars: 5 },
  { id: 'top3-1', text: 'Finish a round in the top 3', count: 'top3', goal: 1, stars: 5 },
  { id: 'jump-50', text: 'Jump 50 times', count: 'jump', goal: 50, stars: 6 },
  { id: 'final-1', text: 'Reach the final round', count: 'final', goal: 1, stars: 6 },
  { id: 'word-8', text: 'Get 8 words right', count: 'word', goal: 8, stars: 8 },
  { id: 'dive-15', text: 'Dive 15 times', count: 'dive', goal: 15, stars: 6 },
  { id: 'play-5', text: 'Play 5 games', count: 'play', goal: 5, stars: 5 },
  { id: 'qualify-5', text: 'Qualify 5 times', count: 'qualify', goal: 5, stars: 8 },
  { id: 'win-1', text: 'Win the crown', count: 'win', goal: 1, stars: 10 },
];
const MISSION = new Map(MISSIONS.map((m) => [m.id, m]));
export const missionOf = (id: string) => MISSION.get(id);

/* ------------------------------------------------------------------ what is kept */

export interface Progress {
  /** All the stars ever earned: the pass only goes up. */
  stars: number;
  look: Look;
  /** The three missions in hand, and how far each is. */
  missions: { id: string; n: number }[];
  /** Which of MISSIONS is handed out next. */
  next: number;
  /** The level the player has been told about (what is above it is shown as new). */
  told: number;
  /** When it last changed. */
  at: number;
}

const KEY = 'funny-games:wobble-pass';
/** The colour and hat chosen before there was a pass. */
const OLD_LOOK = 'wobble-look';
const OLD_HATS = ['', 'antenna', 'cap', 'horn', 'headband'];

function fresh(): Progress {
  return { stars: 0, look: { color: COLORS[0].hex, hat: 'antenna', face: '', body: '' }, missions: MISSIONS.slice(0, 3).map((m) => ({ id: m.id, n: 0 })), next: 3, told: 0, at: 0 };
}

/** What was read, made whole: nothing unknown, nothing worn that is not yet earned, three missions. */
function whole(raw: unknown): Progress {
  const p = fresh();
  if (!raw || typeof raw !== 'object') return p;
  const r = raw as Partial<Progress>;
  if (typeof r.stars === 'number' && r.stars > 0) p.stars = Math.floor(r.stars);
  if (typeof r.next === 'number' && r.next >= 0) p.next = Math.floor(r.next) % MISSIONS.length;
  if (typeof r.told === 'number') p.told = Math.max(0, Math.min(levelOf(p.stars), Math.floor(r.told)));
  if (typeof r.at === 'number') p.at = r.at;
  const l = r.look;
  if (l && typeof l === 'object') {
    if (COLORS.some((c) => c.hex === l.color)) p.look.color = l.color;
    for (const { slot } of SLOTS) {
      const item = itemOf(String(l[slot] ?? ''));
      p.look[slot] = item && item.slot === slot && has(p.stars, item) ? item.id : '';
    }
  }
  if (Array.isArray(r.missions)) {
    const kept: Progress['missions'] = [];
    for (const m of r.missions) {
      const def = m && missionOf(m.id);
      if (def && !kept.some((k) => k.id === def.id)) kept.push({ id: def.id, n: Math.max(0, Math.min(def.goal - 1, Math.floor(Number(m.n) || 0))) });
    }
    while (kept.length < 3) kept.push({ id: draw(p, kept).id, n: 0 });
    p.missions = kept.slice(0, 3);
  }
  return p;
}

/** The next mission to hand out: not one already in hand. */
function draw(p: Progress, inHand: { id: string }[]): Mission {
  for (let i = 0; i < MISSIONS.length; i++) {
    const m = MISSIONS[p.next];
    p.next = (p.next + 1) % MISSIONS.length;
    if (!inHand.some((k) => k.id === m.id)) return m;
  }
  return MISSIONS[0];
}

const keyOf = (owner: string) => `${KEY}:${owner}`;

/** What this player (an account, or 'guest') has, as kept in this browser. */
export function loadProgress(owner: string): Progress {
  try {
    const kept = localStorage.getItem(keyOf(owner));
    if (kept) return whole(JSON.parse(kept));
    // (the colour and the hat chosen before the pass: the wobbler stays as it was)
    const old = JSON.parse(localStorage.getItem(OLD_LOOK) ?? 'null');
    if (old) return whole({ look: { color: old.color, hat: OLD_HATS[old.hat] ?? '' } });
  } catch {
    /* nothing kept, or not to be read */
  }
  return fresh();
}

export function saveProgress(owner: string, p: Progress) {
  try {
    localStorage.setItem(keyOf(owner), JSON.stringify(p));
  } catch {
    /* not kept */
  }
}

/** What a round, or an answer, brought: the stars, and the missions it finished. */
export interface Earned {
  stars: number;
  missions: Mission[];
}

/**
 * Stars and counts added to what a player has. A mission that reaches its goal gives its stars
 * and leaves its place to the next one (which starts from nothing).
 */
export function earn(p: Progress, stars: number, tally: Tally): { now: Progress; earned: Earned } {
  const now: Progress = { ...p, look: { ...p.look }, missions: p.missions.map((m) => ({ ...m })), at: Date.now() };
  const done: Mission[] = [];
  let total = stars;
  now.missions = now.missions.map((m) => {
    const def = missionOf(m.id);
    if (!def) return m;
    const n = m.n + (tally[def.count] ?? 0);
    if (n < def.goal) return { id: m.id, n };
    done.push(def);
    total += def.stars;
    return { id: '', n: 0 };
  });
  for (const m of now.missions) if (!m.id) m.id = draw(now, now.missions).id;
  now.stars += total;
  return { now, earned: { stars: total, missions: done } };
}

/** The things opened since the player was last told. */
export const newThings = (p: Progress) => REWARDS.filter((r) => r.level > p.told && r.level <= levelOf(p.stars));

/* ------------------------------------------------------------------ the word bonus */

/** The pictures there are (components/TileArt.tsx), each with its word. */
const PICTURES: { art: ArtName; word: string; a: string }[] = [
  { art: 'fish', word: 'fish', a: 'a fish' },
  { art: 'pig', word: 'pig', a: 'a pig' },
  { art: 'lion', word: 'lion', a: 'a lion' },
  { art: 'apple', word: 'apple', a: 'an apple' },
  { art: 'pencil', word: 'pencil', a: 'a pencil' },
  { art: 'teddy', word: 'teddy bear', a: 'a teddy bear' },
  { art: 'pizza', word: 'pizza', a: 'a pizza' },
  { art: 'ball', word: 'ball', a: 'a ball' },
  { art: 'dog', word: 'dog', a: 'a dog' },
  { art: 'backpack', word: 'backpack', a: 'a backpack' },
  { art: 'book', word: 'book', a: 'a book' },
  { art: 'wand', word: 'magic wand', a: 'a magic wand' },
];

/** Colours nobody mixes up (a wobbler's own orange and red are too close to ask about). */
const QUIZ_COLORS = [
  { hex: '#e53935', name: 'red' },
  { hex: '#ffd23d', name: 'yellow' },
  { hex: '#3fae4a', name: 'green' },
  { hex: '#2f80ed', name: 'blue' },
  { hex: '#8e4fd0', name: 'purple' },
  { hex: '#ff7eb6', name: 'pink' },
  { hex: '#ff8a2a', name: 'orange' },
  { hex: '#8a5a35', name: 'brown' },
  { hex: '#ffffff', name: 'white' },
  { hex: '#34303d', name: 'black' },
];

export interface Option {
  key: string;
  /** A word to read, or a picture to look at. */
  label?: string;
  art?: ArtName;
}

export interface Question {
  /** Not asked twice in a game. */
  id: string;
  ask: string;
  /** What is shown to be named: a picture, a wobbler of a colour, a wobbler wearing a thing; or a word only heard. */
  art?: ArtName;
  color?: string;
  item?: Item;
  hear?: string;
  options: Option[];
  answer: string;
  /** Said and written once it is answered. */
  say: string;
}

const pick = <T,>(all: T[]) => all[Math.floor(Math.random() * all.length)];
const mixed = <T,>(all: T[]) => [...all].sort(() => Math.random() - 0.5);
/** The right one and two others, in any order. */
const three = <T,>(right: T, all: T[]) => mixed([right, ...mixed(all.filter((x) => x !== right)).slice(0, 2)]);

/** A question for after a round: one not yet asked in this game. */
export function drawQuestion(asked: string[]): Question {
  for (let i = 0; ; i++) {
    const q = [picture, colour, worn, heard][Math.floor(Math.random() * 4)]();
    if (!asked.includes(q.id) || i > 20) return q;
  }
}

function picture(): Question {
  const p = pick(PICTURES);
  return { id: `picture-${p.art}`, ask: 'What is it?', art: p.art, options: three(p, PICTURES).map((o) => ({ key: o.art, label: o.word })), answer: p.art, say: `It's ${p.a}.` };
}

function colour(): Question {
  const c = pick(QUIZ_COLORS);
  return { id: `colour-${c.name}`, ask: 'What colour is this wobbler?', color: c.hex, options: three(c, QUIZ_COLORS).map((o) => ({ key: o.name, label: o.name })), answer: c.name, say: `It's ${c.name}.` };
}

function worn(): Question {
  const item = pick(ITEMS);
  // (three things of the same place: a hat among hats)
  const same = itemsOf(item.slot);
  return { id: `worn-${item.id}`, ask: 'What is this wobbler wearing?', item, options: three(item, same).map((o) => ({ key: o.id, label: o.a })), answer: item.id, say: `It's wearing ${item.a}.` };
}

function heard(): Question {
  const p = pick(PICTURES);
  return { id: `heard-${p.art}`, ask: 'Listen and tap the picture', hear: p.word, options: three(p, PICTURES).map((o) => ({ key: o.art, art: o.art })), answer: p.art, say: `${p.word[0].toUpperCase()}${p.word.slice(1)}!` };
}

/* ------------------------------------------------------------------ in the account */

/**
 * A player with an account has the pass in the account too, to find it on another computer or
 * phone: one row of the table that keeps what belongs to an account (`teacher_content`, which
 * anybody signed in may use for their own rows; lib/cloud.ts, which looks after the teacher's
 * things there, does not touch this kind). The browser's copy is what the game plays from.
 */
const KIND = 'wobble-pass';

/** Of two copies, the one that is further on (the pass only goes up); if level, the later. */
export function further(a: Progress, b: Progress) {
  return b.stars > a.stars || (b.stars === a.stars && b.at > a.at) ? b : a;
}

/** The account's copy (null: none yet, or the account was not reached). */
export async function loadAccount(userId: string): Promise<Progress | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.from('teacher_content').select('data').eq('owner', userId).eq('kind', KIND).maybeSingle();
    if (error || !data?.data) return null;
    return whole(data.data);
  } catch {
    return null;
  }
}

export async function saveAccount(userId: string, p: Progress) {
  if (!supabase) return;
  try {
    await supabase.from('teacher_content').upsert({ owner: userId, kind: KIND, data: p, updated_at: new Date().toISOString() }, { onConflict: 'owner,kind' });
  } catch {
    /* not reached: the browser has it, and the next save tries again */
  }
}
