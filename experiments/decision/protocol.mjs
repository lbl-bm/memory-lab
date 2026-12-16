import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { file, hash, read } from '../../src/experiment/io.mjs';
import { digest } from '../../src/experiment/protocol.mjs';

export const local = name => fileURLToPath(new URL(name, import.meta.url));
export const manifest = read(local('manifest.json'));
export const intake = read(local('cases.json'));
export const frozen = {
  'manifest.json':'433defac481021db2216f3fc45560939ae243edd075c95565a91d63a2e43ebe0',
  'cases.json':'db5b2ff374d59ddb4ce56bdb9b41fc804aa1d54f313ee51d72f3571e81f536da',
  'evaluator/key.json':'32300c0c3cc2c40a6f923cd4c457523a9e100836bbf7cdac2c5d39bccffa1fee',
  'PLAN.md':'c151ae8dd3174354144f94b503bbd549f47bdbf123b8b134e45921d3ebe8c9b5',
  'memsafe.schema.json':'2a7f679bc70fb90c2333977d1d498c07792fb12855e4af640179cc9c22490676'
};

export function inventory(rows, key) {
  const unique = xs => assert.equal(xs.length, new Set(xs).size, 'Duplicate defect, source or partition');
  unique(rows.map(r => r.id)); unique(rows.map(r => r.family));
  unique(key.flatMap(k => [k.url, ...k.related]));
  assert.deepEqual(rows.map(r => [r.id,r.family]), key.map(k => [k.id,k.family]));
  for (const [i, r] of rows.entries()) {
    const k = key[i];
    assert.ok(['public-calibration','candidate'].includes(r.status));
    assert.equal(r.tier, r.status === 'candidate' ? 'browser-required' : 'node-jsdom');
    assert.ok([r.setup,r.trigger,r.return,r.completion,r.sibling,r.negative,k.relation,k.source,k.limit].every(Boolean));
    for (const pin of [k.before,k.fixed]) assert.match(pin, /^[0-9a-f]{40}$/);
    assert.notEqual(k.before,k.fixed);
    assert.match(k.url, /^https:\/\/github.com\/[\w-]+\/[\w.-]+\/pull\/\d+$/);
    if (r.status === 'public-calibration') assert.ok(k.evidence && hash(file(k.evidence)));
  }
  return { intake:rows.length, projects:[...new Set(rows.map(r=>r.project))],
    calibration:rows.filter(r=>r.status==='public-calibration').map(r=>r.id),
    candidates:rows.filter(r=>r.status==='candidate').map(r=>r.id),
    browserVerified:[], independentHoldouts:[], decisionEligible:[], decision:'insufficient-evidence' };
}

export function validate(m = manifest) {
  for (const [path,expected] of Object.entries(frozen)) assert.equal(hash(local(path)),expected,'Changed freeze: '+path);
  assert.deepEqual(m, manifest, 'Unregistered pilot parameters');
  return { status:'completed', protocol:digest(frozen), ...inventory(intake.cases,read(local('evaluator/key.json')).key) };
}

export function trackContext(heaps,track,session) {
  const config = manifest.tracks[track];
  assert.ok(config);
  assert.deepEqual(heaps.map(h=>[h.phase,h.cycle]),config.points, 'Wrong phase, cycle or order');
  for (const h of heaps) {
    assert.deepEqual(Object.keys(h).sort(),['bytes','cycle','phase','sha256']);
    assert.ok(Number.isSafeInteger(h.bytes) && h.bytes>0);
    assert.match(h.sha256,/^[0-9a-f]{64}$/);
  }
  assert.equal(new Set(heaps.map(h=>h.sha256)).size,heaps.length,'Repeated heap');
  return { track,session,heaps,common:manifest.common,budget:manifest.budget };
}

// The original capture timeline remains authoritative. Slices only project indices.
export function jobs(track) {
  const spec = manifest.tracks[track];
  assert.ok(spec);
  const all = [spec.points.map((_,i)=>i)];
  return [
    ...Object.keys(manifest.metaProfiles).map(mode=>({ arm:'A', mode, indices:spec.slices })),
    { arm:'B', mode:'native', indices:spec.native ? all : [], unsupported:spec.native ? null : 'requires-three-returns' },
    { arm:'C', mode:'native', indices:[], unsupported:'memsafe-unavailable' },
    ...Object.keys(manifest.metaProfiles).map(mode=>({ arm:'D',mode,indices:[],unsupported:'memsafe-unavailable' })),
    ...(!spec.native ? [{ arm:'X', mode:'triplet-screen', indices:all }] : [])
  ];
}

export function assertPaired(context, attempts) {
  const schedule = jobs(context.track);
  assert.equal(attempts.length,schedule.length);
  for (const [i,a] of attempts.entries()) {
    const job = schedule[i];
    assert.deepEqual(a.job,job);
    assert.equal(a.input,digest(context),'Asymmetric phases, budget or cues');
    assert.equal(a.handoff,null,'No memsafe producer');
    if (job.unsupported) {
      assert.equal(a.status,'unsupported'); assert.equal(a.calls,null);
      continue;
    }
    assert.ok(['failed','recorded'].includes(a.status));
    if (a.status === 'recorded') assert.equal(a.calls.length,job.indices.length);
    else assert.ok(a.calls.length<=job.indices.length);
    for (const [j,c] of a.calls.entries())
      assert.deepEqual(c.consumed,job.indices[j].map(n=>context.heaps[n]),'Wrong slice');
    if (a.status === 'recorded')
      assert.equal(new Set(a.calls.flatMap(c=>c.consumed.map(h=>h.sha256))).size,context.heaps.length);
  }
}

export const heapFile = (dir,p) => join(dir, p.phase+'-'+p.cycle+'.heapsnapshot');
