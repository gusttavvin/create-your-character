import TileArt, { type ArtName } from '../../components/TileArt';
import type { Pack } from './packs';

/** The drawing for each pack the memory game comes with. */
const PACK_ART: Record<string, ArtName> = {
  sea: 'fish',
  farm: 'pig',
  wild: 'lion',
  fruit: 'apple',
  school: 'pencil',
  toys: 'teddy',
  food: 'pizza',
  colours: 'palette',
};

/**
 * A pack's little picture in the memory game's list of packs. A pack the teacher started shows
 * its first picture when that is one she chose, and two cards with a star otherwise.
 */
export default function PackArt({ pack }: { pack: Pack }) {
  const name = PACK_ART[pack.id];
  return <TileArt name={name ?? 'own'} photo={name ? undefined : pack.items.find((i) => i.image)?.image} />;
}

/** What is matched, drawn as two little cards: two pictures, or a picture and its word. */
export function MatchArt({ words }: { words?: boolean }) {
  const picture = (x: number) => (
    <>
      <rect x={x} y="6" width="22" height="28" rx="4" fill="#fff" />
      <circle cx={x + 11} cy="20" r="6" fill="#ff6b4a" />
    </>
  );
  return (
    <svg className="match-art" viewBox="0 0 56 40" aria-hidden>
      <g stroke="var(--ink)" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round">
        {picture(4)}
        {words ? (
          <>
            <rect x="30" y="6" width="22" height="28" rx="4" fill="#fff" />
            <path d="M35 17 H47 M35 23 H44" fill="none" stroke="#2ec4a6" strokeWidth={3} />
          </>
        ) : (
          picture(30)
        )}
      </g>
    </svg>
  );
}
