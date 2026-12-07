// The parts that engines draw for, as the server renders them: before any engine has answered.
import {expect, test} from 'vitest';

import {CodeBlock, Diagram, Formula} from '../../src/react/index.ts';
import {html} from './support.tsx';

test('a code block has a copy button; while open, it marks its complete lines', () => {
  expect(html(<CodeBlock code={'a\nb\nc'} language="js" open />)).toMatch(
    /^<pre data-reveal="with-next"><code><span data-line-complete="">a\n<\/span><span data-line-complete="">b\n<\/span><span>c<\/span><\/code><span><button[^>]* aria-label="Copy"[^>]* data-elanor-copy-value="a\nb\nc"/,
  );
  expect(html(<CodeBlock code={'a\nb'} language="js" open={false} />)).toMatch(
    /^<pre data-reveal="with-next"><code>a\nb<\/code>/,
  );
});

test('without an engine, a formula shows its TeX as inline code, and copies with its delimiters', () => {
  expect(html(<Formula tex="x^2" layout="inline" />)).toBe(
    '<span data-tex="$x^2$" data-state="source" data-reveal="whole"><code data-variant="soft">x^2</code></span>',
  );
  expect(html(<Formula tex="z" layout="display" />)).toBe(
    '<span data-tex="$$z$$" data-state="source" data-reveal="whole"><code data-variant="soft">z</code></span>',
  );
});

test('without an engine, a diagram shows its source as a code block', () => {
  expect(html(<Diagram source="graph TD" />)).toMatch(
    /^<pre data-reveal="with-next" data-state="source"><code>graph TD<\/code><span><button type="button"[^>]* aria-label="Copy"/,
  );
});
