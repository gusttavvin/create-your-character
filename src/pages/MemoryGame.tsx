import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { MemoryItem } from '../games/memory/decks';
import { centreSavedPictures, packsFor, type Pack } from '../games/memory/packs';
import { useCanMake } from '../lib/auth';
import PictureCredits from '../games/memory/Credits';
import ItemPicture from '../games/memory/ItemPicture';
import PackArt, { MatchArt } from '../games/memory/PackArt';
import PickList from '../components/PickList';
import Icon from '../components/Icon';
import { speak } from '../lib/speech';
import { playClick, playPop, playTada } from '../lib/sounds';
import { burstConfetti } from '../lib/confetti';

/** The teacher picks how many pairs to look for. */
const PAIR_CHOICES = [3, 4, 5, 6, 7, 8, 9, 10];
const DEFAULT_PAIRS = 6;

/** Words are stored in lower case and shown with a capital, the way a child writes them. */
function caps(word: string) {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

type Mode = 'pictures' | 'words';

/** How long two cards that do not match stay face up. */
const MISS_SHOW_MS = 2000;

/** Room left round the board when only the cards are on the screen, and between cards. */
const FOCUS_EDGE = 24;
const FOCUS_GAP = 14;

/**
 * How many columns make the cards biggest on a screen of that size, and how wide the board
 * is then. Cards are three wide to four tall; a projector screen is wide, so it often takes
 * more columns than the page does.
 */
function focusFit(count: number, width: number, height: number) {
  const w = width - FOCUS_EDGE * 2,
    h = height - FOCUS_EDGE * 2;
  let best = { cols: 4, card: 0 };
  for (let cols = 2; cols <= 10; cols++) {
    const rows = Math.ceil(count / cols);
    const card = Math.min((w - (cols - 1) * FOCUS_GAP) / cols, ((h - (rows - 1) * FOCUS_GAP) / rows) * 0.75);
    if (card > best.card) best = { cols, card };
  }
  return { cols: best.cols, width: best.cols * best.card + (best.cols - 1) * FOCUS_GAP };
}

interface Card {
  /** Unique per card. */
  key: string;
  /** Which pair it belongs to. */
  pair: number;
  item: MemoryItem;
  /** In "picture & word" a card shows one or the other. */
  face: 'picture' | 'word';
}

function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function deal(decks: Pack[], deckId: string, pairs: number, mode: Mode): Card[] {
  const deck = decks.find((d) => d.id === deckId) ?? decks[0];
  const chosen = shuffle(deck.items).slice(0, pairs);
  const cards: Card[] = [];
  chosen.forEach((item, pair) => {
    if (mode === 'words') {
      cards.push({ key: `${pair}-p`, pair, item, face: 'picture' });
      cards.push({ key: `${pair}-w`, pair, item, face: 'word' });
    } else {
      cards.push({ key: `${pair}-a`, pair, item, face: 'picture' });
      cards.push({ key: `${pair}-b`, pair, item, face: 'picture' });
    }
  });
  return shuffle(cards);
}

/**
 * Memory, with a pack of pictures and the English word on every card.
 *
 * Two cards are turned over at a time. A pair that matches stays up and the word is
 * read aloud, so the class hears it each time it is found; a pair that does not match
 * turns back. "Picture & word" deals one picture and one word per pair, which asks the
 * child to read as well as remember.
 *
 * "Play" deals a new game and shows nothing but the cards, as big as the page allows, so the
 * class looks at the game only. Clara asked for it; the ✕ in the corner, or Esc, brings the
 * page back. It stays inside the site's page: she did not want the computer's whole screen
 * taken over (full screen), which it first did.
 */
export default function MemoryGame() {
  // the packs the game ships with, plus anything the teacher wrote in the words page
  // (a student or a guest: only the ones it ships with, and no words page)
  const canMake = useCanMake();
  const [decks, setDecks] = useState<Pack[]>(() => packsFor(canMake));
  const [deckId, setDeckId] = useState(decks[0].id);
  const [pairs, setPairs] = useState(DEFAULT_PAIRS);
  const [mode, setMode] = useState<Mode>('pictures');
  const [cards, setCards] = useState<Card[]>(() => deal(packsFor(canMake), packsFor(canMake)[0].id, DEFAULT_PAIRS, 'pictures'));
  const [up, setUp] = useState<string[]>([]);
  const [found, setFound] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [busy, setBusy] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  /** Only the cards on the screen. */
  const [focus, setFocus] = useState(false);
  const [screen, setScreen] = useState({ width: window.innerWidth, height: window.innerHeight });

  const deck = decks.find((d) => d.id === deckId) ?? decks[0];
  const won = found.length > 0 && found.length === cards.length / 2;

  const start = useCallback(
    (nextDeck = deckId, nextPairs = pairs, nextMode = mode) => {
      window.clearTimeout(timer.current);
      setCards(deal(decks, nextDeck, nextPairs, nextMode));
      setUp([]);
      setFound([]);
      setMoves(0);
      setBusy(false);
    },
    [decks, deckId, pairs, mode],
  );

  useEffect(() => () => window.clearTimeout(timer.current), []);

  // pictures chosen before they were centred are centred now; the event below reloads them
  useEffect(() => {
    void centreSavedPictures();
  }, []);

  // who is playing became known (the account loads a moment after the page): their packs, dealt anew
  const dealtFor = useRef(canMake);
  useEffect(() => {
    if (dealtFor.current === canMake) return;
    dealtFor.current = canMake;
    const next = packsFor(canMake);
    window.clearTimeout(timer.current);
    setDecks(next);
    setDeckId(next[0].id);
    setCards(deal(next, next[0].id, pairs, mode));
    setUp([]);
    setFound([]);
    setMoves(0);
    setBusy(false);
  }, [canMake, pairs, mode]);

  // a pack saved in the words page shows up here without reloading the site
  useEffect(() => {
    const refresh = () => setDecks(packsFor(canMake));
    window.addEventListener('funny-games:packs', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('funny-games:packs', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [canMake]);

  useEffect(() => {
    if (!won) return;
    playTada();
    burstConfetti();
  }, [won]);

  // while only the cards show: follow the size of the page, and leave on Esc
  useEffect(() => {
    if (!focus) return;
    const resize = () => setScreen({ width: window.innerWidth, height: window.innerHeight });
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setFocus(false);
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', key);
    };
  }, [focus]);

  const play = () => {
    playClick();
    start();
    setFocus(true);
  };

  const choose = (d: Pack) => {
    setDeckId(d.id);
    start(d.id, Math.min(pairs, d.items.length), mode);
    setPairs((n) => Math.min(n, d.items.length));
  };

  // how many pairs: up and down the numbers this pack has cards for
  const choices = PAIR_CHOICES.filter((n) => n <= deck.items.length);
  const step = (by: number) => {
    const next = choices[choices.indexOf(pairs) + by];
    if (next === undefined) return;
    playClick();
    setPairs(next);
    start(deckId, next, mode);
  };

  const flip = (card: Card) => {
    if (busy || up.includes(card.key) || found.includes(card.pair)) return;
    playClick();
    const next = [...up, card.key];
    setUp(next);
    if (next.length < 2) return;

    setMoves((m) => m + 1);
    const [a, b] = next.map((k) => cards.find((c) => c.key === k)!);
    if (a.pair === b.pair) {
      playPop();
      speak(a.item.word);
      setFound((f) => [...f, a.pair]);
      setUp([]);
      return;
    }
    // a miss: both cards stay up long enough for the class to read them and remember where they
    // are, then turn back (after 0.9 s, Clara found they turned too fast)
    setBusy(true);
    timer.current = window.setTimeout(() => {
      setUp([]);
      setBusy(false);
    }, MISS_SHOW_MS);
  };

  const columns = useMemo(() => (cards.length <= 12 ? 4 : cards.length <= 16 ? 4 : 5), [cards.length]);
  const fit = useMemo(
    () => (focus ? focusFit(cards.length, screen.width, screen.height) : null),
    [focus, cards.length, screen],
  );

  const board = (
    <div
      className="memory-board"
      style={
        fit
          ? { ['--cols' as string]: fit.cols, ['--gap' as string]: `${FOCUS_GAP}px`, maxWidth: fit.width }
          : { ['--cols' as string]: columns }
      }
    >
      {cards.map((card, place) => {
        const isUp = up.includes(card.key) || found.includes(card.pair);
        const isFound = found.includes(card.pair);
        // the pack as it is now, so a picture changed or centred since the deal shows up
        const item = deck.items.find((i) => i.word === card.item.word) ?? card.item;
        return (
          <button
            key={card.key}
            type="button"
            className={`mcard${isUp ? ' is-up' : ''}${isFound ? ' is-found' : ''}`}
            onClick={() => flip(card)}
            aria-label={isUp ? caps(item.word) : `Card ${place + 1}`}
          >
            <span className="mcard-inner">
              {/* a number, so the class can call out which two cards to turn */}
              <span className="mcard-back" aria-hidden>
                <span className="mcard-num">{place + 1}</span>
              </span>
              <span className={`mcard-front${card.face === 'picture' && mode === 'pictures' ? ' has-word' : ''}`}>
                {card.face === 'picture' ? (
                  <>
                    {/* the picture in the top of the card and its word in a band under it, the
                        same on every card, whatever the size of the picture or the word */}
                    <span className="mcard-pic">
                      <ItemPicture item={item} className="mcard-emoji" />
                    </span>
                    {mode === 'pictures' && (
                      <span className="mcard-word" style={{ ['--len' as string]: card.item.word.length }}>
                        {caps(card.item.word)}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="mcard-only-word">{caps(card.item.word)}</span>
                )}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );

  if (focus)
    return (
      <div className="memory-focus">
        <button
          type="button"
          className="memory-focus-exit"
          aria-label="Exit"
          title="Exit"
          onClick={() => {
            playClick();
            setFocus(false);
          }}
        >
          ✕
        </button>
        {board}
        {won && (
          <div className="memory-focus-win" role="status">
            <p>🎉 You found them all in {moves} tries!</p>
            <button type="button" className="btn btn-fun" onClick={play}>
              ▶ Play again
            </button>
          </div>
        )}
      </div>
    );

  return (
    <div className="memory is-split">
      <div className="memory-head">
        <div>
          <h1 className="memory-title">
            <span className="t-cream">Memory</span> <span className="t-yellow">Game</span>
          </h1>
          <p className="memory-sub">
            Find the pairs and say the word! <b>{deck.learn}</b>
          </p>
        </div>
        <div className="memory-head-tools">
          {canMake && (
            <Link to="/memory/words" className="btn btn-ghost" onClick={() => playClick()}>
              <Icon name="pencil" />
              Words
            </Link>
          )}
          <Link to="/" className="btn" onClick={() => playClick()}>
            <Icon name="home" />
            Games
          </Link>
        </div>
      </div>

      {/* the packs down the side, one under the other, each with its picture; beside them what
          to play and the two things to do, over the cards. (The packs were a row of round
          buttons with an emoji each, the rest in a second row beside them.) */}
      <div className="memory-layout">
        <PickList
          title="Choose a pack"
          what="pack"
          items={decks.map((d) => ({ id: d.id, label: d.label, note: `${d.items.length} words`, art: <PackArt pack={d} /> }))}
          chosen={deckId}
          onChoose={(id) => {
            const d = decks.find((x) => x.id === id);
            if (d) choose(d);
          }}
        />

        <div className="memory-main">
          <section className="memory-panel memory-game" aria-label="Your game">
            <div className="memory-opt">
              <span className="memory-opt-label">Pairs</span>
              <div className="stepper" role="group" aria-label="How many pairs to find">
                <button type="button" aria-label="Fewer pairs" disabled={choices.indexOf(pairs) <= 0} onClick={() => step(-1)}>
                  −
                </button>
                <b>{pairs}</b>
                <button type="button" aria-label="More pairs" disabled={choices.indexOf(pairs) >= choices.length - 1} onClick={() => step(1)}>
                  +
                </button>
              </div>
            </div>
            <div className="memory-opt">
              <span className="memory-opt-label">Match</span>
              <div className="match-list" role="group" aria-label="What to match">
                <button
                  type="button"
                  className={`match-opt${mode === 'pictures' ? ' is-on' : ''}`}
                  aria-pressed={mode === 'pictures'}
                  onClick={() => {
                    setMode('pictures');
                    start(deckId, pairs, 'pictures');
                  }}
                >
                  <MatchArt />
                  Two pictures
                </button>
                <button
                  type="button"
                  className={`match-opt${mode === 'words' ? ' is-on' : ''}`}
                  aria-pressed={mode === 'words'}
                  onClick={() => {
                    setMode('words');
                    start(deckId, pairs, 'words');
                  }}
                >
                  <MatchArt words />
                  Picture &amp; word
                </button>
              </div>
            </div>
            <div className="memory-game-do">
              <button type="button" className="btn" onClick={() => start()}>
                <Icon name="shuffle" />
                New game
              </button>
              <button type="button" className="btn btn-primary" onClick={play}>
                <Icon name="play" />
                Play
              </button>
            </div>
          </section>

          <div className="memory-score">
            <span>
              Pairs found: <b>{found.length}</b> / {cards.length / 2}
            </span>
            <span>
              Tries: <b>{moves}</b>
            </span>
          </div>

          {won && (
            <p className="memory-win" role="status">
              🎉 You found them all in {moves} tries!
            </p>
          )}

          {board}
        </div>
      </div>

      <PictureCredits />
    </div>
  );
}
