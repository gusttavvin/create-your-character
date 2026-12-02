/** A text as it is looked for: without capitals, accents or spaces at its ends. */
export function plain(text: string) {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}
