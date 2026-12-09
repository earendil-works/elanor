import {readFile} from 'node:fs/promises';
import path from 'node:path';

import stylelint from 'stylelint';
import {describe, expect, it} from 'vitest';

import plugin, {
  createStrictConfig,
  noHardcodedTokenValuesName,
  noNonTokenCustomPropertiesName,
  preferSemanticTokenName,
  tokenPropertyCompatibilityName,
  transitionTypeCompatibilityName,
} from '../../src/index.js';
import type {RuleOptions} from '../../src/options.js';

const catalogue = path.resolve('../design-tokens/dist/radius/tokens.catalog.json');

async function lint(
  code: string,
  ruleName: string,
  options: Partial<RuleOptions> = {},
  codeFilename = '/consumer/src/component.module.css',
) {
  const result = await stylelint.lint({
    code,
    codeFilename,
    config: {
      plugins: plugin,
      rules: {[ruleName]: [true, {catalogue, ...options}]},
    },
  });
  return result.results[0]?.warnings ?? [];
}

async function expectWarnings(
  code: string,
  ruleName: string,
  warnings: Array<{line: number; text: string}>,
  options: Partial<RuleOptions> = {},
) {
  const actual = await lint(code, ruleName, options);
  expect(actual.map(({line, text}) => ({line, text}))).toEqual(
    warnings.map(({line, text}) => ({line, text: `${text} (${ruleName})`})),
  );
}

describe('shared strict configuration', () => {
  it('loads all rules and accepts a valid CSS Module', async () => {
    const code = await readFile('tests/fixtures/valid.module.css', 'utf8');
    const result = await stylelint.lint({
      code,
      codeFilename: '/consumer/src/card.module.css',
      config: createStrictConfig({catalogue}),
    });
    expect(result.results[0]?.warnings).toHaveLength(0);
  });

  it('reports the failing plain-CSS fixture across focused rules', async () => {
    const code = await readFile('tests/fixtures/invalid.css', 'utf8');
    const result = await stylelint.lint({
      code,
      codeFilename: '/consumer/src/card.css',
      config: createStrictConfig({catalogue}),
    });
    const rules = new Set(result.results[0]?.warnings.map((warning) => warning.rule));
    expect(rules).toContain(noNonTokenCustomPropertiesName);
    expect(rules).toContain(noHardcodedTokenValuesName);
    expect(rules).toContain(tokenPropertyCompatibilityName);
  });

  it('excludes default and configured ignore files before Stylelint parses them', async () => {
    const config = createStrictConfig({catalogue, ignoreFiles: ['**/legacy/**']});
    expect(config.ignoreFiles).toEqual(
      expect.arrayContaining(['**/*.generated.css', '**/legacy/**']),
    );

    const result = await stylelint.lint({
      files: path.resolve('tests/fixtures/malformed.generated.css'),
      config,
    });
    expect(result.errored).toBe(false);
    expect(result.results[0]?.ignored).toBe(true);
    expect(result.results[0]?.warnings).toHaveLength(0);
  });
});

describe('generated catalogue', () => {
  it('contains every emitted CSS property', async () => {
    const [css, catalogueSource] = await Promise.all([
      readFile('../design-tokens/dist/radius/tokens.css', 'utf8'),
      readFile(catalogue, 'utf8'),
    ]);
    const data = JSON.parse(catalogueSource) as {
      tokens: Array<{
        cssVariable: string;
        type: string;
        tier: string;
        css: string;
      }>;
    };
    const emitted = new Set([...css.matchAll(/^\s*(--[\w-]+):/gm)].map((match) => match[1]));
    expect(new Set(data.tokens.map((token) => token.cssVariable))).toEqual(emitted);
    expect(data.tokens.every((token) => token.type && token.tier && token.css)).toBe(true);
  });
});

describe(noNonTokenCustomPropertiesName, () => {
  it('accepts catalogue variables in plain CSS and CSS Modules', async () => {
    const code = await readFile('tests/fixtures/valid.module.css', 'utf8');
    expect(await lint(code, noNonTokenCustomPropertiesName)).toHaveLength(0);
  });

  it('rejects declarations, nested var fallbacks, registrations, and supports conditions', async () => {
    const warnings = await lint(
      `
      @property --local-color { syntax: "<color>"; inherits: true; initial-value: red; }
      @supports (--supports-local: red) { .b { color: var(--semantic-color-text-primary); } }
      .a { --semantic-card-gap: 1rem; color: var(--missing, var(--also-missing, #fff)); }
    `,
      noNonTokenCustomPropertiesName,
    );
    expect(warnings.map((warning) => warning.text).join('\n')).toContain('--local-color');
    expect(warnings.map((warning) => warning.text).join('\n')).toContain('--supports-local');
    expect(warnings.map((warning) => warning.text).join('\n')).toContain('--semantic-card-gap');
    expect(warnings.map((warning) => warning.text).join('\n')).toContain('--also-missing');
    expect(warnings.every((warning) => warning.text.includes('radius'))).toBe(true);
  });

  it('rejects a real variable that is absent from the selected brand', async () => {
    const warnings = await lint(
      '.a { color: var(--semantic-color-text-primary); }',
      noNonTokenCustomPropertiesName,
      {catalogue: path.resolve('tests/fixtures/other-brand.catalog.json')},
    );
    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.text).toContain('other-brand');
  });

  it('supports an explicit integration allowlist and foundation files', async () => {
    expect(
      await lint('.a { color: var(--third-party-accent); }', noNonTokenCustomPropertiesName, {
        allowCustomProperties: ['--third-party-*'],
      }),
    ).toHaveLength(0);
    expect(
      await lint(
        ':root { --foundation-local: red; }',
        noNonTokenCustomPropertiesName,
        {
          foundationFiles: ['**/foundation.css'],
        },
        '/consumer/styles/foundation.css',
      ),
    ).toHaveLength(0);
  });
});

