import assert from 'node:assert/strict';
import ts from 'typescript';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { scan } from './static.mjs';

function* files(folder, parent = '') {
  const entries = readdirSync(folder, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  for (const f of entries) {
    if (f.isDirectory() && !['node_modules', '.git', 'dist', 'build'].includes(f.name))
      yield* files(join(folder, f.name), parent + f.name + '/');
    else if (f.isFile() && f.name.endsWith('.ts') && !f.name.endsWith('.d.ts')) yield parent + f.name;
  }
}

// Exactly one independent single-file Program at a time. No compiler cache.
export function scanDirectory(root, filter = 'all') {
  assert.ok(['all', 'subscribe'].includes(filter), 'Unknown file filter');
  const start = performance.now();
  const hash = createHash('sha256');
  const totals = { files: 0, bytes: 0, nonblankLines: 0, programs: 0, suspect: 0, paired: 0, unknown: 0 };
  const findings = [], errors = [];
  let compilerMs = 0;
  for (const path of files(root)) {
    const raw = readFileSync(join(root, path));
    hash.update(JSON.stringify([path, raw.length])).update(raw);
    const source = raw.toString('utf8');
    totals.files++;
    totals.bytes += raw.length;
    totals.nonblankLines += source.split(/\r?\n/).filter(line => line.trim()).length;
    // An escaped identifier may spell "subscribe" after parsing.
    if (filter === 'subscribe' && !source.includes('subscribe') && !source.includes('\\u')) continue;
    const begin = performance.now();
    totals.programs++;
    try {
      for (const f of scan(source, path)) {
        totals[f.status]++;
        findings.push({ path, ...f });
      }
    } catch (e) { errors.push({ path, error: e.message.slice(0, 160) }); }
    compilerMs += performance.now() - begin;
  }
  const end = performance.now();
  return { schemaVersion: '1.0.0', mode: 'static-directory', filter, compiler: ts.version,
    status: errors.length ? 'failed' : findings.length ? 'completed' : 'abstain',
    corpusSha256: hash.digest('hex'), totals, errors, findings, integrated: false, leakVerdict: null,
    timings: { startupMs: start, scanMs: end - start, compilerMs,
      cpu: process.cpuUsage(), peakRssKiB: process.resourceUsage().maxRSS } };
}
