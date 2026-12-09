import type {Declaration} from 'postcss';
import valueParser from 'postcss-value-parser';
import type {Rule} from 'stylelint';

import type {RuleOptions} from '../options.js';
import {getCatalogue, isFoundation, isIgnored} from '../options.js';
import {type Slot, tokenizableLiterals, VALUE_SLOT, variableReads} from '../value-parser.js';
import {
  createAssignmentWalk,
  describeChain,
  localAssignments,
  type ReadValue,
  tokenHolder,
} from './custom-properties.js';
import {report} from './shared.js';

export const ruleName = 'design-tokens/no-hardcoded-token-values';

/**
 * Creates a Stylelint rule that rejects tokenizable literal values, also behind the stylesheet's
 * own custom properties: their values are checked as if inlined in the property that reads them,
 * and reported where they're assigned.
 *
 * Foundation and ignored files are excluded from enforcement.
 *
 * @param primary Whether the rule is enabled.
 * @param options The design-token rule options.
 * @returns The Stylelint lint function.
 */
export const rule: Rule<true, RuleOptions> = (primary, options) => (root, result) => {
  if (primary !== true || isIgnored(result, options) || isFoundation(result, options)) return;
  // Loading the catalogue also ensures literals are only enforced in a token
  // system with an explicitly selected brand.
  const catalogue = getCatalogue(options);
  const representedTypes = new Set(catalogue.tokens.map((token) => token.type));
  const allowUnitlessZero = options.allowUnitlessZero ?? true;
  const assignments = localAssignments(root, catalogue.tokensByVariable);
  const holdsToken = tokenHolder(assignments);
  // A literal read through several places or chains is reported at its assignment once per
  // reading property.
  const reported = new Map<Declaration, Set<string>>();

  root.walkDecls((checked) => {
    if (checked.prop.startsWith('--')) return;
    const walk = createAssignmentWalk(assignments);

    const check = ({nodes, source}: ReadValue, slot: Slot): void => {
      const {declaration, through} = source;
      const context = {allowUnitlessZero, slot, holdsToken};
      for (const literal of tokenizableLiterals(checked.prop, nodes, context)) {
        if (!representedTypes.has(literal.category)) continue;
        const key = `${checked.prop}:${literal.category}:${literal.value}`;
        const literals = reported.get(declaration) ?? new Set<string>();
        if (literals.has(key)) continue;
        reported.set(declaration, literals.add(key));
        const reading = through.length ? ` for "${checked.prop}"${describeChain(through)}` : '';
        report(
          result,
          ruleName,
          declaration,
          `Unexpected hardcoded ${literal.category} value "${literal.value}"${reading}; use a ${catalogue.brand} design token.`,
          literal.value,
        );
      }
      for (const read of variableReads(checked.prop, nodes, context)) {
        for (const value of walk(read.name, JSON.stringify(read.slot), source))
          check(value, read.slot);
      }
    };

    check(
      {nodes: valueParser(checked.value).nodes, source: {declaration: checked, through: []}},
      VALUE_SLOT,
    );
  });
};

rule.ruleName = ruleName;
rule.messages = {};