describe(`${noNonTokenCustomPropertiesName} for the stylesheet's own custom properties`, () => {
  const unknown = (name: string): string => `Unknown custom property "${name}" for brand "radius".`;

  it.each([
    {
      name: 'accepts a custom property the stylesheet assigns, in any rule or at-rule',
      code: `.a { gap: var(--chip-gap); }
      @media (hover: hover) { .a:hover { --chip-gap: var(--chip-gap-wide); } }
      .b { --chip-gap-wide: var(--semantic-dimension-space-gap-medium); }`,
      warnings: [],
    },
    {
      name: 'reports a misspelled token it reads',
      code: `.a {
        --chip-fill: var(--semantic-color-background-canvas-hovr);
        background: var(--chip-fill);
      }`,
      warnings: [{line: 2, text: unknown('--semantic-color-background-canvas-hovr')}],
    },
    {
      name: 'reports a misspelled custom property it reads',
      code: `.a {
        --chip-fil: var(--semantic-color-background-canvas);
        background: var(--chip-fill);
      }`,
      warnings: [
        {line: 2, text: unknown('--chip-fil')},
        {line: 3, text: unknown('--chip-fill')},
      ],
    },
    {
      name: 'counts a container style query as a read',
      code: `.a { --theme: dark; }
      @container style(--theme: dark) { .b { color: var(--semantic-color-text-primary); } }`,
      warnings: [],
    },
    {
      name: 'reports a custom property the stylesheet assigns but never reads',
      code: `.a {
        --chip-fil: red;
        color: var(--chip-fill);
      }`,
      options: {allowCustomProperties: ['--chip-fill']},
      warnings: [{line: 2, text: unknown('--chip-fil')}],
    },
    {
      name: 'reports a name in a token namespace that the catalogue lacks, though assigned',
      code: `.a {
        --semantic-color-background-canvass: var(--semantic-color-background-canvas);
        --chip-fill: var(--semantic-color-background-canvass);
        background: var(--chip-fill);
      }`,
      warnings: [
        {line: 2, text: unknown('--semantic-color-background-canvass')},
        {line: 3, text: unknown('--semantic-color-background-canvass')},
      ],
    },
    {
      name: 'accepts an allow-listed custom property set outside the stylesheet',
      code: `.a {
        --chip-gap: var(--vendor-gap);
        gap: var(--chip-gap);
      }`,
      options: {allowCustomProperties: ['--vendor-*']},
      warnings: [],
    },
  ])('$name', async ({code, options, warnings}) => {
    await expectWarnings(code, noNonTokenCustomPropertiesName, warnings, options);
  });
});

describe(noHardcodedTokenValuesName, () => {
  it('finds literals in fallbacks, calc, gradients, shadows, colors, and fonts', async () => {
    const warnings = await lint(
      `
      .a {
        color: var(--semantic-color-text-primary, #fff);
        padding: calc(1rem + var(--semantic-dimension-space-padding-small));
        background: linear-gradient(oklch(50% 0.2 20), rgb(0 0 0));
        box-shadow: 0 2px 0.5rem #000;
        font-family: "Inter", sans-serif;
        font-weight: 700;
        opacity: 0.5;
      }
    `,
      noHardcodedTokenValuesName,
    );
    const text = warnings.map((warning) => warning.text).join('\n');
    for (const expected of ['#fff', '1rem', 'oklch', '2px', 'Inter', '700', '0.5'])
      expect(text).toContain(expected);
  });

  it('finds supported literals across additional layout properties', async () => {
    const warnings = await lint(
      `.a {
      outline-offset: 2px;
      scroll-margin-block: 1rem;
      grid-template-columns: minmax(16rem, 1fr);
      transform: translateX(2px) scale(1.1);
      flex-basis: 16rem;
      z-index: 10;
      aspect-ratio: 16 / 9;
    }`,
      noHardcodedTokenValuesName,
    );
    expect(warnings).toHaveLength(9);
    const text = warnings.map((warning) => warning.text).join('\n');
    for (const expected of ['2px', '1rem', '16rem', '1.1', '10']) expect(text).toContain(expected);
    expect(text).toContain('number value "16"');
    expect(text).toContain('number value "9"');
  });

  it('finds font-relative lengths but allows them as the unit of a token factor', async () => {
    const warnings = await lint(
      `.a {
      font-size: 0.875em;
      inset-block-start: -0.18em;
      max-inline-size: 60ch;
      margin-block: calc((1lh - 1em) / 2);
      padding-inline: calc(var(--semantic-dimension-space-padding-small) + 0.5ex);
    }
    .b {
      font-size: calc(var(--semantic-number-font-scale-inline-code) * 1em);
      inline-size: calc(1em * var(--semantic-number-scale-popup));
      block-size: 1lh;
    }`,
      noHardcodedTokenValuesName,
    );
    expect(warnings.map((warning) => warning.text)).toEqual([
      expect.stringContaining('"0.875em"'),
      expect.stringContaining('"-0.18em"'),
      expect.stringContaining('"60ch"'),
      expect.stringContaining('"1em"'),
      expect.stringContaining('"0.5ex"'),
    ]);
  });

  it('finds the correct literal categories in font shorthand', async () => {
    const warnings = await lint(
      `.a { font: 400 1rem/1.2 Inter, sans-serif; }`,
      noHardcodedTokenValuesName,
    );
    const text = warnings.map((warning) => warning.text).join('\n');
    expect(text).toContain('fontWeight value "400"');
    expect(text).toContain('dimension value "1rem"');
    expect(text).toContain('number value "1.2"');
    expect(text).toContain('fontFamily value "Inter"');
    expect(text).not.toContain('fontWeight value "1.2"');
  });

  it('preserves structural values, layout fractions, transparent, and unitless zero', async () => {
    expect(
      await lint(
        `.a { margin: 0 auto; width: 50%; grid-template-columns: 1fr 2fr; color: currentColor; background: transparent; border: 0 none; z-index: 0; scale: 0; }`,
        noHardcodedTokenValuesName,
      ),
    ).toHaveLength(0);
  });
  it('finds literal durations, easings, and the ends of fades and scales', async () => {
    const warnings = await lint(
      `.a {
      transition: opacity 150ms ease-out, transform 0.3s cubic-bezier(0.2, 0, 0, 1);
      transition-delay: 0s;
      animation-timing-function: linear(0, 1);
      opacity: 0;
      scale: 1;
      translate: 4px 0;
    }`,
      noHardcodedTokenValuesName,
    );
    const text = warnings.map((warning) => warning.text).join('\n');
    for (const expected of [
      'duration value "150ms"',
      'cubicBezier value "ease-out"',
      'duration value "0.3s"',
      'cubicBezier value "cubic-bezier(0.2, 0, 0, 1)"',
      'duration value "0s"',
      'cubicBezier value "linear(0, 1)"',
      'number value "0"',
      'number value "1"',
      'dimension value "4px"',
    ])
      expect(text).toContain(expected);
    expect(warnings).toHaveLength(9);
  });

  it('accepts transition tokens, step easings, and transition: none', async () => {
    expect(
      await lint(
        `.a {
        transition: opacity var(--semantic-transition-fade), transform var(--semantic-transition-movement-popup);
        transition-timing-function: steps(4), step-end;
        animation: none;
      }
      .b { transition: none; }`,
        noHardcodedTokenValuesName,
      ),
    ).toHaveLength(0);
  });
});

