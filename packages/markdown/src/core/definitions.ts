import type {Links} from 'marked';

import type {CutBlock} from './blocks.ts';
import type {Lexed} from './parse.ts';

/** A definition's address and title, as marked keeps it. */
export interface Definition {
  readonly href: string;
  readonly title: string | null;
}

/** A link reference definition: its label, as marked normalizes labels, and what it holds. */
export type Defined = readonly [label: string, definition: Definition];

declare const opaque: unique symbol;

/**
 * The link reference definitions of a text that one of its blocks reads, each label's first. Only
 * `MarkdownBlocks` makes them.
 */
export interface LinkDefinitions {
  readonly [opaque]: true;
}

/**
 * `text` in a string of its own: marked's are slices of the text it read, which a definition kept
 * from one version to the next would keep whole.
 */
const copied = (text: string) => [...text].join('');

/** A label's definition, and whether a settled block holds it, which no later one changes. */
interface Held {
  readonly definition: Definition;
  readonly settled: boolean;
}

type Trie =
  | {readonly held: readonly (Held | undefined)[]}
  | {readonly tries: readonly (Trie | undefined)[]};

const bits = 5;
const slot = (id: number, shift: number) => (id >>> shift) & ((1 << bits) - 1);

/**
 * What each label holds, by the label's id: a change copies the path to it and shares the rest, so
 * a text's versions, and its forks', take room for what each changed.
 */
class Versioned {
  static readonly none = new Versioned({held: []}, 0);
  readonly #trie: Trie;
  /** How many bits of an id the levels above the labels take. */
  readonly #shift: number;

  private constructor(trie: Trie, shift: number) {
    this.#trie = trie;
    this.#shift = shift;
  }

