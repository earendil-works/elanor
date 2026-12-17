// Overrides type-check against Elanor's props, and wrong ones don't: `pnpm check:types` checks this
// file; the tests only run it.
import type {CodeHighlighter} from '@earendil-works/elanor-react';
import type {ComponentType, ReactNode} from 'react';
import {expectTypeOf, test} from 'vitest';

import {
  githubTags,
  type HeadingDepth,
  type AllowedTags,
  type ImageNode,
  type LinkDefinitions,
  type LinkTarget,
  type MarkdownBlock,
  type MarkdownBlocksUpdate,
} from '../../src/core/index.ts';
import {highlighterEngine, mathEngine} from '../../src/engines/index.ts';
import {
  CodeBlock,
  Formula,
  imageLinks,
  markdownComponents,
  type MarkdownCodeBlockProps,
  type MarkdownComponents,
  type MarkdownElementProps,
  type MarkdownHeadingProps,
  type MarkdownImageProps,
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

// The page's own policy is an engine's `trustedTypesPolicy`.
const engine = mathEngine(async () => (tex) => tex, {trustedTypesPolicy: pagePolicy});
// Elanor's highlighter function makes an engine `CodeBlock` takes.
const codeHighlighter: CodeHighlighter = async () => null;
const highlighter = highlighterEngine(codeHighlighter);

function DrawnFormula(props: MarkdownMathProps) {
  return <Formula {...props} engine={engine} />;
}

function HighlightedCodeBlock(props: MarkdownCodeBlockProps) {
  return <CodeBlock {...props} highlighter={highlighter} />;
}

/** A tag of the app's, `<citation id>`. */
function Citation(props: MarkdownElementProps) {
  return <sup data-citation={props.attributes.id}>{props.children}</sup>;
}

function LevelledHeading({level, children}: {level: number; children: ReactNode}) {
  return <h2 aria-level={level}>{children}</h2>;
}

test('overrides type-check against Elanor’s props', () => {
  expectTypeOf({
    heading: ChatHeading,
    math: DrawnFormula,
    codeBlock: HighlightedCodeBlock,
    elements: {citation: Citation},
  }).toExtend<Partial<MarkdownComponents>>();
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

test('an allowlist keeps only what a tag’s construct has', () => {
  expectTypeOf(githubTags).toExtend<AllowedTags>();
  ({...githubTags, div: [...githubTags.div, 'class']}) satisfies AllowedTags;
  ({a: ['href', 'title', 'id', 'name'], citation: ['id']}) satisfies AllowedTags;
  ({span: [['class', 'note', /^badge-/]]}) satisfies AllowedTags;
  ({img: ['src', ['width', '15']]}) satisfies AllowedTags;
  // @ts-expect-error: tags are named in lower case, as an allowlist reads them.
  ({KBD: []}) satisfies AllowedTags;
  // @ts-expect-error: a formatting tag becomes one of Markdown's constructs, which keep no attribute.
  ({kbd: ['title']}) satisfies AllowedTags;
  // @ts-expect-error: `<code>` becomes inline code, which keeps none either.
  ({code: [['class', /^language-./]]}) satisfies AllowedTags;
  // @ts-expect-error: a link keeps its address and title, or as an anchor its `id` and `name`.
  ({a: ['href', 'lang']}) satisfies AllowedTags;
  // @ts-expect-error: no allowlist draws an HTML element that isn't GitHub's.
  ({section: []}) satisfies AllowedTags;
});

test('props are Elanor’s own', () => {
  expectTypeOf<keyof MarkdownLinkProps>().toEqualTypeOf<'target' | 'title' | 'children'>();
  expectTypeOf<MarkdownLinkProps['target']>().toEqualTypeOf<LinkTarget>();
  // Only a numbered list has a start.
  expectTypeOf<Extract<MarkdownListProps, {ordered: false}>>().not.toHaveProperty('start');
  expectTypeOf<Extract<MarkdownListProps, {ordered: true}>['start']>().toEqualTypeOf<number>();
  // A picture component and node as 0.1.0 had them: it gets `inLink` too, which it may leave.
  const ownImage = ({src, alt}: Pick<MarkdownImageProps, 'src' | 'alt' | 'title'>) => (
    <img src={src} alt={alt} />
  );
  ({image: ownImage}) satisfies Partial<MarkdownComponents>;
  expectTypeOf<Pick<ImageNode, 'type' | 'src' | 'alt' | 'title'>>().toExtend<ImageNode>();
  // A block's definitions are opaque: only `MarkdownBlocks` makes and reads them.
  expectTypeOf<keyof LinkDefinitions>().toBeSymbol();
  expectTypeOf<MarkdownBlocksUpdate['growing']>().toEqualTypeOf<MarkdownBlock | undefined>();
});
