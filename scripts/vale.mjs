#!/usr/bin/env node
// Runs a pinned Vale binary, checking its hash on every run.
//
//   node scripts/vale.mjs [vale arguments]   lint; without file arguments, every tracked .md and .mdx file
//   node scripts/vale.mjs --update <version> pin a release at least 7 days old: its hashes below and
//                                            `config.valeVersion` in package.json
//
// Windows isn't supported yet: it would need to run `vale.exe` from the .zip asset.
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

// SHA-256 of each release archive and of the binary in it, by version and platform.
// `config.valeVersion` in package.json picks the version.
const pins = {
  '3.28.1': {
    'Linux_64-bit': {
      archive: '068954ad869ebec24b8dec6ebcd1cbb1fd5f5a83e966a35baedfae8b2cdc093a',
      binary: 'f05f4cba5fc12d9f6972b3cade4a3c61d5bbd5978eacfbe9fb95be49f3856ca4',
    },
    Linux_arm64: {
      archive: 'af0ca36ec6133ba20093295591e43ed2823b2632520d1f3811293aa4cbe758f2',
      binary: '65b9fca40917ca560a76d3ebe5ebdb80734fe28c5697ca92fc79f9dcb1658fbf',
    },
    'macOS_64-bit': {
      archive: '4a59f52678b4e6bd55846fb6c22371ed531a274a614ea8e4d51a365c365b563e',
      binary: 'dc8d268c75a8b58181841639269334687eceef731e7cddde93e6c2a8af00df6b',
    },
    macOS_arm64: {
      archive: 'b5362c16d2c95db9d773078b957f5bd59cef27d05dac34c5248a93fed130e9f1',
      binary: 'fa7381d5757fb7ec1fbaaa6ec7cfbf98638ffc21b5f458bdf000aa9e779494b9',
    },
    'Windows_64-bit': {
      archive: '5ad37282f16f3903bb2ec89a7b7b9e718ef838577ffc1657f892a0068cd9b0f3',
      binary: '2a51abffc893113e51b1fe5bcfa11385d271bd99255dc6caa8e8cb6f84e39114',
    },
  },
};
const platforms = ['Linux_64-bit', 'Linux_arm64', 'macOS_64-bit', 'macOS_arm64', 'Windows_64-bit'];
// Vale options that take a value, so `--config <path>` isn't read as a file to lint.
const valueOptions = new Set([
  '--config',
  '--ext',
  '--filter',
  '--glob',
  '--minAlertLevel',
  '--output',
]);

const root = join(import.meta.dirname, '..');
const packageJson = join(root, 'package.json');
const minimumAgeDays = 7;

const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const windows = (platform) => platform.startsWith('Windows');
const asset = (release, platform) =>
  `vale_${release}_${platform}.${windows(platform) ? 'zip' : 'tar.gz'}`;
const assetUrl = (release, platform) =>
  `https://github.com/vale-cli/vale/releases/download/v${release}/${asset(release, platform)}`;

function fail(message) {
  console.error(`vale: ${message}`);
  process.exit(1);
}

async function request(url, headers = {}) {
  const response = await fetch(url, {headers, signal: AbortSignal.timeout(120_000)});
  if (!response.ok) fail(`${url}: ${response.status} ${response.statusText}`);
  return response;
}

const download = async (url) => Buffer.from(await (await request(url)).arrayBuffer());

/** Extracts the binary from `archive` into `directory` and returns its path. */
function extract(archive, platform, directory) {
  const name = windows(platform) ? 'vale.exe' : 'vale';
  const file = join(directory, windows(platform) ? 'archive.zip' : 'archive.tar.gz');
  writeFileSync(file, archive);
  if (windows(platform)) execFileSync('unzip', ['-q', '-o', file, name, '-d', directory]);
  else execFileSync('tar', ['-xzf', file, '-C', directory, name]);
  return join(directory, name);
}

function currentPlatform() {
  const os = {darwin: 'macOS', linux: 'Linux'}[process.platform];
  const arch = {x64: '64-bit', arm64: 'arm64'}[process.arch];
  if (!os || !arch) fail(`no pinned Vale build for ${process.platform} ${process.arch}`);
  return `${os}_${arch}`;
}

async function install() {
  const version = JSON.parse(readFileSync(packageJson, 'utf8')).config?.valeVersion;
  const platform = currentPlatform();
  const pin = pins[version]?.[platform];
  if (!pin) fail(`no hashes for Vale ${version} on ${platform}; run --update ${version}`);
  const directory = join(root, 'node_modules/.cache/vale', version);
  const binary = join(directory, 'vale');

  if (existsSync(binary)) {
    if (sha256(readFileSync(binary)) !== pin.binary) {
      fail(`${binary} doesn't match its pinned hash; delete ${directory} to download it again`);
    }
    return binary;
  }

  const archive = await download(assetUrl(version, platform));
  if (sha256(archive) !== pin.archive) {
    fail(`${asset(version, platform)} has hash ${sha256(archive)}, expected ${pin.archive}`);
  }
  const staging = mkdtempSync(join(tmpdir(), 'vale-'));
  try {
    const extracted = extract(archive, platform, staging);
    if (sha256(readFileSync(extracted)) !== pin.binary) {
      fail(`the binary in ${asset(version, platform)} doesn't match its pinned hash`);
    }
    mkdirSync(directory, {recursive: true});
    renameSync(extracted, binary);
  } finally {
    rmSync(staging, {recursive: true, force: true});
  }
  return binary;
}

async function update(release) {
  if (!/^\d+\.\d+\.\d+$/.test(release ?? '')) fail('usage: --update <version>, such as 3.28.1');
  const response = await request(
    `https://api.github.com/repos/vale-cli/vale/releases/tags/v${release}`,
    {accept: 'application/vnd.github+json'},
  );
  const {published_at: published, prerelease, draft} = await response.json();
  if (draft || prerelease) fail(`v${release} is a ${draft ? 'draft' : 'prerelease'}`);
  const ageDays = (Date.now() - Date.parse(published)) / 86_400_000;
  if (!(ageDays >= minimumAgeDays)) {
    fail(`v${release} was published ${published}; wait until it is ${minimumAgeDays} days old`);
  }

  const entries = [];
  for (const platform of platforms) {
    const archive = await download(assetUrl(release, platform));
    const staging = mkdtempSync(join(tmpdir(), 'vale-'));
    try {
      const binary = sha256(readFileSync(extract(archive, platform, staging)));
      // Quoted as oxfmt formats them: only keys that need it.
      const key = /^\w+$/.test(platform) ? platform : `'${platform}'`;
      entries.push(
        `    ${key}: {\n      archive: '${sha256(archive)}',\n      binary: '${binary}',\n    },`,
      );
      console.log(`${asset(release, platform)} ${sha256(archive)} binary ${binary}`);
    } finally {
      rmSync(staging, {recursive: true, force: true});
    }
  }
  const table = `const pins = {\n  '${release}': {\n${entries.join('\n')}\n  },\n};`;
  const source = readFileSync(import.meta.filename, 'utf8');
  writeFileSync(import.meta.filename, source.replace(/^const pins = \{$[\s\S]*?^\};$/m, table));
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
  const tracked = !args.some(
    (arg, index) => !arg.startsWith('-') && !valueOptions.has(args[index - 1]),
  );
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