describe(`${noHardcodedTokenValuesName} through custom properties`, () => {
  const token = 'use a radius design token.';

  it.each([
    {
      name: 'reports a literal at the assignment',
      code: `.a {
        --chip-gap: 8px;
        gap: var(--chip-gap);
      }`,
      warnings: [
        {
          line: 2,
          text: `Unexpected hardcoded dimension value "8px" for "gap", which reads it through "--chip-gap"; ${token}`,
        },
      ],
    },
    {
      name: 'follows a chain across rules and at-rules',
      code: `.a { gap: var(--chip-gap); }
      @media (hover: hover) { .a:hover { --chip-gap: var(--chip-gap-wide); } }
      .b { --chip-gap-wide: 1rem; }`,
      warnings: [
        {
          line: 3,
          text: `Unexpected hardcoded dimension value "1rem" for "gap", which reads it through "--chip-gap" → "--chip-gap-wide"; ${token}`,
        },
      ],
    },
    {
      name: 'follows fallbacks',
      code: `.a {
        --chip-gap: var(--chip-custom, 8px);
        --chip-edge: #fff;
        gap: var(--chip-gap);
        border-color: var(--chip-custom, var(--chip-edge));
      }`,
      warnings: [
        {
          line: 2,
          text: `Unexpected hardcoded dimension value "8px" for "gap", which reads it through "--chip-gap"; ${token}`,
        },
        {
          line: 3,
          text: `Unexpected hardcoded color value "#fff" for "border-color", which reads it through "--chip-edge"; ${token}`,
        },
      ],
    },
    {
      name: 'stops at a cycle',
      code: `.a {
        --a: var(--b);
        --b: var(--a, 8px);
        gap: var(--a);
      }`,
      warnings: [
        {
          line: 3,
          text: `Unexpected hardcoded dimension value "8px" for "gap", which reads it through "--a" → "--b"; ${token}`,
        },
      ],
    },
    {
      name: 'checks a value as the property that reads it, and not when nothing reads it',
      code: `.a {
        --unread: 8px;
        --level: 10;
        z-index: var(--level);
        flex-grow: var(--level);
      }`,
      warnings: [
        {
          line: 3,
          text: `Unexpected hardcoded number value "10" for "z-index", which reads it through "--level"; ${token}`,
        },
      ],
    },
    {
      name: 'accepts a lone number read as a factor in calc()',
      code: `.a {
        --direction: -1;
        --grow: 1.1;
        transform: translateX(calc(var(--direction) * var(--semantic-dimension-travel-press))) scale(var(--grow));
      }`,
      warnings: [
        {
          line: 3,
          text: `Unexpected hardcoded number value "1.1" for "transform", which reads it through "--grow"; ${token}`,
        },
      ],
    },
    {
      name: 'reports a number read as a factor of a product without a token',
      code: `.a {
        --n: 0.5;
        opacity: calc(var(--n) * 1);
      }`,
      warnings: [
        {line: 3, text: `Unexpected hardcoded number value "1"; ${token}`},
        {
          line: 2,
          text: `Unexpected hardcoded number value "0.5" for "opacity", which reads it through "--n"; ${token}`,
        },
      ],
    },
    {
      name: 'reports a number multiplying a custom property without a token',
      code: `.a {
        --one: 1;
        opacity: calc(0.5 * var(--one));
      }`,
      warnings: [
        {line: 3, text: `Unexpected hardcoded number value "0.5"; ${token}`},
        {
          line: 2,
          text: `Unexpected hardcoded number value "1" for "opacity", which reads it through "--one"; ${token}`,
        },
      ],
    },
    {
      name: 'checks a number read in a fallback like a fallback',
      code: `.a {
        --two: 2;
        transform: translateX(calc(var(--external, var(--two)) * var(--semantic-dimension-travel-press)));
      }`,
      warnings: [
        {
          line: 2,
          text: `Unexpected hardcoded number value "2" for "transform", which reads it through "--two"; ${token}`,
        },
      ],
    },
    {
      name: 'accepts the unit of a token factor read through a custom property',
      code: `.a {
        --unit: 1em;
        --step: 2em;
        font-size: calc(var(--semantic-number-font-scale-inline-code) * var(--unit));
        margin: calc(var(--semantic-number-font-scale-inline-code) * var(--step));
      }`,
      warnings: [
        {
          line: 3,
          text: `Unexpected hardcoded dimension value "2em" for "margin", which reads it through "--step"; ${token}`,
        },
      ],
    },
    {
      name: 'counts a token in a fallback for a factor',
      code: `.a {
        --scale: 0.5;
        --one: 1;
        opacity: calc(var(--scale) * var(--one, var(--semantic-number-opacity-disabled)));
      }`,
      warnings: [
        {
          line: 3,
          text: `Unexpected hardcoded number value "1" for "opacity", which reads it through "--one"; ${token}`,
        },
      ],
    },
    {
      name: 'checks a number read both as a factor and as a value',
      code: `.a {
        --k: 2;
        transform: translateX(calc(var(--k) * var(--semantic-dimension-travel-press))) scale(var(--k));
      }`,
      warnings: [
        {
          line: 2,
          text: `Unexpected hardcoded number value "2" for "transform", which reads it through "--k"; ${token}`,
        },
      ],
    },
    {
      name: 'checks an @property initial value as an assignment',
      code: `@property --g { syntax: "<length>"; inherits: false; initial-value: 8px; }
      .a { gap: var(--g); }`,
      warnings: [
        {
          line: 1,
          text: `Unexpected hardcoded dimension value "8px" for "gap", which reads it through "--g"; ${token}`,
        },
      ],
    },
    {
      name: 'checks a value read in the font shorthand by the part it fills',
      code: `.a {
        --family: Inter;
        --leading: 1.5;
        font: 16px/var(--leading) var(--family);
      }`,
      warnings: [
        {line: 4, text: `Unexpected hardcoded dimension value "16px"; ${token}`},
        {
          line: 3,
          text: `Unexpected hardcoded number value "1.5" for "font", which reads it through "--leading"; ${token}`,
        },
        {
          line: 2,
          text: `Unexpected hardcoded fontFamily value "Inter" for "font", which reads it through "--family"; ${token}`,
        },
      ],
    },
    {
      name: 'reports a literal read by several declarations once',
      code: `.a { --x: 8px; }
      .b { gap: var(--x); }
      .c { gap: var(--x); }`,
      warnings: [
        {
          line: 1,
          text: `Unexpected hardcoded dimension value "8px" for "gap", which reads it through "--x"; ${token}`,
        },
      ],
    },
    {
      name: 'reports a literal once per property that reads it',
      code: `.a {
        --x: 8px;
        gap: var(--x);
        padding: var(--x);
      }`,
      warnings: [
        {
          line: 2,
          text: `Unexpected hardcoded dimension value "8px" for "gap", which reads it through "--x"; ${token}`,
        },
        {
          line: 2,
          text: `Unexpected hardcoded dimension value "8px" for "padding", which reads it through "--x"; ${token}`,
        },
      ],
    },
  ])('$name', async ({code, warnings}) => {
    await expectWarnings(code, noHardcodedTokenValuesName, warnings);
  });
});

