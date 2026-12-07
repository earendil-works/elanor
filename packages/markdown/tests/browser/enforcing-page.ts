// A page that enforces Trusted Types (`require-trusted-types-for 'script'`), as a header would make
// it, and Markdown on it: its text, a formula and a diagram, drawn with the engines a test gives.
import mermaid from 'mermaid';
import {createElement} from 'react';
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {expect, vi} from 'vitest';

import {
  diagramEngine,
  mathEngine,
  mermaidDiagrams,
  type DiagramEngine,
  type MathEngine,
  type TrustedTypesPolicy,
} from '../../src/engines/index.ts';
import {
  Diagram,
  Formula,
  Markdown,
  type MarkdownDiagramProps,
  type MarkdownMathProps,
} from '../../src/react/index.ts';

/** The page's Trusted Types, as far as the tests use them. */
declare const trustedTypes: {
  readonly createPolicy: (
    name: string,
    rules: {readonly createHTML: (html: string) => string},
  ) => TrustedTypesPolicy;
};

/** A policy of the page's, `name`, whose `createHTML` is `createHTML`. */
export const createPolicy = (name: string, createHTML: (html: string) => string) =>
  trustedTypes.createPolicy(name, {createHTML});

/** Makes this page enforce Trusted Types from here on. */
export function enforceTrustedTypes() {
  const policy = document.createElement('meta');
  policy.httpEquiv = 'Content-Security-Policy';
  policy.content = "require-trusted-types-for 'script'";
  document.head.append(policy);
}

/** A formula engine and a diagram engine of the test's own, which draw at once, with `policy`. */
export function stubEngines(policy?: TrustedTypesPolicy) {
  const options = {trustedTypesPolicy: policy};
  return {
    formulas: mathEngine(async () => (tex) => `<b class="formula">${tex}</b>`, options),
    diagrams: diagramEngine(async () => '<svg id="m"><g class="diagram"/></svg>', options),
  };
}

/** Mermaid's engine for the light scheme, with `policy`. */
export const mermaidEngine = (policy?: TrustedTypesPolicy) =>
  mermaidDiagrams(async () => mermaid, {trustedTypesPolicy: policy}).light;

const text = 'Text &copy; 2025.\n\n$$\nx\n$$\n\n```mermaid\nflowchart LR\n  A --> B\n```\n';

/** `text` on the page, drawn with `formulas` and `diagrams`, and what shows, once drawn. */
export async function shown(engines: {
  readonly formulas?: MathEngine | undefined;
  readonly diagrams: DiagramEngine;
}) {
  const components = {
    math: (props: MarkdownMathProps) =>
      createElement(Formula, {...props, engine: engines.formulas}),
    diagram: (props: MarkdownDiagramProps) =>
      createElement(Diagram, {...props, engine: engines.diagrams}),
  };
  const page = document.createElement('div');
  document.body.append(page);
  const root = createRoot(page);
  flushSync(() => {
    root.render(createElement(Markdown, {text, components}));
  });
  await vi.waitFor(() => expect(page.querySelectorAll('[data-state="loading"]')).toHaveLength(0), {
    timeout: 5_000,
  });
  const result = {
    text: page.querySelector('p')?.textContent,
    states: [...page.querySelectorAll('[data-state]')].map((part) =>
      part.getAttribute('data-state'),
    ),
    drawn: page.querySelectorAll('.formula, figure svg').length,
  };
  root.unmount();
  page.remove();
  return result;
}
