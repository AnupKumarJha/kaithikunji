import { useState } from 'preact/hooks';
import { correctionIssue } from '../core/correction.ts';
import type { Lang } from './i18n.ts';

interface WrongModalProps {
  lineId: string;
  currentText: string;
  lang: Lang;
  onClose: () => void;
}

export function WrongModal({ lineId, currentText, lang, onClose }: WrongModalProps) {
  const [field, setField] = useState<'written' | 'normal' | 'modern' | 'box'>('written');
  const [shouldBe, setShouldBe] = useState('');
  const [why, setWhy] = useState('');
  const [copied, setCopied] = useState(false);

  const prepared = correctionIssue({
    lineId,
    field,
    now: currentText,
    shouldBe: shouldBe || '(write correction here)',
    why,
  });

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(`${prepared.title}\n\n${prepared.body}`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section class="wrong-panel" aria-label={lang === 'hi' ? 'ग़लती बताइए' : 'Report a mistake'}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
        <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 400, fontSize: '22px' }}>
          {lang === 'hi' ? `ग़लती बताइए (${lineId})` : `Report a mistake (${lineId})`}
        </h3>
        <button type="button" class="btn-plain" onClick={onClose}>
          {lang === 'hi' ? 'बंद कीजिए' : 'Close'}
        </button>
      </div>
      <p class="note-text" style={{ marginTop: '6px' }}>
        {lang === 'hi'
          ? 'यह केवल 1881 की किताब के छपे पन्नों के लिए है। नीचे लिखा संदेश आपकी मर्ज़ी से ही खुलेगा या कॉपी होगा।'
          : 'This is only for the published 1881 handbook plates. Nothing is sent automatically.'}
      </p>

      <label htmlFor="wrong-field">{lang === 'hi' ? 'क्या ग़लत है?' : 'What is wrong?'}</label>
      <select
        id="wrong-field"
        class="field-input"
        value={field}
        onChange={(e) => setField((e.target as HTMLSelectElement).value as typeof field)}
      >
        <option value="written">{lang === 'hi' ? 'लिखे हुए अक्षर' : 'Letters as written'}</option>
        <option value="modern">{lang === 'hi' ? 'हिंदी पाठ' : 'Hindi reading'}</option>
        <option value="normal">{lang === 'hi' ? '1881 पाठ' : '1881 text'}</option>
        <option value="box">{lang === 'hi' ? 'जगह / डिब्बा' : 'Word / line position'}</option>
      </select>

      <label htmlFor="wrong-should">{lang === 'hi' ? 'क्या होना चाहिए?' : 'What should it be?'}</label>
      <input
        id="wrong-should"
        class="field-input"
        style={{ width: '100%' }}
        value={shouldBe}
        onInput={(e) => setShouldBe((e.target as HTMLInputElement).value)}
      />

      <label htmlFor="wrong-why">{lang === 'hi' ? 'क्यों (ज़रूरी नहीं)' : 'Why (optional)'}</label>
      <input
        id="wrong-why"
        class="field-input"
        style={{ width: '100%' }}
        value={why}
        onInput={(e) => setWhy((e.target as HTMLInputElement).value)}
      />

      <p class="note-text" style={{ marginTop: '12px', marginBottom: '4px' }}>
        {lang === 'hi' ? 'यही संदेश भेजा जाएगा:' : 'Exact message that will be prepared:'}
      </p>
      <pre>{`${prepared.title}\n\n${prepared.body}`}</pre>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '12px' }}>
        <a class="btn" href={prepared.url} target="_blank" rel="noopener noreferrer">
          {lang === 'hi' ? 'GitHub पर खोलिए' : 'Open on GitHub'}
        </a>
        <button type="button" class="btn btn-secondary" onClick={copyText}>
          {copied ? (lang === 'hi' ? 'कॉपी हो गया' : 'Copied') : lang === 'hi' ? 'कॉपी कीजिए' : 'Copy text'}
        </button>
      </div>
    </section>
  );
}
