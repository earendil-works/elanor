import {CodeSnippet, CopyButton} from '@earendil-works/elanor-react';

const code = `import {CodeSnippet, CopyButton, HighlightedCode, useHighlightedCode} from '@earendil-works/elanor-react';

export const command = 'pnpm add @earendil-works/elanor-react @earendil-works/elanor-code-themes shiki';`;

export default function CodeSnippetFade() {
  return (
    <CodeSnippet fade actions={<CopyButton value={code} aria-label="Copy code" />}>
      {code}
    </CodeSnippet>
  );
}
