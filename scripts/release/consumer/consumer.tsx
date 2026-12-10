import highlightsTheme, {
  highlightsHighlighter,
  type Highlights,
} from '@earendil-works/elanor-code-themes/highlights';
import shikiTheme, {shikiHighlighter, type Shiki} from '@earendil-works/elanor-code-themes/shiki';
import {SearchIcon as BoiledSearchIcon} from '@earendil-works/elanor-icons-boiled-react/search';
import {SearchIcon} from '@earendil-works/elanor-icons-react/search';
import {RadiusSymbol} from '@earendil-works/elanor-logos-react/radius/symbol';
import {parse} from '@earendil-works/elanor-markdown/core';
import {katexMath} from '@earendil-works/elanor-markdown/engines';
import {Markdown} from '@earendil-works/elanor-markdown/react';
import {
  Button,
  Collapsible,
  createCollapsible,
  enhance,
  type BehaviorFactory,
} from '@earendil-works/elanor-react';
import type {createStrictConfig} from '@earendil-works/stylelint-plugin-design-tokens';

// The themes' and highlighters' types must resolve without either library installed.
export const codeThemes = [shikiTheme.name, highlightsTheme.name];
declare const loadShiki: () => Promise<Shiki<'tsx'>>;
declare const loadHighlights: () => Promise<Highlights<'tsx'>>;
export const highlighters = [
  shikiHighlighter(loadShiki, ['tsx']),
  highlightsHighlighter(loadHighlights, ['tsx']),
];

export const configOptions: Parameters<typeof createStrictConfig>[0] = {
  catalogue: '/unused-in-type-test.json',
};
export const example = (
  <Button>
    <SearchIcon aria-label="Search" />
    <BoiledSearchIcon aria-hidden />
    <RadiusSymbol aria-hidden />
    Continue
  </Button>
);

export const staticExample = (
  <Collapsible.StaticRoot>
    <Collapsible.StaticTrigger>Details</Collapsible.StaticTrigger>
    <Collapsible.StaticPanel>Server-rendered content</Collapsible.StaticPanel>
  </Collapsible.StaticRoot>
);
export const behaviors: Readonly<Record<string, BehaviorFactory>> = {
  collapsible: createCollapsible,
};
export {enhance};

// Markdown's subpaths and their types, without KaTeX installed: an engine loads it when it's asked.
declare const loadKatex: Parameters<typeof katexMath>[0];
export const math = katexMath(loadKatex);
export const markdown = <Markdown text="Some **bold** text" />;
export const nodes = parse('- a\n- b');
