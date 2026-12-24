import { useEffect, useState } from 'preact/hooks';

export type Lang = 'hi' | 'en';

export function initialLang(): Lang {
  if (typeof window === 'undefined') return 'hi';
  const q = new URLSearchParams(window.location.search).get('lang');
  if (q === 'en' || q === 'hi') return q;
  try {
    const saved = window.localStorage.getItem('kk-lang');
    if (saved === 'en' || saved === 'hi') return saved;
  } catch {
    // Ignore storage restriction
  }
  return 'hi';
}

export function useLang(): [Lang, () => void] {
  const [lang, setLang] = useState<Lang>(initialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem('kk-lang', lang);
    } catch {
      // Ignore
    }
  }, [lang]);

  const toggle = () => setLang((prev) => (prev === 'hi' ? 'en' : 'hi'));
  return [lang, toggle];
}

export const T = {
  brand: { hi: 'कैथी कुंजी', en: 'Kaithi Kunji' },
  nav: {
    bench: { hi: 'मेरा काग़ज़', en: 'My paper' },
    hands: { hi: 'पाँच हाथ', en: 'Five hands' },
    numbers: { hi: 'अंक और नाप', en: 'Numbers and land' },
    practice: { hi: 'अभ्यास', en: 'Practice' },
    proof: { hi: 'जाँच', en: 'Proof' },
  },
  lead: {
    hi: 'पटना, 1 नवंबर 1880। यह अर्ज़ी कैथी में है। शीशा लिखावट पर घुमाइए, हिंदी दिखेगी।',
    en: 'Patna, 1 November 1880. This petition is in Kaithi. Move the glass over the writing and it turns into Hindi.',
  },
  openPaper: { hi: 'अपना काग़ज़ खोलिए', en: 'Open your own paper' },
  privacy: { hi: 'तस्वीर इसी फ़ोन में रहती है।', en: 'The picture stays on this phone.' },
  line: { hi: 'पंक्ति', en: 'Line' },
  asWritten: { hi: 'लिखे हुए अक्षर', en: 'Letters as written' },
  printed1881: { hi: '1881 में छपा पाठ', en: 'As printed in 1881' },
  trace: { hi: 'अक्षर पर उँगली फेरिए', en: 'Trace the letter with your finger' },
  choices: { hi: 'सबसे मिलते अक्षर', en: 'Closest letters' },
  chart: { hi: 'पूरी सूची', en: 'Full chart' },
  nameSwitch: { hi: 'यह नाम है', en: 'This is a name' },
  nameNote: {
    hi: 'नाम जैसा लिखा है वैसा ही रहेगा। हम अंदाज़ा नहीं लगाते।',
    en: 'A name stays as it is written. We do not guess.',
  },
  numberSwitch: { hi: 'यह अंक है', en: 'This is a number' },
  notSure: { hi: 'पक्का नहीं', en: 'Not sure' },
  notInList: {
    hi: 'शब्द-सूची में नहीं मिला। अक्षर जैसे हैं वैसे रखिए।',
    en: 'Not in the word list. Keep the letters as they are.',
  },
  twoReadings: {
    hi: 'ये निशान दो तरह पढ़े जा सकते हैं। आसपास की रक़म से मिलाइए।',
    en: 'These marks can be read two ways. Check them against the amounts around them.',
  },
  laggiAsk: { hi: 'आपके यहाँ लग्गी कितनी लंबी है?', en: 'How long is the laggi where you live?' },
  whereElse: { hi: 'और कहाँ?', en: 'Where else?' },
  foundAlike: {
    hi: 'मिलती-जुलती जगहें। ज़रूरी नहीं कि वही शब्द हो।',
    en: 'Places that look alike. It may not be the same word.',
  },
  tieUp: { hi: 'काग़ज़ बाँधिए', en: 'Tie up the paper' },
  print: { hi: 'छापिए', en: 'Print' },
  warning: {
    hi: 'पढ़ने में मदद है, प्रमाणित अनुवाद नहीं।',
    en: 'A reading aid, not a certified translation.',
  },
  unchecked: {
    hi: 'मशीन का लिखा, अभी किसी ने नहीं जाँचा।',
    en: 'Written by a machine. Nobody has checked it yet.',
  },
  wrong: { hi: 'ग़लत है?', en: 'Wrong?' },
  notGov: {
    hi: 'यह सरकारी सेवा नहीं है।',
    en: 'This is not a government service.',
  },
  hindiDraftNote: {
    hi: 'इस साइट की हिंदी मशीन से लिखी गई है और मूल भाषी समीक्षक की जाँच की प्रतीक्षा में है।',
    en: 'The Hindi text on this site was machine-drafted and awaits a native reviewer.',
  },
  forToolMakers: { hi: 'औज़ार बनाने वालों के लिए (परीक्षण सेट)', en: 'For people building tools (test set)' },
} as const;
