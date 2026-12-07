import {
  Markdown,
  markdownComponents,
  type MarkdownComponents,
  type MarkdownHeadingProps,
} from '@earendil-works/elanor-markdown/react';

const Heading = markdownComponents.heading;
// In a chat, `#` is below the conversation's title.
const chatDepth = {1: 2, 2: 3, 3: 4, 4: 5, 5: 6, 6: 6} as const;

function ChatHeading({depth, children}: MarkdownHeadingProps) {
  return <Heading depth={chatDepth[depth]}>{children}</Heading>;
}

// Outside the component: a new object would render every block again.
const components: Partial<MarkdownComponents> = {heading: ChatHeading};

export default function MarkdownChatHeadings() {
  return (
    <Markdown
      text={'## Summary\n\nThe build passes on Node 24.\n\n### Next\n\nUpdate the CI image.'}
      components={components}
    />
  );
}
