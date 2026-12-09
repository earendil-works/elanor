// The search budget of the paragraph a lexer is reading (limits.ts). Each bounded lexer keeps its
// own, as marked's lexer keeps its `state`, and starts it at each paragraph; the rules that search
// ahead spend it.
import type {Lexer} from 'marked';

import {searchBudgetBase, searchBudgetPerCharacter} from './limits.ts';

export class SearchBudget {
  #left: number | undefined;

  /** Starts the budget of a paragraph `length` characters long. */
  start(length: number): void {
    this.#left = searchBudgetPerCharacter * length + searchBudgetBase;
  }

  #started(): number {
    if (this.#left === undefined) throw new Error('No search budget: lex with the bounded lexer.');
    return this.#left;
  }

  /** Whether the paragraph has budget left. */
  canSearch(): boolean {
    return this.#started() > 0;
  }

  /** Spends `characters` of the paragraph's budget. */
  spend(characters: number): void {
    this.#left = this.#started() - characters;
  }
}

/** The search budget of the paragraph `lexer` reads: the bounded lexer's own. */
export function searchBudget(lexer: Lexer): SearchBudget {
  if (!('searchBudget' in lexer) || !(lexer.searchBudget instanceof SearchBudget)) {
    throw new Error('No search budget: lex with the bounded lexer.');
  }
  return lexer.searchBudget;
}
