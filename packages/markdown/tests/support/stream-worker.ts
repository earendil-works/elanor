// Streams a text in a worker thread for time-limit.ts, and answers with the first property it
// breaks, or `null`.
import {parentPort} from 'node:worker_threads';

import {githubTags} from '../../src/core/index.ts';
import {coreWith, settledBlocksNeverChange, streamingEndsAsWhole} from '../streaming/properties.ts';
import {toHtml} from './to-html.ts';

parentPort?.on('message', ({text, github}: {readonly text: string; readonly github: boolean}) => {
  const streaming = coreWith(github ? githubTags : undefined);
  const blocks = streaming.createBlocks();
  try {
    for (let end = 1; end <= text.length; end++) {
      const prefix = text.slice(0, end);
      // Streamed so far, writing or not, it shows as the whole text so far does.
      const {settled, open} = blocks.update(prefix);
      const streamed = toHtml(
        [...settled, ...open].flatMap((block) => streaming.parseBlock(block, false)),
      );
      const whole = toHtml(streaming.parse(prefix));
      if (streamed !== whole)
        throw new Error(
          `After ${JSON.stringify(prefix)}, streamed:\n${streamed}\nwhole:\n${whole}`,
        );
      // As a page that's written shows it at once: in blocks, the last repaired.
      const page = streaming.createBlocks().update(prefix);
      for (const block of [...page.settled, ...page.open])
        streaming.parseBlock(block, block === page.open.at(-1));
    }
    settledBlocksNeverChange(streaming, text);
    streamingEndsAsWhole(streaming, text);
    parentPort?.postMessage(null);
  } catch (error) {
    parentPort?.postMessage(String(error));
  }
});
