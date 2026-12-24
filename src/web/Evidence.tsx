import type { Lang } from './i18n.ts';
export type Doubt = { written: string; could_be: string[]; why: string; word: number };
export function Doubts({ items, lang }: { items: readonly Doubt[]; lang: Lang }) {
  if (!items.length) return null;
  return (
    <span class="doubt-label">
      {lang === 'hi' ? 'शक है — ' : 'Uncertain — '}
      {items.map((d) => [d.written, ...d.could_be].join(' / ')).join(' · ')}
    </span>
  );
}
export function Draft({ lang }: { lang: Lang }) {
  return (
    <span class="draft-note">
      {lang === 'hi'
        ? 'एआई का मसौदा है। किसी कैथी जानकार ने अभी जाँचा नहीं है।'
        : 'AI draft, awaiting review by a Kaithi reader.'}
    </span>
  );
}
