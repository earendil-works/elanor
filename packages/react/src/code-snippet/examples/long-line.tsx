import {CodeSnippet, CopyButton} from '@earendil-works/elanor-react';

const command =
  'pnpm add @earendil-works/elanor-react @earendil-works/elanor-code-themes @earendil-works/elanor-icons-react shiki';

export default function CodeSnippetLongLine() {
  return (
    <CodeSnippet actions={<CopyButton value={command} aria-label="Copy command" />}>
      {command}
    </CodeSnippet>
  );
}
