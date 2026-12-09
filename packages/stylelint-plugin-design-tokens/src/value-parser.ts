import valueParser, {type Node} from 'postcss-value-parser';

const COLOR_FUNCTIONS = new Set([
  'rgb',
  'rgba',
  'hsl',
  'hsla',
  'hwb',
  'lab',
  'lch',
  'oklab',
  'oklch',
  'color',
  'color-mix',
]);
const NAMED_COLORS = new Set([
  'black',
  'white',
  'red',
  'green',
  'blue',
  'yellow',
  'purple',
  'gray',
  'grey',
  'orange',
  'pink',
]);
/**
 * A length a token could hold: absolute (`px`, `rem`) or relative to the font (`em`, `ex`, `ch`,
 * `cap`, `ic`, and their root forms). A font-relative length is still a chosen size; express it
 * as a token, or as a token factor of `1em` (see `isUnitOperand`). `lh` is structural: one line.
 */
const DIMENSION = /^[-+]?(?:\d*\.)?\d+(px|r?em|r?ex|r?ch|r?cap|r?ic)$/i;
/** The unit a token factor scales in `calc()`, such as `1em`. */
const UNIT_LENGTH = /^1(?:r?em|r?ex|r?ch|r?cap|r?ic)$/i;
/** A CSS time literal, such as `150ms` or `0.3s`. */
export const TIME = /^[-+]?(?:\d*\.)?\d+m?s$/i;
const EASING_KEYWORDS = /^(?:ease|ease-in|ease-out|ease-in-out|linear)$/i;
const EASING_FUNCTIONS = new Set(['cubic-bezier', 'linear']);
const NUMBER = /^[-+]?(?:\d*\.)?\d+$/;
const FONT_WEIGHT_KEYWORDS = /^(?:normal|bold|bolder|lighter)$/;
const GENERIC_FONT_FAMILIES =
  /^(?:serif|sans-serif|monospace|system-ui|inherit|initial|unset|revert)$/;

export interface LiteralPolicy {
  allowUnitlessZero: boolean;
}

/**
 * Where a `font` shorthand is: before the size, right after the `/` before the line height, or
 * past the size.
 */
type FontPosition = 'beforeSize' | 'lineHeight' | 'afterSize';

/**
 * Where a value read through a custom property stands in the value that reads it, as far as its
 * literals depend on it.
 */
export type Slot =
  | {kind: 'value'}
  /** A factor of a token in calc(): a lone number passes, and with `unit`, a lone `1em` too. */
  | {kind: 'factor'; unit: boolean}
  | {kind: 'font'; position: FontPosition};

export const VALUE_SLOT: Slot = {kind: 'value'};

/** What a value's literals depend on beyond the value itself. */
export interface LiteralContext extends LiteralPolicy {
  slot: Slot;
  /**
   * Whether a calc() operand holds a token or a custom property set outside the stylesheet: a
   * number multiplying or dividing it is a factor, not a design value.
   */
  holdsToken: (operand: Node) => boolean;
}

export interface LiteralValue {
  value: string;
  category:
    | 'color'
    | 'cubicBezier'
    | 'dimension'
    | 'duration'
    | 'fontFamily'
    | 'fontWeight'
    | 'number';
}

/** A custom property a value reads through `var()`, and where the `var()` stands. */
export interface VariableRead {
  name: string;
  slot: Slot;
}

export function significantNodes(nodes: Node[]): Node[] {
  return nodes.filter((node) => node.type !== 'space' && node.type !== 'comment');
}

const isProductOperator = (node: Node | undefined): boolean =>
  node?.value === '*' || node?.value === '/';

/**
 * Checks whether a calc() operand is a factor: multiplied, or the divisor, in a product that holds
 * a token. Signs and ratios derive geometry from a token; they are not additional brand values.
 *
 * @param operands The calc() operands without spaces and comments.
 * @param index The operand to check.
 * @param holdsToken Whether an operand holds a token.
 * @returns Whether the operand is a factor.
 */
function isFactor(
  operands: Node[],
  index: number,
  holdsToken: LiteralContext['holdsToken'],
): boolean {
  const before = operands[index - 1]?.value;
  if (before !== '*' && before !== '/' && operands[index + 1]?.value !== '*') return false;
  let start = index;
  let end = index;
  while (isProductOperator(operands[start - 1])) start -= 2;
  while (isProductOperator(operands[end + 1])) end += 2;
  return operands
    .slice(start, end + 1)
    .some((operand, offset) => start + offset !== index && holdsToken(operand));
}

