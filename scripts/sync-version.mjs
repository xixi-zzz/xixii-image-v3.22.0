#!/usr/bin/env node
// V3.18.1: package.json is the single source of truth for the skill version.
// This script propagates that version to the docs and both manifests, and rebuilds
// every manifest checksum from the actual files on disk. Run: npm run sync-version
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const need = (ok, message) => { if (!ok) throw new Error(message); };
const sha256 = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const readJSON = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));

// Atomic write: never leave a half-written manifest behind on Windows.
function writeAtomic(file, content) {
  const tmp = `${file}.${crypto.randomUUID()}.tmp`;
  try {
    fs.writeFileSync(tmp, content, { encoding: 'utf8', flag: 'wx' });
    fs.renameSync(tmp, file);
  } finally {
    if (fs.existsSync(tmp)) fs.rmSync(tmp, { force: true });
  }
}
const writeJSON = (file, data) => writeAtomic(file, JSON.stringify(data, null, 2) + '\n');

// Same walk rule as verify.mjs so manifests always describe the real bundle.
function bundleFiles() {
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true })
    .filter(e => !['.runtime', '__pycache__'].includes(e.name))
    .flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
  const skip = new Set(['bundle-manifest.json', 'release-manifest.json', 'local-adaptation.json']);
  return walk(root)
    .filter(file => !skip.has(path.relative(root, file).split(path.sep).join('/')))
    .map(file => [path.relative(root, file).split(path.sep).join('/'), file])
    .sort(([a], [b]) => a.localeCompare(b));
}

// Only replace the first version mention in docs; release notes keep history.
function updateDocVersion(relative, version) {
  const file = path.join(root, relative);
  if (!fs.existsSync(file)) return false;
  const before = fs.readFileSync(file, 'utf8');
  let after = before;
  if (relative === 'SKILL.md') {
    after = after.replace(/^(  version:\s*)["']?[^"'\s]+["']?(\s*)$/m, `$1"${version}"$2`);
  }
  after = after.replace(/^(# xixi的主图设计 V)[^\s]+(\s*)$/m, `$1${version}$2`);
  if (relative === 'AGENTS.md') {
    after = after.replace(/^(独立定制版 xixi-main-image-design，V)[^。\s]+/m, `$1${version}`);
  }
  if (after !== before) writeAtomic(file, after);
  return after !== before;
}

export function syncVersion({ quiet = false } = {}) {
  const pkg = readJSON(path.join(root, 'package.json'));
  const version = String(pkg.version || '').trim();
  need(/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.\-]+)?$/.test(version), `Invalid package.json version: ${version}`);

  const docsUpdated = ['SKILL.md', '使用说明.md', '发布说明.md', 'AGENTS.md']
    .filter(relative => updateDocVersion(relative, version));

  const entries = bundleFiles();
  const files = Object.fromEntries(entries.map(([relative, file]) => [relative, sha256(file)]));

  for (const name of ['bundle-manifest.json', 'release-manifest.json']) {
    const file = path.join(root, name);
    const manifest = fs.existsSync(file) ? readJSON(file) : { name: pkg.name, version, based_on: null, files: {}, note: '' };
    manifest.name = pkg.name;
    manifest.version = version;
    manifest.files = files;
    writeJSON(file, manifest);
  }

  const report = { status: 'synced', version, files: Object.keys(files).length, docs_updated: docsUpdated,
    source: 'package.json', note: 'Only edit package.json version; run npm run sync-version (or npm run verify) to propagate.' };
  if (!quiet) console.log(JSON.stringify(report, null, 2));
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) syncVersion();
