import {CodeSnippet, ScrollArea} from '@earendil-works/elanor-react';

const command =
  'pnpm add @earendil-works/elanor-react @earendil-works/elanor-code-themes @earendil-works/elanor-markdown shiki';

export default function ScrollAreaCode() {
  return (
    <ScrollArea.Root>
      <ScrollArea.Viewport>
        {/* The snippet pads itself, so the Content doesn't. */}
        <ScrollArea.Content style={{padding: 0}}>
          <CodeSnippet>{command}</CodeSnippet>
        </ScrollArea.Content>
      </ScrollArea.Viewport>
      <ScrollArea.Scrollbar orientation="horizontal">
        <ScrollArea.Thumb />
      </ScrollArea.Scrollbar>
    </ScrollArea.Root>
  );
}
