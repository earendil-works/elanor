import {describe, expect, test} from 'vitest';

import {decodeDataUrl} from '../../src/image-viewer/download.ts';

/** The file in `src` as Download saves it: its type and its bytes, as text where they are text. */
async function decoded(src: string) {
  const file = decodeDataUrl(src);
  return {type: file.type, bytes: [...new Uint8Array(await file.arrayBuffer())]};
}

const bytesOf = (text: string) => [...new TextEncoder().encode(text)];

describe('decodeDataUrl, as the Fetch standard reads a data: URL', () => {
  test.each([
    {
      name: 'percent escapes',
      src: 'data:image/svg+xml,%3Csvg%2F%3E',
      type: 'image/svg+xml',
      bytes: bytesOf('<svg/>'),
    },
    {name: 'UTF-8 text', src: 'data:text/plain,%C3%A9', type: 'text/plain', bytes: [0xc3, 0xa9]},
    {
      name: 'a byte that is not UTF-8',
      src: 'data:text/plain,a%E0b',
      type: 'text/plain',
      bytes: [0x61, 0xe0, 0x62],
    },
    {
      name: 'a % that is no escape',
      src: 'data:text/plain,50%zz',
      type: 'text/plain',
      bytes: bytesOf('50%zz'),
    },
    {
      name: 'a charset kept',
      src: 'data:image/svg+xml;charset=utf-8,x',
      type: 'image/svg+xml;charset=utf-8',
      bytes: bytesOf('x'),
    },
    {name: 'base64', src: 'data:text/plain;base64,aGk=', type: 'text/plain', bytes: bytesOf('hi')},
    {
      name: 'base64 after a space',
      src: 'data:text/plain; base64,aGk=',
      type: 'text/plain',
      bytes: bytesOf('hi'),
    },
    {
      name: 'base64 in any case',
      src: 'data:text/plain;BASE64,aGk=',
      type: 'text/plain',
      bytes: bytesOf('hi'),
    },
    {
      name: 'percent-encoded base64',
      src: 'data:application/octet-stream;base64,%2B%2F8%3D',
      type: 'application/octet-stream',
      bytes: [0xfb, 0xff],
    },
    {
      name: 'base64 with spaces',
      src: 'data:text/plain;base64,aG k=',
      type: 'text/plain',
      bytes: bytesOf('hi'),
    },
    {
      name: 'without a fragment',
      src: 'data:text/plain,hi#there',
      type: 'text/plain',
      bytes: bytesOf('hi'),
    },
    {
      name: 'without a type',
      src: 'data:,hi',
      type: 'text/plain;charset=us-ascii',
      bytes: bytesOf('hi'),
    },
    {
      name: 'only parameters',
      src: 'data:;charset=utf-8,hi',
      type: 'text/plain;charset=utf-8',
      bytes: bytesOf('hi'),
    },
  ])('$name', async ({src, type, bytes}) => {
    expect(await decoded(src)).toEqual({type, bytes});
  });

  test.each([
    {name: 'no comma', src: 'data:text/plain'},
    {name: 'base64 that is not', src: 'data:text/plain;base64,a'},
  ])('fails for $name', ({src}) => {
    expect(() => decodeDataUrl(src)).toThrow();
  });
});
