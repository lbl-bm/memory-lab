// Replay only recorded text. Never launch the browser, a scanner or a locator.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { hash } from '../../src/config.mjs';
import { digest, read } from '../../toolbox/lib.mjs';
import { base,budget,seal,text,ticket } from './study.mjs';
import { material } from './materials.mjs';

const index=read(join(base,'grade/index.json'));
const report=read(join(import.meta.dirname,'results.json'));
let checks=0,ids=0;
for (const row of report.rows) {
  const folder=ticket(index[row.alias].id);
  const meta=read(join(folder,'meta.json')),file=join(folder,'access.jsonl');
  assert.equal(digest(file),row.access);
  assert.equal(digest(join(folder,'submission.json')),row.reply);
  const {sha,files}=seal(row.q);
  assert.equal(sha,meta.input);
  const logs=text(file).trim().split('\n').map(s=>JSON.parse(s));
  let left=budget.bytes,seen='';
  for(const [i,r] of logs.entries()) {
    assert(r.valid);
    const {op,args}=r;
    const cached=op==='probe'||op==='safe'||op==='mem'&&args.again;
    assert(cached||['open','mem','dom','files','find','view'].includes(op));
    const value=cached?read(join(folder,op+'.json')):
      await material(meta,join(base,meta.session),folder,op,args,files);
    const msg=typeof value==='string'?value:JSON.stringify(value);
    const skip=Math.max(0,Number(args.skip)||0);
    let body=msg.slice(skip,skip+16000);
    while(Buffer.byteLength(body)>Math.min(16384,left)-150) body=body.slice(0,Math.floor(body.length*0.92));
    const more=skip+body.length<msg.length?' next skip='+String(skip+body.length):'';
    const kb=Math.floor((left-Buffer.byteLength(body)-150)/1024);
    // The time header was calculated between request arrival and log append.
    const seconds=ms=>Math.floor((budget.seconds*1000-(r.at+ms-logs[0].at)-r.prepay)/1000);
    let match=false;
    for(let sec=seconds(0);sec>=seconds(r.ms);sec--) {
      const s='['+(i+1)+'/'+budget.reads+'; '+sec+'s left; ~'+kb+'KiB left'+more+']\n'+body+'\n';
      if (hash(s)===r.sha && Buffer.byteLength(s)===r.bytes) {match=true;break;}
    }
    assert(match,row.alias+' read '+(i+1));
    if(['mem','dom','probe'].includes(op)) seen+=body+'\n';
    left-=r.bytes;
    checks++;
  }
  assert.equal(budget.bytes-left,row.bytes);
  const answer=read(join(folder,'submission.json')).answer;
  const evidence=answer.top[row.rank-1].evidence;
  const refs=new Set((evidence.match(/@\d{4,}/g)??[]).map(s=>s.slice(1)));
  const returned=new Set(seen.match(/\d{4,}/g)??[]);
  for(const id of refs) assert(returned.has(id),row.alias+' missing object '+id);
  ids+=refs.size;
}
console.log(report.rows.length,'answers,',checks,'responses verified,',ids,'distinct cited @IDs within each answer located in returned material');
