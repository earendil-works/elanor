import {Markdown} from '@earendil-works/elanor-markdown/react';

import {answer} from './answer.ts';

export default function MarkdownDemo() {
  return <Markdown text={answer} />;
}