/**
 * Checks whether a calc() operand is where the unit a token factor scales stands, as in
 * `calc(var(--semantic-number-font-scale-inline-code) * 1em)`: multiplied by an operand that
 * holds a token. Any other font-relative length is a literal.
 *
 * @param operands The calc() operands without spaces and comments.
 * @param index The operand to check.
 * @param holdsToken Whether an operand holds a token.
 * @returns Whether a lone `1em` there only turns a token factor into a length.
 */
function isUnitOperand(
  operands: Node[],
  index: number,
  holdsToken: LiteralContext['holdsToken'],
): boolean {
  const multiplies = (offset: number): boolean => {
    const operand = operands[index + 2 * offset];
    return operands[index + offset]?.value === '*' && operand !== undefined && holdsToken(operand);
  };
  return multiplies(-1) || multiplies(1);
}

function operandSlot(
  operands: Node[],
  index: number,
  holdsToken: LiteralContext['holdsToken'],
): Slot {
  // A unit's operand multiplies a token, so it's a factor too.
  return isFactor(operands, index, holdsToken)
    ? {kind: 'factor', unit: isUnitOperand(operands, index, holdsToken)}
    : VALUE_SLOT;
}

/**
 * Walks the top level of a `font` shorthand from a position.
 *
 * @param nodes The parsed value.
 * @param start Where the value starts in the shorthand.
 * @returns Each significant node with the position before it.
 */
function* fontShorthand(
  nodes: Node[],
  start: FontPosition,
): Generator<{node: Node; position: FontPosition}> {
  let position = start;
  for (const node of significantNodes(nodes)) {
    yield {node, position};
    if (node.type === 'div') {
      if (node.value === '/' && position !== 'beforeSize') position = 'lineHeight';
    } else if (position === 'lineHeight') {
      position = 'afterSize';
    } else if (position === 'beforeSize' && node.type === 'word' && DIMENSION.test(node.value)) {
      position = 'afterSize';
    }
  }
}

/**
 * Finds the custom properties a value reads and where each `var()` stands. A `var()` takes the
 * place of what it stands in, so the lone `var()` in a value read through a custom property stands
 * where that value does. A fallback's `var()` stands in a plain value: like a fallback's literals,
 * it isn't a factor.
 *
 * @param property The CSS property that reads the value.
 * @param nodes The parsed value.
 * @param context Where the value stands, and which calc() operands hold tokens.
 * @returns The reads in source order.
 */
export function variableReads(
  property: string,
  nodes: Node[],
  {slot, holdsToken}: Pick<LiteralContext, 'slot' | 'holdsToken'>,
): VariableRead[] {
  const reads: VariableRead[] = [];
  const read = (node: Node, readSlot: Slot): void => {
    if (node.type !== 'function') return;
    const name = node.value.toLowerCase();
    if (name === 'var') {
      const [variable, , ...fallback] = significantNodes(node.nodes);
      if (variable?.value.startsWith('--')) reads.push({name: variable.value, slot: readSlot});
      for (const child of fallback) read(child, VALUE_SLOT);
    } else if (name === 'calc') {
      const operands = significantNodes(node.nodes);
      for (const [index, operand] of operands.entries())
        read(operand, operandSlot(operands, index, holdsToken));
    } else if (name !== 'url') {
      for (const child of node.nodes) read(child, VALUE_SLOT);
    }
  };

  const [lone, ...rest] = significantNodes(nodes);
  if (lone && rest.length === 0) read(lone, slot);
  else if (property.toLowerCase() === 'font') {
    const start = slot.kind === 'font' ? slot.position : 'beforeSize';
    for (const {node, position} of fontShorthand(nodes, start))
      read(node, {kind: 'font', position});
  } else {
    for (const node of nodes) read(node, VALUE_SLOT);
  }
  return reads;
}

/**
 * Extracts custom property references from CSS `var()` functions.
 *
 * @param value The CSS value to parse.
 * @returns The referenced custom property names in source order.
 */
export function customPropertiesInValue(value: string): string[] {
  const properties: string[] = [];
  valueParser(value).walk((node) => {
    if (node.type !== 'function' || node.value.toLowerCase() !== 'var') return;
    const property = node.nodes.find(
      (child) => child.type === 'word' && child.value.startsWith('--'),
    );
    if (property) properties.push(property.value);
  });
  return properties;
}

/**
 * Checks whether a CSS property can contain a tokenizable color value.
 *
 * @param property The normalized CSS property name.
 * @returns Whether color literals should be inspected for the property.
 */
