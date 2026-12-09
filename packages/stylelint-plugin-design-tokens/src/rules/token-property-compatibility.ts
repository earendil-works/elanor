import {minimatch} from 'minimatch';
import valueParser, {type FunctionNode, type Node} from 'postcss-value-parser';
import type {Rule} from 'stylelint';

import type {CatalogueToken} from '../catalogue.js';
import type {RuleOptions} from '../options.js';
import {getCatalogue, isFoundation, isIgnored} from '../options.js';
import {matchesRolePrefix, report, rolePath} from './shared.js';

export const ruleName = 'design-tokens/token-property-compatibility';

const DEFAULT_TYPES: Record<string, string[]> = {
  color: ['color'],
  '*-color': ['color'],
  background: ['color', 'dimension'],
  border: ['color', 'dimension', 'strokeStyle'],
  'border-*': ['color', 'dimension', 'strokeStyle'],
  'border-color': ['color'],
  'border-width': ['dimension'],
  'border-radius': ['dimension'],
  outline: ['color', 'dimension', 'strokeStyle'],
  'outline-*': ['color', 'dimension', 'strokeStyle'],
  'outline-color': ['color'],
  'outline-width': ['dimension'],
  'outline-offset': ['dimension'],
  fill: ['color'],
  stroke: ['color', 'dimension'],
  'margin*': ['dimension'],
  'padding*': ['dimension'],
  gap: ['dimension'],
  'row-gap': ['dimension'],
  'column-gap': ['dimension'],
  'inset*': ['dimension'],
  top: ['dimension'],
  right: ['dimension'],
  bottom: ['dimension'],
  left: ['dimension'],
  width: ['dimension'],
  height: ['dimension'],
  'inline-size': ['dimension'],
  'block-size': ['dimension'],
  'min-*': ['dimension'],
  'max-*': ['dimension'],
  'scroll-margin*': ['dimension'],
  'scroll-padding*': ['dimension'],
  'grid-template*': ['dimension'],
  transform: ['dimension', 'number'],
  translate: ['dimension'],
  scale: ['number'],
  'transform-origin': ['dimension'],
  'flex-basis': ['dimension'],
  'z-index': ['number'],
  'aspect-ratio': ['number'],
  'font-family': ['fontFamily'],
  'font-size': ['dimension', 'number'],
  'font-weight': ['fontWeight'],
  'line-height': ['number', 'dimension'],
  'letter-spacing': ['dimension'],
  font: ['typography', 'fontFamily', 'fontWeight', 'dimension', 'number'],
  opacity: ['number'],
  'box-shadow': ['shadow', 'color', 'dimension'],
  'text-shadow': ['shadow', 'color', 'dimension'],
  transition: ['transition', 'duration', 'cubicBezier'],
  animation: ['transition', 'duration', 'cubicBezier'],
  'transition-duration': ['duration'],
  'transition-delay': ['duration'],
  'animation-duration': ['duration'],
  'animation-delay': ['duration'],
  'transition-timing-function': ['cubicBezier'],
  'animation-timing-function': ['cubicBezier'],
};

