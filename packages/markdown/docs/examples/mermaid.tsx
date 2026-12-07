import {mermaidDiagrams} from '@earendil-works/elanor-markdown/engines';
import {Diagram, Markdown, type MarkdownDiagramProps} from '@earendil-works/elanor-markdown/react';
import {useSyncExternalStore} from 'react';

// A Mermaid drawing keeps the colors of the scheme it was drawn in: one engine for each scheme,
// so that each keeps the drawings in its colors.
const loadMermaid = () => import('mermaid').then((module) => module.default);
const diagrams = {light: mermaidDiagrams(loadMermaid), dark: mermaidDiagrams(loadMermaid)};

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
