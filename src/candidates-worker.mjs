import { writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { analyzeCandidateSeries, analyzeEntryAblation } from './candidates.mjs';
import { renderCandidateReport } from './candidate-report.mjs';
import {renderActiveRelease} from './active-release.mjs';
import { renderActionReview } from './action-attribution.mjs';
import { unknownRetentionRanking } from './retention-ranking.mjs';
const [series, output, markdown, rankingFlag, mode, pair] = process.argv.slice(2);
const started = performance.now();
let result;
try {
  if (mode === 'ablate') {
    const {reference,coupled} = await analyzeEntryAblation(series,pair);
    await writeFile(join(dirname(output),'r11-control.json'),JSON.stringify(reference,null,2)+'\n',{flag:'wx'});
    result = coupled;
  } else result = await analyzeCandidateSeries(series, { rankRetention: rankingFlag === '--rank-retention', entryPair:mode==='entry'?pair:undefined, localPair:['local','active','four'].includes(mode)?pair:undefined, active:mode==='four'?'exchange':mode==='active', batch:mode==='batch-diagnostic'?'diagnostic':mode==='batch', terminal:mode==='terminal-diagnostic'?'diagnostic':mode==='terminal', aba:mode==='aba-diagnostic'?'traversal-diagnostic':mode==='aba-cold' });
  if (result.resources.maxRssKiB > 768 * 1024) { result.status = 'failed'; result.error = { code: 'candidate-rss-budget', message: 'Candidate worker exceeded 768 MiB measured max RSS; computed evidence is retained but this run did not pass the resource limit.' }; }
} catch (error) { result = { schemaVersion: '0.1.0', status: 'failed', error: { code: error.code ?? 'candidate-analysis-failed', message: error.message }, resources: { elapsedMs: performance.now() - started, maxRssKiB: process.resourceUsage().maxRSS } }; }
if (result.status === 'failed' && rankingFlag === '--rank-retention') {
  const unknown = unknownRetentionRanking(result.error.code);
  if (result.retentionRanking) unknown.scope = result.retentionRanking.scope;
  result.retentionRanking = unknown;
}
await writeFile(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
if (markdown) {
  let body = renderCandidateReport(result);
  if(result.batchRetention){
    const b=result.batchRetention;
    body+='\n## Equivalent completed batches\n\n'+b.scope+' '+b.reason+'. Extra graph work '+b.work.charged+'; combined '+b.work.totalGraphWork+'.\n';
    for(const r of b.routes)body+='\n- Root #'+r.root+' to holder #'+r.holder+' via '+JSON.stringify(r.prefix)+'. '+r.reason+'. Exact stage membership '+JSON.stringify(r.stages)+'.\n';
  }
  if(result.terminalReceipts){
    const t=result.terminalReceipts;
    body+='\n## 终止动作与持有路径\n\n'+t.status+' / '+(t.reason??'作用域终止后仍持有')+'。作用域外的消费者和未来需求仍未决。新增排序对象 '+(t.added??'无')+'。新增图工作 '+t.work.charged+'，含原路径搜索共 '+t.work.totalGraphWork+'。\n';
    for(const st of t.stages){
      for(const m of st.matches)body+='\n- '+st.at+'-'+st.cycle+'，#'+m.owner.from+' 的 '+JSON.stringify(m.owner.slot)+' 指向 #'+m.owner.to+'。其 '+JSON.stringify(m.receiver.slot)+' 指向接收者 #'+m.receiver.to+'，'+JSON.stringify(m.scope.slot)+' 指向作用域 #'+m.scope.to+'。';
      for(const e of st.incoming?.other??[])body+='\n- '+st.at+'-'+st.cycle+' 也观察到来自 #'+e.sourceId+' 的 '+e.type+' '+JSON.stringify(e.slot)+'。';
    }
    body+='\n';
  }
  if(result.abaOwnership){
    const a=result.abaOwnership;
    body+='\n## Ordinary ABA ownership\n\n'+a.scope+'\n\n'+a.status+' / '+(a.reason??'observed paths')+'. Charged total graph units '+a.work.totalGraphWork+'.\n';
    if(a.work.headerBytes)body+='\nActive B header '+a.work.headerBytes+' bytes, full B payload decoded '+a.work.activeBytes+' bytes. '+(a.work.coldAudit?'Strict cold budget.':'Traversal diagnostic. Full B record cost is reported separately.')+' Combined work including cold B records '+a.work.coldRecordCeiling+' of '+a.work.combinedLimit+'.\n';
    for(const w of a.witnesses)body+='\n* Receiver #'+w.target+' retained via #'+w.retained.owner+' / '+w.retained.slot+'. The other slot in #'+w.temporary.owner+' restored #'+w.baselineHome+' through followup. Released peer IDs '+w.releasedPeers.map(p=>p.id).join(', ')+'.\n';
    body+='\nExperimental additional review positions '+(a.challenger.added.map(x=>'#'+x.nodeId+' ['+x.tie+']').join(', ')||'none')+'. Business lifetime remains unknown.\n';
  }
  if (result.pairedEntry) {
    const e=result.pairedEntry,p=result.pairedWorkflow;
    body += ['','## Conditional candidate entry','',e.scope,'',
      'Mode '+e.mode+'. '+e.status+'. '+(p.reason??e.reason)+'. Inspected '+e.newCount+' objects.',
      'Added '+(e.added.join(', ')||'0')+'. Displaced '+(e.displaced.join(', ')||'0')+'.',
      'Charged graph work '+e.work.totalGraphWork+' of '+e.work.limit+'. Full path and receiver diagnostics are included in JSON.',''].join('\n');
    if(result.activeRelease){
      body += renderActiveRelease(result.activeRelease);
      body += renderActionReview(p).replace('## Action attribution and expanded review',
        '## Local registration changes and expanded review')
        .replace('All original path and receiver records are shown.',
          'These original records grade local membership only. Destination-qualified leads appear in the scoped delivery section above.');
    }else if(e.mode==='local-reference')body+=renderActionReview(p);
  }
  await writeFile(markdown, body, {flag:'wx'});
}
process.exitCode = result.status === 'completed' ? 0 : result.status === 'incomplete' ? 2 : 1;
