import type {AtRule, Declaration} from 'postcss';
import valueParser from 'postcss-value-parser';
import type {Rule} from 'stylelint';

import type {RuleOptions} from '../options.js';
import {getCatalogue, isAllowedCustomProperty, isFoundation, isIgnored} from '../options.js';
import {customPropertiesInValue} from '../value-parser.js';
import {localAssignments} from './custom-properties.js';
import {report} from './shared.js';

export const ruleName = 'design-tokens/no-non-token-custom-properties';

/**
 * Creates a Stylelint rule that rejects unknown custom property definitions and references. The
 * stylesheet's own custom properties, the ones it assigns and reads, are known, except in a token
 * tier's namespace, where a name the catalogue lacks is a misspelled token.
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
  const assignments = localAssignments(root, catalogue.tokensByVariable);
  const isLocal = (name: string): boolean =>
    assignments.has(name) && !catalogue.namespaces.some((namespace) => name.startsWith(namespace));
  const isKnown = (name: string): boolean =>
    catalogue.tokensByVariable.has(name) || isAllowedCustomProperty(name, options);
  // Media-query policy is intentionally outside this plugin. Breakpoint
  // tokens remain ordinary catalogue variables, but @media parameters are
  // neither interpreted nor validated.
  const readsIn = (atRule: AtRule): string[] => {
    const atName = atRule.name.toLowerCase();
    return atName === 'media' || atName === 'custom-media'
      ? []
      : customPropertiesInValue(atRule.params);
  };
  const reads = new Set<string>();
  root.walkDecls((declaration) => {
    for (const name of customPropertiesInValue(declaration.value)) reads.add(name);
  });
  root.walkAtRules((atRule) => {
    for (const name of readsIn(atRule)) reads.add(name);
    if (atRule.name.toLowerCase() !== 'container') return;
    // A style query, such as `style(--theme: dark)`, reads the custom property it names.
    valueParser(atRule.params).walk((node) => {
      if (node.type !== 'function' || node.value.toLowerCase() !== 'style') return;
      for (const child of node.nodes)
        if (child.type === 'word' && child.value.startsWith('--')) reads.add(child.value);
    });
  });

  const reportUnknown = (name: string, node: Declaration | AtRule): void => {
    report(
      result,
      ruleName,
      node,
      `Unknown custom property "${name}" for brand "${catalogue.brand}".`,
      name,
    );
  };
  const checkRead = (name: string, node: Declaration | AtRule): void => {
    if (!isKnown(name) && !isLocal(name)) reportUnknown(name, node);
  };
  // A custom property the stylesheet assigns but never reads may be a misspelling of one it reads.
  const checkDefinition = (name: string, node: Declaration | AtRule): void => {
    if (!isKnown(name) && !(isLocal(name) && reads.has(name))) reportUnknown(name, node);
  };

  root.walkDecls((declaration) => {
    if (declaration.prop.startsWith('--')) checkDefinition(declaration.prop, declaration);
    for (const name of customPropertiesInValue(declaration.value)) checkRead(name, declaration);
  });

  root.walkAtRules((atRule) => {
    for (const name of readsIn(atRule)) checkRead(name, atRule);
    const atName = atRule.name.toLowerCase();
    if (atName === 'supports') {
      valueParser(atRule.params).walk((node) => {
        if (node.type === 'word' && node.value.startsWith('--')) checkRead(node.value, atRule);
      });
    }
    if (atName === 'property') {
      const name = atRule.params.trim().split(/\s/u)[0];
      if (name?.startsWith('--')) checkDefinition(name, atRule);
    }
  });
};

rule.ruleName = ruleName;
rule.messages = {};
