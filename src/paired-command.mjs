import {spawn} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {pairLimits} from './paired-workflow.mjs';
export async function runPairedCommand(base,series,pair){
  if(base.status==='failed'||!base.resultPath)return base;
  const resultPath=join(base.output,'paired-candidates.json'),markdownPath=join(base.output,'paired-candidates.md');
  const args=['--expose-gc','--max-old-space-size=512',fileURLToPath(new URL('./paired-worker.mjs',import.meta.url)),resolve(series),resolve(pair),base.resultPath,resultPath,markdownPath];
  const started=performance.now(),child=spawn(process.execPath,args,{windowsHide:true,stdio:['ignore','ignore','pipe']});
  let error='',timeout=false;child.stderr.on('data',b=>{if(error.length<8192)error+=b.toString();});
  const timer=setTimeout(()=>{timeout=true;child.kill();},pairLimits.timeoutMs);
  let code;try{code=await new Promise(done=>{child.once('error',e=>{error=e.message;done(null);});child.once('close',done);});}finally{clearTimeout(timer);}
  let output;
  if(code!==0||timeout)output={...base,status:'failed',error:{code:timeout?'paired-deadline':'paired-worker-failed',message:error},resultPath:null,markdownPath:null,exitCode:1,
    retentionRanking:{status:'unknown',rankedCount:null,anomalyAssessment:{status:'unknown'}},singleArmResultPath:base.resultPath};
  else{
    const r=JSON.parse(await readFile(resultPath,'utf8'));
    output={...base,resultPath,markdownPath,singleArmResultPath:base.resultPath,elapsedMs:base.elapsedMs+performance.now()-started,
      pairedResources:r.pairedResources,pairedWorkflow:{status:r.pairedWorkflow.status,reason:r.pairedWorkflow.reason},
      retentionRanking:{...base.retentionRanking,status:r.retentionRanking.status,rankedCount:r.retentionRanking.ranked.length}};
  }
  await writeFile(join(base.output,'paired-analysis.json'),JSON.stringify(output,null,2)+'\n',{flag:'wx'});
  return output;
}
