import {Markdown} from '@earendil-works/elanor-markdown/react';
import {Button, Stack} from '@earendil-works/elanor-react';
import {useEffect, useState} from 'react';

import {update} from './answer.ts';

export default function MarkdownStreaming() {
  const [length, setLength] = useState(0);
  const writing = length < update.length;

  // Demo only: an answer arrives from your server, a few characters at a time.
  useEffect(() => {
    if (!writing) return undefined;
    const timer = setTimeout(() => setLength((written) => written + 4), 40);
    return () => clearTimeout(timer);
  }, [length, writing]);

  return (
    <Stack gap="large">
      <Markdown text={update.slice(0, length)} writing={writing} />
      <Button disabled={writing} onClick={() => setLength(0)}>
        Write again
      </Button>
    </Stack>
  );
}
