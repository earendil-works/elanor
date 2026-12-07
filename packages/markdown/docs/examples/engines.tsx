import 'katex/dist/katex.min.css';
import {shikiHighlighter} from '@earendil-works/elanor-code-themes/shiki';
import {highlighterEngine, katexMath, peleDiagrams} from '@earendil-works/elanor-markdown/engines';
import {
  CodeBlock,
  Diagram,
  Formula,
  Markdown,
  type MarkdownCodeBlockProps,
  type MarkdownDiagramProps,
  type MarkdownMathProps,
} from '@earendil-works/elanor-markdown/react';

// One engine of each kind for the page: each loads its library when a part first needs it, and
// keeps what it drew.
const formulas = katexMath(() => import('katex').then((module) => module.default));
const diagrams = peleDiagrams(() => import('pele/lazy'));
const highlighter = highlighterEngine(
  shikiHighlighter(() => import('shiki/bundle/web'), ['ts', 'tsx', 'css', 'json']),
);

function DrawnFormula(props: MarkdownMathProps) {
  return <Formula {...props} engine={formulas} />;
}

function DrawnDiagram(props: MarkdownDiagramProps) {
  return <Diagram {...props} engine={diagrams} />;
}

function HighlightedCodeBlock(props: MarkdownCodeBlockProps) {
  return <CodeBlock {...props} highlighter={highlighter} />;
}

const components = {math: DrawnFormula, diagram: DrawnDiagram, codeBlock: HighlightedCodeBlock};

const text = `A request waits in the queue for $W = L / \\lambda$, by Little's law:

$$
W = \\frac{L}{\\lambda} = \\frac{12}{4\\,\\text{s}^{-1}} = 3\\,\\text{s}
$$

\`\`\`mermaid
flowchart LR
  Client --> Queue --> Worker
  Worker -->|done| Client
\`\`\`

\`\`\`ts
const wait = (length: number, rate: number) => length / rate;
\`\`\`
`;

export default function MarkdownEngines() {
  return <Markdown text={text} components={components} />;
}