describe(tokenPropertyCompatibilityName, () => {
  const padding = 'var(--semantic-dimension-space-padding-medium)';
  const border = 'var(--semantic-dimension-border-width-default)';
  const compensatedPadding = `calc(${padding} - ${border})`;

  it('accepts border compensation for padding and logical control padding', async () => {
    const result = await stylelint.lint({
      code: `.a {
        padding: ${compensatedPadding};
        padding-inline: calc(var(--semantic-dimension-space-control-padding-inline-small) - ${border});
        padding-block: calc(var(--semantic-dimension-space-control-padding-block-small) - ${border});
        padding-inline-start: calc(${padding} - ${border} - ${border});
      }`,
      config: createStrictConfig({catalogue}),
    });
    expect(result.results[0]?.warnings).toHaveLength(0);
  });

  it('still rejects direct border padding, reversed subtraction, and wrong roles or types', async () => {
    const warnings = await lint(
      `.a {
      padding: ${border};
      padding-top: calc(${border} - ${padding});
      padding-inline: calc(${padding} - var(--semantic-dimension-radius-medium));
      padding-block: calc(${padding} - var(--semantic-color-text-primary));
    }`,
      tokenPropertyCompatibilityName,
    );
    expect(warnings).toHaveLength(4);
    expect(warnings.filter((warning) => warning.text.includes('wrong role'))).toHaveLength(3);
    expect(warnings[3]?.text).toContain('incompatible');
  });

  it('does not exempt other occurrences of a compensated border token', async () => {
    const warnings = await lint(
      `.a {
      padding: ${compensatedPadding} ${border};
    }`,
      tokenPropertyCompatibilityName,
    );
    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.text).toContain('wrong role');
  });

  it('accepts compatible types and semantic roles in compound declarations', async () => {
    expect(
      await lint(
        `.a {
      color: var(--semantic-color-text-primary);
      background-color: var(--semantic-color-background-surface);
      border: var(--semantic-dimension-border-width-default) solid var(--semantic-color-border-primary);
      padding: var(--semantic-dimension-space-padding-medium);
    }`,
        tokenPropertyCompatibilityName,
      ),
    ).toHaveLength(0);
  });

  it('treats a semantic role prefix as matching its base token', async () => {
    expect(
      await lint(
        `.a {
      outline-color: var(--semantic-color-focus-ring);
      outline: var(--semantic-dimension-border-width-default) solid var(--semantic-color-focus-ring-negative);
    }`,
        tokenPropertyCompatibilityName,
      ),
    ).toHaveLength(0);
  });

  it('rejects wrong token types and semantic roles', async () => {
    const warnings = await lint(
      `.a {
      color: var(--semantic-dimension-space-gap-medium);
      background-color: var(--semantic-color-text-primary);
      padding: var(--semantic-dimension-radius-medium);
    }`,
      tokenPropertyCompatibilityName,
    );
    expect(warnings).toHaveLength(3);
    expect(warnings[0]?.text).toContain('incompatible');
    expect(warnings[1]?.text).toContain('wrong role');
  });
});

