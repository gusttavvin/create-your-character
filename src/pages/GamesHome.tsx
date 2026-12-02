import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { GAMES, type Game } from '../games';
import { CHARACTERS, KINDS } from '../characters/registry';
import Character2D from '../components/Character2D';
import GameArt from '../components/GameArt';
import Logo from '../components/Logo';
import { useAuth, useCanMake } from '../lib/auth';
import { playClick, playPop } from '../lib/sounds';
import { plain } from '../lib/text';
import WelcomePage, { wasWelcomed } from './WelcomePage';

/** Little cast of characters peeking out of the Create Your Character card. */
function CharacterPeek() {
  return (
    <div className="game-peek" aria-hidden>
      {KINDS.slice(0, 5).map((k) => {
        const def = CHARACTERS[k];
        return (
          <div className="game-peek-one" key={k}>
            <Character2D kind={k} parts={def.defaultParts} colors={def.defaultColors} animate={false} />
          </div>
        );
      })}
    </div>
  );
}

/** Whom the games are for, to look for them by age. */
const AGES = [
  { id: 'all', label: 'All ages' },
  { id: 'kids', label: 'Kids' },
  { id: 'older', label: '11+' },
] as const;
type Age = (typeof AGES)[number]['id'];

/** What a game is found by: its name, what it practises and whom it is for. */
const found = (g: Game) => plain(`${g.title} ${g.learn} ${g.older ? '11+ 11 older teens' : 'kids children everyone'}`);

const FAVOURITES = 'funny-games:favourites';

function readFavourites(key: string): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(list) ? list.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * The games someone marked with a heart, kept on this computer for each account (and for a
 * guest): they come first on the page, and can be shown alone.
 */
function useFavourites(who: string) {
  const key = `${FAVOURITES}:${who}`;
  const [list, setList] = useState(() => readFavourites(key));
  // (the account loads a moment after the page: its own hearts then)
  useEffect(() => setList(readFavourites(key)), [key]);
  const toggle = (id: string) => {
    const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
    setList(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* not kept: the heart stays on until the page is left */
    }
  };
  return [list, toggle] as const;
}

const HEART = 'M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z';

function GameCard({ g, favourite, onFavourite }: { g: Game; favourite: boolean; onFavourite: () => void }) {
  return (
    // (the heart is beside the card, not in it: a button inside a link is not a thing)
    <div className="game-slot">
      <Link to={g.path} className="game-card" style={{ ['--game' as string]: g.color }} onClick={() => playClick()}>
        <div className="game-art">{g.id === 'create-your-character' ? <CharacterPeek /> : <GameArt id={g.id} />}</div>
        <div className="game-body">
          <h2 className="game-title">{g.title}</h2>
          <p className="game-blurb">{g.blurb}</p>
          <span className="game-learn">{g.learn}</span>
          {g.older && <span className="game-age">11+</span>}
        </div>
        <span className="game-cta">Let's play!</span>
      </Link>
      <button
        type="button"
        className={`game-fav${favourite ? ' is-on' : ''}`}
        aria-pressed={favourite}
        aria-label={favourite ? `Take ${g.title} out of your favourites` : `Add ${g.title} to your favourites`}
        title={favourite ? 'One of your favourites' : 'Add to your favourites'}
        onClick={onFavourite}
      >
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d={HEART} />
        </svg>
      </button>
    </div>
  );
}

export default function GamesHome() {
  const { role, displayName, hasBackend, ready, user } = useAuth();
  // the first time, the door: log in, create an account or play as a guest
  const [welcomed, setWelcomed] = useState(wasWelcomed);
  const canMake = useCanMake();
  const [query, setQuery] = useState('');
  const [age, setAge] = useState<Age>('all');
  const [favourites, toggleFavourite] = useFavourites(user?.id ?? 'guest');
  /** Only the games with a heart. */
  const [hearts, setHearts] = useState(false);
  if (hasBackend && ready && role === 'guest' && !welcomed) return <WelcomePage onDone={() => setWelcomed(true)} />;
  // (the wheel is the teacher's, to put her class on: a student or a guest does not see it)
  const games = canMake ? GAMES : GAMES.filter((g) => g.id !== 'wheel');
  // every game together (they were in two groups, the older students' apart), found by typing
  // a name or what it practises, every word typed, and by age
  const words = plain(query).split(' ').filter(Boolean);
  const fav = (g: Game) => favourites.includes(g.id);
  const shown = games
    .filter((g) => (age === 'all' || (age === 'older') === !!g.older) && (!hearts || fav(g)) && words.every((w) => found(g).includes(w)))
    // the favourites first, each kind in its usual order
    .sort((a, b) => Number(fav(b)) - Number(fav(a)));
  return (
    <div className="home">
      <section className="hero">
        <h1 className="hero-title">
          <Logo className="hero-logo" by />
        </h1>
        <p className="hero-sub">Pick a game and let's play in English!</p>
        {role !== 'guest' && (
          <p className="hero-hello">
            Hello, <b>{displayName}</b>! 👋
          </p>
        )}
      </section>

      <div className="games-find">
        <label className="pack-find games-search">
          <svg viewBox="0 0 24 24" aria-hidden>
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="M15.5 15.5 L21 21" />
          </svg>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
            placeholder="Search: name, topic or age…"
            aria-label="Search a game by its name, what you practise or the age"
            enterKeyHint="search"
            autoComplete="off"
            spellCheck={false}
          />
          {query && (
            <button type="button" aria-label="Show every game" onClick={() => setQuery('')}>
              ×
            </button>
          )}
        </label>
        <div className="seg" role="group" aria-label="Age">
          {AGES.map((a) => (
            <button key={a.id} type="button" className={a.id === age ? 'is-on' : ''} aria-pressed={a.id === age} onClick={() => (playClick(), setAge(a.id))}>
              {a.label}
            </button>
          ))}
        </div>
        <button type="button" className={`btn btn-small games-hearts${hearts ? ' is-on' : ''}`} aria-pressed={hearts} onClick={() => (playClick(), setHearts(!hearts))}>
          <svg className="btn-icon" viewBox="0 0 24 24" aria-hidden>
            <path d={HEART} />
          </svg>
          Favourites
        </button>
      </div>

      <div className="games">
        {shown.map((g) => (
          <GameCard key={g.id} g={g} favourite={fav(g)} onFavourite={() => (playPop(), toggleFavourite(g.id))} />
        ))}
      </div>
      {!shown.length && <p className="games-none">{hearts && !favourites.length ? 'No favourites yet. Tap the heart on a game!' : 'No game found. Try another word!'}</p>}
    </div>
  );
}
