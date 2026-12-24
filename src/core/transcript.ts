import type { Quantity } from './numbers.ts';
import type { Mode } from './readings.ts';
import type { Box } from './spot.ts';
import type { Problem } from './types.ts';
import type { Laggi } from './units.ts';

export type WordChoice = {
  written: string;
  mode: Mode | 'number';
  chosen: string | null;
  unsure: boolean;
  note?: string;
  marks?: string;
  quantity?: Quantity;
};

export interface TranscriptLine {
  top: number;
  bottom: number;
  words: WordChoice[];
  done: boolean;
}

export interface Transcript {
  version: 1;
  title: string;
  tilt: number;
  block: Box;
  laggi?: Laggi;
  lines: TranscriptLine[];
}

export const WARNING_HI = 'पढ़ने में मदद है, प्रमाणित अनुवाद नहीं।';
export const WARNING_EN = 'A reading aid, not a certified translation.';
export const WARNING_BOTH = `${WARNING_HI} ${WARNING_EN}`;

export const CERTIFIED_HI =
  'प्रमाणित अनुवाद के लिए अपने ज़िले के राजस्व कार्यालय से कैथी अनुवादक के बारे में पूछिए। 30 जनवरी 2026 की एक ख़बर के अनुसार राज्य ने 29 अनुवादकों की सूची बनाई है और शुल्क 220 रुपये प्रति पन्ना है।';
export const CERTIFIED_EN =
  'For a certified translation, ask your district revenue office for a Kaithi translator. A news report of 30 January 2026 says the state set up a panel of 29 translators at Rs 220 per page.';

/** Counts words marked unsure OR left untouched (`chosen === null`). An unmarked word is always a doubt. */
export function countDoubts(t: Transcript): number {
  let doubts = 0;
  for (const line of t.lines) {
    for (const w of line.words) {
      if (w.unsure || w.chosen === null) doubts++;
    }
  }
  return doubts;
}

/**
 * Exports a transcript as plain text.
 * Always begins and ends with the warning, prints the doubt count, and keeps every doubt inside its line.
 */
export function transcriptToText(t: Transcript, language: 'hi' | 'en'): string {
  const hi = language === 'hi';
  const doubts = countDoubts(t);
  const out: string[] = [WARNING_BOTH, ''];
  if (t.title.trim()) out.push(t.title.trim());
  out.push(hi ? `इस पढ़ाई में ${doubts} शक हैं।` : `This reading has ${doubts} doubt${doubts === 1 ? '' : 's'}.`);
  if (t.laggi) {
    out.push(
      hi
        ? `लग्गी: ${t.laggi.length} ${t.laggi.unit === 'hath' ? 'हाथ' : t.laggi.unit === 'ft' ? 'फुट' : 'मीटर'} (गाँव के हिसाब से बदलती है)`
        : `Laggi: ${t.laggi.length} ${t.laggi.unit} (varies by locality)`,
    );
  }
  out.push('');

  t.lines.forEach((line, idx) => {
    const n = idx + 1;
    const written = line.words.map((w) => w.written).join(' ');
    const reading = line.words.map((w) => w.chosen ?? `[? ${w.written}]`).join(' ');
    out.push(hi ? `पंक्ति ${n}` : `Line ${n}`);
    out.push(`  ${hi ? 'लिखे हुए अक्षर' : 'As written'}: ${written || '—'}`);
    out.push(`  ${hi ? 'पढ़ाई' : 'Reading'}: ${reading || '—'}`);
    const lineDoubts: string[] = [];
    line.words.forEach((w, wi) => {
      if (w.unsure || w.chosen === null) {
        const label = w.chosen
          ? `${w.chosen} / ${w.written}`
          : `${w.written} (${hi ? 'चुना नहीं गया' : 'unchosen'})`;
        const extra = w.note ? ` — ${w.note}` : '';
        lineDoubts.push(hi ? `शब्द ${wi + 1}: ${label}${extra}` : `Word ${wi + 1}: ${label}${extra}`);
      }
    });
    if (lineDoubts.length) {
      out.push(`  ${hi ? 'शक' : 'Doubts'}: ${lineDoubts.join('; ')}`);
    }
  });

  out.push('', hi ? CERTIFIED_HI : CERTIFIED_EN, '', WARNING_BOTH);
  return out.join('\n');
}

function isBox(v: unknown): v is Box {
  if (!v || typeof v !== 'object') return false;
  const b = v as Record<string, unknown>;
  return (
    typeof b.x === 'number' &&
    typeof b.y === 'number' &&
    typeof b.width === 'number' &&
    typeof b.height === 'number' &&
    Number.isFinite(b.x) &&
    Number.isFinite(b.y) &&
    Number.isFinite(b.width) &&
    Number.isFinite(b.height)
  );
}

