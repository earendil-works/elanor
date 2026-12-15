// A text streamed in a worker thread, under a time limit: a layout that never ends fails the case
// that found it, instead of hanging the run.
import {Worker} from 'node:worker_threads';

/** How long a case may take: a text of a few hundred characters streams in milliseconds. */
const timeLimit = 5_000;

let running: Worker | undefined;

/**
 * Streams `text` one character at a time, with `githubTags` or without an allowlist: at each
 * prefix, the blocks so far show as the prefix parsed whole does, and a page being written can show
 * them; settled blocks never change, and streaming ends as the whole text
 * (streaming/properties.ts). Resolves to the first it breaks, or `null`; rejects past the time
 * limit.
 */
export function streamedInTime(text: string, github: boolean): Promise<string | null> {
  const worker = (running ??= new Worker(new URL('stream-worker.ts', import.meta.url)));
  // The run ends without waiting for it.
  worker.unref();
  return new Promise((resolve, reject) => {
    const failed = (error: Error) => {
      clearTimeout(timer);
      worker.off('message', answered);
      running = undefined;
      void worker.terminate();
      reject(error);
    };
    const answered = (broken: string | null) => {
      clearTimeout(timer);
      worker.off('error', failed);
      resolve(broken);
    };
    const timer = setTimeout(
      () => failed(new Error(`Still streaming after ${timeLimit} ms: ${JSON.stringify(text)}`)),
      timeLimit,
    );
    worker.once('message', answered);
    worker.once('error', failed);
    worker.postMessage({text, github});
  });
}
