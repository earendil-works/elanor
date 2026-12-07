// The search budget of the paragraph each lexer is reading (limits.ts). The lexer starts it; the
// rules that search ahead spend it.
import type {Lexer} from 'marked';

import {searchBudgetBase, searchBudgetPerCharacter} from './limits.ts';

const remaining = new WeakMap<Lexer, number>();

/** Starts the budget of a paragraph `length` characters long. */
export function startSearchBudget(lexer: Lexer, length: number): void {
  remaining.set(lexer, searchBudgetPerCharacter * length + searchBudgetBase);
}

function left(lexer: Lexer): number {
  const budget = remaining.get(lexer);
  if (budget === undefined) throw new Error('No search budget: lex with the bounded lexer.');
  return budget;
}

/** Whether the paragraph `lexer` reads has budget left. */
export const canSearch = (lexer: Lexer): boolean => left(lexer) > 0;

/** Spends `characters` of the budget of the paragraph `lexer` reads. */
export function spendSearch(lexer: Lexer, characters: number): void {
  remaining.set(lexer, left(lexer) - characters);
}
