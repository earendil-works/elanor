import type {MathLayout} from '../core/index.ts';

/**
 * A fenced or indented code block. `code`: its text. `language`: the first word of its fence's info
 * string. `open`: its closing fence hasn't arrived, so more code may follow.
 */
export interface MarkdownCodeBlockProps {
  readonly code: string;
  readonly language: string | null;
  readonly open: boolean;
}

/** A formula in TeX, without its delimiters, in a line of text or on a line of its own. */
export interface MarkdownMathProps {
  readonly tex: string;
  readonly layout: MathLayout;
}

/** A ```mermaid block's source. */
export interface MarkdownDiagramProps {
  readonly source: string;
}
