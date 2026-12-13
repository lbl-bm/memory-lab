// Retrospective only. Re-read displayed endpoints without repeating old captures.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { sha256 } from '../../../src/heap-identity.mjs';
import { read } from '../../../src/experiment/io.mjs';
import { fromMeta } from '../engines.mjs';
import { rank } from './score.mjs';
import { local, manifest } from '../protocol.mjs';

export function archived() {
  const packed=JSON.parse(gunzipSync(readFileSync(local('../triplet/evidence.json.gz')),{maxOutputLength:16*1024**2}));
  const result=[];
  for (const [n,name] of ['triplet','provider-transfer'].entries()) {
    const prior=read(local('../'+name+'/results.json'));
    const key=packed[n+'/labels.json'];
    assert.equal(sha256(key),prior.seal.sha256);
    for (const label of JSON.parse(key).filter(t=>t.mode==='mounted')) {
      const saved=prior.results.find(t=>t.id===label.id);
      const prefix=n+'/'+label.id+'/';
      const ids=label.positives.map(p=>p.receiver);
      assert.deepEqual(saved.heaps,label.heaps);
      assert.deepEqual(JSON.parse(packed[prefix+'series.json']).points.map(p=>[p.phase,p.cycle]),
        manifest.tracks.mounted.points);
      const original=JSON.parse(packed[prefix+'original.json']);
      assert.equal(original.status,'failed');
      assert.match(original.error.message,/at least 3 completed back snapshots/);
      const rows=[];
      for (const [a,profile] of [['A-default','meta'],['A-selected','meta-all-js'],['X','triplet']]) {
        const raw=packed[prefix+profile+(a==='X'?'.json':'.txt')];
        const report=saved.outcomes[profile];
        assert.equal(report.exit,0);
        assert.equal(sha256(raw),report.documentSha256);
        assert.equal(report.rawBytes,label.heaps.reduce((n,h)=>n+h.bytes,0));
        if (a==='X') assert.deepEqual(JSON.parse(raw).inputs,label.heaps.map(h=>h.sha256));
        const paths=a==='X'?JSON.parse(raw).groups.flatMap(g=>g.instances.map(i=>({id:i.nodeId, links:i.edges ?? []}))):fromMeta(raw);
        assert.ok(paths);
        const displayed=rank([{paths}]);
        const endpoints=displayed.map(p=>p.id);
        const via=ids.map(id=>displayed.findIndex(p=>p.links.some(e=>e[0]===id))+1 || null);
        const ranks=targets=>targets.map(id=>endpoints.indexOf(id)+1 || null);
        rows.push({profile:a,status:!paths.length?'abstain':report.state,sampled:report.sampled ?? null,
          directRanks:ids.length?ranks(ids):null,intermediateRanks:ids.length?via:null,controlRanks:ranks(label.shared),endpoints:endpoints.length,
          savedMs:report.ms,reportBytes:report.documentBytes});
      }
      result.push({caseId:{shared:'P01',slot:'P02',provider:'P03'}[label.kind],build:label.arm,
        sha256:label.heaps.map(h=>h.sha256),positiveCount:ids.length,rows,native:'unsupported',
        memsafe:'unsupported',source:null,safeRepair:null});
    }
  }
  return {scope:'retrospective-mounted-only',decisionEligible:false,result};
}
