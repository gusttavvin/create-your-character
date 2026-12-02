import { supabase } from './supabase';

/**
 * What a teacher makes for her games is kept in her account, whatever computer she is at: the
 * memory game's packs and pictures, her quiz boards, her Don't Say It! cards, her Would You
 * Rather questions and the wheel's class list.
 *
 * (It was kept on the computer alone, from before there were accounts: with the same account
 * on another computer, or in another browser, everything was back as the site comes. "Tem que
 * ficar guardado na conta, e não no computador.")
 *
 * The games still read and write the computer's own storage, as they always did; this keeps
 * that storage and the account the same:
 *  - when a teacher logs in (`syncAtLogin`), what her account keeps comes down to the
 *    computer, and what was made on this computer and is not in the account yet goes up;
 *  - while she is logged in (`pushChanged`, every second or so), what she changes goes up.
 * Nothing here is React: Layout.tsx runs it. Both take the storage and the account as
 * arguments, so they can be tried without either.
 */
export const KEYS = {
  'memory-packs': 'funny-games:memory-packs',
  'quiz-boards': 'funny-games:quiz-my-boards',
  'taboo-cards': 'funny-games:taboo-cards',
  'wyr-questions': 'funny-games:wyr-mine',
  'wheel-names': 'funny-games:wheel-names',
} as const;
export type Kind = keyof typeof KEYS;
const KINDS = Object.keys(KEYS) as Kind[];

/** The names the wheel comes with: a list still like this is nobody's class. */
export const WHEEL_SAMPLE = ['Ana', 'Beatriz', 'Caio', 'Davi', 'Elisa', 'Felipe', 'Giovana', 'Heitor'];

/** Whose things are on this computer (an account's id), once they have been matched with an account. */
const OWNER = 'funny-games:cloud-owner';
/** For each kind: the mark of the text last known to be the same here and in the account. */
const SYNCED = 'funny-games:cloud-synced:';
/** For each kind: when the account's copy was kept, as last seen from this computer. */
const SEEN = 'funny-games:cloud-seen:';

/** One kind as the account keeps it. */
export interface Kept {
  data: unknown;
  /** When it was kept. */
  at: string;
}

export interface Account {
  /** Everything the account keeps, or null when it cannot be reached (or has nowhere to keep it yet). */
  load(): Promise<Partial<Record<Kind, Kept>> | null>;
  /** Keeps one kind: the time it was kept at, or null if it was not. */
  save(kind: Kind, data: unknown): Promise<string | null>;
}

/** The little of a Storage that is used. */
export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** A short mark of a text: two texts with the same mark are the same text. */
function mark(text: string) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return `${text.length}:${(h >>> 0).toString(36)}`;
}

/** Nothing made: no text, an empty list, an empty writing, or the wheel's own sample names. */
function isEmpty(kind: Kind, text: string | null) {
  if (text === null || text === '' || text === '[]' || text === '""' || text === 'null') return true;
  return kind === 'wheel-names' && text === JSON.stringify(WHEEL_SAMPLE);
}

