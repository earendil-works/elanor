import {useMemo, type ReactNode} from 'react';

import {MarkdownEnginesContext, type MarkdownEngines} from './context.ts';

export interface MarkdownEnginesProviderProps {
  /**
   * Set `highlighter` for code, `math` for formulas, and `diagram` for diagrams. Create each engine
   * once outside components or in a `useState` initializer. Only a change to an individual engine
   * triggers a redraw.
   */
  readonly engines: MarkdownEngines;
  readonly children?: ReactNode;
}

/**
 * Provides engines to `Markdown` and standalone `CodeBlock`, `Formula`, and `Diagram` components.
 * Direct props override the nearest provider. Missing engines show source instead of inheriting
 * from outer providers.
 */
export function MarkdownEnginesProvider({engines, children}: MarkdownEnginesProviderProps) {
  const {math, diagram, highlighter} = engines;
  // By each engine, not the object: an object literal in each render renders no part again.
  const value = useMemo(() => ({math, diagram, highlighter}), [math, diagram, highlighter]);
  return <MarkdownEnginesContext value={value}>{children}</MarkdownEnginesContext>;
}