const DEFAULT_ROLES: Record<string, string[]> = {
  // CSS properties are paint mechanisms, not a one-to-one semantic taxonomy:
  // icons inherit currentColor, separators paint borders with backgrounds, and
  // filled controls can extend their fill or focus treatment through a border.
  color: ['semantic.color.text.', 'semantic.color.icon.'],
  background: ['semantic.color.background.', 'semantic.color.border.'],
  'background-color': ['semantic.color.background.', 'semantic.color.border.'],
  border: [
    'semantic.color.border.',
    'semantic.color.background.',
    'semantic.color.focusRing.',
    'semantic.dimension.borderWidth.',
  ],
  'border-*': [
    'semantic.color.border.',
    'semantic.color.background.',
    'semantic.color.focusRing.',
    'semantic.dimension.borderWidth.',
    'semantic.dimension.radius.',
  ],
  'border-color': [
    'semantic.color.border.',
    'semantic.color.background.',
    'semantic.color.focusRing.',
  ],
  'border-width': ['semantic.dimension.borderWidth.'],
  'border-radius': ['semantic.dimension.radius.'],
  outline: [
    'semantic.color.focusRing.',
    'semantic.color.focusHalo.',
    'semantic.dimension.borderWidth.',
  ],
  'outline-*': [
    'semantic.color.focusRing.',
    'semantic.color.focusHalo.',
    'semantic.dimension.borderWidth.',
  ],
  'outline-color': ['semantic.color.focusRing.', 'semantic.color.focusHalo.'],
  'outline-width': ['semantic.dimension.borderWidth.'],
  fill: ['semantic.color.icon.'],
  stroke: ['semantic.color.icon.'],
  'box-shadow': [
    'semantic.shadow.',
    'semantic.dimension.borderWidth.',
    'semantic.color.border.',
    'semantic.color.background.',
    'semantic.color.focusRing.',
    'semantic.color.focusHalo.',
  ],
  width: ['semantic.dimension.size.', 'semantic.dimension.borderWidth.'],
  height: ['semantic.dimension.size.', 'semantic.dimension.borderWidth.'],
  'inline-size': ['semantic.dimension.size.', 'semantic.dimension.borderWidth.'],
  'block-size': ['semantic.dimension.size.', 'semantic.dimension.borderWidth.'],
  'min-*': ['semantic.dimension.size.', 'semantic.dimension.borderWidth.'],
  'max-*': ['semantic.dimension.size.', 'semantic.dimension.borderWidth.'],
  'z-index': ['semantic.number.layer.'],
  opacity: ['semantic.number.opacity.'],
  scale: ['semantic.number.scale.'],
  translate: ['semantic.dimension.travel.'],
  transition: ['semantic.transition.'],
  animation: ['semantic.transition.'],
  'transition-duration': ['semantic.transition.'],
  'transition-delay': ['semantic.transition.', 'semantic.duration.'],
  'transition-timing-function': ['semantic.transition.'],
  'animation-duration': ['semantic.transition.'],
  'animation-delay': ['semantic.transition.', 'semantic.duration.'],
  'animation-timing-function': ['semantic.transition.'],
  'margin*': ['semantic.dimension.space.', 'semantic.dimension.size.'],
  'padding*': ['semantic.dimension.space.padding.', 'semantic.dimension.space.control.padding.'],
  gap: ['semantic.dimension.space.gap.', 'semantic.dimension.space.control.gap.'],
  'row-gap': ['semantic.dimension.space.gap.', 'semantic.dimension.space.control.gap.'],
  'column-gap': ['semantic.dimension.space.gap.', 'semantic.dimension.space.control.gap.'],
};

/** Sizes, which may also use spacing tokens inside `calc()` to adjust another value. */
const SIZE_PROPERTY = /^(?:(?:min|max)-)?(?:width|height|inline-size|block-size)$/;
const SIZE_CALC_ROLES = ['semantic.dimension.space.'];

/**
 * Maximum inline sizes cap an element's inline size: in `max-inline-size` or
 * `max-width`, or as the cap in `inline-size: min(token, …)` or `width: min(…)`.
 */
const MAX_WIDTH_ROLE = 'semantic.dimension.size.maxWidth.';
const MAX_WIDTH_PROPERTY = /^max-(?:inline-size|width)$/;
const CAPPED_WIDTH_PROPERTY = /^(?:inline-size|width)$/;

/**
 * Roles for tokens of one type inside transform functions: distances in a
 * translation are travel, factors in a scaling are scale. Other tokens in the
 * same function, such as a number multiplying a distance, keep the property's
 * roles.
 */
