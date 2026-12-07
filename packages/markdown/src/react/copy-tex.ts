import type {ClipboardEvent} from 'react';

/**
 * Line breaks around an element as text, as `innerText` has them but without layout, which a
 * detached copy has none of: a blank line around paragraphs, headings, quotes, code blocks, lists
 * and tables, a line break around list items and table rows.
 */
const breaks = new Map<string, number>([
  ...[
    'p',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'blockquote',
    'pre',
    'ul',
    'ol',
    'table',
    'figure',
  ].map((tag) => [tag, 2] as const),
  ...['li', 'tr', 'div', 'hr'].map((tag) => [tag, 1] as const),
]);

/**
 * `node` as plain text: its text with line breaks between blocks, a `<br>` as a line break, and a
 * tab between table cells, as browsers copy a table.
 */
function plainText(node: Node): string {
  let text = '';
  /** The line breaks the next text needs before it. */
  let pending = 0;
  const write = (content: string) => {
    if (content === '') return;
    if (text !== '' && pending > 0) {
      const present = text.length - text.replace(/\n*$/, '').length;
      text += '\n'.repeat(Math.max(0, pending - present));
    }
    pending = 0;
    text += content;
  };
  const visit = (current: Node) => {
    if (current instanceof Text) {
      write(current.data);
      return;
    }
    if (!(current instanceof Element)) {
      current.childNodes.forEach(visit);
      return;
    }
    const tag = current.localName;
    if (tag === 'br') {
      write('\n');
      return;
    }
    if ((tag === 'td' || tag === 'th') && current.previousElementSibling !== null) write('\t');
    const around = breaks.get(tag) ?? 0;
    pending = Math.max(pending, around);
    current.childNodes.forEach(visit);
    pending = Math.max(pending, around);
  };
  visit(node);
  return text;
}

const formulaAround = (node: Node) =>
  (node instanceof Element ? node : node.parentElement)?.closest('[data-tex]');

/**
 * Copies a selection with formulas in it, each formula in the plain text as its TeX with its
 * delimiters (`data-tex`: `$…$` in a line, `$$…$$` on its own) and the blocks on their own lines.
 * The HTML keeps the formulas as drawn. A selection that starts or ends inside a formula takes the
 * whole formula, as KaTeX's copy-tex does. Without a formula, the browser copies as it does.
 */
export function copyFormulasAsTex(event: ClipboardEvent<HTMLElement>): void {
  const selection = globalThis.getSelection();
  if (selection === null || selection.isCollapsed || selection.rangeCount === 0) return;
  const range = selection.getRangeAt(0).cloneRange();
  const startFormula = formulaAround(range.startContainer);
  const endFormula = formulaAround(range.endContainer);
  if (startFormula) range.setStartBefore(startFormula);
  if (endFormula) range.setEndAfter(endFormula);
  const fragment = range.cloneContents();
  const formulas = fragment.querySelectorAll('[data-tex]');
  if (formulas.length === 0) return;
  const html = document.createElement('div');
  html.append(fragment.cloneNode(true));
  for (const formula of formulas) {
    formula.replaceWith(formula.getAttribute('data-tex') ?? '');
  }
  event.clipboardData.setData('text/html', html.innerHTML);
  event.clipboardData.setData('text/plain', plainText(fragment));
  event.preventDefault();
}
