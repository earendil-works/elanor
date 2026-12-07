// Overrides type-check against Elanor's props, and wrong ones don't: `pnpm check:types` checks this
// file; the tests only run it.
import type {CodeHighlighter} from '@earendil-works/elanor-react';
import type {ComponentType, ReactNode} from 'react';
import {expectTypeOf, test} from 'vitest';

import type {HeadingDepth, LinkTarget} from '../../src/core/index.ts';
import {
  diagramEngine,
  highlighterEngine,
  mathEngine,
  type TrustedTypesPolicy,
} from '../../src/engines/index.ts';
import {
  CodeBlock,
  Formula,
  imageLinks,
  markdownComponents,
  type MarkdownCodeBlockProps,
  type MarkdownComponents,
  type MarkdownHeadingProps,
  type MarkdownLinkProps,
  type MarkdownListProps,
  type MarkdownMathProps,
} from '../../src/react/index.ts';

/** In a chat, `#` is below the conversation's title. */
const chatDepth = {1: 2, 2: 3, 3: 4, 4: 5, 5: 6, 6: 6} as const satisfies Record<
  HeadingDepth,
  HeadingDepth
>;

const DefaultHeading = markdownComponents.heading;

function ChatHeading({depth, children}: MarkdownHeadingProps) {
  return <DefaultHeading depth={chatDepth[depth]}>{children}</DefaultHeading>;
}

/**
 * A policy as `trustedTypes.createPolicy` makes it, by Trusted Types' IDL: TypeScript's DOM types
 * don't have one yet.
 */
interface PagePolicy {
  readonly name: string;
  createHTML(input: string, ...more: string[]): TrustedHTML;
  createScript(input: string, ...more: string[]): {readonly toJSON: () => string};
}
const pagePolicy: PagePolicy = {
  name: 'app#markdown',
  createHTML: (input) => input,
  createScript: (input) => ({toJSON: () => input}),
};

// The page's own policy is an engine's `trustedTypesPolicy`, and so is a stub.
const engine = mathEngine(async () => (tex) => tex, {trustedTypesPolicy: pagePolicy});
const diagrams = diagramEngine(async () => null, {
  trustedTypesPolicy: {createHTML: (html) => html},
});
// Elanor's highlighter function makes an engine `CodeBlock` takes.
const codeHighlighter: CodeHighlighter = async () => null;
const highlighter = highlighterEngine(codeHighlighter);

function DrawnFormula(props: MarkdownMathProps) {
  return <Formula {...props} engine={engine} />;
}

function HighlightedCodeBlock(props: MarkdownCodeBlockProps) {
  return <CodeBlock {...props} highlighter={highlighter} />;
}

function LevelledHeading({level, children}: {level: number; children: ReactNode}) {
  return <h2 aria-level={level}>{children}</h2>;
}

test('overrides type-check against Elanor’s props', () => {
  expectTypeOf({
    heading: ChatHeading,
    math: DrawnFormula,
    codeBlock: HighlightedCodeBlock,
  }).toExtend<Partial<MarkdownComponents>>();
  expectTypeOf(markdownComponents).toEqualTypeOf<MarkdownComponents>();
  // A preset switches both of the pictures' constructs, and spreads among other overrides.
  expectTypeOf(imageLinks).toEqualTypeOf<Pick<MarkdownComponents, 'image' | 'images'>>();
  expectTypeOf({...imageLinks, heading: ChatHeading}).toExtend<Partial<MarkdownComponents>>();
  expectTypeOf(markdownComponents.heading).toEqualTypeOf<ComponentType<MarkdownHeadingProps>>();
});

test('wrong overrides don’t', () => {
  // A component that needs a prop Markdown doesn't give.
  expectTypeOf({heading: LevelledHeading}).not.toExtend<Partial<MarkdownComponents>>();
  ({
    // @ts-expect-error: no construct is called `title`.
    title: ChatHeading,
  }) satisfies Partial<MarkdownComponents>;
  // @ts-expect-error: a code block takes an engine, which keeps the colors, not the bare function.
  void (<CodeBlock code="" language="js" open={false} highlighter={codeHighlighter} />);
});

test('props are Elanor’s own', () => {
  expectTypeOf<keyof MarkdownLinkProps>().toEqualTypeOf<'target' | 'title' | 'children'>();
  expectTypeOf<MarkdownLinkProps['target']>().toEqualTypeOf<LinkTarget>();
  // Only a numbered list has a start.
  expectTypeOf<Extract<MarkdownListProps, {ordered: false}>>().not.toHaveProperty('start');
  expectTypeOf<Extract<MarkdownListProps, {ordered: true}>['start']>().toEqualTypeOf<number>();
});

test('an engine keeps the Trusted Types policy it was given', () => {
  expectTypeOf(diagrams.trustedTypesPolicy).toEqualTypeOf<TrustedTypesPolicy | undefined>();
  expectTypeOf(engine.trustedTypesPolicy).toEqualTypeOf<TrustedTypesPolicy | undefined>();
});