const TRANSFORM_FUNCTION_ROLES: Record<string, {type: string; roles: string[]}> = {
  translate: {type: 'dimension', roles: ['semantic.dimension.travel.']},
  translatex: {type: 'dimension', roles: ['semantic.dimension.travel.']},
  translatey: {type: 'dimension', roles: ['semantic.dimension.travel.']},
  translatez: {type: 'dimension', roles: ['semantic.dimension.travel.']},
  translate3d: {type: 'dimension', roles: ['semantic.dimension.travel.']},
  scale: {type: 'number', roles: ['semantic.number.scale.']},
  scalex: {type: 'number', roles: ['semantic.number.scale.']},
  scaley: {type: 'number', roles: ['semantic.number.scale.']},
  scalez: {type: 'number', roles: ['semantic.number.scale.']},
  scale3d: {type: 'number', roles: ['semantic.number.scale.']},
};

/**
 * Resolves values configured for an exact property or matching property globs.
 *
 * @param property The normalized CSS property name.
 * @param map The property patterns and their configured values.
 * @returns The unique configured values, or `undefined` when no pattern matches.
 */
function valuesFor(property: string, map: Record<string, string[]>): string[] | undefined {
  if (map[property]) return map[property];
  const matches = Object.entries(map).filter(([pattern]) => minimatch(property, pattern));
  return matches.length ? [...new Set(matches.flatMap(([, values]) => values))] : undefined;
}

function significantNodes(nodes: Node[]): Node[] {
  return nodes.filter((node) => node.type !== 'space' && node.type !== 'comment');
}

/** What a compensating `calc()` operand measures, by its semantic role. */
type Measure = 'padding' | 'borderWidth' | 'radius';

/**
 * What a compensating `calc(base - subtracted - …)` may subtract from each measure: from a
 * padding, the border it sits inside; from a radius, the border and padding between it and an
 * outer radius, so the corners are concentric.
 */
const SUBTRACTABLE = {
  padding: ['borderWidth'],
  radius: ['borderWidth', 'padding'],
  borderWidth: [],
} satisfies Record<Measure, Measure[]>;

/** The properties a compensating `calc()` at the top level of their value may set. */
const COMPENSATED_PROPERTIES: Array<{property: RegExp; measure: Measure}> = [
  {
    property: /^padding(?:-(?:top|right|bottom|left|(?:block|inline)(?:-start|-end)?))?$/,
    measure: 'padding',
  },
  {
    property: /^border(?:-(?:top|bottom|start|end)-(?:left|right|start|end))?-radius$/,
    measure: 'radius',
  },
];

function measureOf(token: CatalogueToken): Measure | undefined {
  if (token.tier !== 'semantic' || token.type !== 'dimension') return;
  const path = rolePath(token);
  if (DEFAULT_ROLES['padding*']!.some((prefix) => matchesRolePrefix(path, prefix)))
    return 'padding';
  if (matchesRolePrefix(path, 'semantic.dimension.borderWidth.')) return 'borderWidth';
  if (matchesRolePrefix(path, 'semantic.dimension.radius.')) return 'radius';
}

/** Measures a compensating `calc()` operand: a bare var() of a token, or a compensating `calc()`. */
function operandMeasure(
  node: Node,
  tokens: ReadonlyMap<string, CatalogueToken>,
): Measure | undefined {
  if (node.type !== 'function') return;
  const name = node.value.toLowerCase();
  if (name === 'calc') return compensatingCalc(node, tokens)?.measure;
  if (name !== 'var') return;
  const args = significantNodes(node.nodes);
  if (args.length !== 1 || args[0]?.type !== 'word') return;
  const token = tokens.get(args[0].value);
  return token && measureOf(token);
}

/**
 * A recognized compensating `calc()`: its base's measure and the subtracted operands it
 * exempts.
 */
interface Compensation {
  measure: Measure;
  subtracted: ReadonlySet<Node>;
}

