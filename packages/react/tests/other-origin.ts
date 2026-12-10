// A server on another origin than the tests' page, whose photo any page may read (CORS).
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';

import type {TestProject} from 'vitest/node';

/** A 30 × 20 px PNG. */
const photo = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAB4AAAAUCAIAAAAVyRqTAAAAH0lEQVR42mM4UaFBI8QwavSo0aNGjxo9avSo0UPRaAByc0vuMzySQwAAAABJRU5ErkJggg==',
  'base64',
);

declare module 'vitest' {
  export interface ProvidedContext {
    /** The server's origin; its `/photo.png` is the photo. */
    readonly otherOrigin: string;
  }
}

export default async function setup(project: TestProject) {
  const server = createServer((_, response) => {
    response.writeHead(200, {'Content-Type': 'image/png', 'Access-Control-Allow-Origin': '*'});
    response.end(photo);
  });
  // 127.0.0.1, not the page's localhost: another origin.
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  // SAFETY: a server listening on a TCP port, not a pipe, gives its address as an AddressInfo.
  const {port} = server.address() as AddressInfo;
  project.provide('otherOrigin', `http://127.0.0.1:${port}`);
  return () => new Promise<void>((resolve) => server.close(() => resolve()));
}
