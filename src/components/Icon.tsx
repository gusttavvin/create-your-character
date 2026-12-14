/**
 * A little drawn sign on a button, in the button's own colour (in place of an emoji, which
 * looked different on every computer and never like the rest of the site).
 */
const PATHS = {
  play: 'M7 4.5v15l12-7.5z',
  shuffle: 'M3 7h3c5 0 7 10 12 10h3M3 17h3c1.6 0 2.9-1 4.1-2.5M13.9 9.5C15.1 8 16.4 7 18 7h3M18 4l3 3-3 3M18 14l3 3-3 3',
  home: 'M4 11.5 12 4l8 7.5M6.5 10v9.5h11V10M10 19.5v-5h4v5',
  pencil: 'M4 20l1-4.5L16.5 4l3.5 3.5L8.5 19zM14 6.5l3.5 3.5',
  lock: 'M6.5 11h11v8.5h-11zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  back: 'M10 6l-6 6 6 6M4 12h16',
  plus: 'M12 5v14M5 12h14',
  again: 'M19.5 12a7.5 7.5 0 1 1-2.4-5.5M19.5 4v4h-4',
  sound: 'M4 9.5v5h3.5L12 18V6L7.5 9.5zM15.5 9.2a4 4 0 0 1 0 5.6M18 6.5a7.6 7.6 0 0 1 0 11',
  shirt: 'M8.5 4l3.5 1.8L15.5 4l5 3.7-2.3 3.1-2.2-1.4V20H8V9.4l-2.2 1.4-2.3-3.1z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
} as const;

export type IconName = keyof typeof PATHS;

export default function Icon({ name }: { name: IconName }) {
  return (
    <svg className={`btn-icon${name === 'play' ? ' is-solid' : ''}`} viewBox="0 0 24 24" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}
