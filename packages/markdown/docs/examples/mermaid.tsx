import {mermaidDiagrams} from '@earendil-works/elanor-markdown/engines';
import {Diagram, Markdown, type MarkdownDiagramProps} from '@earendil-works/elanor-markdown/react';
import {useSyncExternalStore} from 'react';

// A Mermaid drawing keeps the colors of the scheme it was drawn in: an engine for each scheme,
// which draws in its scheme's colors whichever the page shows. One pair for the page.
const diagrams = mermaidDiagrams(() => import('mermaid').then((module) => module.default));

/** Calls `changed` when the page's color scheme may change: its root's attributes or the system's. */
function onSchemeChange(changed: () => void) {
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, {attributes: true});
  const preference = matchMedia('(prefers-color-scheme: dark)');
  preference.addEventListener('change', changed);
  return () => {
    observer.disconnect();
    preference.removeEventListener('change', changed);
  };
}

const scheme = (): keyof typeof diagrams =>
  getComputedStyle(document.documentElement).colorScheme === 'dark' ? 'dark' : 'light';

function MermaidDiagram(props: MarkdownDiagramProps) {
  const current = useSyncExternalStore(onSchemeChange, scheme, () => 'light');
  return <Diagram {...props} engine={diagrams[current]} />;
}

const components = {diagram: MermaidDiagram};

const text = `\`\`\`mermaid
sequenceDiagram
  participant Client
  participant Queue
  participant Worker
  Client->>Queue: request
  Queue->>Worker: next request
  Worker-->>Client: answer
\`\`\`
`;

export default function MarkdownMermaid() {
  return <Markdown text={text} components={components} />;
}