describe(`${tokenPropertyCompatibilityName} for spacing, sizes, and shadows`, () => {
  it('accepts spacing and sizes in margins, sizes with spacing in calc(), and border-like shadows', async () => {
    expect(
      await lint(
        `.a {
        margin-block: var(--semantic-dimension-space-gap-small) calc((var(--semantic-dimension-size-small) - 1lh) / 2);
        inline-size: calc(var(--semantic-dimension-size-x-small) - 2 * var(--semantic-dimension-space-padding-xx-small));
        max-block-size: calc(100dvh - 2 * var(--semantic-dimension-space-padding-medium));
        block-size: var(--semantic-dimension-border-width-small);
        max-inline-size: min(var(--semantic-dimension-size-max-width-modal), 100%);
        box-shadow: inset 0 0 0 var(--semantic-dimension-border-width-default) var(--semantic-color-border-primary), var(--semantic-shadow-popup);
      }`,
        tokenPropertyCompatibilityName,
      ),
    ).toHaveLength(0);
  });

  it('rejects radii in margins, spacing and breakpoints as sizes, and spacing in shadows', async () => {
    const warnings = await lint(
      `.a {
      margin: var(--semantic-dimension-radius-default);
      inline-size: var(--semantic-dimension-space-gap-small);
      max-inline-size: min(var(--semantic-dimension-breakpoint-small), 100%);
      box-shadow: 0 0 var(--semantic-dimension-space-gap-small) var(--semantic-color-border-primary);
    }`,
      tokenPropertyCompatibilityName,
    );
    const text = warnings.map((warning) => warning.text).join('\n');
    expect(text).toContain('wrong role for "margin"');
    expect(text).toContain('wrong role for "inline-size"');
    expect(text).toContain('wrong role for "max-inline-size"');
    expect(text).toContain('wrong role for "box-shadow"');
    expect(warnings).toHaveLength(4);
  });

  it('accepts maximum inline sizes only as maximums or as the cap in min()', async () => {
    expect(
      await lint(
        `.a {
        max-inline-size: calc(var(--semantic-dimension-size-max-width-content-large) + 2 * var(--semantic-dimension-space-padding-x-large));
        inline-size: min(var(--semantic-dimension-size-max-width-modal), 100%);
        max-width: var(--semantic-dimension-size-max-width-content-small);
      }`,
        tokenPropertyCompatibilityName,
      ),
    ).toHaveLength(0);
    const warnings = await lint(
      `.a {
      inline-size: var(--semantic-dimension-size-max-width-content-small);
      block-size: var(--semantic-dimension-size-max-width-content-small);
      max-block-size: var(--semantic-dimension-size-max-width-drawer);
    }`,
      tokenPropertyCompatibilityName,
    );
    expect(warnings.map((warning) => warning.text).join('\n')).toContain(
      'is a maximum inline size',
    );
    expect(warnings).toHaveLength(3);
  });

  it('lets a configured size role replace the calc() exception', async () => {
    const warnings = await lint(
      `.a { inline-size: calc(var(--semantic-dimension-size-small) - var(--semantic-dimension-space-gap-small)); }`,
      tokenPropertyCompatibilityName,
      {semanticRoles: {'inline-size': ['semantic.dimension.size.']}},
    );
    expect(warnings).toHaveLength(1);
  });
});

describe(`${tokenPropertyCompatibilityName} for motion`, () => {
  it('accepts transition tokens and their parts, scales, and travel', async () => {
    expect(
      await lint(
        `.a {
        transition: transform var(--semantic-transition-movement-popup);
        transition-duration: calc(2 * var(--semantic-transition-movement-drawer-duration));
        transition-timing-function: var(--semantic-transition-fade-timing-function);
        scale: var(--semantic-number-scale-popup);
        translate: 0 calc(-1 * var(--semantic-dimension-travel-popup));
        transform: translateY(calc(var(--semantic-dimension-travel-popup) * (var(--semantic-number-scale-rest) - 0.5))) scale(var(--semantic-number-scale-rest));
      }`,
        tokenPropertyCompatibilityName,
      ),
    ).toHaveLength(0);
  });

  it('accepts state durations as delays, not as durations', async () => {
    const warnings = await lint(
      `.a {
      transition-delay: var(--semantic-duration-loading-delay);
      animation-delay: var(--semantic-duration-loading-delay);
      animation-duration: var(--semantic-duration-confirmation);
    }`,
      tokenPropertyCompatibilityName,
    );
    expect(warnings.map((warning) => warning.text)).toEqual([
      expect.stringContaining('wrong role for "animation-duration"'),
    ]);
  });

  it('lets a configured transform role replace the roles inside transform functions', async () => {
    expect(
      await lint(
        `.a { transform: translateX(var(--semantic-dimension-space-gap-small)) scale(var(--semantic-number-opacity-visible)); }`,
        tokenPropertyCompatibilityName,
        {
          semanticRoles: {
            transform: ['semantic.dimension.space.gap.', 'semantic.number.opacity.'],
          },
        },
      ),
    ).toHaveLength(0);
  });

  it('rejects other tokens for transitions, scales, and translations', async () => {
    const warnings = await lint(
      `.a {
      transition: opacity var(--semantic-dimension-space-gap-small);
      transition-duration: var(--primitive-duration-150);
      scale: var(--semantic-number-opacity-disabled);
      translate: var(--semantic-dimension-space-gap-small);
      transform: translateX(var(--semantic-dimension-space-gap-small)) scale(var(--semantic-number-opacity-visible));
    }`,
      tokenPropertyCompatibilityName,
    );
    const text = warnings.map((warning) => warning.text).join('\n');
    expect(text).toContain('incompatible with "transition"');
    expect(text).toContain('wrong role for "scale"');
    expect(text).toContain('wrong role for "translate"');
    expect(text).toContain('expected semantic.dimension.travel.');
    expect(text).toContain('expected semantic.number.scale.');
    expect(warnings).toHaveLength(5);
  });
});

