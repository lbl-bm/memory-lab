import assert from 'node:assert/strict';
import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {createHash} from 'node:crypto';

const base = import.meta.dirname;
const read = name => readFileSync(join(base, name), 'utf8').replaceAll('\r\n', '\n');
const {id} = JSON.parse(read('selection.json'));
function put(name, content) {
  const file = join(base, name);
  mkdirSync(dirname(file), {recursive: true});
  if (existsSync(file)) assert.equal(readFileSync(file, 'utf8'), content, 'Changed ' + name);
  else writeFileSync(file, content, {flag: 'wx'});
}
const json = (file, value) => put(file, JSON.stringify(value, null, 2) + '\n');
const project = (file, root, scenario) => json(file, {
  format: 'memory-lab-project/1', id, root, entry: root + '/demo.js', scenario
});

function separate(source) {
  const begin = source.indexOf('  const render = currency =>');
  const end = source.indexOf('  const offer = {', begin);
  assert(begin > 0 && end > begin);
  const factory = source.slice(begin, end).replace('const render =', 'return');
  const isolated = 'function formatter(due, terms) {\n' + factory + '}\n\n';
  return isolated + source.slice(0, begin) + '  const render = formatter(due, terms);\n' + source.slice(end);
}

for (const [side, root] of [['old', '../public/app'], ['fixed', 'fixed-app']]) {
  const manifest = {};
  for (const file of readdirSync(join(base, 'host')).sort()) {
    if (!/\.(js|css)$/.test(file)) continue;
    let content = read('host/' + file);
    if (side === 'fixed' && file === 'pricing.js') content = separate(content);
    put(root + '/' + file, content);
    manifest[file] = createHash('sha256').update(content).digest('hex');
  }
  json(side + '.manifest.json', {manifest});
  project(side + '.json', root, 'judge.mjs');
  console.log(side, manifest['pricing.js']);
}
for (const file of ['scenario.mjs', 'scenario.md']) put('../public/' + file, read('host/' + file));
project('../public/project.json', 'app', 'scenario.mjs');
