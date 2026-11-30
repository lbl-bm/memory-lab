import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';
const [raw,out]=process.argv.slice(2);
const bytes=await readFile(join(raw,'freeze.json')),freeze=JSON.parse(bytes);
const cases=freeze.rows.map(r=>({id:r.id,positive:r.positive,run:r.run,pairSha256:r.pairSha256,status:r.status,
  initialStatus:r.initialStatus??r.status,initialFailure:r.initialFailure?.includes('Unassigned heap identity for #saved')?'unassigned-ordinary-heap-id-for-saved':null,
  arms:Object.fromEntries(Object.entries(r.arms).map(([a,v])=>[a,{origin:r.armOrigins?.[a]??'original-bytes',receiptSha256:v.receiptSha256,files:v.files}]))}));
assert.equal(cases.length,15);assert.ok(cases.every(r=>r.status==='frozen'));
await save(out,{rep:freeze.rep,preregSha256:freeze.planSha256,firstManifestSha256:freeze.originalManifest??null,manifestSha256:sha(bytes),cases});
