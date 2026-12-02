import { useState } from 'react';
import { Link } from 'react-router-dom';
import { GAMES, type Game } from '../games';
import { CHARACTERS, KINDS } from '../characters/registry';
import Character2D from '../components/Character2D';
import GameArt from '../components/GameArt';
import Logo from '../components/Logo';
import { useAuth, useCanMake } from '../lib/auth';
import { playClick } from '../lib/sounds';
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

function GameCard({ g }: { g: Game }) {
  return (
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
  );
}

export default function GamesHome() {
  const { role, displayName, hasBackend, ready } = useAuth();
  // the first time, the door: log in, create an account or play as a guest
  const [welcomed, setWelcomed] = useState(wasWelcomed);
  const canMake = useCanMake();
  const [query, setQuery] = useState('');
  const [age, setAge] = useState<Age>('all');
  if (hasBackend && ready && role === 'guest' && !welcomed) return <WelcomePage onDone={() => setWelcomed(true)} />;
  // (the wheel is the teacher's, to put her class on: a student's account does not see it)
  const games = canMake ? GAMES : GAMES.filter((g) => g.id !== 'wheel');
  // every game together (they were in two groups, the older students' apart), found by typing
  // a name or what it practises, every word typed, and by age
  const words = plain(query).split(' ').filter(Boolean);
  const shown = games.filter((g) => (age === 'all' || (age === 'older') === !!g.older) && words.every((w) => found(g).includes(w)));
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
      </div>

      <div className="games">
        {shown.map((g) => (
          <GameCard key={g.id} g={g} />
        ))}
      </div>
      {!shown.length && <p className="games-none">No game found. Try another word!</p>}
    </div>
  );
}
