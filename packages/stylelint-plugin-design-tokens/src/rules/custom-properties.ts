import type {Declaration, Root} from 'postcss';
import valueParser, {type Node} from 'postcss-value-parser';

import type {CatalogueToken} from '../catalogue.js';
import {significantNodes} from '../value-parser.js';

/** A value the stylesheet assigns to one of its own custom properties. */
export interface Assignment {
  declaration: Declaration;
  nodes: Node[];
  /** Whether it's an `@property` initial value, which applies only where nothing else does. */
  initial: boolean;
}

/** Where a value is written: the checked declaration, or an assignment it reads. */
export interface Source {
  declaration: Declaration;
  /** The stylesheet's own custom properties it's read through, outermost first. */
  through: readonly string[];
}

/** A value and where it's written. */
export interface ReadValue {
  nodes: Node[];
  source: Source;
}

/**
 * Collects every value the stylesheet assigns to its own custom properties, the ones that aren't
 * tokens, in any rule or at-rule, and as the `initial-value` of an `@property`.
 *
 * @param root The stylesheet.
 * @param tokens The catalogue's tokens by CSS variable.
 * @returns The assignments by custom property.
 */
export function localAssignments(
  root: Root,
  tokens: ReadonlyMap<string, CatalogueToken>,
): ReadonlyMap<string, readonly Assignment[]> {
  const assignments = new Map<string, Assignment[]>();
  const assign = (name: string, declaration: Declaration, initial: boolean): void => {
    if (tokens.has(name)) return;
    const assignment = {declaration, nodes: valueParser(declaration.value).nodes, initial};
    const values = assignments.get(name);
    if (values) values.push(assignment);
    else assignments.set(name, [assignment]);
  };
  root.walkDecls((declaration) => {
    if (declaration.prop.startsWith('--')) assign(declaration.prop, declaration, false);
    else if (
      declaration.prop.toLowerCase() === 'initial-value' &&
      declaration.parent?.type === 'atrule' &&
      declaration.parent.name.toLowerCase() === 'property'
    )
      assign(declaration.parent.params.trim(), declaration, true);
  });
  return assignments;
}

/**
 * Creates a test for whether a value holds a token or a custom property set outside the
 * stylesheet, directly or through the stylesheet's own custom properties.
 *
 * @param assignments The stylesheet's assignments, from `localAssignments`.
 * @returns The test for a parsed node.
 */
export function tokenHolder(
  assignments: ReadonlyMap<string, readonly Assignment[]>,
): (node: Node) => boolean {
  const holds = (node: Node, visited: Set<string>): boolean => {
    if (node.type !== 'function') return false;
    if (node.value.toLowerCase() !== 'var')
      return node.nodes.some((child) => holds(child, visited));
    const [variable, , ...fallback] = significantNodes(node.nodes);
    const name = variable?.value;
    if (name?.startsWith('--')) {
      const values = assignments.get(name);
      if (!values) return true;
      if (!visited.has(name)) {
        visited.add(name);
        if (values.some(({nodes}) => nodes.some((child) => holds(child, visited)))) return true;
      }
    }
    return fallback.some((child) => holds(child, visited));
  };
  return (node) => holds(node, new Set());
}

/**
 * Starts walking one checked declaration through the stylesheet's own custom properties.
 * Custom properties the stylesheet doesn't assign come from outside it and aren't resolved.
 *
 * @param assignments The stylesheet's assignments, from `localAssignments`.
 * @returns A function giving the values assigned to a custom property that a value written at
 *   `source` reads in `context`. Each assignment is given once per context: a second walk finds
 *   what the first found, and a cycle ends.
 */
export function createAssignmentWalk(
  assignments: ReadonlyMap<string, readonly Assignment[]>,
): (variable: string, context: string, source: Source) => Generator<ReadValue> {
  const walked = new Map<Assignment, Set<string>>();
  return function* (variable, context, source) {
    for (const assignment of assignments.get(variable) ?? []) {
      const contexts = walked.get(assignment) ?? new Set<string>();
      if (contexts.has(context)) continue;
      walked.set(assignment, contexts.add(context));
      yield {
        nodes: assignment.nodes,
        source: {declaration: assignment.declaration, through: [...source.through, variable]},
      };
    }
  };
}

/**
 * Names the custom properties a value is read through, for a message.
 *
 * @param through The chain, outermost first; empty for the checked declaration itself.
 * @returns `, which reads it through "--a" → "--b"`, or nothing for an empty chain.
 */
export function describeChain(through: readonly string[]): string {
  return through.length
    ? `, which reads it through ${through.map((name) => `"${name}"`).join(' → ')}`
    : '';
}
