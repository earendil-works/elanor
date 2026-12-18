import {CodeSnippet, CopyButton} from '@earendil-works/elanor-react';

const code = `export function greet(name: string): string {
  return \`Hello, \${name}!\`;
}`;

export default function CodeSnippetLanguage() {
  return (
    <CodeSnippet
      languageName="TypeScript"
      actions={<CopyButton value={code} aria-label="Copy code" />}
    >
      {code}
    </CodeSnippet>
  );
}
