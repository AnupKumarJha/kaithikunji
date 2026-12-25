import type { ComponentChildren } from 'preact';
import { type Lang, T } from './i18n.ts';

export type PageKey = 'sheet' | 'bench' | 'hands' | 'numbers' | 'practice' | 'proof' | 'testset' | '404';

interface LayoutProps {
  page: PageKey;
  lang: Lang;
  onToggleLang: () => void;
  children: ComponentChildren;
}

const NAV_ITEMS: readonly { key: PageKey; href: string; label: { hi: string; en: string } }[] = [
  { key: 'bench', href: './bench', label: T.nav.bench },
  { key: 'hands', href: './hands', label: T.nav.hands },
  { key: 'numbers', href: './numbers', label: T.nav.numbers },
  { key: 'practice', href: './practice', label: T.nav.practice },
  { key: 'proof', href: './proof', label: T.nav.proof },
];

export function Layout({ page, lang, onToggleLang, children }: LayoutProps) {
  return (
    <>
      <a class="skip-link" href="#main-content">
        {lang === 'hi' ? 'सीधे सामग्री पर जाइए' : 'Skip to content'}
      </a>
      <header class="bahi-header">
        <a class="bahi-brand" href="./" aria-current={page === 'sheet' ? 'page' : undefined}>
          {T.brand[lang]}
        </a>
        <svg class="bahi-cord" viewBox="0 0 180 44" fill="none" aria-hidden="true">
          <path
            d="M1 20 Q50 23 86 20 Q126 17 179 20 M1 24Q54 27 87 23T179 24 M89 21 C40 -24 43 36 89 21 C137 -17 136 35 89 21 Q79 35 57 40 M89 21 Q99 35 124 38"
            stroke="currentColor"
            stroke-width="2.4"
            stroke-linecap="round"
          />
          <path d="M86 18L92 25M91 18L86 25" stroke="currentColor" stroke-width="5" />
        </svg>
        <div class="bahi-nav-wrap">
          <nav class="bahi-nav" aria-label={lang === 'hi' ? 'मुख्य पृष्ठ' : 'Primary navigation'}>
            {NAV_ITEMS.map((item) => (
              <a key={item.key} href={item.href} aria-current={page === item.key ? 'page' : undefined}>
                {item.label[lang]}
              </a>
            ))}
          </nav>
          <button
            type="button"
            class="lang-toggle"
            onClick={onToggleLang}
            aria-label={lang === 'hi' ? 'Switch interface to English' : 'इंटरफ़ेस हिंदी में बदलें'}
          >
            {lang === 'hi' ? 'English' : 'हिंदी'}
          </button>
        </div>
      </header>

      <main id="main-content">{children}</main>

      <footer class="bahi-footer">
        <p>
          <strong>{T.warning[lang]}</strong> {T.notGov[lang]} {T.privacy[lang]}
        </p>
        <p>
          {lang === 'hi' ? (
            <>
              प्रमाणित अनुवाद के लिए अपने ज़िले के राजस्व कार्यालय से कैथी अनुवादक के बारे में पूछिए। 30 जनवरी 2026 की एक{' '}
              <a
                href="https://patnapress.com/bihar-katthi-script-translation-service-launch/"
                rel="noopener noreferrer"
                target="_blank"
              >
                ख़बर
              </a>{' '}
              के अनुसार राज्य ने 29 अनुवादकों की सूची बनाई है और शुल्क 220 रुपये प्रति पन्ना है।
            </>
          ) : (
            <>
              For a certified translation, ask your district revenue office for a Kaithi translator. A{' '}
              <a
                href="https://patnapress.com/bihar-katthi-script-translation-service-launch/"
                rel="noopener noreferrer"
                target="_blank"
              >
                news report of 30 January 2026
              </a>{' '}
              says the state set up a panel of 29 translators at Rs 220 per page.
            </>
          )}
        </p>
        <p>
          {T.launched[lang]} {T.hindiDraftNote[lang]}
        </p>
        <div class="bahi-footer-links">
          <a href="./testset">{T.forToolMakers[lang]}</a>
          <a href="./proof">{T.nav.proof[lang]}</a>
          <a href="https://github.com/AnupKumarJha/kaithikunji" rel="noopener noreferrer" target="_blank">
            GitHub
          </a>
        </div>
      </footer>
    </>
  );
}
