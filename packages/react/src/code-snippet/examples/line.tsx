import {Button, CodeSnippet, CopyButton, Stack} from '@earendil-works/elanor-react';

const command = 'pnpm add @earendil-works/elanor-react';

export default function CodeSnippetLine() {
  return (
    <Stack direction="row" gap="medium" align="center" wrap="wrap">
      <Button hierarchy="primary">Get started</Button>
      <CodeSnippet
        variant="line"
        actions={<CopyButton value={command} aria-label="Copy command" />}
      >
        {command}
      </CodeSnippet>
    </Stack>
  );
}
