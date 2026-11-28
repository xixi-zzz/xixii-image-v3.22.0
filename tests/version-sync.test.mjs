import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'xixi-version-sync-'));
test.after(() => fs.rmSync(temp, { recursive: true, force: true }));
const readJSON = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const run = (script, cwd) => spawnSync(process.execPath, [path.join(cwd, 'scripts', script)], { cwd, encoding: 'utf8', timeout: 30000 });

test('sync-version: package.json 是单一事实源，版本传播到文档与两个 manifest', () => {
  const dir = path.join(temp, 'bundle');
  fs.cpSync(root, dir, { recursive: true });
  const pkgPath = path.join(dir, 'package.json');
  const pkg = readJSON(pkgPath);
  pkg.version = '9.8.7';
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');

  const result = run('sync-version.mjs', dir);
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.version, '9.8.7');
  assert.equal(report.source, 'package.json');

  assert.match(fs.readFileSync(path.join(dir, 'SKILL.md'), 'utf8'), /^  version: "9\.8\.7"$/m);
  assert.match(fs.readFileSync(path.join(dir, '使用说明.md'), 'utf8'), /^# xixi的主图设计 V9\.8\.7$/m);
  assert.match(fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8'), /V9\.8\.7/);
  for (const name of ['bundle-manifest.json', 'release-manifest.json']) {
    assert.equal(readJSON(path.join(dir, name)).version, '9.8.7');
  }
});

test('sync-version: 重算哈希，manifest 与磁盘文件完全一致', () => {
  const dir = path.join(temp, 'hashes');
  fs.cpSync(root, dir, { recursive: true });
  const p = path.join(dir, 'SKILL.md');
  fs.appendFileSync(p, '\n<!-- MOCK version-sync hash test -->\n');
  const result = run('sync-version.mjs', dir);
  assert.equal(result.status, 0, result.stderr);
  const manifest = readJSON(path.join(dir, 'bundle-manifest.json'));
  const actual = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
  assert.equal(manifest.files['SKILL.md'], actual);
});

test('verify: 先自动同步，不再因版本不一致硬失败', () => {
  const dir = path.join(temp, 'verify');
  fs.cpSync(root, dir, { recursive: true });
  const pkgPath = path.join(dir, 'package.json');
  const pkg = readJSON(pkgPath);
  pkg.version = '7.6.5';
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
  const result = run('verify.mjs', dir);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /"status":"pass"/);
  assert.equal(readJSON(path.join(dir, 'bundle-manifest.json')).version, '7.6.5');
});

test('verify: 缺少必需 npm script 时仍会失败', () => {
  const dir = path.join(temp, 'missing-script');
  fs.cpSync(root, dir, { recursive: true });
  const pkgPath = path.join(dir, 'package.json');
  const pkg = readJSON(pkgPath);
  delete pkg.scripts['sync-version'];
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
  const result = run('verify.mjs', dir);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Required npm scripts missing/);
});