function parsed(text: string | null): unknown {
  if (text === null) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const hasId = (v: unknown): v is { id: string } => typeof v === 'object' && v !== null && typeof (v as { id?: unknown }).id === 'string';

/**
 * Two copies made apart, put together: everything of the first, and what only the second has
 * (a pack or a board by its id, a card or a question by its line). A class list is not mixed
 * with another: the first, if it has one.
 */
function merged(first: unknown, second: unknown): unknown {
  if (Array.isArray(first) && Array.isArray(second)) {
    if (first.every(hasId) && second.every(hasId)) {
      const ids = new Set(first.map((x) => x.id));
      return [...first, ...second.filter((x) => !ids.has(x.id))];
    }
    return first.length ? first : second;
  }
  if (typeof first === 'string' && typeof second === 'string') {
    const have = new Set(first.split('\n').map((l) => l.trim()));
    const more = second.split('\n').filter((l) => l.trim() && !have.has(l.trim()));
    return more.length ? [first.trimEnd(), ...more].filter(Boolean).join('\n') : first;
  }
  return first ?? second;
}

/** A kind's text as it is compared: every way of having made nothing is the same nothing. */
const plainOf = (kind: Kind, text: string | null) => (isEmpty(kind, text) ? '' : (text as string));

/**
 * A teacher has logged in: her account and this computer are made the same. Says whether the
 * account was reached at all, whether anything on the computer changed (the pages then read it
 * again), and whether the account took everything sent to it.
 */
export async function syncAtLogin(userId: string, store: Store, account: Account): Promise<{ reached: boolean; changed: boolean; ok: boolean }> {
  const kept = await account.load();
  if (!kept) return { reached: false, changed: false, ok: false };
  const owner = store.getItem(OWNER);
  const mine = owner === userId;
  let changed = false;
  let ok = true;
  for (const kind of KINDS) {
    const key = KEYS[kind];
    const local = store.getItem(key);
    const there = kept[kind];
    const thereText = there && there.data !== null && there.data !== undefined ? JSON.stringify(there.data) : null;
    const localEmpty = isEmpty(kind, local);
    // (an empty list, or the wheel's sample names, kept by a computer where nothing was made)
    const thereEmpty = isEmpty(kind, thereText);
    const synced = store.getItem(SYNCED + kind);
    // made here and not known to be in the account
    const dirty = synced === null ? !localEmpty : mark(plainOf(kind, local)) !== synced;
    let next = local;
    let push = false;
    if (owner !== null && !mine) {
      // another account's things are on this computer: this account's own take their place
      next = thereText;
    } else if (!there) {
      // the account has none yet: what is on this computer goes up
      push = !localEmpty;
    } else if (!dirty) {
      // nothing new here: the account's, as it may have been changed somewhere else
      next = thereText;
    } else if (thereEmpty || (mine && store.getItem(SEEN + kind) === there.at)) {
      // made here, and the account has nothing (or is as this computer last saw it): this
      // computer's goes up. (Nothing never takes the place of something.)
      push = true;
    } else {
      // changed in both places (or made here before accounts kept anything): both are kept.
      // On her own computer what is here comes first; on one never matched, the account's.
      const both = mine ? merged(parsed(local), there.data) : merged(there.data, parsed(local));
      next = both === null || both === undefined ? null : JSON.stringify(both);
      push = next !== thereText;
    }
    if (next !== local) {
      if (next === null) store.removeItem(key);
      else store.setItem(key, next);
      changed = true;
    }
    if (push) {
      const at = await account.save(kind, parsed(next));
      if (at) {
        store.setItem(SYNCED + kind, mark(plainOf(kind, next)));
        store.setItem(SEEN + kind, at);
      } else ok = false;
    } else {
      store.setItem(SYNCED + kind, mark(plainOf(kind, next)));
      if (there) store.setItem(SEEN + kind, there.at);
      else store.removeItem(SEEN + kind);
    }
  }
  store.setItem(OWNER, userId);
  return { reached: true, changed, ok };
}

/**
 * What changed on the computer since it was last the same as the account goes up. A change is
 * sent the second time it is seen unchanged (`waiting` remembers the first), so a word being
 * typed is not sent letter by letter. Nothing is sent for nothing: an empty list a page wrote
 * for itself, or the wheel's sample names.
 */
export async function pushChanged(store: Store, account: Account, waiting: Map<Kind, string>): Promise<'same' | 'waiting' | 'saved' | 'failed'> {
  let result: 'same' | 'waiting' | 'saved' | 'failed' = 'same';
  for (const kind of KINDS) {
    const local = store.getItem(KEYS[kind]);
    const now = mark(plainOf(kind, local));
    if (now === (store.getItem(SYNCED + kind) ?? mark(''))) {
      waiting.delete(kind);
      continue;
    }
    if (waiting.get(kind) !== now) {
      waiting.set(kind, now);
      if (result === 'same') result = 'waiting';
      continue;
    }
    const at = await account.save(kind, parsed(local));
    if (at) {
      store.setItem(SYNCED + kind, now);
      store.setItem(SEEN + kind, at);
      waiting.delete(kind);
      if (result !== 'failed') result = 'saved';
    } else result = 'failed';
  }
  return result;
}

/** A teacher's account, in the site's own database (the table `teacher_content`: supabase/schema.sql). */
export function accountOf(userId: string): Account | null {
  const db = supabase;
  if (!db) return null;
  return {
    async load() {
      const { data, error } = await db.from('teacher_content').select('kind, data, updated_at').eq('owner', userId);
      if (error) {
        console.warn('account content not loaded:', error.message);
        return null;
      }
      const out: Partial<Record<Kind, Kept>> = {};
      for (const row of data ?? []) if (row.kind in KEYS) out[row.kind as Kind] = { data: row.data, at: String(row.updated_at) };
      return out;
    },
    async save(kind, data) {
      const { data: row, error } = await db
        .from('teacher_content')
        .upsert({ owner: userId, kind, data, updated_at: new Date().toISOString() }, { onConflict: 'owner,kind' })
        .select('updated_at')
        .single();
      if (error) {
        console.warn('account content not kept:', error.message);
        return null;
      }
      return String(row.updated_at);
    },
  };
}
