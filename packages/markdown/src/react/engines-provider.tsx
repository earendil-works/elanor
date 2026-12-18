import {useMemo, type ReactNode} from 'react';

import {MarkdownEnginesContext, type MarkdownEngines} from './context.ts';

export interface MarkdownEnginesProviderProps {
  /**
   * The engines: `highlighter` colors code, `math` draws formulas, `diagram` draws diagrams. Make
   * each engine once, outside components or in a `useState` initializer: a new one draws its parts
   * again. The object may be new in each render.
   */
  readonly engines: MarkdownEngines;
  readonly children?: ReactNode;
}

/**
 * The engines every `CodeBlock`, `Formula` and `Diagram` inside draws with, `Markdown`'s defaults
 * included. An engine passed to a part itself comes first. The nearest provider wins: the parts of
 * an engine it leaves out show their source.
 */
export function MarkdownEnginesProvider({engines, children}: MarkdownEnginesProviderProps) {
  const {math, diagram, highlighter} = engines;
  // By each engine, not the object: an object literal in each render renders no part again.
  const value = useMemo(() => ({math, diagram, highlighter}), [math, diagram, highlighter]);
  return <MarkdownEnginesContext value={value}>{children}</MarkdownEnginesContext>;
}
