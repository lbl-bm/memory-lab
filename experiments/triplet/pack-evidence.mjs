// Run only on the isolated public fixtures. This is a strict allowlist of small
// result documents, never an export of a run directory or heap snapshot.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
const [editor, provider, filters, output] = process.argv.slice(2).map(p => resolve(p));
assert.ok(output, 'Pass the two analysis folders, filter output folder and a NEW archive path');
const hash = s => createHash('sha256').update(s).digest('hex');
const files = {};
function add(key, path, sha) {
  const data = readFileSync(path);
  assert.ok(data.length < 1024 ** 2 && !key.includes('..') && !key.endsWith('.heapsnapshot'));
  if (sha) assert.equal(hash(data), sha);
  const text = data.toString('utf8');
  assert.doesNotMatch(text, /Bearer |PRIVATE KEY|\/home\/|\/root\/|https?:\/\/|ssh:\/\/|github_pat_|ghp_[a-zA-Z0-9]{20}/);
  assert.equal(hash(text), hash(data));
  files[key] = text;
}
for (const [n, root] of [editor, provider].entries()) {
  const base = dirname(root), report = JSON.parse(readFileSync(join(root, 'results.json')));
  add(n + '/labels.json', join(base, 'labels.json'), report.seal.sha256);
  for (const sample of report.results) {
    const key = n + '/' + sample.id + '/';
    const source = join(base, sample.id);
    add(key + 'series.json', join(source, 'series.json'));
    add(key + 'owners.json', join(source, 'owners.json'), sample.ledgerSha256);
    if (existsSync(join(source, 'events.json'))) add(key + 'events.json', join(source, 'events.json'));
    for (const [name, item] of Object.entries(sample.outcomes)) {
      const wd = join(root, sample.id, name);
      if (name.startsWith('original')) {
        const { status, error } = JSON.parse(readFileSync(join(wd, 'stdout.txt')));
        files[key + name + '.json'] = JSON.stringify({ status, error });
      } else {
        const meta = name.startsWith('meta');
        add(key + name + (meta ? '.txt' : '.json'), join(wd, meta ? 'data/out/leaks.txt' : 'screen.json'), item.documentSha256);
      }
    }
  }
}
for (const item of JSON.parse(readFileSync(join(filters, 'results.json'))).records) {
  const key = item.run + '-' + item.input + '-' + item.policy;
  add(key + '.txt', join(filters, key, 'data/out/leaks.txt'), item.documentSha256);
  add(key + '.json', join(filters, key, 'decisions.json'));
}
const packed = gzipSync(JSON.stringify(files), { level: 9 });
writeFileSync(output, packed, { flag: 'wx' });
console.log(Object.keys(files).length, 'documents, bytes', packed.length, hash(packed));