describe(`${tokenPropertyCompatibilityName} through custom properties`, () => {
  const backgroundRoles = 'expected semantic.color.background. or semantic.color.border.';

  it.each([
    {
      name: 'reports a wrong role at the assignment',
      code: `.a {
        --chip-fill: var(--semantic-color-text-primary);
        background: var(--chip-fill);
      }`,
      warnings: [
        {
          line: 2,
          text: `Semantic token "--semantic-color-text-primary" has the wrong role for "background" (${backgroundRoles}), which reads it through "--chip-fill".`,
        },
      ],
    },
    {
      name: 'follows a chain across rules and at-rules',
      code: `.a { background: var(--chip-fill); }
      @media (hover: hover) { .a:hover { --chip-fill: var(--chip-fill-hover); } }
      .b { --chip-fill-hover: var(--semantic-color-text-primary); }`,
      warnings: [
        {
          line: 3,
          text: `Semantic token "--semantic-color-text-primary" has the wrong role for "background" (${backgroundRoles}), which reads it through "--chip-fill" → "--chip-fill-hover".`,
        },
      ],
    },
    {
      name: 'follows a fallback',
      code: `.a {
        --chip-fill: var(--chip-custom, var(--semantic-color-text-primary));
        background: var(--chip-fill);
      }`,
      warnings: [
        {
          line: 2,
          text: `Semantic token "--semantic-color-text-primary" has the wrong role for "background" (${backgroundRoles}), which reads it through "--chip-fill".`,
        },
      ],
    },
    {
      name: 'follows fallbacks of fallbacks',
      code: `.a {
        --chip-fill: var(--chip-custom, var(--chip-theme, var(--chip-default)));
        --chip-default: var(--semantic-color-text-primary);
        background: var(--chip-fill);
      }`,
      warnings: [
        {
          line: 3,
          text: `Semantic token "--semantic-color-text-primary" has the wrong role for "background" (${backgroundRoles}), which reads it through "--chip-fill" → "--chip-default".`,
        },
      ],
    },
    {
      name: 'stops at a cycle',
      code: `.a {
        --a: var(--b);
        --b: var(--a, var(--semantic-color-text-primary));
        background: var(--a);
      }`,
      warnings: [
        {
          line: 3,
          text: `Semantic token "--semantic-color-text-primary" has the wrong role for "background" (${backgroundRoles}), which reads it through "--a" → "--b".`,
        },
      ],
    },
    {
      name: 'checks a custom property reached again through a cycle in another context',
      code: `.b { --x: var(--v); }
        .a {
          --v: var(--semantic-dimension-space-gap-small) translateX(var(--x));
          transform: var(--v) translateX(var(--x));
        }`,
      warnings: [
        {
          line: 3,
          text: 'Semantic token "--semantic-dimension-space-gap-small" has the wrong role for "transform" (expected semantic.dimension.travel.), which reads it through "--v" → "--x" → "--v".',
        },
      ],
    },
    {
      name: 'checks a custom property against each property that reads it',
      code: `.a {
        --tone: var(--semantic-color-text-primary);
        color: var(--tone);
        background: var(--tone);
        border-color: var(--tone);
      }
      .b { background: var(--tone); }`,
      warnings: [
        {
          line: 2,
          text: `Semantic token "--semantic-color-text-primary" has the wrong role for "background" (${backgroundRoles}), which reads it through "--tone".`,
        },
        {
          line: 2,
          text: 'Semantic token "--semantic-color-text-primary" has the wrong role for "border-color" (expected semantic.color.border. or semantic.color.background. or semantic.color.focusRing.), which reads it through "--tone".',
        },
      ],
    },
    {
      name: 'reports a misuse reached through two chains once',
      code: `.a {
        --tone: var(--semantic-color-text-primary);
        --fill: var(--tone);
        background: var(--fill), var(--tone);
      }`,
      warnings: [
        {
          line: 2,
          text: `Semantic token "--semantic-color-text-primary" has the wrong role for "background" (${backgroundRoles}), which reads it through "--fill" → "--tone".`,
        },
      ],
    },
    {
      name: 'reports a wrong type',
      code: `.a {
        --space: var(--semantic-color-text-primary);
        gap: var(--space);
      }`,
      warnings: [
        {
          line: 2,
          text: 'Token "--semantic-color-text-primary" has type "color", which is incompatible with "gap" (expected dimension), which reads it through "--space".',
        },
      ],
    },
    {
      name: 'applies the roles of the transform function that reads it',
      code: `.a {
        --lift: var(--semantic-dimension-space-gap-small);
        transform: translateY(var(--lift));
      }`,
      warnings: [
        {
          line: 2,
          text: 'Semantic token "--semantic-dimension-space-gap-small" has the wrong role for "transform" (expected semantic.dimension.travel.), which reads it through "--lift".',
        },
      ],
    },
    {
      name: 'rejects a maximum inline size outside min()',
      code: `.a {
        --cap: var(--semantic-dimension-size-max-width-modal);
        inline-size: min(var(--cap), 100%);
        block-size: var(--cap);
      }`,
      warnings: [
        {
          line: 2,
          text: 'Token "--semantic-dimension-size-max-width-modal" is a maximum inline size; use it in "max-inline-size" or as the cap in "inline-size: min(…)", not in "block-size", which reads it through "--cap".',
        },
      ],
    },
    {
      name: 'accepts spacing in a size only inside calc()',
      code: `.a {
        --step: calc(var(--semantic-dimension-size-x-small) + var(--semantic-dimension-space-gap-x-small));
        --gap: var(--semantic-dimension-space-gap-x-small);
        inline-size: var(--step);
        min-inline-size: calc(2 * var(--gap));
        block-size: var(--gap);
      }`,
      warnings: [
        {
          line: 3,
          text: 'Semantic token "--semantic-dimension-space-gap-x-small" has the wrong role for "block-size" (expected semantic.dimension.size. or semantic.dimension.borderWidth.), which reads it through "--gap".',
        },
      ],
    },
    {
      name: 'accepts border compensation in padding, not in margins',
      code: `.a {
        --border: var(--semantic-dimension-border-width-small);
        --padding: calc(var(--semantic-dimension-space-padding-small) - var(--border));
        padding: var(--padding);
        margin-inline: calc(-1 * var(--padding));
      }`,
      warnings: [
        {
          line: 2,
          text: 'Semantic token "--semantic-dimension-border-width-small" has the wrong role for "margin-inline" (expected semantic.dimension.space. or semantic.dimension.size.), which reads it through "--padding" → "--border".',
        },
      ],
    },
    {
      name: 'measures a registered custom property by its assignments, not its initial value',
      code: `@property --p { syntax: "<length>"; inherits: false; initial-value: 0px; }
      .a {
        --p: var(--semantic-dimension-border-width-default);
        padding: calc(var(--semantic-dimension-space-padding-medium) - var(--p));
      }`,
      warnings: [],
    },
    {
      name: 'accepts compatible tokens and ignores properties set outside the stylesheet',
      code: `.a {
        --chip-fill: var(--semantic-color-background-canvas);
        background: var(--chip-fill);
        inline-size: var(--anchor-width);
      }
      .a:hover { --chip-fill: var(--chip-fill-hover); }
      .b { --chip-fill-hover: var(--semantic-color-background-fill-secondary-hover); }`,
      warnings: [],
    },
  ])('$name', async ({code, warnings}) => {
    await expectWarnings(code, tokenPropertyCompatibilityName, warnings);
  });
});

