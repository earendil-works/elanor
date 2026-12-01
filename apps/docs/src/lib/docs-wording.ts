/*
 * Wording that agents misread in JSDoc and examples: stand-ins for the developer and curly quotes.
 * `scripts/check-wording.ts` runs it from `pnpm check`; `.vale/styles/Elanor` has the same rules
 * for the prose files.
 */

const standIn =
  /\b(?:the (?:application|caller|owner|user)|an application|applications|consumers?)\b(?! setup|\/)/gi;
const curlyQuote = /[“”‘’]/g;

/** The first paragraph after the H1, as plain text, or `undefined` when there is none. */
export function firstParagraph(body: string): string | undefined {
  const paragraph = /^# .+\n\n([\s\S]+?)(?:\n\n|$)/m.exec(body)?.[1];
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
