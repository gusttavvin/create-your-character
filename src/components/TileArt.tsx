import type { ReactNode } from 'react';

/**
 * The little pictures that stand before a pack or a theme in a game's list: each drawn in the
 * site's own colours and plum outline, like the game covers. (They were an emoji each, which
 * Gustavo found ugly, but he wanted a picture with every one: "bonitinha".)
 */
const INK = 'var(--ink)';

export type ArtName =
  | 'fish'
  | 'pig'
  | 'lion'
  | 'apple'
  | 'pencil'
  | 'teddy'
  | 'pizza'
  | 'palette'
  | 'die'
  | 'ball'
  | 'dog'
  | 'wand'
  | 'backpack'
  | 'bubble'
  | 'book'
  | 'own';

interface Art {
  /** The colour behind the drawing. */
  back: string;
  draw: ReactNode;
}

const eye = (x: number, y: number, r = 2) => <circle cx={x} cy={y} r={r} fill={INK} stroke="none" />;

const ART: Record<ArtName, Art> = {
  // a fish, and its bubbles
  fish: {
    back: '#c9ecfb',
    draw: (
      <>
        <path d="M43 33 L56 22 L56 44 Z" fill="#ff6b4a" />
        <path d="M24 23 Q31 13 39 22" fill="#ffc23d" />
        <ellipse cx="29" cy="33" rx="17" ry="11.5" fill="#ff6b4a" />
        <path d="M34 27 Q38 33 34 39" fill="none" />
        <circle cx="21" cy="30" r="3.2" fill="#fff" />
        {eye(21.6, 30, 1.4)}
        <circle cx="10" cy="15" r="2.6" fill="#fff" />
        <circle cx="16" cy="9" r="1.8" fill="#fff" />
      </>
    ),
  },
  pig: {
    back: '#d6f3c4',
    draw: (
      <>
        <path d="M19 21 L14 9 L27 14 Z" fill="#ff9db8" />
        <path d="M45 21 L50 9 L37 14 Z" fill="#ff9db8" />
        <circle cx="32" cy="34" r="18" fill="#ffb9cb" />
        <ellipse cx="32" cy="40.5" rx="9" ry="6.5" fill="#ff8fae" />
        {eye(28.5, 40.5, 1.6)}
        {eye(35.5, 40.5, 1.6)}
        {eye(25, 29)}
        {eye(39, 29)}
      </>
    ),
  },
  lion: {
    back: '#ffe7b0',
    draw: (
      <>
        {Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * Math.PI * 2;
          return <circle key={i} cx={32 + Math.cos(a) * 17} cy={33 + Math.sin(a) * 17} r="6.5" fill="#f08a24" />;
        })}
        <circle cx="32" cy="33" r="15" fill="#ffc23d" />
        {eye(26.5, 30)}
        {eye(37.5, 30)}
        <path d="M29 35.5 H35 L32 39.5 Z" fill={INK} />
        <path d="M32 39.5 Q29 44 25.5 41.5 M32 39.5 Q35 44 38.5 41.5" fill="none" />
      </>
    ),
  },
  apple: {
    back: '#ffdfd8',
    draw: (
      <>
        <path d="M32 23 C27 17 14 19 14 32 C14 43 22 53 28 53 C30 53 31 52 32 52 C33 52 34 53 36 53 C42 53 50 43 50 32 C50 19 37 17 32 23 Z" fill="#ff5a5a" />
        <path d="M32 23 Q32 15 36 12" fill="none" />
        <path d="M36 15 Q44 8 50 14 Q43 21 36 15 Z" fill="#2ec4a6" />
        <path d="M21 30 Q19 35 21 40" fill="none" stroke="#fff" />
      </>
    ),
  },
  pencil: {
    back: '#e2dbff',
    draw: (
      <g transform="rotate(-40 32 32)">
        <rect x="7" y="26" width="9" height="12" rx="2.5" fill="#ff8fae" />
        <rect x="16" y="26" width="5" height="12" fill="#dcd6e6" />
        <rect x="21" y="26" width="24" height="12" fill="#ffc23d" />
        <path d="M45 26 L58 32 L45 38 Z" fill="#ffe9c4" />
        <path d="M53 29.7 L58 32 L53 34.3 Z" fill={INK} />
      </g>
    ),
  },
  teddy: {
    back: '#ffe6c2',
    draw: (
      <>
        <circle cx="18.5" cy="19" r="7" fill="#c98a4b" />
        <circle cx="45.5" cy="19" r="7" fill="#c98a4b" />
        <circle cx="18.5" cy="19" r="2.8" fill="#f4c58e" stroke="none" />
        <circle cx="45.5" cy="19" r="2.8" fill="#f4c58e" stroke="none" />
        <circle cx="32" cy="34" r="18" fill="#c98a4b" />
        <ellipse cx="32" cy="40.5" rx="8.5" ry="6.5" fill="#f4c58e" />
        <ellipse cx="32" cy="37.5" rx="3" ry="2.2" fill={INK} />
        <path d="M28 42.5 Q32 46 36 42.5" fill="none" />
        {eye(25, 30)}
        {eye(39, 30)}
      </>
    ),
  },
  pizza: {
    back: '#fff0c2',
    draw: (
      <>
        <path d="M13 24 Q32 13 51 24 L32 57 Z" fill="#ffd24d" />
        <path d="M9 19 Q32 5 55 19 L51 25 Q32 14 13 25 Z" fill="#e0a15a" />
        <circle cx="27" cy="27.5" r="4" fill="#ff6b4a" />
        <circle cx="38" cy="31" r="3.5" fill="#ff6b4a" />
        <circle cx="31.5" cy="41" r="3.5" fill="#ff6b4a" />
      </>
    ),
  },
  palette: {
    back: '#d8f5ee',
    draw: (
      <>
        <path d="M31 11 C18 11 9 20 9 31 C9 43 19 53 30 53 C35 53 36 49 34 46 C32 42 34 38 39 38 H45 C51 38 55 34 55 28 C55 18 44 11 31 11 Z" fill="#fff3d6" />
        <circle cx="20" cy="26" r="4.2" fill="#ff6b4a" />
        <circle cx="31" cy="19.5" r="4.2" fill="#ffc23d" />
        <circle cx="43" cy="24" r="4.2" fill="#2ec4a6" />
        <circle cx="19" cy="39" r="4.2" fill="#b69ce0" />
      </>
    ),
  },
  // a die: everything mixed
  die: {
    back: '#e2dbff',
    draw: (
      <g transform="rotate(-10 32 32)">
        <rect x="13" y="13" width="38" height="38" rx="9" fill="#fff" />
        {[
          [23, 23],
          [41, 41],
          [32, 32],
          [41, 23],
          [23, 41],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="3.4" fill="#ff6b4a" stroke="none" />
        ))}
      </g>
    ),
  },
  // a football
  ball: {
    back: '#d6f3c4',
    draw: (
      <>
        <circle cx="32" cy="32" r="20" fill="#fff" />
        <path d="M32 23 L40.5 29 L37.3 39 H26.7 L23.5 29 Z" fill={INK} />
        <path d="M32 23 V12 M40.5 29 L51 25.5 M37.3 39 L44 48 M26.7 39 L20 48 M23.5 29 L13 25.5" fill="none" />
      </>
    ),
  },
  dog: {
    back: '#ffe6c2',
    draw: (
      <>
        <path d="M19 20 Q9 32 15 44 Q24 40 23 24 Z" fill="#8a5a33" />
        <path d="M45 20 Q55 32 49 44 Q40 40 41 24 Z" fill="#8a5a33" />
        <circle cx="32" cy="33" r="16" fill="#e9b27a" />
        <ellipse cx="32" cy="40.5" rx="8" ry="6.5" fill="#fff3d6" />
        <ellipse cx="32" cy="37.5" rx="3" ry="2.2" fill={INK} />
        <path d="M29.5 44 Q32 50 34.5 44 Z" fill="#ff8fae" />
        {eye(26, 30)}
        {eye(38, 30)}
      </>
    ),
  },
  // a magic wand
  wand: {
    back: '#e2dbff',
    draw: (
      <>
        <path d="M14 54 L36 30" fill="none" strokeWidth={6} />
        <path d="M43 9 L46.6 17.6 L55.9 18.4 L48.8 24.4 L51 33.5 L43 28.6 L35 33.5 L37.2 24.4 L30.1 18.4 L39.4 17.6 Z" fill="#ffc23d" />
        <path d="M17 14 V22 M13 18 H21 M53 42 V50 M49 46 H57" fill="none" stroke="#ff6b4a" />
      </>
    ),
  },
  backpack: {
    back: '#c9ecfb',
    draw: (
      <>
        <path d="M25 17 Q32 6 39 17" fill="none" />
        <rect x="15" y="16" width="34" height="38" rx="11" fill="#ff6b4a" />
        <path d="M15 28 H49" fill="none" />
        <rect x="22" y="34" width="20" height="14" rx="4" fill="#ffc23d" />
      </>
    ),
  },
  // a speech bubble: everyday words
  bubble: {
    back: '#d8f5ee',
    draw: (
      <>
        <path d="M11 18 Q11 11 18 11 H46 Q53 11 53 18 V35 Q53 42 46 42 H31 L20 53 L22 42 H18 Q11 42 11 35 Z" fill="#fff" />
        <path d="M20 22 H44" fill="none" stroke="#2ec4a6" strokeWidth={4} />
        <path d="M20 31 H37" fill="none" stroke="#ff6b4a" strokeWidth={4} />
      </>
    ),
  },
  // an open book with a star: a review of everything
  book: {
    back: '#fff0c2',
    draw: (
      <>
        <path d="M32 19 Q21 12 10 17 V47 Q21 42 32 49 Z" fill="#fff" />
        <path d="M32 19 Q43 12 54 17 V47 Q43 42 32 49 Z" fill="#fff" />
        <path d="M16 25 Q21 23 26 25 M16 32 Q21 30 26 32" fill="none" stroke="#b69ce0" />
        <path d="M43 22 L45.4 28 L51.8 28.5 L46.9 32.6 L48.4 38.9 L43 35.5 L37.6 38.9 L39.1 32.6 L34.2 28.5 L40.6 28 Z" fill="#ffc23d" strokeWidth={2.4} />
      </>
    ),
  },
  // two cards and a star: something the teacher made
  own: {
    back: '#ffe7de',
    draw: (
      <>
        <rect x="9" y="16" width="26" height="34" rx="5" fill="#ff6b4a" transform="rotate(-10 22 33)" />
        <rect x="29" y="14" width="26" height="34" rx="5" fill="#fff" transform="rotate(8 42 31)" />
        <path d="M42 22 L44.5 28.5 L51 31 L44.5 33.5 L42 40 L39.5 33.5 L33 31 L39.5 28.5 Z" fill="#ffc23d" transform="rotate(8 42 31)" />
      </>
    ),
  },
};

/** One of the drawings in its little tile, or a photo in the same tile. */
export default function TileArt({ name, photo }: { name: ArtName; photo?: string }) {
  if (photo)
    return (
      <span className="pack-art">
        <img src={photo} alt="" draggable={false} />
      </span>
    );
  const { back, draw } = ART[name];
  return (
    <span className="pack-art" style={{ background: back }}>
      <svg viewBox="0 0 64 64" aria-hidden>
        <g stroke={INK} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round">
          {draw}
        </g>
      </svg>
    </span>
  );
}

/** The drawing for a theme of the games for the older ones (the same themes in each of them). */
export const THEME_ART: Record<string, ArtName> = {
  mix: 'die',
  review: 'book',
  sports: 'ball',
  food: 'pizza',
  animals: 'dog',
  fantasy: 'wand',
  school: 'backpack',
  everyday: 'bubble',
  mine: 'own',
};
