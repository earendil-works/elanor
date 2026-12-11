import {
  CodeSnippet,
  CopyButton,
  type CodeSnippetProps,
  type CodeToken,
  type HighlightedLines,
} from '@earendil-works/elanor-react';
import {memo, use, useEffect, useRef, useState, type ReactNode} from 'react';

import type {HighlighterEngine} from '../engines/index.ts';
import type {MarkdownCodeBlockProps} from './components.ts';
import {MarkdownEnginesContext} from './context.ts';
import {useDrawing} from './drawing.ts';

export interface CodeBlockProps
  extends MarkdownCodeBlockProps, Omit<CodeSnippetProps, 'children' | 'actions'> {
  /**
   * Colors the code by its `language`, such as with Shiki: make it with `highlighterEngine`, once,
   * outside components. While the block is open, only its complete lines. It keeps the colors of
   * finished blocks, so a block colored before shows them at once, also on mount. Without it, the
   * block colors with the nearest `MarkdownEnginesProvider`'s `highlighter`, and without that, it
   * stays plain.
   */
  readonly highlighter?: HighlighterEngine<HighlightedLines> | undefined;
}

interface CodeLineProps {
  readonly line: string;
  readonly tokens: readonly CodeToken[] | undefined;
  /** In an open block, a line the next one follows: it renders `data-line-complete`. */
  readonly complete: boolean;
  readonly last: boolean;
}

/** A line of code, rendered again only when it changes: a block being written adds lines. */
const CodeLine = memo(function CodeLine({line, tokens, complete, last}: CodeLineProps) {
  return (
    <span data-line-complete={complete ? '' : undefined}>
      {tokens === undefined
        ? line
        : tokens.map((token, tokenIndex) => (
            <span key={tokenIndex} style={{color: token.color}}>
              {token.content}
            </span>
          ))}
      {last ? null : '\n'}
    </span>
  );
});

/**
 * The code's lines. While the block is open, each complete line renders `data-line-complete`, and
 * the line being written comes last. `colors`: the tokens of the first lines.
 */
function codeLines(
  lines: readonly string[],
  open: boolean,
  colors: HighlightedLines | undefined,
): ReactNode {
  const complete = open ? lines.length - 1 : lines.length;
  return lines.map((line, index) => (
    // Lines never reorder, so their position is a stable key.
    <CodeLine
      key={index}
      line={line}
      tokens={index < complete ? colors?.[index] : undefined}
      complete={open && index < complete}
      last={index === lines.length - 1}
    />
  ));
}

interface HighlightedLinesProps {
  readonly lines: readonly string[];
  readonly open: boolean;
  readonly language: string;
  readonly highlighter: HighlighterEngine<HighlightedLines>;
}

/** Colors drafted for an open block's complete lines. */
interface Draft {
  readonly engine: HighlighterEngine<HighlightedLines>;
  readonly language: string;
  readonly code: string;
  readonly colors: HighlightedLines | null;
}

/**
 * The colors of an open block's complete lines, `code`, or of fewer lines while they highlight; or
 * `undefined` before any. At most one draft is on its way: when it's back, the next colors the code
 * as it is then, so lines that came meanwhile color together, and code in between never does.
 * `code` is `null` for a block that isn't open.
 */
function useDraft(
  engine: HighlighterEngine<HighlightedLines>,
  language: string,
  code: string | null,
): Draft | undefined {
  const [draft, setDraft] = useState<Draft>();
  const drafting = useRef(false);
  useEffect(() => {
    // No complete line yet: nothing to color.
    if (code === null || code === '' || drafting.current) return;
    const same = draft?.engine === engine && draft.language === language;
    // A language the highlighter doesn't color stays plain: no other line colors it either.
    if (same && (draft.code === code || draft.colors === null)) return;
    drafting.current = true;
    const done = (colors: HighlightedLines | null) => {
      drafting.current = false;
      // After an unmount, React ignores the update.
      setDraft({engine, language, code, colors});
    };
    engine.draft(code, language).then(done, (error) => {
      reportError(error);
      done(null);
    });
  }, [engine, language, code, draft]);
  return draft;
}

/** Whether colors for `colored` fit `code`: its first lines, as they are. */
const fits = (colored: string, code: string) =>
  code === colored || (code.startsWith(colored) && code[colored.length] === '\n');

function Highlighted({lines, open, language, highlighter}: HighlightedLinesProps) {
  const code = (open ? lines.slice(0, -1) : lines).join('\n');
  const draft = useDraft(highlighter, language, open ? code : null);
  // Finished code: its colors are kept, and show at once once they're made.
  const drawing = useDrawing(
    open ? undefined : highlighter,
    `${language}\n${code}`,
    (engine) => engine.peek(code, language),
    (engine) => engine.highlight(code, language),
  );
  const finished = drawing.state === 'drawn' ? drawing.result : undefined;
  // Until then, the lines drafted keep their colors: they don't change.
  const drafted =
    draft?.engine === highlighter && draft.language === language && fits(draft.code, code)
      ? (draft.colors ?? undefined)
      : undefined;
  return codeLines(lines, open, finished ?? drafted);
}

/**
 * A code block: `CodeSnippet` with a `CopyButton`, colored by a `highlighter` if it has one. A
 * long line scrolls sideways, fading at an edge with more.
 * Its root renders `data-reveal="with-next"`: its fill comes with its first line.
 */
export function CodeBlock({code, language, open, highlighter: own, ...props}: CodeBlockProps) {
  const highlighter = own ?? use(MarkdownEnginesContext).highlighter;
  const lines = code.split('\n');
  let content: ReactNode = code;
  if (highlighter !== undefined && language !== null) {
    content = (
      <Highlighted lines={lines} open={open} language={language} highlighter={highlighter} />
    );
  } else if (open) {
    content = codeLines(lines, open, undefined);
  }
  return (
    <CodeSnippet data-reveal="with-next" fade {...props} actions={<CopyButton value={code} />}>
      {content}
    </CodeSnippet>
  );
}
