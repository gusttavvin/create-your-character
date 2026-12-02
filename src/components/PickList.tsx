import { useState, type ReactNode } from 'react';

/**
 * The list down the side of a game's page to choose what to play with (a pack of the memory
 * game, a theme, a quiz board): one under the other, each with its picture, its name and a note
 * (how many words), and a tick on the one being played. Over the list, a place to type a name:
 * a long list then shows only what has it in its name, and Enter takes the first.
 *
 * (They were a row of round buttons side by side, an emoji on each.)
 */
export interface Pick {
  id: string;
  label: string;
  /** Under the name: how many words, cards or questions. */
  note?: string;
  art: ReactNode;
}

/** A name as it is looked for: without capitals, accents or spaces at its ends. */
function plain(text: string) {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

export default function PickList({
  title,
  items,
  chosen,
  onChoose,
  what,
  disabled,
  children,
}: {
  title: string;
  items: Pick[];
  chosen: string;
  onChoose: (id: string) => void;
  /** What the list is of, in one word, for its labels: "pack", "theme", "board". */
  what: string;
  /** Nothing can be chosen now (a round being played). */
  disabled?: boolean;
  /** Under the list: something to do with it (a new board, the teacher's own cards). */
  children?: ReactNode;
}) {
  const [query, setQuery] = useState('');
  const shown = plain(query) ? items.filter((i) => plain(i.label).includes(plain(query))) : items;
  return (
    <aside className="memory-side memory-panel">
      <h2 className="memory-panel-title">{title}</h2>
      <label className="pack-find">
        <svg viewBox="0 0 24 24" aria-hidden>
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="M15.5 15.5 L21 21" />
        </svg>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && shown[0] && !disabled) onChoose(shown[0].id);
            else if (e.key === 'Escape') setQuery('');
          }}
          placeholder="Type a name…"
          aria-label={`Find a ${what} by its name`}
          enterKeyHint="search"
          autoComplete="off"
          spellCheck={false}
        />
        {query && (
          <button type="button" aria-label={`Show every ${what}`} onClick={() => setQuery('')}>
            ×
          </button>
        )}
      </label>
      <div className="pack-list" role="group" aria-label={title}>
        {!shown.length && <p className="pack-none">No {what} with that name.</p>}
        {shown.map((i) => (
          <button key={i.id} type="button" className={`pack-row${i.id === chosen ? ' is-on' : ''}`} aria-pressed={i.id === chosen} disabled={disabled} onClick={() => onChoose(i.id)}>
            {i.art}
            <span className="pack-row-text">
              <b>{i.label}</b>
              {i.note && <small>{i.note}</small>}
            </span>
            <svg className="pack-row-check" viewBox="0 0 24 24" aria-hidden>
              <circle cx="12" cy="12" r="10" />
              <path d="M7 12.5l3.5 3.5 6.5-7.5" />
            </svg>
          </button>
        ))}
      </div>
      {children && <div className="pack-foot">{children}</div>}
    </aside>
  );
}
