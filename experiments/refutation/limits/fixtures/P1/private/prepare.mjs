import assert from 'node:assert/strict';
import { dirname } from 'node:path';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

process.chdir(import.meta.dirname);
const { id } = JSON.parse(readFileSync('selection.json'));

function put(file, body) {
  mkdirSync(dirname(file), { recursive: true });
  if (existsSync(file)) assert.equal(readFileSync(file, 'utf8'), body, 'Input changed ' + file);
  else writeFileSync(file, body, { flag: 'wx' });
}
function project(file, root, scenario) {
  const config = { format: 'memory-lab-project/1', id, root, entry: root + '/demo.js', scenario };
  put(file, JSON.stringify(config, null, 2) + '\n');
}

const edits = {
  coordinates: ['geometry.js', 'input.axis.matrix === this.matrix', 'input.axis === this'],
  membership: ['guides.js', 'for (const sheet of edits) this.index.replace(sheet);',
    'for (const sheet of edits) {\n      if (this.members.get(sheet.id) === sheet) this.index.replace(sheet);\n    }']
};

for (const side of ['old', 'coordinates', 'membership', 'fixed']) {
  const root = side === 'old' ? '../public/app' : side + '-app';
  for (const name of readdirSync('host').filter(file => file.endsWith('.js'))) {
    let body = readFileSync('host/' + name, 'utf8');
    for (const [key, [file, from, to]] of Object.entries(edits)) {
      if (file !== name || (side !== key && side !== 'fixed')) continue;
      assert.equal(body.split(from).length, 2);
      body = body.replace(from, to);
    }
    put(root + '/' + name, body);
  }
  project(side + '.json', root, 'judge.mjs');
  if (side !== 'old') project(side + '.ui.json', root, '../public/scenario.mjs');
}
for (const file of ['scenario.md', 'scenario.mjs']) put('../public/' + file, readFileSync('host/' + file, 'utf8'));
project('../public/project.json', 'app', 'scenario.mjs');
