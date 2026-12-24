import { render } from 'preact';
import './bahi.css';
import { useLang } from './i18n.ts';
import { Layout } from './Layout.tsx';

function NotFoundApp() {
  const [lang, toggleLang] = useLang();
  return (
    <Layout page="404" lang={lang} onToggleLang={toggleLang}>
      <div class="leaf leaf-narrow">
        <h1 class="page-title">
          {lang === 'hi' ? 'यह पन्ना बही में नहीं मिला (404)' : 'This page is not in the ledger (404)'}
        </h1>
        <p class="body-copy">
          {lang === 'hi'
            ? 'आप जिस पते पर पहुँचे हैं वहाँ कोई पन्ना नहीं है। नीचे से मुख्य अर्ज़ी या अपने काग़ज़ पर लौट सकते हैं।'
            : 'There is no page at this address. Return to the 1880 petition or open your own paper below.'}
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '16px' }}>
          <a class="btn" href="./">
            {lang === 'hi' ? '1880 की अर्ज़ी पर लौटिए' : 'Back to the 1880 petition'}
          </a>
          <a class="btn btn-secondary" href="./bench">
            {lang === 'hi' ? 'मेरा काग़ज़ खोलिए' : 'Open my paper'}
          </a>
        </div>
      </div>
    </Layout>
  );
}

render(<NotFoundApp />, document.getElementById('app') as HTMLElement);
