import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';
import {json,call,independentOracle} from './score.mjs';
const out=resolve(process.argv[2]??'runs/ablation'),rows=[],extra=[];
await mkdir(out,{recursive:true});
function replaceBinding(b,field,v){b[field]=v;for(const e of b.journal)e[field]=v;}
// Only the evaluator reads the independently labelled sibling to construct
// plausible, same-process incorrect receipts. The scorer never imports this code.
async function siblingIds(dir,oracle){
  const h=JSON.parse(await readFile(join(dir,'back-1.heapsnapshot'))),m=h.snapshot.meta,n=m.node_fields,e=m.edge_fields,nw=n.length,ew=e.length;
  let p=0;for(let i=0;i<h.nodes.length;i+=nw){
    const count=h.nodes[i+n.indexOf('edge_count')];
    if(h.nodes[i+n.indexOf('id')]===oracle.labels[1]){
      const result={};for(let t=p;t<p+count;t++){const at=t*ew;if(m.edge_types[e.indexOf('type')][h.edges[at+e.indexOf('type')]]!=='property')continue;
        const name=h.strings[h.edges[at+e.indexOf('name_or_index')]];if(['scope','handle'].includes(name))result[name]=h.nodes[h.edges[at+e.indexOf('to_node')]+n.indexOf('id')];}
      assert.ok(result.scope&&result.handle);return result;
    }p+=count;
  }throw Error('No sibling wrapper');
}
for(const rep of ['a','b'])for(const family of ['abort','stream']){
  const dir=resolve('runs/'+rep+'-on/'+family+'-sibling'),s=await json(join(dir,'series.json')),original=await json(join(dir,'terminal.json'));
  const input=await json(join(dir,'capture.json')),o=await independentOracle(dir,input.files),sibling=await siblingIds(dir,o);
  const old=await call('r4',join(dir,'series.json'),join(out,rep+'-'+family+'-r4'),o);
  for(const kind of ['without','journal-order','wrong-scope','wrong-receiver','wrong-key','wrong-heap','duplicate-stage-path','duplicate','missing','wrong-session','damaged','source-absent','field-order']){
    const dest=join(out,rep+'-'+family+'-'+kind);await mkdir(dest,{recursive:true});const series=structuredClone(s),b=structuredClone(original);
    series.points.forEach(p=>p.path=join(dir,p.path));let b2=b;
    if(kind==='without')delete series.terminalReceipt;
    if(kind==='journal-order'){[b.journal[1],b.journal[2]]=[b.journal[2],b.journal[1]];b.journal.forEach((e,i)=>e.seq=i);}
    if(kind==='wrong-scope')replaceBinding(b,'scope',sibling.scope);
    if(kind==='wrong-receiver')replaceBinding(b,'receiver',sibling.handle);
    if(kind==='wrong-key'){const key='00000000-0000-4000-8000-000000008400';for(const e of b.journal)if(e.value?.held)for(const l of [...e.value.held,...e.value.pending])if(l.name===b.key)l.name=key;b.key=key;}
    if(kind==='duplicate-stage-path')series.points[2].path=series.points[3].path;
    if(kind==='wrong-heap'){const digest='d'.repeat(64);series.points[2].sha256=digest;b.points[2][2]=digest;for(const e of b.journal)if(e.at===2)e.snapshot=digest;}
    if(kind==='duplicate')b.journal.splice(2,0,structuredClone(b.journal[2]));
    if(kind==='missing')b.journal.splice(2,1);
    if(kind==='wrong-session')b2=await json(resolve('runs/'+(rep==='a'?'b':'a')+'-on/'+family+'-sibling/terminal.json'));
    if(kind==='source-absent')delete series.terminalSource;
    if(kind==='field-order')b.journal[2].value.native=Object.fromEntries(Object.entries(b.journal[2].value.native).reverse());
    const file=join(dest,'terminal.json');await save(file,b2);
    if(kind!=='without')series.terminalReceipt={path:'terminal.json',sha256:kind==='damaged'?'1'.repeat(64):sha(await readFile(file))};
    const seriesPath=join(dest,'series.json');await save(seriesPath,series);
    const result=await call('r17',seriesPath,join(dest,'cli'),o,{conditional:true});
    rows.push({rep,family,kind,status:result.status,sameRanks:old.rankingHash===result.rankingHash,reason:result.proof?.reason??result.reason,reportedStatus:result.reportedStatus??null,added:result.proof?.added??null,metrics:result.metrics,work:result.proof?.work,
      file:result.result,oracleWrapper:o.labels[0]});
  }
  const openDir=resolve('runs/late-'+rep+'/'+family+'-omission'),capture=await json(join(openDir,'capture.json')),oracle=await independentOracle(openDir,capture.files);
  assert.equal(oracle.audit.exportedAfterFollowup,true);const methods={};
  for(const m of ['r4','r14','r15','r16','r17'])methods[m]=await call(m,join(openDir,'series.json'),join(out,rep+'-'+family+'-late-'+m),oracle,{conditional:true});
  methods.strict=await call('r17',join(openDir,'series.json'),join(out,rep+'-'+family+'-guarded'),oracle);
  extra.push({rep,family,files:{...capture.files,'capture.json':sha(await readFile(join(openDir,'capture.json')))},oracle,methods,captureMs:capture.wallMs});
}
await save(join(out,'results.json'),{rows,extra});console.log(rows.length,'ablations;',extra.map(x=>[x.rep,x.family,x.methods.r17.metrics.review[1]]));