describe(`${tokenPropertyCompatibilityName} for concentric radii`, () => {
  const longhandRoles =
    'expected semantic.color.border. or semantic.color.background. or semantic.color.focusRing. or semantic.dimension.borderWidth. or semantic.dimension.radius.';

  it.each([
    {
      name: 'accepts a radius less border widths and paddings',
      code: `.a {
        border-radius: calc(var(--semantic-dimension-radius-small) - var(--semantic-dimension-border-width-default));
        border-start-start-radius: calc(var(--semantic-dimension-radius-large) - var(--semantic-dimension-border-width-small) - var(--semantic-dimension-space-padding-small));
      }`,
      warnings: [],
    },
    {
      name: 'accepts a radius less a border, then a padding',
      code: `.a {
        border-radius: calc(calc(var(--semantic-dimension-radius-small) - var(--semantic-dimension-border-width-default)) - var(--semantic-dimension-space-padding-small));
      }`,
      warnings: [],
    },
    {
      name: 'accepts a radius less border widths and paddings through custom properties',
      code: `.a {
        --border: var(--semantic-dimension-border-width-small);
        --radius: var(--semantic-dimension-radius-large);
        --padding: calc(var(--semantic-dimension-space-padding-small) - var(--border));
        border-radius: calc(var(--radius) - var(--border) - var(--padding));
      }`,
      warnings: [],
    },
    {
      name: 'accepts a radius less a border, then a padding, through a custom property',
      code: `.a {
        --radius: calc(var(--semantic-dimension-radius-small) - var(--semantic-dimension-border-width-default));
        border-radius: calc(var(--radius) - var(--semantic-dimension-space-padding-small));
      }`,
      warnings: [],
    },
    {
      name: 'rejects reversed subtraction, addition, other roles and calc() below the top level',
      code: `.a {
        border-radius: calc(var(--semantic-dimension-border-width-default) - var(--semantic-dimension-radius-small));
        border-end-end-radius: calc(var(--semantic-dimension-radius-small) + var(--semantic-dimension-space-padding-small));
        border-start-end-radius: calc(var(--semantic-dimension-radius-small) - var(--semantic-dimension-space-gap-small));
        border-end-start-radius: max(0px, calc(var(--semantic-dimension-radius-small) - var(--semantic-dimension-space-padding-small)));
      }`,
      warnings: [
        {
          line: 2,
          text: 'Semantic token "--semantic-dimension-border-width-default" has the wrong role for "border-radius" (expected semantic.dimension.radius.).',
        },
        {
          line: 3,
          text: `Semantic token "--semantic-dimension-space-padding-small" has the wrong role for "border-end-end-radius" (${longhandRoles}).`,
        },
        {
          line: 4,
          text: `Semantic token "--semantic-dimension-space-gap-small" has the wrong role for "border-start-end-radius" (${longhandRoles}).`,
        },
        {
          line: 5,
          text: `Semantic token "--semantic-dimension-space-padding-small" has the wrong role for "border-end-start-radius" (${longhandRoles}).`,
        },
      ],
    },
    {
      name: 'does not exempt other readers of a subtracted custom property',
      code: `.a {
        --edge: var(--semantic-dimension-border-width-default);
        border-radius: calc(var(--semantic-dimension-radius-small) - var(--edge));
        margin: var(--edge);
      }`,
      warnings: [
        {
          line: 2,
          text: 'Semantic token "--semantic-dimension-border-width-default" has the wrong role for "margin" (expected semantic.dimension.space. or semantic.dimension.size.), which reads it through "--edge".',
        },
      ],
    },
  ])('$name', async ({code, warnings}) => {
    await expectWarnings(code, tokenPropertyCompatibilityName, warnings);
  });
});

