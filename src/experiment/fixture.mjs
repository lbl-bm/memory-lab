// Run once per variant in a fresh process. Only the cleanup operation varies.
import { readFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { writeHeapSnapshot } from 'node:v8';
import { sha256 } from '../heap-identity.mjs';

const { seed, variant, settleMs, gc } = JSON.parse(readFileSync(0, 'utf8'));
const jobs = new Map();
const artifacts = [];

class QueueRequest {
  constructor(value) { this.value = value; }
}

async function checkpoint(phase) {
  for (let i = 0; i < gc; i++) {
    await wait(settleMs);
    global.gc();
  }
  const path = writeHeapSnapshot(phase + '.heapsnapshot');
  const bytes = readFileSync(path);
  artifacts.push({ phase, kind: 'heap-snapshot', path, bytes: bytes.length, sha256: sha256(bytes) });
}

function ping() {
  const peer = jobs.get('peer');
  return peer ? ++peer.sequence : null;
}

jobs.set('peer', { sequence: seed });
const before = ping();
await checkpoint('baseline');
jobs.set('request', new QueueRequest(seed));
await checkpoint('target');
const response = jobs.get('request').value;
if (variant === 'release-one') jobs.delete('request');
else if (variant === 'clear-all') jobs.clear();
else if (variant !== 'retain') throw Error('Unknown cleanup variant');
await checkpoint('followup');
console.log(JSON.stringify({ artifacts, before, response, after: ping() }));
