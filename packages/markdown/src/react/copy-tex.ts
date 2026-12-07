import type {ClipboardEvent} from 'react';

/**
 * Copies a selection with formulas in it as text, each formula as its TeX with its delimiters
 * (`data-tex`) in place of what draws it, as KaTeX's copy-tex extension does. A selection that
 * starts or ends inside a formula takes the whole formula.
 */
export function copyFormulasAsTex(event: ClipboardEvent<HTMLElement>): void {
  const selection = globalThis.getSelection();
  if (selection === null || selection.isCollapsed || selection.rangeCount === 0) return;
  const range = selection.getRangeAt(0).cloneRange();
  const formulaAround = (node: Node) =>
    (node instanceof Element ? node : node.parentElement)?.closest('[data-tex]');
  const startFormula = formulaAround(range.startContainer);
  const endFormula = formulaAround(range.endContainer);
  if (startFormula) range.setStartBefore(startFormula);
  if (endFormula) range.setEndAfter(endFormula);
  const fragment = range.cloneContents();
  const formulas = fragment.querySelectorAll('[data-tex]');
  if (formulas.length === 0) return;
  for (const formula of formulas) {
    formula.replaceWith(formula.getAttribute('data-tex') ?? '');
  }
  event.clipboardData.setData('text/plain', fragment.textContent);
  event.preventDefault();
}