function isColorProperty(property: string): boolean {
  return (
    property === 'color' ||
    property === 'background' ||
    property === 'background-color' ||
    property === 'fill' ||
    property === 'stroke' ||
    property === 'box-shadow' ||
    property === 'text-shadow' ||
    /(?:^|-)color$/.test(property) ||
    /^(?:border|outline)(?:-|$)/.test(property)
  );
}

/**
 * Checks whether a CSS property can contain a tokenizable dimension value.
 *
 * @param property The normalized CSS property name.
 * @returns Whether dimension literals should be inspected for the property.
 */
function isDimensionProperty(property: string): boolean {
  return (
    /^(?:margin|padding|gap|row-gap|column-gap|inset|top|right|bottom|left|width|height|min-width|max-width|min-height|max-height|border-radius|border-width|outline-width|outline-offset|scroll-margin|scroll-padding|grid-template|transform|translate|flex-basis|font-size|letter-spacing|box-shadow|text-shadow)(?:-|$)/.test(
      property,
    ) ||
    /^(?:min-|max-)?(?:inline-size|block-size)$/.test(property) ||
    /^(?:background|border|outline|font)$/.test(property)
  );
}

/**
 * Checks whether a CSS property can contain a tokenizable unitless number.
 *
 * @param property The normalized CSS property name.
 * @returns Whether number literals should be inspected for the property.
 */
function isNumberProperty(property: string): boolean {
  return /^(?:opacity|line-height|transform|scale|z-index|aspect-ratio)$/.test(property);
}

/**
 * Checks whether a zero is a design value rather than structural absence: the
 * transparent end of a fade, which `opacity.hidden` represents.
 *
 * @param property The normalized CSS property name.
 * @returns Whether unitless zero should be inspected for the property.
 */
function isZeroTokenized(property: string): boolean {
  return property === 'opacity';
}

/**
 * Checks whether a CSS property can contain a tokenizable duration.
 *
 * @param property The normalized CSS property name.
 * @returns Whether time literals should be inspected for the property.
 */
function isDurationProperty(property: string): boolean {
  return /^(?:transition|animation)(?:-(?:duration|delay))?$/.test(property);
}

/**
 * Checks whether a CSS property can contain a tokenizable easing curve.
 *
 * @param property The normalized CSS property name.
 * @returns Whether easing keywords and functions should be inspected for the property.
 */
function isEasingProperty(property: string): boolean {
  return /^(?:transition|animation)(?:-timing-function)?$/.test(property);
}

/**
 * Classifies a parsed value node when it is tokenizable for a CSS property.
 *
 * @param node The parsed value node.
 * @param property The normalized CSS property name.
 * @param policy The configured literal exceptions.
 * @returns The classified literal, or `undefined` when the node is not tokenizable.
 */
