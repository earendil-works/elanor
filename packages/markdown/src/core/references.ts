import {characterEntities} from 'character-entities';

// Named references from HTML's table, read as data: decoding one sets no element's `innerHTML`, so
// a page that enforces Trusted Types reads the text's references too.
const reference = /&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z][A-Za-z0-9]{1,31}));/g;

function codePoint(code: number): string {
  const valid = code !== 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff);
  return valid ? String.fromCodePoint(code) : '\uFFFD';
}

/** `text` with its character references (`&amp;`, `&#35;`, `&#x22;`) decoded, as CommonMark reads them. */
export function decodeReferences(text: string): string {
  if (!text.includes('&')) return text;
  return text.replace(reference, (match, decimal?: string, hex?: string, name?: string) => {
    if (decimal !== undefined) return codePoint(Number(decimal));
    if (hex !== undefined) return codePoint(Number.parseInt(hex, 16));
    return name !== undefined && Object.hasOwn(characterEntities, name)
      ? (characterEntities[name] ?? match)
      : match;
  });
}