  get(id: number): Held | undefined {
    if (id >>> (this.#shift + bits) !== 0) return undefined;
    let trie: Trie | undefined = this.#trie;
    for (let shift = this.#shift; trie !== undefined && 'tries' in trie; shift -= bits)
      trie = trie.tries[slot(id, shift)];
    return trie?.held[slot(id, 0)];
  }

  with(id: number, held: Held | undefined): Versioned {
    let trie = this.#trie;
    let shift = this.#shift;
    for (; id >>> (shift + bits) !== 0; shift += bits) trie = {tries: [trie]};
    const set = (at: Trie | undefined, level: number): Trie => {
      if (level === 0) {
        const labels = at !== undefined && 'held' in at ? [...at.held] : [];
        labels[slot(id, 0)] = held;
        return {held: labels};
      }
      const tries = at !== undefined && 'tries' in at ? [...at.tries] : [];
      tries[slot(id, level)] = set(tries[slot(id, level)], level - bits);
      return {tries};
    };
    return new Versioned(set(trie, shift), shift);
  }
}

/** Labels' ids, which a `MarkdownBlocks` and its forks share: an id names a label in all of them. */
class Labels {
  readonly #ids = new Map<string, number>();

  find(label: string): number | undefined {
    return this.#ids.get(label);
  }

  id(label: string): number {
    const known = this.#ids.get(label);
    if (known !== undefined) return known;
    const id = this.#ids.size;
    this.#ids.set(copied(label), id);
    return id;
  }
}

/** A text's definitions in one version. */
class Version implements LinkDefinitions {
  declare readonly [opaque]: true;
  readonly #labels: Labels;
  readonly #held: Versioned;

  constructor(labels: Labels, held: Versioned) {
    this.#labels = labels;
    this.#held = held;
  }

  get(label: string): Definition | undefined {
    const id = this.#labels.find(label);
    return id === undefined ? undefined : this.#held.get(id)?.definition;
  }
}

/** Whether `definitions` define `label`. */
export const defines = (definitions: LinkDefinitions, label: string): boolean =>
  definitions instanceof Version && definitions.get(label) !== undefined;

/**
 * marked's `links` for one lex of a block: `definitions`, which already hold the block's own as
 * far as they're written, so marked adds none. Each label it looks up goes into `lookedUp`: marked
 * reads `links` by label only, never its keys. None for a block without them, or a copy of one,
 * such as `structuredClone` makes: marked keeps the block's own.
 */
export function links(
  definitions: LinkDefinitions | undefined,
  lookedUp?: Set<string>,
): Links | undefined {
  if (!(definitions instanceof Version)) return undefined;
  const find = (label: string) => {
    lookedUp?.add(label);
    return definitions.get(label);
  };
  return new Proxy<Links>(Object.create(null), {
    get: (_, label: string) => find(label),
    getOwnPropertyDescriptor: (_, label: string) => {
      const value = find(label);
      return value === undefined
        ? undefined
        : {value, writable: true, enumerable: true, configurable: true};
    },
    set: () => true,
  });
}

const unchanged: ReadonlySet<string> = new Set();

const same = (a: Definition | undefined, b: Definition | undefined) =>
  a?.href === b?.href && a?.title === b?.title;

/** Each label's first of `definitions`. */
const firsts = (definitions: readonly Defined[]): ReadonlyMap<string, Definition> => {
  const byLabel = new Map<string, Definition>();
  for (const [label, definition] of definitions)
    if (!byLabel.has(label)) byLabel.set(label, definition);
  return byLabel;
};

/** The blocks of an update, settled and open. */
interface Blocks {
  readonly settled: readonly CutBlock[];
  readonly open: readonly CutBlock[];
}

/**
 * A text's definitions as its blocks arrive, `MarkdownBlocks`' own: those of its settled blocks,
 * which stay, and of its open blocks, read again with each update.
 */
export class TextDefinitions {
  #labels = new Labels();
  #held = Versioned.none;
  #current: LinkDefinitions = new Version(this.#labels, this.#held);
  /** The open blocks' definitions in the last update, each label's first. */
  #open: ReadonlyMap<string, Definition> = new Map();
  readonly #lexed: (block: CutBlock, definitions: LinkDefinitions) => Lexed;
  /** The labels each block looks up with its own definitions: the same for every fork. */
  readonly #lookedUp: WeakMap<CutBlock, ReadonlySet<string>>;

  constructor(
    lexed: (block: CutBlock, definitions: LinkDefinitions) => Lexed,
    lookedUp = new WeakMap<CutBlock, ReadonlySet<string>>(),
  ) {
    this.#lexed = lexed;
    this.#lookedUp = lookedUp;
  }

  /** The text's definitions, as the blocks made in the last update read them. */
  get current(): LinkDefinitions {
    return this.#current;
  }

  fork(): TextDefinitions {
    const fork = new TextDefinitions(this.#lexed, this.#lookedUp);
    fork.#labels = this.#labels;
    fork.#held = this.#held;
    fork.#current = this.#current;
    fork.#open = this.#open;
    return fork;
  }

  /**
   * Reads the open blocks' definitions, in the order of the text, and returns the labels whose
   * definition arrived, changed or went.
   */
  read(open: readonly Defined[]): ReadonlySet<string> {
    if (open.length === 0 && this.#open.size === 0) return unchanged;
    const opened = firsts(open);
    const changed = new Set<string>();
    for (const label of new Set([...this.#open.keys(), ...opened.keys()])) {
      const held = this.#holding(label);
      const definition = opened.get(label);
      if (held?.settled !== true && !same(held?.definition, definition)) changed.add(label);
    }
    this.#open = opened;
    if (changed.size === 0) return changed;
    for (const label of changed) {
      const definition = opened.get(label);
      this.#hold(label, definition === undefined ? undefined : {definition, settled: false});
    }
    this.#current = new Version(this.#labels, this.#held);
    return changed;
  }

  /**
   * Keeps the definitions of the blocks that settle, read with the open ones: no later one
   * changes them. They stay what `current` holds.
   */
  settle(settling: readonly Defined[]): void {
    for (const [label] of settling) {
      const held = this.#holding(label);
      if (held?.settled === false) this.#hold(label, {definition: held.definition, settled: true});
    }
  }

  #holding(label: string): Held | undefined {
    const id = this.#labels.find(label);
    return id === undefined ? undefined : this.#held.get(id);
  }

  /** `label` holds `held`, a definition copied out of the text it was read in, or none. */
  #hold(label: string, held: Held | undefined) {
    const id = this.#labels.id(label);
    let kept: Held | undefined;
    if (held !== undefined) {
      const {href, title} = held.definition;
      const definition = {href: copied(href), title: title === null ? null : copied(title)};
      kept = {definition, settled: held.settled};
    }
    this.#held = this.#held.with(id, kept);
  }

  /**
   * The blocks, settled and open, each that shows otherwise with the text's definitions now made
   * anew by `renew`, with them; the others as they are. `changed`: the labels whose definition
   * arrived, changed or went in this update.
   */
  renewed(
    blocks: Blocks,
    changed: ReadonlySet<string>,
    renew: (block: CutBlock) => CutBlock,
  ): Blocks {
    const labels = [...changed];
    const renewedIn = (blocks: readonly CutBlock[]) =>
      blocks.map((block) => {
        const now = this.#shownOtherwise(block, labels);
        if (now === undefined) return block;
        const renewed = renew(block);
        this.#lookedUp.set(renewed, now.lookedUp);
        return renewed;
      });
    return {settled: renewedIn(blocks.settled), open: renewedIn(blocks.open)};
  }

  /**
   * How `block` reads with the text's definitions, if it looks up one of `changed` and shows
   * otherwise than with its own: marked looks up a label in a code span too, and in a `<code>`,
   * where its definition changes nothing.
   */
  #shownOtherwise(block: CutBlock, changed: readonly string[]): Lexed | undefined {
    const own = block.definitions;
    if (own === this.#current) return undefined;
    const lookedUp = this.#lookUp(block);
    if (!changed.some((label) => lookedUp.has(label))) return undefined;
    const now = this.#lexed(block, this.#current);
    return now.shown === this.#lexed(block, own).shown ? undefined : now;
  }

  #lookUp(block: CutBlock): ReadonlySet<string> {
    const known = this.#lookedUp.get(block);
    if (known !== undefined) return known;
    const {lookedUp} = this.#lexed(block, block.definitions);
    this.#lookedUp.set(block, lookedUp);
    return lookedUp;
  }
}