/** Recognizes `calc(base - subtracted - …)` with the subtractions its base's measure allows. */
function compensatingCalc(
  calc: FunctionNode,
  tokens: ReadonlyMap<string, CatalogueToken>,
): Compensation | undefined {
  const [base, ...subtractions] = significantNodes(calc.nodes);
  if (!base) return;
  // A compensating base keeps its subtractions, as if flattened into this calc().
  const baseCalc =
    base.type === 'function' && base.value.toLowerCase() === 'calc'
      ? compensatingCalc(base, tokens)
      : undefined;
  const measure = baseCalc ? baseCalc.measure : operandMeasure(base, tokens);
  if (!measure || subtractions.length === 0 || subtractions.length % 2 !== 0) return;
  const subtractable: readonly Measure[] = SUBTRACTABLE[measure];
  const subtracted = new Set(baseCalc?.subtracted);
  for (let index = 0; index < subtractions.length; index += 2) {
    const [operator, operand] = subtractions.slice(index, index + 2);
    if (operator?.type !== 'word' || operator.value !== '-' || !operand) return;
    const operandMeasured = operandMeasure(operand, tokens);
    if (!operandMeasured || !subtractable.includes(operandMeasured)) return;
    subtracted.add(operand);
  }
  return {measure, subtracted};
}

/**
 * Finds the subtracted operands of compensating `calc()`s at the top level of a padding or
 * radius.
 *
 * @param nodes The value's nodes.
 * @param property The normalized CSS property name.
 * @param tokens The catalogue's tokens by CSS variable.
 * @returns The subtracted operands, which pass the property's roles.
 */
function compensatedOperands(
  nodes: Node[],
  property: string,
  tokens: ReadonlyMap<string, CatalogueToken>,
): Set<Node> {
  const operands = new Set<Node>();
  const measure = COMPENSATED_PROPERTIES.find(({property: pattern}) =>
    pattern.test(property),
  )?.measure;
  if (!measure) return operands;
  for (const node of nodes) {
    if (node.type !== 'function' || node.value.toLowerCase() !== 'calc') continue;
    const compensating = compensatingCalc(node, tokens);
    // Track the operand occurrence, not its name: other uses must still be checked.
    if (compensating?.measure === measure)
      for (const operand of compensating.subtracted) operands.add(operand);
  }
  return operands;
}

/**
 * Dimension tokens inside these pass with any role, because they place the gradient's stops, size
 * and position.
 */
const GRADIENT_FUNCTION = /^(?:repeating-)?(?:linear|radial|conic)-gradient$/;

/**
 * Where a value node sits: its nearest transform function with roles, whether it is inside
 * `calc()`, `min()` or a gradient, and whether it's subtracted in a compensating `calc()`.
 */
interface NodeContext {
  transformFunction: string | undefined;
  inCalc: boolean;
  inMin: boolean;
  inGradient: boolean;
  compensated: boolean;
}

/**
 * Walks value nodes, passing each node its context.
 *
 * @param nodes The nodes to walk.
 * @param context The context of the nodes.
 * @param subtracted The operands compensating `calc()`s subtract.
 * @param visit The callback for each node.
 */
function walkWithContext(
  nodes: Node[],
  context: NodeContext,
  subtracted: ReadonlySet<Node>,
  visit: (node: Node, context: NodeContext) => void,
): void {
  for (const node of nodes) {
    const nodeContext = subtracted.has(node) ? {...context, compensated: true} : context;
    visit(node, nodeContext);
    if (node.type !== 'function') continue;
    const name = node.value.toLowerCase();
    walkWithContext(
      node.nodes,
      {
        ...nodeContext,
        transformFunction: name in TRANSFORM_FUNCTION_ROLES ? name : context.transformFunction,
        inCalc: context.inCalc || name === 'calc',
        inMin: context.inMin || name === 'min',
        inGradient: context.inGradient || GRADIENT_FUNCTION.test(name),
      },
      subtracted,
      visit,
    );
  }
}

