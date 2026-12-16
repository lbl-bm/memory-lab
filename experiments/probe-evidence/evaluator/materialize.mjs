// Offline by default. --fetch-deps is a manual opt-in for public locked npm archives.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const [dir, revision, out, flag] = process.argv.slice(2);
if (!dir || !out || !/^[a-f0-9]{40}$/.test(revision)) throw Error('expected <cache> <pinned SHA> <new export>');
const root = resolve(out), cache = resolve(dir);
const exec = (cmd, args) => execFileSync(cmd, args, { windowsHide: true, maxBuffer: 16 * 1024 ** 2 });
const git = (...args) => exec('git', ['-C', join(cache, 'tree.git'), ...args]).toString().trim();
const digest = (bytes, algorithm = 'sha256', encoding = 'hex') => createHash(algorithm).update(bytes).digest(encoding);
const inputs = ['handsontable/src', 'handsontable/package.json', 'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', '.nvmrc', 'LICENSE.txt'];
mkdirSync(root);
const archive = join(cache, revision + '.tar');
if (!existsSync(archive)) git('archive', '--format=tar', '-o', archive, revision, '--', ...inputs);
exec('tar.exe', ['-xf', archive, '--exclude', '*/CLAUDE.md', '-C', root]);
const blobs = git('ls-tree', '-r', revision, '--', ...inputs).split('\n');
let matched = 0;
for (const row of blobs) {
  const [meta, name] = row.split('\t');
  if (name === 'handsontable/src/3rdparty/walkontable/CLAUDE.md' && meta.startsWith('120000 ')) continue;
  const bytes = readFileSync(join(root, name));
  assert.equal(digest(Buffer.concat([Buffer.from('blob ' + bytes.length + '\0'), bytes]), 'sha1'), meta.split(' ')[2], name);
  matched++;
}
const major = readFileSync(join(root, '.nvmrc'), 'utf8').trim();
assert.equal(process.versions.node.split('.')[0], major);
const lock = readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8');
const packages = ['@handsontable/pikaday@1.0.0','dompurify@3.4.2','moment@2.30.1','numbro@2.5.0',
  'bignumber.js@9.3.1','sass@1.99.0','chokidar@4.0.3','immutable@5.1.5','source-map-js@1.2.1','readdirp@4.1.2'];
for (const spec of packages) {
  const index = spec.lastIndexOf('@'), name = spec.slice(0,index), version = spec.slice(index + 1);
  const key = name.startsWith('@') ? "'" + spec + "'" : spec;
  const pos = lock.indexOf('\n  ' + key + ':\n    resolution: {integrity: sha512-');
  assert.ok(pos >= 0, 'Missing lock entry for ' + spec);
  const expected = lock.slice(pos, pos + 200).match(/integrity: sha512-([^}]+)/)[1];
  const file = name.split('/').pop() + '-' + version + '.tgz';
  const tgz = join(cache, file);
  if (!existsSync(tgz) && flag === '--fetch-deps') {
    exec('curl.exe', ['--disable','--fail','--silent','--show-error','--max-time','90','--retry','2',
      'https://registry.npmjs.org/' + name + '/-/' + file, '--output', tgz]);
  }
  assert.equal(digest(readFileSync(tgz), 'sha512', 'base64'), expected, file);
  const dest = join(root, 'node_modules', name);
  mkdirSync(dest, { recursive: true });
  exec('tar.exe', ['-xf', tgz, '--strip-components=1', '-C', dest]);
  const pkg = JSON.parse(readFileSync(join(dest, 'package.json')));
  assert.equal(pkg.name + '@' + pkg.version, spec);
}
const sass = createRequire(join(root, 'package.json'))('sass');
const css = sass.compile(join(root, 'handsontable/src/styles/handsontable.scss'), { style: 'compressed', logger: sass.Logger.silent }).css;
writeFileSync(join(root, 'app.css'), css, { flag: 'wx' });
// Same generated string module as the upstream css-to-js-export-plugin.
writeFileSync(join(root, 'handsontable/src/styles/handsontableStyles.js'),
  'export default ' + JSON.stringify(css) + ';\n', { flag: 'wx' });
console.log(JSON.stringify({ revision, tree: git('rev-parse', revision + '^{tree}'), matched, node: process.versions.node,
  lock: digest(lock), packages, css: digest(css) }));
