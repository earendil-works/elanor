import {minimatch} from 'minimatch';
import type {Declaration, Root} from 'postcss';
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

/**
 * Dimension tokens inside these pass with any role, because they place the gradient's stops, size
 * and position.
 */
const GRADIENT_FUNCTION = /^(?:repeating-)?(?:linear|radial|conic)-gradient$/;

/** Where a token sits once the custom properties it's read through are substituted. */
interface NodeContext {
  /** The nearest transform function with roles. */
  transformFunction: string | undefined;
  inCalc: boolean;
  inMin: boolean;
  inGradient: boolean;
  /** The measure a compensating `calc()` here must have; only at the top level of a value. */
  compensable: Measure | undefined;
  /** Whether it's subtracted in a compensating `calc()`. */
  compensated: boolean;
}

interface TokenUse {
  token: CatalogueToken;
  context: NodeContext;
  /** The declaration that writes the token: the checked one, or an assignment it reads. */
  declaration: Declaration;
  /** The stylesheet's own custom properties it's read through, outermost first. */
  through: readonly string[];
}

type TokenSource = Pick<TokenUse, 'declaration' | 'through'>;

/**
 * A recognized compensating `calc()`: its base, the base's measure, and the subtracted operands
 * it exempts.
 */
interface Compensation {
  base: Node;
  measure: Measure;
  subtracted: ReadonlySet<Node>;
}

/** A value the stylesheet assigns to one of its own custom properties. */
interface Assignment {
  declaration: Declaration;
  nodes: Node[];
}

/**
 * Creates a resolver for the tokens a declaration uses, directly or through every value the
 * stylesheet assigns to its own (non-token) custom properties, in any rule or at-rule. Custom
 * properties the stylesheet doesn't assign come from outside it and aren't resolved.
 *
 * @param root The stylesheet.
 * @param tokens The catalogue's tokens by CSS variable.
 * @returns A function listing the token uses of a declaration's value.
 */
function tokenResolver(
  root: Root,
  tokens: ReadonlyMap<string, CatalogueToken>,
): (declaration: Declaration, property: string) => Generator<TokenUse> {
  const assignments = new Map<string, Assignment[]>();
  root.walkDecls(/^--/, (declaration) => {
    if (tokens.has(declaration.prop)) return;
    const assignment = {declaration, nodes: valueParser(declaration.value).nodes};
    const values = assignments.get(declaration.prop);
    if (values) values.push(assignment);
    else assignments.set(declaration.prop, [assignment]);
  });

  /**
   * Measures a compensating `calc()` operand: a bare var() of a token, of a custom property
   * every assignment of which is one such operand that measures the same, or a compensating
   * `calc()` itself.
   */
  const operandMeasure = (node: Node): Measure | undefined => {
    if (node.type !== 'function') return;
    const name = node.value.toLowerCase();
    if (name === 'calc') return compensatingCalc(node)?.measure;
    if (name !== 'var') return;
    const args = significantNodes(node.nodes);
    if (args.length !== 1 || args[0]?.type !== 'word') return;
    const variable = args[0].value;
    const token = tokens.get(variable);
    return token ? measureOf(token) : customPropertyMeasure(variable);
  };

  // A custom property's measure doesn't depend on who reads it.
  const measured = new Map<string, Measure | undefined>();
  const customPropertyMeasure = (variable: string): Measure | undefined => {
    if (measured.has(variable)) return measured.get(variable);
    // Until it's measured, a cycle back to it measures nothing.
    measured.set(variable, undefined);
    const measures = new Set(
      (assignments.get(variable) ?? []).map(({nodes}) => {
        const [operand, ...rest] = significantNodes(nodes);
        return operand && rest.length === 0 ? operandMeasure(operand) : undefined;
      }),
    );
    const [measure, ...others] = measures;
    const result = others.length === 0 ? measure : undefined;
    measured.set(variable, result);
    return result;
  };

  /** Recognizes `calc(base - subtracted - …)` with the subtractions its base's measure allows. */
  const compensatingCalc = (calc: FunctionNode): Compensation | undefined => {
    const [base, ...subtractions] = significantNodes(calc.nodes);
    const measure = base && operandMeasure(base);
    if (!measure || subtractions.length === 0 || subtractions.length % 2 !== 0) return;
    const subtractable: readonly Measure[] = SUBTRACTABLE[measure];
    const subtracted = new Set<Node>();
    for (let index = 0; index < subtractions.length; index += 2) {
      const [operator, operand] = subtractions.slice(index, index + 2);
      if (operator?.type !== 'word' || operator.value !== '-' || !operand) return;
      const operandMeasured = operandMeasure(operand);
      if (!operandMeasured || !subtractable.includes(operandMeasured)) return;
      subtracted.add(operand);
    }
    return {base, measure, subtracted};
  };

  return function* (declaration, property) {
    // Each assignment is walked once per context: a second walk yields the misuses already
    // reported, and a cycle ends.
    const walked = new Map<Assignment, Set<string>>();

    function* uses(
      nodes: Node[],
      context: NodeContext,
      source: TokenSource,
      compensation?: Compensation,
    ): Generator<TokenUse> {
      for (const node of nodes) {
        if (node.type !== 'function') continue;
        // The base keeps the measure, so a compensated base keeps its subtractions.
        const nodeContext = compensation?.subtracted.has(node)
          ? {...context, compensated: true}
          : node === compensation?.base
            ? {...context, compensable: compensation.measure}
            : context;
        const name = node.value.toLowerCase();
        if (name === 'var') {
          const variable = node.nodes.find(
            (child) => child.type === 'word' && child.value.startsWith('--'),
          )?.value;
          const token = variable === undefined ? undefined : tokens.get(variable);
          if (token) {
            yield {token, context: nodeContext, ...source};
          } else if (variable !== undefined) {
            const key = JSON.stringify(nodeContext);
            for (const assignment of assignments.get(variable) ?? []) {
              const contexts = walked.get(assignment) ?? new Set<string>();
              if (contexts.has(key)) continue;
              walked.set(assignment, contexts.add(key));
              yield* uses(assignment.nodes, nodeContext, {
                declaration: assignment.declaration,
                through: [...source.through, variable],
              });
            }
          }
          yield* uses(node.nodes, {...nodeContext, compensable: undefined}, source);
          continue;
        }
        const compensating =
          name === 'calc' && nodeContext.compensable ? compensatingCalc(node) : undefined;
        yield* uses(
          node.nodes,
          {
            ...nodeContext,
            transformFunction: name in TRANSFORM_FUNCTION_ROLES ? name : context.transformFunction,
            inCalc: context.inCalc || name === 'calc',
            inMin: context.inMin || name === 'min',
            inGradient: context.inGradient || GRADIENT_FUNCTION.test(name),
            compensable: undefined,
          },
          source,
          compensating?.measure === nodeContext.compensable ? compensating : undefined,
        );
      }
    }

    yield* uses(
      valueParser(declaration.value).nodes,
      {
        transformFunction: undefined,
        inCalc: false,
        inMin: false,
        inGradient: false,
        compensable: COMPENSATED_PROPERTIES.find(({property: pattern}) => pattern.test(property))
          ?.measure,
        compensated: false,
      },
      {declaration, through: []},
    );
  };
}

