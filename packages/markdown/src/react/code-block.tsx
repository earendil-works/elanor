import {
  CodeSnippet,
  CopyButton,
  type CodeSnippetProps,
  type HighlightedLines,
} from '@earendil-works/elanor-react';
import {useState, type ReactNode} from 'react';

import type {HighlighterEngine} from '../engines/index.ts';
import type {MarkdownCodeBlockProps} from './components.ts';
import {useDrawing} from './drawing.ts';

export interface CodeBlockProps
  extends MarkdownCodeBlockProps, Omit<CodeSnippetProps, 'children' | 'actions'> {
  /**
   * Colors the code by its `language`, such as with Shiki: make it with `highlighterEngine`, once,
   * outside components. While the block is open, only its complete lines. It keeps the colors of
   * finished blocks, so a block colored before shows them at once, also on mount.
   */
  readonly highlighter?: HighlighterEngine<HighlightedLines> | undefined;
}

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
  return lines.map((line, index) => {
    const tokens = index < complete ? colors?.[index] : undefined;
    return (
      // Lines never reorder, so their position is a stable key.
      <span key={index} data-line-complete={open && index < complete ? '' : undefined}>
        {tokens === undefined
          ? line
          : tokens.map((token, tokenIndex) => (
              <span key={tokenIndex} style={{color: token.color}}>
                {token.content}
              </span>
            ))}
        {index < lines.length - 1 ? '\n' : null}
      </span>
    );
  });
}

interface HighlightedLinesProps {
  readonly lines: readonly string[];
  readonly open: boolean;
  readonly language: string;
  readonly highlighter: HighlighterEngine<HighlightedLines>;
}

interface Colored {
  readonly code: string;
  readonly colors: HighlightedLines;
}

function Highlighted({lines, open, language, highlighter}: HighlightedLinesProps) {
  const code = (open ? lines.slice(0, -1) : lines).join('\n');
  // Lines still being written aren't kept: the next line replaces them.
  const drawing = useDrawing(
    highlighter,
    `${open ? 'open' : 'closed'}:${language}\n${code}`,
    (engine) => (open ? undefined : engine.peek(code, language)),
    (engine) => (open ? engine.draft(code, language) : engine.highlight(code, language)),
  );
  const colors = drawing.state === 'drawn' ? drawing.result : undefined;
  // While the next line highlights, the lines before it keep their colors: they don't change.
  const [colored, setColored] = useState<Colored>();
  if (colors !== undefined && colored?.colors !== colors) setColored({code, colors});
  const shown =
    colors ?? (colored !== undefined && code.startsWith(colored.code) ? colored.colors : undefined);
  return codeLines(lines, open, shown);
}

/**
 * A code block: `CodeSnippet` with a `CopyButton`, colored by a `highlighter` if you pass one.
 * The `pre` renders `data-reveal="with-next"`: its fill comes with its first line.
 */
export function CodeBlock({code, language, open, highlighter, ...props}: CodeBlockProps) {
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
    <CodeSnippet data-reveal="with-next" {...props} actions={<CopyButton value={code} />}>
      {content}
    </CodeSnippet>
  );
}
