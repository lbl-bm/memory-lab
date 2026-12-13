import { spawnSync } from 'node:child_process';
import { cpus } from 'node:os';
import { mkdirSync, mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { file, read, hash, save } from '../../src/experiment/io.mjs';
import { digest } from '../../src/experiment/protocol.mjs';

const seed = 70317;
const cases = [
  ['suspect', 'const token = source.subscribe(onChange)'],
  ['paired', 'const token = source.subscribe(onChange)\n  try { onChange() } finally { token.unsubscribe() }'],
  ['unknown', 'return source.subscribe(onChange)'],
  ['unknown', 'const token = source.subscribe(onChange)\n  return () => token.unsubscribe()'],
  ['unknown', 'const token = source.subscribe(onChange)\n  if (done) token.unsubscribe()']
];
function generate(root) {
  let state = seed;
  const next = n => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) % n;
  const labels = [];
  for (let i = 0; i < 2048; i++) {
    const name = 'group' + String(i % 32).padStart(2, '0') + '/module' + i + '.ts';
    const parts = [
      "import type { Revision as Parent } from './module" + (i >= 32 ? i - 32 : i + 32) + "'",
      'export type Revision = { version: number, author: string, parent?: Parent }',
      'type Cell = { key: string, value: number, labels: string[], revision: Revision }',
      'type Result<T> = { ok: true, value: T } | { ok: false, message: string }',
      'export interface Row<T extends Cell> { id: string; cells: ReadonlyArray<T>; archived?: boolean }',
      'export class Sheet' + i + '<T extends Cell> {',
      '  private rows = new Map<string, Row<T>>()',
      '  constructor(readonly limit = ' + (next(400) + 1) + ') {}',
      '  put(row: Row<T>): void {',
      '    if (this.rows.size < this.limit || this.rows.has(row.id)) this.rows.set(row.id, row)',
      '  }',
      '  async refresh(fetchRow: (id: string) => Promise<Row<T>>, id: string) {',
      '    const next = await fetchRow(id)',
      '    this.put(next)',
      '    return next.cells.map(cell => cell.revision.author)',
      '  }',
      '}'
    ];
    for (let j = 0; parts.length < 492; j++) {
      const tag = ['column', 'page', 'text', 'link', 'formula', 'heading'][next(6)];
      const limit = 1 + next(97);
      const fn = tag + '_' + i + '_' + j;
      const alt = next(9);
      if (alt < 3) parts.push(
        'export function ' + fn + '(items: Row<Cell>[], key: string): Result<number> {',
        '  const row = items.find(x => x.id === key)',
        "  if (!row || row.archived) return { ok: false, message: 'not active' }",
        '  const selected = row.cells.filter(({ value }) => value >= ' + limit + ')',
        '  const total = selected.reduce((sum, cell) => sum + cell.value, 0)',
        '  return { ok: true, value: Math.round(total / ' + (1 + next(64)) + ') }',
        '}');
      else if (alt < 6) parts.push(
        'export function ' + fn + '<T extends Cell>(rows: Row<T>[], user: string) {',
        '  const byKey = new Map<string, T>()',
        '  for (const row of rows) {',
        '    if (row.archived) continue',
        '    for (const cell of row.cells) {',
        '      const { author, version } = cell.revision',
        '      if (author !== user || version < ' + limit + ') continue',
        '      const last = byKey.get(cell.key)',
        '      if (!last || version > last.revision.version) byKey.set(cell.key, cell)',
        '    }',
        '  }',
        '  return Array.from(byKey.values())',
        '}');
      else parts.push(
        'export async function ' + fn + '(row: Row<Cell>, apply: (c: Cell) => Promise<void>) {',
        '  const changes: string[] = []',
        '  try {',
        '    for (const cell of row.cells.slice(0, ' + limit + ')) {',
        "      if (!cell.labels.includes('" + tag + "')) continue",
        '      await apply({ ...cell, value: cell.value + ' + next(100) + ' })',
        '      changes.push(cell.key)',
        '    }',
        '  } catch (error) {',
        '    return { changes, error: String(error) }',
        '  }',
        '  return { changes }',
        '}');
    }
    if (i % 25 === 0) {
      const [status, body] = cases[(i / 25) % cases.length];
      parts.push('type Stream = { subscribe(cb: () => void): { unsubscribe(): void } }',
        'export function hook' + i + '(source: Stream, onChange: () => void, done: boolean) {');
      labels.push([name, parts.length + 1, status]);
      parts.push('  ' + body, '}');
    }
    mkdirSync(join(root, name.split('/')[0]), { recursive: true });
    writeFileSync(join(root, name), parts.join('\n') + '\n', { flag: 'wx' });
  }
  return labels;
}

function trial(label, root, filter, expected) {
  const argv = ['--max-old-space-size=1024', file('src/cli.mjs'), 'experiment', 'static', '--source', root, '--filter', filter];
  const begin = performance.now();
  const worker = spawnSync(process.execPath, argv, { encoding: 'utf8', timeout: 420000,
    env: { TZ: 'UTC' }, maxBuffer: 32 * 1024 * 1024 });
  const wallMs = performance.now() - begin;
  if (worker.status !== 0) throw Error(worker.error?.message || worker.stderr || worker.stdout.slice(0, 500));
  const { totals, timings, compiler, findings, corpusSha256 } = JSON.parse(worker.stdout);
  const actual = findings.map(f => [f.path, f.acquire.line, f.status]).sort();
  if (expected) {
    assert.deepEqual(actual, [...expected].sort());
    assert.ok(totals.nonblankLines >= 1000000);
  }
  const result = { label, filter, totals, compiler, timings, wallMs, corpusSha256,
    findingHash: digest(findings), checkedLabels: expected?.length ?? null };
  console.error(JSON.stringify(result));
  return result;
}

const root = mkdtempSync(file('runs/scale-'));
const cgroup = name => readFileSync('/sys/fs/cgroup/' + name, 'utf8').trim();
const platform = { node: process.version, platform: process.platform, arch: process.arch, model: cpus()[0].model,
  quota: cgroup('cpu.max'), ramBytes: Number(cgroup('memory.max')), maxOldSpaceMiB: 1024 };
try {
  const samples = [];
  const generationStart = performance.now();
  const labels = generate(root);
  const generationMs = performance.now() - generationStart;
  for (const filter of ['all', 'all', 'subscribe']) samples.push(trial('generated', root, filter, labels));
  assert.equal(new Set(samples.map(x => x.corpusSha256)).size, 1);
  assert.equal(new Set(samples.map(x => x.findingHash)).size, 1);
  for (const path of ['node_modules/rxjs', 'experiments/collaboration/node_modules/@tiptap/core']) {
    if (!existsSync(file(path + '/src'))) continue;
    const pkg = read(file(path + '/package.json'));
    const pair = ['all', 'subscribe'].map(mode => trial(pkg.name + '@' + pkg.version, file(path + '/src'), mode));
    assert.equal(pair[0].findingHash, pair[1].findingHash);
    samples.push(...pair);
  }
  const result = { seed, generationMs, platform, samples,
    scanner: hash(file('src/experiment/static.mjs')), directory: hash(file('src/experiment/static-directory.mjs')),
    generator: hash(file('experiments/controls/scale.mjs')) };
  const output = mkdtempSync(file('runs/static-'));
  save(join(output, 'scale.json'), result);
  console.log(join(output, 'scale.json'));
} finally { rmSync(root, { recursive: true, force: true }); }