/**
 * Creates a Stylelint rule that enforces token type and semantic role compatibility, also for
 * tokens a property reads through the stylesheet's own custom properties. Those are reported
 * where they're assigned.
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
  const tokenUses = tokenResolver(root, catalogue.tokensByVariable);
  // A misuse read through several places or chains is reported at its assignment once.
  const reported = new Map<Declaration, Set<string>>();
  const reportOnce = (use: TokenUse, misuse: string): void => {
    const misuses = reported.get(use.declaration) ?? new Set<string>();
    if (misuses.has(misuse)) return;
    reported.set(use.declaration, misuses.add(misuse));
    const reading = use.through.length
      ? `, which reads it through ${use.through.map((name) => `"${name}"`).join(' → ')}`
      : '';
    report(result, ruleName, use.declaration, `${misuse}${reading}.`, use.token.cssVariable);
  };

  root.walkDecls((checked) => {
    if (checked.prop.startsWith('--')) return;
    const property = checked.prop.toLowerCase();
    const expectedTypes = valuesFor(property, typeMap);
    const propertyRoles = valuesFor(property, roleMap);
    // A configured role for this size replaces the defaults, including the calc() exception.
    const sizeCalcApplies =
      SIZE_PROPERTY.test(property) &&
      valuesFor(property, options.semanticRoles ?? {}) === undefined;

    for (const use of tokenUses(checked, property)) {
      const {token, context} = use;
      const variable = token.cssVariable;
      const functionRoles =
        property === 'transform' && context.transformFunction
          ? transformFunctionRoles[context.transformFunction]
          : undefined;
      // Spacing may adjust a size inside calc(), such as subtracting an inset.
      const sizeRoles =
        propertyRoles && context.inCalc && sizeCalcApplies
          ? [...propertyRoles, ...SIZE_CALC_ROLES]
          : propertyRoles;
      const expectedRoles =
        functionRoles && functionRoles.type === token.type ? functionRoles.roles : sizeRoles;
      if (
        token.tier === 'semantic' &&
        matchesRolePrefix(rolePath(token), MAX_WIDTH_ROLE) &&
        !MAX_WIDTH_PROPERTY.test(property) &&
        !(CAPPED_WIDTH_PROPERTY.test(property) && context.inMin)
      ) {
        reportOnce(
          use,
          `Token "${variable}" is a maximum inline size; use it in "max-inline-size" or as the cap in "inline-size: min(…)", not in "${property}"`,
        );
        continue;
      }
      if (expectedTypes && !expectedTypes.includes(token.type)) {
        reportOnce(
          use,
          `Token "${variable}" has type "${token.type}", which is incompatible with "${property}" (expected ${expectedTypes.join(', ')})`,
        );
        continue;
      }
      if (
        token.tier === 'semantic' &&
        expectedRoles &&
        !context.compensated &&
        !(context.inGradient && token.type === 'dimension') &&
        !expectedRoles.some((prefix) => matchesRolePrefix(rolePath(token), prefix))
      ) {
        reportOnce(
          use,
          `Semantic token "${variable}" has the wrong role for "${property}" (expected ${expectedRoles.join(' or ')})`,
        );
      }
    }
  });
};

rule.ruleName = ruleName;
rule.messages = {};
