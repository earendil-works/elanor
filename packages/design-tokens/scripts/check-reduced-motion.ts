#!/usr/bin/env node

import {readFile} from 'node:fs/promises';
import path from 'node:path';

import {isJsonObject, isToken, parseJson} from '../generation/src/dtcg';
import type {JsonObject, JsonValue} from '../generation/src/types';
import {
  PRESSED_TRAVEL_TOKEN_PATTERNS,
  PULSE_TRANSITION_TOKEN_PATTERNS,
} from '../terrazzo.shared.config';

const ROOT_DIRECTORY = path.join(__dirname, '..');
const SEMANTIC_DIRECTORY = path.join(ROOT_DIRECTORY, 'tokens', 'shared', 'semantic');
const DEFAULT_FILE = path.join(SEMANTIC_DIRECTORY, 'transition.tokens.json');
const REDUCED_FILE = path.join(SEMANTIC_DIRECTORY, 'transition', 'reduced.tokens.json');
const INSTANT_DURATION = '{primitive.duration.0}';
const REDUCED_DIMENSION_FILE = path.join(SEMANTIC_DIRECTORY, 'dimension', 'reduced.tokens.json');
const NO_TRAVEL = '{primitive.dimension.0}';

/**
 * Collects token values by path.
 *
 * @param node The JSON node to walk.
 * @param tokenPath The path of the node.
 * @returns Each token's `$value` by dot-separated path.
 */
function tokenValues(node: JsonValue, tokenPath: string[]): Map<string, JsonValue> {
  const values = new Map<string, JsonValue>();
  if (!isJsonObject(node)) return values;
  if (isToken(node)) {
    values.set(tokenPath.join('.'), node.$value);
    return values;
  }
  for (const [key, child] of Object.entries(node)) {
    if (key.startsWith('$') && key !== '$root') continue;
    for (const [childPath, value] of tokenValues(child, [...tokenPath, key]))
      values.set(childPath, value);
  }
  return values;
}

async function readTokens(file: string, category: string): Promise<Map<string, JsonValue>> {
  const label = path.relative(ROOT_DIRECTORY, file);
  const document = parseJson(await readFile(file, 'utf8'), label);
  const semantic = isJsonObject(document) ? (document.semantic ?? null) : null;
  const group = isJsonObject(semantic) ? (semantic[category] ?? {}) : {};
  return tokenValues(group, ['semantic', category]);
}

async function readTransitions(file: string): Promise<Map<string, JsonObject>> {
  const transitions = new Map<string, JsonObject>();
  for (const [tokenPath, value] of await readTokens(file, 'transition')) {
    if (!isJsonObject(value)) throw new Error(`${tokenPath} has no transition value.`);
    transitions.set(tokenPath, value);
  }
  return transitions;
}

/**
 * Checks that the reduced-motion files restate exactly the movement and pulse
 * transitions, each instant and otherwise unchanged, and set only the
 * pressed travel, to none.
 */
async function main(): Promise<void> {
  const defaults = await readTransitions(DEFAULT_FILE);
  const reduced = await readTransitions(REDUCED_FILE);
  const instant = [...defaults.keys()].filter(
    (tokenPath) =>
      tokenPath.startsWith('semantic.transition.movement.') ||
      PULSE_TRANSITION_TOKEN_PATTERNS.includes(tokenPath),
  );
  const problems: string[] = [];

  for (const tokenPath of instant) {
    const base = defaults.get(tokenPath)!;
    const reducedValue = reduced.get(tokenPath);
    if (!reducedValue) {
      problems.push(`${tokenPath} is missing from the reduced-motion file.`);
      continue;
    }
    if (reducedValue.duration !== INSTANT_DURATION)
      problems.push(`${tokenPath} must have duration ${INSTANT_DURATION} when motion is reduced.`);
    for (const part of ['delay', 'timingFunction'])
      if (JSON.stringify(reducedValue[part]) !== JSON.stringify(base[part]))
        problems.push(`${tokenPath} must keep its ${part} when motion is reduced.`);
  }
  for (const tokenPath of reduced.keys())
    if (!instant.includes(tokenPath))
      problems.push(
        `${tokenPath} in the reduced-motion file is not a movement or pulse transition.`,
      );

  const travel = await readTokens(REDUCED_DIMENSION_FILE, 'dimension');
  for (const tokenPath of PRESSED_TRAVEL_TOKEN_PATTERNS)
    if (travel.get(tokenPath) !== NO_TRAVEL)
      problems.push(`${tokenPath} must be ${NO_TRAVEL} when motion is reduced.`);
  for (const tokenPath of travel.keys())
    if (!PRESSED_TRAVEL_TOKEN_PATTERNS.includes(tokenPath))
      problems.push(`${tokenPath} in the reduced-motion dimensions is not a pressed travel.`);

  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log(
    `Checked ${instant.length} reduced-motion transitions and ${travel.size} pressed travel.`,
  );
}

void main();
