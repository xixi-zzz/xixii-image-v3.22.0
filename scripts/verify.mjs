import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { syncVersion } from './sync-version.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const walk = dir => fs.readdirSync(dir, {withFileTypes:true}).filter(e => !['.runtime','__pycache__'].includes(e.name)).flatMap(e => e.isDirectory() ? walk(path.join(dir,e.name)) : [path.join(dir,e.name)]);
// V3.18.1: package.json is the single source of truth. Sync docs/manifests/hashes
// automatically instead of forcing the maintainer to edit four files by hand.
const sync = syncVersion({ quiet: true });
assert.equal(sync.version, JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).version);
const files = walk(root);
const pkg = JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
assert.equal(pkg.name, 'xixi-main-image-design');
assert.equal(pkg.repository,undefined); assert.equal(pkg.dependencies,undefined);
assert.ok(['test','verify','sync-version'].every(k => Object.hasOwn(pkg.scripts,k)), 'Required npm scripts missing');
const skill = fs.readFileSync(path.join(root,'SKILL.md'),'utf8');
assert.match(skill,/^---\r?\nname: xixi-main-image-design\r?\n/);
assert.match(fs.readFileSync(path.join(root,'agents/openai.yaml'),'utf8'),/display_name: "xixi的主图设计"/);
for (const file of files) {
  if (file.endsWith('.md')) {
    const content = fs.readFileSync(file,'utf8');
    // Literal Markdown examples in code blocks and inline code are not file links.
    const prose = content.replace(/^```[^\n]*\n[\s\S]*?^```[^\n]*$/gm, '').replace(/`[^`\n]+`/g, '');
    for (const [, target] of prose.matchAll(/\]\(([^)]+)\)/g)) if (!/^https?:/.test(target)) assert.ok(fs.existsSync(path.resolve(path.dirname(file),target)),`Missing link ${target}`);
  }
  if (file.endsWith('.mjs')) {
    const syntax = spawnSync(process.execPath,['--check',file],{encoding:'utf8',timeout:15000});
    assert.equal(syntax.status,0,syntax.stderr);
    if (file.includes(`${path.sep}scripts${path.sep}`) && !file.endsWith('verify.mjs')) {
      const content = fs.readFileSync(file,'utf8');
      assert.doesNotMatch(content, /\bfetch\s*\(|https\.request|https\.get|OPENAI_API_KEY|THINKAI|update-from-github|resolve-image-provider/);
      for (const [, target] of content.matchAll(/from ['"]([^'"]+)['"]/g)) assert.ok(target.startsWith('node:') || (target.startsWith('./') && fs.existsSync(path.resolve(path.dirname(file),target))),`External dependency: ${target}`);
    }
  }
}
console.log(JSON.stringify({status:'pass',files:files.length,syntax:true,links:true,standalone_imports:true,no_network_generation_or_updater:true}));