function literalFromNode(
  node: Node,
  property: string,
  policy: LiteralPolicy,
): LiteralValue | undefined {
  if (
    node.type === 'function' &&
    COLOR_FUNCTIONS.has(node.value.toLowerCase()) &&
    isColorProperty(property)
  ) {
    return {value: valueParser.stringify(node), category: 'color'};
  }
  if (
    node.type === 'function' &&
    EASING_FUNCTIONS.has(node.value.toLowerCase()) &&
    isEasingProperty(property)
  ) {
    return {value: valueParser.stringify(node), category: 'cubicBezier'};
  }
  if (node.type === 'string' && property === 'font-family') {
    return {value: node.value, category: 'fontFamily'};
  }
  if (node.type !== 'word') return undefined;

  const word = node.value;
  if (
    isColorProperty(property) &&
    (/^#[\da-f]{3,8}$/i.test(word) || NAMED_COLORS.has(word.toLowerCase()))
  ) {
    return {value: word, category: 'color'};
  }
  if (isDurationProperty(property) && TIME.test(word)) {
    return {value: word, category: 'duration'};
  }
  if (isEasingProperty(property) && EASING_KEYWORDS.test(word)) {
    return {value: word, category: 'cubicBezier'};
  }
  if (isDimensionProperty(property) && DIMENSION.test(word)) {
    return {value: word, category: 'dimension'};
  }
  if (property === 'font-weight' && (NUMBER.test(word) || FONT_WEIGHT_KEYWORDS.test(word))) {
    return {value: word, category: 'fontWeight'};
  }
  if (isNumberProperty(property) && NUMBER.test(word)) {
    if (policy.allowUnitlessZero && Number(word) === 0 && !isZeroTokenized(property))
      return undefined;
    return {value: word, category: 'number'};
  }
  if (property === 'font-family' && !GENERIC_FONT_FAMILIES.test(word)) {
    return {value: word, category: 'fontFamily'};
  }
  return undefined;
}

function tokenizableFontShorthandLiterals(
  nodes: Node[],
  start: FontPosition,
  policy: LiteralPolicy,
): LiteralValue[] {
  const literals: LiteralValue[] = [];
  const seen = new Set<string>();
  const push = (literal: LiteralValue): void => {
    const key = `${literal.category}:${literal.value}`;
    if (seen.has(key)) return;
    seen.add(key);
    literals.push(literal);
  };

  for (const {node, position} of fontShorthand(nodes, start)) {
    if (node.type === 'string') {
      if (position === 'afterSize') push({value: node.value, category: 'fontFamily'});
      continue;
    }
    if (node.type !== 'word') continue;
    const word = node.value;
    if (position === 'beforeSize') {
      if (DIMENSION.test(word)) push({value: word, category: 'dimension'});
      else if (NUMBER.test(word) || FONT_WEIGHT_KEYWORDS.test(word))
        push({value: word, category: 'fontWeight'});
    } else if (position === 'lineHeight') {
      if (DIMENSION.test(word)) push({value: word, category: 'dimension'});
      else if (NUMBER.test(word) && !(policy.allowUnitlessZero && Number(word) === 0))
        push({value: word, category: 'number'});
    } else if (!GENERIC_FONT_FAMILIES.test(word)) {
      push({value: word, category: 'fontFamily'});
    }
  }
  return literals;
}

/**
 * Finds unique literal values that should be represented by design tokens.
 *
 * @param property The CSS property containing the value.
 * @param nodes The parsed value.
 * @param context The configured literal exceptions, where the value stands, and which calc()
 *   operands hold tokens.
 * @returns The tokenizable literals in source order.
 */
export function tokenizableLiterals(
  property: string,
  nodes: Node[],
  context: LiteralContext,
): LiteralValue[] {
  const {slot, holdsToken} = context;
  const [lone, ...rest] = significantNodes(nodes);
  if (
    slot.kind === 'factor' &&
    rest.length === 0 &&
    lone?.type === 'word' &&
    (NUMBER.test(lone.value) || (slot.unit && UNIT_LENGTH.test(lone.value)))
  )
    return [];
  if (property.toLowerCase() === 'font')
    return tokenizableFontShorthandLiterals(
      nodes,
      slot.kind === 'font' ? slot.position : 'beforeSize',
      context,
    );

  const literals: LiteralValue[] = [];
  const seen = new Set<string>();
  const arithmeticScalars = new Set<Node>();
  valueParser.walk(nodes, (node) => {
    if (node.type !== 'function' || node.value.toLowerCase() !== 'calc') return;
    const operands = significantNodes(node.nodes);
    for (const [index, operand] of operands.entries()) {
      if (operand.type !== 'word') continue;
      // Literal dimensions and var() fallbacks are still checked.
      if (
        (NUMBER.test(operand.value) && isFactor(operands, index, holdsToken)) ||
        (UNIT_LENGTH.test(operand.value) && isUnitOperand(operands, index, holdsToken))
      )
        arithmeticScalars.add(operand);
    }
  });
  const variableNames = new Set<Node>();
  valueParser.walk(nodes, (node) => {
    // URLs are resources, not design values. Color functions are reported as a
    // whole, so their numeric channels are not independently inspected.
    if (node.type === 'function' && node.value.toLowerCase() === 'url') return false;
    if (node.type === 'function' && node.value.toLowerCase() === 'var') {
      const name = node.nodes.find(
        (child) => child.type === 'word' && child.value.startsWith('--'),
      );
      if (name) variableNames.add(name);
    }
    // Skip var() names, but still check fallbacks.
    if (variableNames.has(node)) return undefined;
    if (arithmeticScalars.has(node)) return undefined;
    const literal = literalFromNode(node, property.toLowerCase(), context);
    if (!literal) return undefined;
    const key = `${literal.category}:${literal.value}`;
    if (!seen.has(key)) {
      seen.add(key);
      literals.push(literal);
    }
    if (
      node.type === 'function' &&
      (COLOR_FUNCTIONS.has(node.value.toLowerCase()) ||
        (EASING_FUNCTIONS.has(node.value.toLowerCase()) &&
          isEasingProperty(property.toLowerCase())))
    )
      return false;
    return undefined;
  });
  return literals;
}
