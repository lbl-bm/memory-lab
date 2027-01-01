// Short-lived production command processes. Only the independent development
// application is used. Measurement output is explicitly isolated as test data.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {copyFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {join,relative} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {directory,read,root,save,buildInfo} from '../../toolbox/lib.mjs';
import {readJournal} from '../../toolbox/natural/read.mjs';
import {reportJournal} from '../../toolbox/natural/report.mjs';
import {checkTypes} from './types.mjs';

const out=directory(join(root,'runs/exit-regression/dev'),'entrypoints-');
console.log('Output',relative(root,out));
const app=join(out,'app'),journal=join(out,'journal'),config=join(out,'project.json');
mkdirSync(app);
copyFileSync(join(import.meta.dirname,'control/app/demo.js'),join(app,'view.js'));
writeFileSync(join(app,'demo.js'),"import './view.js';\n",{flag:'wx'});
save(config,{...read(join(import.meta.dirname,'control/project.json')),role:'after',
  scenario:join(import.meta.dirname,'control/scenario.mjs')});
function run(script,args,input='',env={}){
  const result=spawnSync(process.execPath,[script,...args],{input,encoding:'utf8',windowsHide:true,cwd:root,
    timeout:150000,maxBuffer:4*1024**2,env:{...process.env,MEMORY_LAB_JOURNAL_DIR:journal,
      MEMORY_LAB_SOURCE:'test',MEMORY_LAB_RECORDING:'on',...env}});
  assert.equal(result.error,undefined);
  assert.equal(result.stderr,'');
  return {code:result.status,output:result.stdout.trim().split('\n').map(row=>JSON.parse(row))};
}
async function recorded(n){
  for(let i=0;i<100;i++){
    const data=readJournal(journal,'test');
    if(data.counts.delivery>=n)return data;
    await delay(100);
  }
  throw Error('Missing delivery after process exit');
}

const args=['inspect','--config',config,'--output',out];
const cli=run('toolbox/cli.mjs',args);
assert.equal(cli.code,0);
const receipt=cli.output[0];
assert(receipt.repairCoverage.trigger);
assert.match(receipt.repairCoverage.message,/wheel.*Gesture.*View.*change.*Page/);
const readBack=read(join(receipt.directory,'sidecars/capture/query.json'));
assert(receipt.exitDiscovery.candidates.find(c=>c.object==='Page').slots.every(s=>{
  const path=readBack.slots[s];
  return path.complete&&!path.conditional&&!path.weak;
}));
assert.equal((await recorded(1)).counts.submission,1);
const review=run('toolbox/cli.mjs',['review','--session',receipt.directory]);
assert.equal(review.code,0);
assert.equal(review.output[0].sessionSha256,receipt.sessionSha256);
const requests=[{id:1,method:'initialize'},{method:'notifications/initialized'},
  {id:2,method:'tools/call',params:{name:'memory_lab_inspect',arguments:{project:'after',mode:'heap'}}},
  {id:3,method:'tools/call',params:{name:'memory_lab_evidence',arguments:{project:'after'}}}];
const mcp=run('toolbox/mcp.mjs',['--after',config,'--output',out],
  requests.map(r=>JSON.stringify({jsonrpc:'2.0',...r})).join('\n')+'\n');
assert.equal(mcp.code,0);
assert.equal(mcp.output.length,3);
assert(mcp.output.every(r=>r.result&&!r.result.isError));
const packet=mcp.output[1].result.structuredContent;
assert.equal(packet.repairCoverage.message,receipt.repairCoverage.message);
const proof=mcp.output[2].result.structuredContent;
assert.equal(proof.repairCoverage.message,packet.repairCoverage.message);
assert.equal(proof.candidatePaths.filter(p=>p.path.at(-1).name==='Page').length,3);
assert.equal((await recorded(2)).counts.submission,2);

const request={selection:{opened:['page'],peer:['vault']},
  edits:[{file:'view.js',old:'archive.push(mailbox.current);',new:'page.view.input.dispose(); archive.push(mailbox.current);'}]};
const trial=run('tools/verify-repair.mjs',['--config',config,'--output',join(out,'trial'),'--level','2'],JSON.stringify(request));
const result=trial.output[0];
assert.equal(trial.code,2); // The fixture does not declare a UI witness.
assert(result.gaps.includes('check-action-target'));
assert.equal(result.before.retained,3);
assert.equal(result.after.retained,0);
const data=await recorded(4);
const stats=reportJournal(data);
assert.equal(stats.formal,0);
assert.equal(stats.observations,2);
assert.equal(stats.trials,1);
assert.equal(data.events.filter(e=>e.type==='work'&&e.stage==='trial').length,1);
assert.equal(data.counts.verification,0);
assert.equal(data.counts.check,4);
assert.deepEqual(data.events.filter(e=>e.type==='check').map(e=>e.basis).sort(),
  ['post-heap','post-heap','post-weak','pre-capture']);
assert(data.events.filter(e=>e.type==='delivery').every(e=>e.state==='returned'));
assert(!Object.values(data.issues).some(Boolean));
assert.equal(readJournal(journal,'natural').events.length,0);
checkTypes(data.events);
const failure=run('toolbox/cli.mjs',[...args,'--mode','baseline'],'',{MEMORY_LAB_JOURNAL_DIR:config});
assert.equal(failure.code,0);
assert.equal(failure.output[0].status,'completed');
assert.equal(read(config).role,'after');
const smoke={tool:buildInfo(),cli:receipt.sessionSha256,mcp:packet.sessionSha256,
  trial:{code:trial.code,gaps:result.gaps,retained:[result.before.retained,result.after.retained]},
  stats,writeFailureExit:failure.code,natural:0};
save(join(out,'smoke.json'),smoke);
console.log('PASS',JSON.stringify(smoke));
