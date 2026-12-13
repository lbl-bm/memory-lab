// Metadata only. No new reads of old heap content. Limit the audit to the prior intake.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { file,read,hash } from '../../src/experiment/io.mjs';
import { local } from './setup.mjs';

const runs=file('runs');
const pattern=/^(paired|shared-doc|pending-export|extension-slot|calibration|provider|triplets)-[a-zA-Z0-9]{6}$/;
const folders=existsSync(runs)?readdirSync(runs).filter(n=>pattern.test(n)):[];
const rows=[], declared=new Set();
const readIf=p=>existsSync(p)?read(p):{};
for(const dir of folders.sort()){
  const kind=pattern.exec(dir)[1];
  const root=join(runs,dir);
  const sub=readdirSync(root,{withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>d.name);
  const groups=kind==='calibration'?['']:sub.filter(s=>/^(before|fixed|input-\d+|[a-z-]+-(before|fixed))$/.test(s));
  const result=readIf(join(root,'results.json'));
  for(const group of groups.sort()){
    const path=join(root,group);
    const names=readdirSync(path).filter(f=>f.endsWith('.heapsnapshot'));
    if(!names.length) continue;
    const report=readIf(join(path,'report.json'));
    const matches=(f,h)=>h && /^[0-9a-f]{64}$/.test(h.sha256) && statSync(join(path,f)).size===h.bytes;
    let reason='unknown',record;
    if(report.captureKind==='node-v8-jsdom') {
      const series=readIf(join(path,'series.json'));
      const same=series.identity?.epochId===report.runId && /Node/.test(series.identity?.statement);
      const counts={};
      for (const n of names) {
        const a=report.artifacts.find(a=>basename(a.path)===n);
        let tag='unknown';
        if(matches(n,a)) {
          tag='declared-node-v8-jsdom';
          declared.add(a.sha256);
        } else if(!a && same && series.points.some(p=>p.path===n)) tag='matched-node-epoch-only';
        counts[tag]=(counts[tag]??0)+1;
      }
      for(const [tag,files] of Object.entries(counts)){
        rows.push({family:kind,group,files,reason:tag,recordSha256:hash(join(path,'report.json')),
          seriesSha256:same?hash(join(path,'series.json')):null});
      }
      continue;
    } else if(kind==='paired' && result.plan===hash(local('../ablation/PLAN.md')) &&
      /^v24\./.test(result.node) && result.trials.some(t=>t.kind+'-'+t.arm===group &&
        names.every(n=>matches(n,t.stages[n.split('.')[0]])))) {
      reason='node-record-and-matched-jsdom-ablation-plan';
      record=join(root,'results.json');
    } else if(kind==='provider' && readIf(join(path,'summary.json')).mark?.code?.['capture.mjs']===hash(local('../provider-transfer/capture.mjs')) &&
      readIf(join(path,'events.json')).adapter==='jsdom-event-target' &&
      read(join(root,'labels.json')).some(t=>t.id===group && names.every(n=>matches(n,t.heaps.find(h=>h.phase+'.heapsnapshot'===n))))) {
      reason='matched-offline-jsdom-collector';
      record=join(path,'summary.json');
    } else if(kind==='triplets' && hash(join(root,'labels.json'))===read(local('../triplet/results.json')).seal.sha256) {
      // The original reports sort ahead of the triplet copies.
      const t=read(join(root,'labels.json')).find(t=>t.id===group && t.mode==='post-close');
      const series=readIf(join(path,'series.json'));
      if (t && /Node/.test(series.identity?.statement) &&
        names.length===t.heaps.length && t.heaps.every((h,i)=>declared.has(h.sha256) &&
          names.includes(series.points[i].path) && matches(series.points[i].path,h))) {
        reason='sealed-post-close-projection';
        record=join(root,'labels.json');
      }
    }
    rows.push({family:kind,group,files:names.length,reason,recordSha256:record?hash(record):null});
  }
}
const byReason={};
for(const row of rows) byReason[row.reason]=(byReason[row.reason]??0)+row.files;
console.log(JSON.stringify({scope:'metadata and sizes only',byReason,files:rows.reduce((n,r)=>n+r.files,0),rows},null,2));
