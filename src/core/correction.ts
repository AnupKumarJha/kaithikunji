export interface CorrectionInput {
  lineId: string;
  field: 'written' | 'normal' | 'modern' | 'box';
  now: string;
  shouldBe: string;
  why: string;
}

const REPO_ISSUES = 'https://github.com/AnupKumarJha/kaithikunji/issues/new';

/**
 * Prepares a plain-text GitHub issue URL, title and body for reporting an error on a published plate line.
 * Never used for a user's own private photograph.
 */
export function correctionIssue(input: CorrectionInput): { url: string; title: string; body: string } {
  const lineId = input.lineId.trim();
  const title = `Correction: ${lineId} (${input.field})`;
  const lines = [
    `Line: ${lineId}`,
    `Field: ${input.field}`,
    `Currently shown: ${input.now.trim()}`,
    `Should be: ${input.shouldBe.trim()}`,
  ];
  if (input.why.trim()) lines.push(`Reason: ${input.why.trim()}`);
  lines.push('', 'Source: Grierson, A Handbook to the Kayathi Character (1881).');
  const body = lines.join('\n');
  const params = new URLSearchParams({ title, body });
  return { url: `${REPO_ISSUES}?${params.toString()}`, title, body };
}
