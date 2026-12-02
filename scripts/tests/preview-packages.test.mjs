import assert from 'node:assert/strict';
import {mkdtempSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';

import {installCommand, previewManifest, publish, resolveTarget} from '../preview-packages.mjs';
import {previewPackages, tarballName} from '../release/packages.mjs';

delete process.env.GITHUB_STEP_SUMMARY;

const repository = 'earendil-works/elanor';
const sha = 'a'.repeat(40);
const mainSha = 'b'.repeat(40);
const names = previewPackages.map(([name]) => name);

const env = (event, overrides = {}) => ({
  GITHUB_REPOSITORY: repository,
  GITHUB_REF: 'refs/heads/main',
  GITHUB_EVENT_NAME: event,
  GITHUB_SHA: sha,
  ...overrides,
});
const repo = {repository: {id: 1, full_name: repository}};
const run = (overrides = {}) => ({
  ...repo,
  workflow_run: {
    head_repository: {id: 1},
    event: 'push',
    conclusion: 'success',
    head_branch: 'v1.2.3',
    head_sha: sha,
    path: '.github/workflows/publish.yml',
    ...overrides,
  },
});

function github({tagSha = sha, status = 'behind'} = {}) {
  return async (path) => {
    if (path === 'git/ref/heads/main') return {object: {sha: mainSha}};
    if (path === `compare/${mainSha}...${sha}`) return {status};
    if (path === 'git/ref/tags/v1.2.3') return {object: {type: 'tag', sha: mainSha}};
    if (path === `git/tags/${mainSha}`) return {object: {type: 'commit', sha: tagSha}};
    throw new Error(`Unexpected lookup: ${path}`);
  };
}

test('previewManifest pins Elanor dependencies and peers to the commit', () => {
  const cases = [
    [
      'dependencies',
      {'@base-ui/react': '1.8.0', '@earendil-works/elanor-icons-react': 'workspace:*'},
      {
        '@base-ui/react': '1.8.0',
        '@earendil-works/elanor-icons-react': `https://pkg.earendil.com/@earendil-works/elanor-icons-react@${sha}`,
      },
    ],
    [
      'peerDependencies',
      {'@earendil-works/design-tokens': 'workspace:^', react: '^19.2.0'},
      {
        '@earendil-works/design-tokens': `https://pkg.earendil.com/@earendil-works/design-tokens@${sha}`,
        react: '^19.2.0',
      },
    ],
  ];
  for (const [field, dependencies, expected] of cases) {
    const manifest = {name: '@earendil-works/elanor-react', [field]: dependencies};
    assert.deepEqual(previewManifest(manifest, new Set(names), sha)[field], expected);
  }
});

test('installCommand installs a commit by its preview version', () => {
  const registry = 'npm i --save-exact --@earendil-works:registry=https://pkg.earendil.com \\';
  assert.equal(
    installCommand(sha, ['@earendil-works/elanor-react', '@earendil-works/design-tokens']),
    [
      registry,
      `  @earendil-works/elanor-react@0.0.0-preview.g${sha} \\`,
      `  @earendil-works/design-tokens@0.0.0-preview.g${sha}`,
    ].join('\n'),
  );
});

test('resolveTarget accepts main pushes, dispatched rebuilds and tag runs', async () => {
  assert.deepEqual(await resolveTarget(repo, env('push'), github()), {sha, tag: undefined});
  assert.deepEqual(await resolveTarget(repo, env('workflow_dispatch'), github()), {
    sha,
    tag: undefined,
  });
  assert.deepEqual(await resolveTarget(run(), env('workflow_run'), github()), {
    sha,
    tag: 'v1.2.3',
  });
});

test('resolveTarget rejects commits off main, moved tags and forked runs', async () => {
  await assert.rejects(resolveTarget(repo, env('push'), github({status: 'diverged'})));
  await assert.rejects(resolveTarget(run(), env('workflow_run'), github({tagSha: mainSha})));
  await assert.rejects(
    resolveTarget(run({head_repository: {id: 2}}), env('workflow_run'), github()),
  );
});

function pkg(releasedTag, released = names) {
  const calls = [];
  const call = async (method, path, _token, body) => {
    if (method === 'POST') calls.push([path, JSON.parse(body)]);
    if (path !== 'releases') return {};
    const {tag} = JSON.parse(body);
    return {sha, tag: releasedTag ?? tag, packages: released.map((name) => ({name}))};
  };
  return {calls, call};
}

function artifacts(packed = names) {
  const directory = mkdtempSync(join(tmpdir(), 'elanor-preview-'));
  for (const name of packed) writeFileSync(join(directory, tarballName(name)), name);
  return directory;
}

const token = async () => 'oidc-token';
const moveMain = ['refs', {sha, refs: ['main'], run: 42}];

test('publish moves main for main builds and releases tags without moving it', async () => {
  const cases = [
    [{sha}, [moveMain]],
    [{sha, tag: 'v1.2.3'}, [['releases', {sha, tag: 'v1.2.3'}]]],
  ];
  for (const [target, expected] of cases) {
    const {calls, call} = pkg();
    await publish(artifacts(), target, 42, call, token);
    assert.deepEqual(calls, expected);
  }
});

test('publish uploads Elanor dependencies before their dependents', async () => {
  const {call} = pkg();
  const uploads = [];
  const record = async (method, path, ...rest) => {
    if (method === 'PUT') uploads.push(decodeURIComponent(path.split('/')[2].split('?')[0]));
    return call(method, path, ...rest);
  };
  await publish(artifacts(), {sha}, 42, record, token);
  assert.deepEqual([...uploads].sort(), [...names].sort());
  for (const [dependency, dependent] of [
    ['@earendil-works/elanor-icons-react', '@earendil-works/elanor-react'],
    ['@earendil-works/design-tokens', '@earendil-works/elanor-react'],
  ]) {
    assert.ok(uploads.indexOf(dependency) < uploads.indexOf(dependent), `${dependency} first`);
  }
});

test('publish uploads tag builds that predate packages added to main', async () => {
  const {calls, call} = pkg(undefined, names.slice(1));
  const uploads = [];
  const record = async (method, path, ...rest) => {
    if (method === 'PUT') uploads.push(path);
    return call(method, path, ...rest);
  };
  await publish(artifacts(names.slice(1)), {sha, tag: 'v1.2.3'}, 42, record, token);
  assert.equal(uploads.length, names.length - 1);
  assert.deepEqual(calls, [['releases', {sha, tag: 'v1.2.3'}]]);
  await assert.rejects(publish(artifacts([]), {sha, tag: 'v1.2.3'}, 42, call, token));
});

test('publish rejects unexpected artifacts before authenticating', async () => {
  const directory = artifacts();
  writeFileSync(join(directory, 'evil.tgz'), '');
  let authenticated = false;
  const {call} = pkg();
  await assert.rejects(
    publish(directory, {sha}, 42, call, async () => {
      authenticated = true;
      return 'oidc-token';
    }),
  );
  assert.equal(authenticated, false);
});
