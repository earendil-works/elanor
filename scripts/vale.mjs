#!/usr/bin/env node
// Runs a pinned Vale binary, checking its hash on every run.
//
//   node scripts/vale.mjs [vale arguments]   lint; without file arguments, every tracked .md and .mdx file
//   node scripts/vale.mjs --update <version> pin a release at least 7 days old: its hashes below and
//                                            `config.valeVersion` in package.json
//
// Windows isn't supported yet: it would need `vale.exe` and the .zip asset, which Windows' bundled
// bsdtar `tar.exe` can extract.
import {spawnSync, execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

// SHA-256 of each release archive, by version. `config.valeVersion` in package.json picks one.
const archiveHashes = {
  '3.28.1': {
    'Linux_64-bit': '068954ad869ebec24b8dec6ebcd1cbb1fd5f5a83e966a35baedfae8b2cdc093a',
    Linux_arm64: 'af0ca36ec6133ba20093295591e43ed2823b2632520d1f3811293aa4cbe758f2',
    'macOS_64-bit': '4a59f52678b4e6bd55846fb6c22371ed531a274a614ea8e4d51a365c365b563e',
    macOS_arm64: 'b5362c16d2c95db9d773078b957f5bd59cef27d05dac34c5248a93fed130e9f1',
    'Windows_64-bit': '5ad37282f16f3903bb2ec89a7b7b9e718ef838577ffc1657f892a0068cd9b0f3',
  },
};
const platforms = ['Linux_64-bit', 'Linux_arm64', 'macOS_64-bit', 'macOS_arm64', 'Windows_64-bit'];

const root = join(import.meta.dirname, '..');
const packageJson = join(root, 'package.json');
const minimumAgeDays = 7;

const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const asset = (release, platform) =>
  `vale_${release}_${platform}.${platform.startsWith('Windows') ? 'zip' : 'tar.gz'}`;
const assetUrl = (release, platform) =>
  `https://github.com/vale-cli/vale/releases/download/v${release}/${asset(release, platform)}`;

function fail(message) {
  console.error(`vale: ${message}`);
  process.exit(1);
}

async function download(url) {
  const response = await fetch(url);
  if (!response.ok) fail(`${url}: ${response.status} ${response.statusText}`);
  return Buffer.from(await response.arrayBuffer());
}

function currentPlatform() {
  const os = {darwin: 'macOS', linux: 'Linux'}[process.platform];
  const arch = {x64: '64-bit', arm64: 'arm64'}[process.arch];
  if (!os || !arch) fail(`no pinned Vale build for ${process.platform} ${process.arch}`);
  return `${os}_${arch}`;
}

async function install() {
  const version = JSON.parse(readFileSync(packageJson, 'utf8')).config?.valeVersion;
  const hashes = archiveHashes[version];
  if (!hashes) fail(`no hashes for Vale ${version} in scripts/vale.mjs; run --update ${version}`);
  const platform = currentPlatform();
  const directory = join(root, 'node_modules/.cache/vale', version);
  const binary = join(directory, 'vale');
  const hashFile = join(directory, 'vale.sha256');

  if (existsSync(binary) && existsSync(hashFile)) {
    if (sha256(readFileSync(binary)) !== readFileSync(hashFile, 'utf8').trim()) {
      fail(`${binary} doesn't match its recorded hash; delete ${directory} to download it again`);
    }
    return binary;
  }

  const archive = await download(assetUrl(version, platform));
  const hash = sha256(archive);
  if (hash !== hashes[platform]) {
    fail(`${asset(version, platform)} has hash ${hash}, expected ${hashes[platform]}`);
  }
  const staging = mkdtempSync(join(tmpdir(), 'vale-'));
  try {
    writeFileSync(join(staging, 'archive.tar.gz'), archive);
    execFileSync('tar', ['-xzf', 'archive.tar.gz', 'vale'], {cwd: staging});
    writeFileSync(join(staging, 'vale.sha256'), `${sha256(readFileSync(join(staging, 'vale')))}\n`);
    mkdirSync(directory, {recursive: true});
    // The hash goes in last: a binary without one gets downloaded again.
    renameSync(join(staging, 'vale'), binary);
    renameSync(join(staging, 'vale.sha256'), hashFile);
  } finally {
    rmSync(staging, {recursive: true, force: true});
  }
  return binary;
}

async function update(release) {
  if (!/^\d+\.\d+\.\d+$/.test(release ?? '')) fail('usage: --update <version>, such as 3.28.1');
  const response = await fetch(
    `https://api.github.com/repos/vale-cli/vale/releases/tags/v${release}`,
    {headers: {accept: 'application/vnd.github+json'}},
  );
  if (!response.ok) fail(`release v${release}: ${response.status} ${response.statusText}`);
  const {published_at: published} = await response.json();
  const ageDays = (Date.now() - Date.parse(published)) / 86_400_000;
  if (!(ageDays >= minimumAgeDays)) {
    fail(`v${release} was published ${published}; wait until it is ${minimumAgeDays} days old`);
  }

  const lines = [];
  for (const platform of platforms) {
    const hash = sha256(await download(assetUrl(release, platform)));
    // Quoted as oxfmt formats them: only keys that need it.
    const key = /^\w+$/.test(platform) ? platform : `'${platform}'`;
    lines.push(`    ${key}: '${hash}',`);
    console.log(`${asset(release, platform)} ${hash}`);
  }
  const table = `const archiveHashes = {\n  '${release}': {\n${lines.join('\n')}\n  },\n};`;
  const source = readFileSync(import.meta.filename, 'utf8');
  writeFileSync(
    import.meta.filename,
    source.replace(/^const archiveHashes = \{$[\s\S]*?^\};$/m, table),
  );
  const pkg = readFileSync(packageJson, 'utf8');
  writeFileSync(packageJson, pkg.replace(/("valeVersion": )"[^"]*"/, `$1"${release}"`));
  console.log(`Pinned Vale ${release}. Review the diff before committing it.`);
}

if (process.argv[2] === '--update') {
  await update(process.argv[3]);
} else {
  const binary = await install();
  const args = process.argv.slice(2);
  // Vale given only options prints its usage and exits 0, which would pass silently.
  const tracked = !args.some((arg) => !arg.startsWith('-'));
  if (tracked) {
    args.push(
      ...execFileSync('git', ['ls-files', '*.md', '*.mdx'], {cwd: root, encoding: 'utf8'})
        .split('\n')
        .filter(Boolean),
    );
  }
  const {status} = spawnSync(binary, args, {cwd: tracked ? root : process.cwd(), stdio: 'inherit'});
  process.exit(status ?? 1);
}
