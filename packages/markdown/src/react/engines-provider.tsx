import {use, useMemo, type ReactNode} from 'react';

import {MarkdownEnginesContext, type MarkdownEngines} from './context.ts';

export interface MarkdownEnginesProviderProps {
  /**
   * The engines: `highlighter` colors code, `math` draws formulas, `diagram` draws diagrams. Make
   * each engine once, outside components or in a `useState` initializer: a new one draws
   * everything again. The object may be new in each render.
   */
  readonly engines: MarkdownEngines;
  readonly children?: ReactNode;
}

/**
 * The engines every `CodeBlock`, `Formula` and `Diagram` inside draws with, `Markdown`'s defaults
 * included. An engine passed to a part itself comes first. Inside another provider, an engine
 * `engines` doesn't have comes from the outer one.
 */
export function MarkdownEnginesProvider({engines, children}: MarkdownEnginesProviderProps) {
  const outer = use(MarkdownEnginesContext);
  const {math, diagram, highlighter} = engines;
  // By each engine, not the object: an object literal in each render renders no part again.
  const value = useMemo(
    () => ({
      math: math ?? outer.math,
      diagram: diagram ?? outer.diagram,
      highlighter: highlighter ?? outer.highlighter,
    }),
    [math, diagram, highlighter, outer],
  );
  return <MarkdownEnginesContext value={value}>{children}</MarkdownEnginesContext>;
}
