import { spawnSync } from 'node:child_process';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getEncoding } from 'js-tiktoken';
const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '../..');
const json = file => JSON.parse(readFileSync(file));
const parent = resolve(root, 'runs');
mkdirSync(parent, { recursive: true });
const save = (file, data) => writeFileSync(file, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
const encoder = getEncoding('o200k_base');
function size(file) {
  const raw = readFileSync(file);
  return { bytes: raw.length, tokens: encoder.encode(raw.toString('utf8'), [], []).length };
}

function cli(...args) {
  const start = performance.now();
  const run = spawnSync(process.execPath, ['src/cli.mjs', ...args], {
    cwd: root, encoding: 'utf8', timeout: 210000, maxBuffer: 1024 ** 2 });
  const wallMs = Math.round(performance.now() - start);
  if (run.error) throw run.error;
  const data = JSON.parse(run.stdout);
  if (![0, 2].includes(run.status) || data.status === 'failed') throw Error(JSON.stringify(data));
  return { data, wallMs, exit: run.status, stdoutBytes: Buffer.byteLength(run.stdout) };
}

export { cli, size, json, here, root, save, parent };
