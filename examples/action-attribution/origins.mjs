import fs from 'node:fs';
import p from 'node:path';
import crypto from 'node:crypto';
const root=p.resolve('../memory-lab-local-release');
const h=b=>crypto.createHash('sha256').update(b).digest('hex'),out=[];
for(const rep of ['a','b']){const base=p.join(root,'runs/r13-local','r13-'+rep),mf=fs.readFileSync(p.join(base,'freeze.json')),manifest=JSON.parse(mf),frozen=JSON.parse(fs.readFileSync(p.join(root,'examples/local-release/frozen-'+rep+'.json')));
if(JSON.stringify(frozen)!==JSON.stringify(manifest))throw Error('manifest');for(const id of ['F2','M2','F3','M3','S3','C1']){
const rec=manifest.cases.find(c=>c.id===id),dir=p.join(base,id),files={};for(const a of ['usual','reference'])for(const [file,sha] of Object.entries(rec.arms[a].files)){const b=fs.readFileSync(p.join(dir,a,file));if(h(b)!==sha)throw Error(file);}
const s=a=>JSON.parse(fs.readFileSync(p.join(dir,a,'local.json'))),usual=s('usual'),ref=s('reference'),d=p.join(root,'runs/r13-local/verified/score-'+rep,id,'local13'),r=JSON.parse(fs.readFileSync(p.join(d,fs.readdirSync(d)[0],'candidates.json'))),op=r.pairedWorkflow.operation;
const rows=r.pairedWorkflow.transitions.map(t=>{function sequence(l){return l.stages.map(st=>st.before.find(o=>o.scope===t.scope).rows.filter(v=>v.type===t.event&&v.site?.sha256===t.site?.sha256&&v.site?.line===t.site?.line&&v.site?.column===t.site?.column).length);}
return {scope:t.scope,actionScope:op.scope,event:t.event,usual:sequence(usual),ref:sequence(ref),receiver:t.usualReceiver,oldReason:t.reason};});out.push({rep,id,manifestSha256:h(mf),pairSha256:rec.pairSha256,usualHeapHashes:Object.entries(rec.arms.usual.files).filter(([k])=>k.endsWith('.heapsnapshot')),rows});}}
fs.writeFileSync(process.argv[2],JSON.stringify(out,null,2)+'\n',{flag:'wx'});
console.log('Verified original windows:',out.length);