describe(`${tokenPropertyCompatibilityName} for gradients`, () => {
  it.each([
    {
      name: 'accepts dimension tokens inside gradients',
      code: `.a {
        background: linear-gradient(to right, var(--semantic-color-border-secondary) var(--semantic-dimension-border-width-default), transparent var(--semantic-dimension-border-width-default));
        background: repeating-radial-gradient(var(--semantic-color-background-canvas) 0 var(--semantic-dimension-space-gap-small), transparent 0 var(--semantic-dimension-size-x-small));
        border-image: radial-gradient(circle var(--semantic-dimension-size-x-small) at var(--semantic-dimension-space-gap-small) 0, var(--semantic-color-border-secondary), transparent) 1;
      }`,
      warnings: [],
    },
    {
      name: 'accepts dimension tokens inside gradients through custom properties',
      code: `.a {
        --guide: linear-gradient(to right, var(--semantic-color-border-secondary) var(--edge), transparent var(--edge));
        --edge: var(--semantic-dimension-border-width-default);
        background: var(--guide) repeat-x;
      }`,
      warnings: [],
    },
    {
      name: 'still checks colors in gradients and dimensions outside them',
      code: `.a {
        background: conic-gradient(var(--semantic-color-text-primary), transparent);
        background-color: var(--semantic-dimension-border-width-default);
        background: var(--semantic-dimension-border-width-default);
      }`,
      warnings: [
        {
          line: 2,
          text: 'Semantic token "--semantic-color-text-primary" has the wrong role for "background" (expected semantic.color.background. or semantic.color.border.).',
        },
        {
          line: 3,
          text: 'Token "--semantic-dimension-border-width-default" has type "dimension", which is incompatible with "background-color" (expected color).',
        },
        {
          line: 4,
          text: 'Semantic token "--semantic-dimension-border-width-default" has the wrong role for "background" (expected semantic.color.background. or semantic.color.border.).',
        },
      ],
    },
  ])('$name', async ({code, warnings}) => {
    await expectWarnings(code, tokenPropertyCompatibilityName, warnings);
  });
});

describe(transitionTypeCompatibilityName, () => {
  it('accepts the transition type each property needs', async () => {
    expect(
      await lint(
        `.a {
        transition:
          transform var(--semantic-transition-movement-popup),
          opacity var(--semantic-transition-fade),
          background-color var(--semantic-transition-feedback),
          border-block-start-color var(--semantic-transition-feedback),
          visibility var(--semantic-transition-fade) allow-discrete,
          filter var(--semantic-transition-fade);
      }
      .b {
        transition-property: top, opacity;
        transition-duration: var(--semantic-transition-movement-drawer-duration), var(--semantic-transition-fade-duration);
        transition-timing-function: var(--semantic-transition-movement-drawer-timing-function), var(--semantic-transition-fade-timing-function);
      }
      .c { transition: none; }
      .d { transition: --semantic-number-scale-rest var(--semantic-transition-fade); }
      .e { transition-property: --semantic-number-scale-rest; transition-duration: var(--semantic-transition-fade-duration); }`,
        transitionTypeCompatibilityName,
      ),
    ).toHaveLength(0);
  });

  it('rejects movement without a movement transition, mismatched fades and feedback, and all', async () => {
    const warnings = await lint(
      `.a {
      transition:
        transform var(--semantic-transition-fade),
        height calc(2 * var(--semantic-transition-feedback-duration)) var(--semantic-transition-feedback-timing-function),
        opacity var(--semantic-transition-movement-popup),
        color var(--semantic-transition-fade),
        margin-block-start var(--semantic-transition-fade),
        padding var(--semantic-transition-feedback);
    }
    .b { transition: var(--semantic-transition-fade); }
    .c { transition-property: all; transition-duration: var(--semantic-transition-fade-duration); }
    .d {
      transition-property: opacity, inline-size;
      transition-duration: var(--semantic-transition-fade-duration);
    }`,
      transitionTypeCompatibilityName,
    );
    const text = warnings.map((warning) => warning.text).join('\n');
    expect(text).toContain('"transform" needs a semantic.transition.movement.* token');
    expect(text).toContain('"height" needs a semantic.transition.movement.* token');
    expect(text).toContain('"opacity" needs a semantic.transition.fade token');
    expect(text).toContain('"color" needs a semantic.transition.feedback token');
    expect(text).toContain('"inline-size" needs a semantic.transition.movement.* token');
    expect(text).toContain('"margin-block-start" needs a semantic.transition.movement.* token');
    expect(text).toContain('"padding" needs a semantic.transition.movement.* token');
    expect(text.match(/Do not transition "all"/g)).toHaveLength(2);
    expect(warnings).toHaveLength(10);
  });
});

describe(preferSemanticTokenName, () => {
  it('rejects primitives in app files and allows configured foundation files', async () => {
    expect(
      await lint('.a { color: var(--primitive-color-black); }', preferSemanticTokenName),
    ).toHaveLength(1);
    expect(
      await lint(
        '.a { color: var(--primitive-color-black); }',
        preferSemanticTokenName,
        {
          foundationFiles: ['**/tokens.css'],
        },
        '/consumer/foundation/tokens.css',
      ),
    ).toHaveLength(0);
  });

  it('honors scoped disable comments with descriptions', async () => {
    const warnings = await lint(
      `.a {
      /* stylelint-disable-next-line design-tokens/prefer-semantic-token -- legacy integration */
      color: var(--primitive-color-black);
    }`,
      preferSemanticTokenName,
    );
    expect(warnings).toHaveLength(0);
  });
});