/** Validates and parses a saved transcript JSON string. Rejects wrong versions or broken structure safely. */
export function parseTranscript(json: string): { transcript: Transcript } | { problem: Problem } {
  let raw: unknown;
  try {
    raw = JSON.parse(json.replace(/^\ufeff/, ''));
  } catch {
    return {
      problem: {
        code: 'bad-json',
        message: {
          hi: 'यह फ़ाइल पढ़ी नहीं जा सकी। सही सहेजी हुई फ़ाइल चुनिए।',
          en: 'This file could not be read. Choose a saved Kaithi Kunji file.',
        },
      },
    };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      problem: {
        code: 'bad-shape',
        message: {
          hi: 'यह कैथी कुंजी की फ़ाइल नहीं लगती।',
          en: 'This does not look like a Kaithi Kunji file.',
        },
      },
    };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.version !== 1) {
    return {
      problem: {
        code: 'wrong-version',
        message: {
          hi: `यह फ़ाइल संस्करण ${String(obj.version)} की है, जो यहाँ नहीं खुलती।`,
          en: `This file has version ${String(obj.version)}, which is not supported here.`,
        },
      },
    };
  }
  if (typeof obj.title !== 'string' || typeof obj.tilt !== 'number' || !Number.isFinite(obj.tilt)) {
    return {
      problem: {
        code: 'bad-header',
        message: {
          hi: 'फ़ाइल के शीर्षक या झुकाव की जानकारी टूटी हुई है।',
          en: 'The file title or tilt field is damaged.',
        },
      },
    };
  }
  if (!isBox(obj.block) || !Array.isArray(obj.lines)) {
    return {
      problem: {
        code: 'bad-lines',
        message: {
          hi: 'फ़ाइल में पंक्तियों की सूची ठीक नहीं है।',
          en: 'The list of lines in this file is damaged.',
        },
      },
    };
  }

  const lines: TranscriptLine[] = [];
  for (const item of obj.lines) {
    if (!item || typeof item !== 'object') {
      return {
        problem: {
          code: 'bad-line',
          message: { hi: 'एक पंक्ति का डेटा टूटा हुआ है।', en: 'One line entry is damaged.' },
        },
      };
    }
    const l = item as Record<string, unknown>;
    if (
      typeof l.top !== 'number' ||
      typeof l.bottom !== 'number' ||
      !Array.isArray(l.words) ||
      typeof l.done !== 'boolean'
    ) {
      return {
        problem: {
          code: 'bad-line',
          message: { hi: 'एक पंक्ति का डेटा अधूरा है।', en: 'One line entry is incomplete.' },
        },
      };
    }
    const words: WordChoice[] = [];
    for (const wItem of l.words) {
      if (!wItem || typeof wItem !== 'object') {
        return {
          problem: {
            code: 'bad-word',
            message: { hi: 'एक शब्द का डेटा टूटा हुआ है।', en: 'One word entry is damaged.' },
          },
        };
      }
      const w = wItem as Record<string, unknown>;
      if (
        typeof w.written !== 'string' ||
        (w.mode !== 'word' && w.mode !== 'name' && w.mode !== 'number') ||
        (w.chosen !== null && typeof w.chosen !== 'string') ||
        typeof w.unsure !== 'boolean'
      ) {
        return {
          problem: {
            code: 'bad-word',
            message: { hi: 'एक शब्द का डेटा ठीक नहीं है।', en: 'One word entry is invalid.' },
          },
        };
      }
      const wc: WordChoice = {
        written: w.written,
        mode: w.mode,
        chosen: w.chosen,
        unsure: w.unsure,
        ...(typeof w.note === 'string' ? { note: w.note } : {}),
        ...(typeof w.marks === 'string' ? { marks: w.marks } : {}),
        ...(w.quantity === 'land' || w.quantity === 'money' || w.quantity === 'weight'
          ? { quantity: w.quantity }
          : {}),
      };
      words.push(wc);
    }
    lines.push({ top: l.top, bottom: l.bottom, words, done: l.done });
  }

  let laggi: Laggi | undefined;
  if (obj.laggi !== undefined) {
    if (
      typeof obj.laggi === 'object' &&
      obj.laggi !== null &&
      typeof (obj.laggi as Record<string, unknown>).length === 'number' &&
      ['hath', 'ft', 'm'].includes(String((obj.laggi as Record<string, unknown>).unit))
    ) {
      const lg = obj.laggi as Record<string, unknown>;
      laggi = { length: lg.length as number, unit: lg.unit as Laggi['unit'] };
    } else {
      return {
        problem: {
          code: 'bad-laggi',
          message: { hi: 'लग्गी का मान सही नहीं है।', en: 'The saved laggi value is invalid.' },
        },
      };
    }
  }

  return {
    transcript: {
      version: 1,
      title: obj.title,
      tilt: obj.tilt,
      block: obj.block,
      ...(laggi ? { laggi } : {}),
      lines,
    },
  };
}