/**
 * Creates a Stylelint rule that enforces token type and semantic role compatibility.
 *
 * Foundation and ignored files are excluded from enforcement.
 *
 * @param primary Whether the rule is enabled.
 * @param options The design-token rule options.
 * @returns The Stylelint lint function.
 */
export const rule: Rule<true, RuleOptions> = (primary, options) => (root, result) => {
  if (primary !== true || isIgnored(result, options) || isFoundation(result, options)) return;
  const catalogue = getCatalogue(options);
  const typeMap = {...DEFAULT_TYPES, ...(options.propertyTypes ?? {})};
  const roleMap = {...DEFAULT_ROLES, ...(options.semanticRoles ?? {})};
  // A configured `transform` role replaces the defaults, including the roles
  // inside translate and scale functions.
  const transformFunctionRoles =
    valuesFor('transform', options.semanticRoles ?? {}) === undefined
      ? TRANSFORM_FUNCTION_ROLES
      : {};

  root.walkDecls((declaration) => {
    if (declaration.prop.startsWith('--')) return;
    const property = declaration.prop.toLowerCase();
    const expectedTypes = valuesFor(property, typeMap);
    const propertyRoles = valuesFor(property, roleMap);
    // A configured role for this size replaces the defaults, including the calc() exception.
    const sizeCalcApplies =
      SIZE_PROPERTY.test(property) &&
      valuesFor(property, options.semanticRoles ?? {}) === undefined;
    const parsed = valueParser(declaration.value);

    walkWithContext(
      parsed.nodes,
      {
        transformFunction: undefined,
        inCalc: false,
        inMin: false,
        inGradient: false,
        compensated: false,
      },
      compensatedOperands(parsed.nodes, property, catalogue.tokensByVariable),
      (node, {transformFunction, inCalc, inMin, inGradient, compensated}) => {
        if (node.type !== 'function' || node.value.toLowerCase() !== 'var') return;
        const variable = node.nodes.find(
          (child) => child.type === 'word' && child.value.startsWith('--'),
        )?.value;
        if (!variable) return;
        const token = catalogue.tokensByVariable.get(variable);
        if (!token) return;
        const functionRoles =
          property === 'transform' && transformFunction
            ? transformFunctionRoles[transformFunction]
            : undefined;
        // Spacing may adjust a size inside calc(), such as subtracting an inset.
        const sizeRoles =
          propertyRoles && inCalc && sizeCalcApplies
            ? [...propertyRoles, ...SIZE_CALC_ROLES]
            : propertyRoles;
        const expectedRoles =
          functionRoles && functionRoles.type === token.type ? functionRoles.roles : sizeRoles;
        if (
          token.tier === 'semantic' &&
          matchesRolePrefix(rolePath(token), MAX_WIDTH_ROLE) &&
          !MAX_WIDTH_PROPERTY.test(property) &&
          !(CAPPED_WIDTH_PROPERTY.test(property) && inMin)
        ) {
          report(
            result,
            ruleName,
            declaration,
            `Token "${variable}" is a maximum inline size; use it in "max-inline-size" or as the cap in "inline-size: min(…)", not in "${property}".`,
            variable,
          );
          return;
        }
        if (expectedTypes && !expectedTypes.includes(token.type)) {
          report(
            result,
            ruleName,
            declaration,
            `Token "${variable}" has type "${token.type}", which is incompatible with "${property}" (expected ${expectedTypes.join(', ')}).`,
            variable,
          );
          return;
        }
        if (
          token.tier === 'semantic' &&
          expectedRoles &&
          !compensated &&
          !(inGradient && token.type === 'dimension') &&
          !expectedRoles.some((prefix) => matchesRolePrefix(rolePath(token), prefix))
        ) {
          report(
            result,
            ruleName,
            declaration,
            `Semantic token "${variable}" has the wrong role for "${property}" (expected ${expectedRoles.join(' or ')}).`,
            variable,
          );
        }
      },
    );
  });
};

rule.ruleName = ruleName;
rule.messages = {};
