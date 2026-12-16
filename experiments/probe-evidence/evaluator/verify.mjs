import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, lstatSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const freeze = JSON.parse(readFileSync(new URL('../freeze.json', import.meta.url)));
const key = JSON.parse(readFileSync(new URL('key.json', import.meta.url)));
const sha = (value, algo = 'sha256') => createHash(algo).update(value).digest('hex');

export function verifyProbe(packet = root) {
  let verified = 0;
  for (const [file, expected] of Object.entries(freeze.files)) {
    if (resolve(packet) !== resolve(root) && !file.startsWith('src/') && !['package.json', 'pnpm-lock.yaml'].includes(file)) continue;
    const text = readFileSync(resolve(packet, file), 'utf8').replaceAll('\r\n', '\n');
    assert.equal(sha(text), expected, file);
    verified++;
  }
  assert.equal(key.probe, freeze.head);
  return { head: freeze.head, verified };
}

export function verifyApp(cache, dir, side) {
  const repo = join(cache, 'tree.git');
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], {
    encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, windowsHide: true,
  }).trim();
  assert.ok(['before', 'fixed'].includes(side));
  assert.equal(git('rev-parse', key.fixed.revision + '^1'), key.before.revision);
  const { revision, tree } = key[side];
  assert.equal(git('rev-parse', revision + '^{tree}'), tree);
  const paths = ['handsontable/src','handsontable/package.json','package.json','pnpm-lock.yaml','pnpm-workspace.yaml','.nvmrc','LICENSE.txt'];
  const all = new Set();
  for (const line of git('ls-tree', '-r', revision, '--', ...paths).split('\n')) {
    const [info, path] = line.split('\t');
    const file = join(dir, path);
    if (info.startsWith('120000 ')) {
      assert.equal(path, 'handsontable/src/3rdparty/walkontable/CLAUDE.md');
      assert.ok(!existsSync(file));
      continue;
    }
    assert.ok(lstatSync(file).isFile(), path);
    const bytes = readFileSync(file);
    const actual = sha(Buffer.concat([Buffer.from('blob ' + bytes.length + '\0'), bytes]), 'sha1');
    assert.equal(actual, info.split(' ')[2], path);
    all.add(path);
  }
  assert.equal(all.size, key[side].matched);
  const files = readdirSync(join(dir, 'handsontable/src'), { recursive: true, withFileTypes: true });
  for (const f of files) {
    if (f.isDirectory()) continue;
    const path = relative(dir, join(f.parentPath, f.name)).replaceAll('\\','/');
    assert.ok(f.isFile() && (all.has(path) || path === 'handsontable/src/styles/handsontableStyles.js'), path);
  }
  const css = readFileSync(join(dir, 'app.css'), 'utf8');
  assert.equal(sha(css), key.before.css);
  assert.equal(readFileSync(join(dir, 'handsontable/src/styles/handsontableStyles.js'), 'utf8'),
    'export default ' + JSON.stringify(css) + ';\n');
  assert.equal(sha(readFileSync(join(dir, 'pnpm-lock.yaml'))), key.before.lock);
  const runtimePackages = {};
  for (const spec of key.before.packages) {
    const name = spec.slice(0, spec.lastIndexOf('@'));
    const folder = join(dir, 'node_modules', name);
    const pkg = JSON.parse(readFileSync(join(folder, 'package.json')));
    assert.equal(pkg.name + '@' + pkg.version, spec);
    const paths = readdirSync(folder, { recursive: true, withFileTypes: true }).filter(f => f.isFile())
      .map(f => relative(folder, join(f.parentPath, f.name))).sort();
    runtimePackages[spec] = sha(JSON.stringify(paths.map(p => [p.replaceAll('\\','/'), sha(readFileSync(join(folder, p)))])));
  }
  return { side, revision, tree, matched: all.size, css: key.before.css, modules: sha(JSON.stringify(runtimePackages)) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cache, packet] = process.argv.slice(2);
  const sealed = verifyProbe();
  const old = verifyApp(cache, join(cache, 'sealed-old'), 'before');
  const fixed = verifyApp(cache, join(cache, 'sealed-fixed'), 'fixed');
  assert.equal(old.modules, fixed.modules);
  if (packet) {
    verifyProbe(packet);
    assert.deepEqual(verifyApp(cache, join(packet, 'app'), 'before'), old);
  }
  console.log(JSON.stringify({ sealed, old, fixed, checkedPacket: !!packet }));
}
