/*
 * Wording that agents misread: stand-ins for the developer, curly quotes, and first paragraphs
 * too long for an `llms.txt` line. `scripts/check-wording.ts` runs it on the sources from
 * `pnpm check`. Vale checks stand-ins and curly quotes in the prose files (`.vale/styles/Elanor`).
 */

const standIn =
  /\b(?:the (?:application|caller|owner|user)|an application|applications|consumers?)\b(?! setup|\/)/gi;
const curlyQuote = /[“”‘’]/g;
const maxDescriptionWords = 35;
const maxDescriptionSentences = 2;
// A sentence ends at a stop, also inside closing quotes or brackets; abbreviations don't end one.
const sentenceEnd = /[.!?]["')\]]?(?=\s|$)/g;
const abbreviation = /\b(?:e\.g|i\.e)\./g;

/** The first paragraph after the H1, as plain text, or `undefined` when there is none. */
export function firstParagraph(body: string): string | undefined {
  // `$(?![\s\S])` is the end of the body: with the `m` flag, a bare `$` ends each line.
  const paragraph = /^# .+\n\n([\s\S]+?)(?:\n\n|$(?![\s\S]))/m.exec(body)?.[1];
  if (!paragraph || paragraph.startsWith('<')) return undefined;
  return paragraph.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\s+/g, ' ');
}

function at(file: string, text: string, index: number): string {
  const line = text.slice(0, index).split('\n').length;
  const context = text.slice(Math.max(0, index - 20), index + 20).replace(/\s+/g, ' ');
  return `${file}:${line} ("…${context}…")`;
}

/**
 * Each problem as `file:line ("…context…"): what to do`. `prose` is where stand-ins count, such as
 * an example's comments; curly quotes count anywhere in `text`.
 */
export function wordingProblems(file: string, text: string, prose = text): string[] {
  return [
    ...[...prose.matchAll(standIn)].map(
      (match) =>
        `${at(file, text, match.index)}: address the developer as "you", not "${match[0]}".`,
    ),
    ...[...text.matchAll(curlyQuote)].map(
      (match) => `${at(file, text, match.index)}: use straight quotes, not ${match[0]}.`,
    ),
  ];
}

/** Vale's comments, as Vale reads them: a JSX comment in MDX or an HTML comment, with any spacing. */
export const valeComment = /\{\/\*\s*vale\b[\s\S]*?\*\/\}|<!--\s*vale\b[\s\S]*?-->/g;
const exception = /^(?:\{\/\*|<!--)\s*vale\s+([\w-]+\.[\w-]+)\s*=\s*(NO|YES)\s*(?:\*\/\}|-->)$/;
const reasonComment = /^[ \t]*(?:\{\/\*([\s\S]*?)\*\/\}|<!--([\s\S]*?)-->)/;

/**
 * Problems with Vale's one-time exceptions: each turns off one rule, gives its reason in a comment
 * on the same line, and ends with `= YES` after one paragraph.
 */
export function exceptionProblems(file: string, text: string): string[] {
  const problems: string[] = [];
  for (const match of text.matchAll(valeComment)) {
    const where = at(file, text, match.index);
    const [, rule, state] = exception.exec(match[0]) ?? [];
    if (!rule) {
      problems.push(
        `${where}: turn off one rule, as in "vale Google.Passive = NO", never "vale off".`,
      );
      continue;
    }
    if (state === 'YES') continue;
    const after = text.slice(match.index + match[0].length);
    const reason = reasonComment.exec(after);
    const because = (reason?.[1] ?? reason?.[2] ?? '').trim();
    if (!because || /^vale\b/.test(because)) {
      problems.push(
        `${where}: give the reason for turning off ${rule} in a comment on the same line.`,
      );
    }
    const end = new RegExp(
      `(?:\\{/\\*|<!--)\\s*vale\\s+${rule.replace('.', '\\.')}\\s*=\\s*YES\\s*(?:\\*/\\}|-->)`,
    ).exec(after);
    // Blank lines may set the comments apart (oxfmt does that to Markdown's), not split the passage.
    const passage = after.slice(reason?.[0].length ?? 0, end?.index).trim();
    if (!end || /\n[ \t]*\n/.test(passage)) {
      problems.push(`${where}: end the exception with "vale ${rule} = YES" after one paragraph.`);
    } else if (/^(?:[-|]|\d+\.)/.test(passage)) {
      problems.push(`${where}: put the exception around one paragraph, not a list or table.`);
    }
  }
  return problems;
}

/** A problem with a component page's first paragraph, the page's `llms.txt` line. */
export function descriptionProblem(file: string, body: string): string | undefined {
  const paragraph = firstParagraph(body);
  if (!paragraph) return `${file}: start the page with an H1 and a one-paragraph description.`;
  const start = `("${paragraph.slice(0, 40)}…")`;
  const words = paragraph.split(' ').filter(Boolean).length;
  if (words > maxDescriptionWords) {
    return `${file} ${start}: keep the first paragraph to ${maxDescriptionWords} words, not ${words}.`;
  }
  const plain = paragraph.replace(/`[^`]*`/g, 'code').replace(abbreviation, 'eg');
  const sentences = plain.match(sentenceEnd)?.length ?? 0;
  if (sentences > maxDescriptionSentences) {
    return `${file} ${start}: keep the first paragraph to ${maxDescriptionSentences} sentences, not ${sentences}.`;
  }
  return undefined;
}
