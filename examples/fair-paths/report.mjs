import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile,stat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const root=fileURLToPath(new URL('../../',import.meta.url)), base=resolve(process.argv[2]??'runs');
if(!process.argv[3])throw Error('Usage: report.mjs SCORE_PARENT NEW_REPORT_DIRECTORY [CAPTURE_PARENT]');
const out=resolve(process.argv[3]), inputs=resolve(process.argv[4]??base);await mkdir(out);
const json=async p=>JSON.parse(await readFile(p,'utf8')), load=async sub=>json(join(base,sub,'results.json'));
const batches=['h3','h4','h5','h6','h7','h8','prefix','full','fresh'];
const plan=await json(new URL('plan.json',import.meta.url));
const sets=[], versions=['r4','r10'];let refs;
for(const batch of batches){const a=await load('eval-'+batch);if(refs)assert.deepEqual(refs,a.refs);refs=a.refs;sets.push(...a.sets);}
const orders=await load('eval-orders'),qa=await load('qa-installed'),compat=await load('compat'),latency=await load('latency'),witnessAudit=await load('witness');
const baselineProbe=await json(new URL('r4-probe.json',import.meta.url));
const runProbe=spawnSync(process.execPath,['examples/fair-paths/probe.mjs'],{cwd:root,encoding:'utf8',windowsHide:true});
assert.equal(runProbe.status,0,runProbe.stderr);
const scheduledProbe=runProbe.stdout.trim().split(/\r?\n/).map(x=>JSON.parse(x));
const primary=n=>!n.endsWith('repeat');
const isFresh=n=>n.startsWith('r10-');
function quant(values){
  const sorted=values.filter(Number.isFinite).sort((a,b)=>a-b),n=sorted.length;
  if(!n)return {n,median:null,p95:null,max:null};
  return {n,median:(sorted[Math.floor((n-1)/2)]+sorted[Math.floor(n/2)])/2,p95:sorted[Math.ceil(n*.95)-1],max:sorted.at(-1)};
}
const keys=['positive','hit3','hit10','worstHit3','worstHit10','worstReciprocal','negative3','negative10','mixed3','mixed10','normalLabel3','normalLabel10','nonTarget3','nonTarget10'];
for(const set of sets)for(const row of set.rows){
  const {id}=row;
  if(row.status!=='paired')continue;
  const am=row.r4.metrics,bm=row.r10.metrics;
  row.delta=Object.fromEntries(['hit3','hit10','worstHit3','worstHit10','negative3','negative10','mixed3','mixed10','nonTarget3','nonTarget10'].map(key=>[key,bm[key]-am[key]]));
  row.delta.conservativeMRR=am.positive?(bm.worstReciprocal-am.worstReciprocal)/am.positive:null;
  row.delta.targetRanks=row.r4.targets.map((old,i)=>({id:old.id,positive:old.positive,old:old.rank,new:row.r10.targets[i].rank}));
  if(!isFresh(set.name))continue;
  const diag=orders.sets.find(s=>s.name===set.name).rows.find(r=>r.id===id);
  row.orderChecks={};
  for(const k of versions){
    const entries=plan.orders.map(o=>diag[k][o]),s=row[k];
    if(entries.some(d=>d.status!=='produced')){row.orderChecks[k]={failed:true};continue;}
    const nat=entries[0];
    const signature=d=>[d.rankingHash,d.selectedHash,d.orderedHash,d.pathsHash].join('/');
    const index=nat.audit.input.indexOf(row.capture.interferenceId);
    row.orderChecks[k]={stockEquivalent:signature(s)===signature(nat),stable:entries.every(d=>signature(d)===signature(nat)),
      rankStable:entries.every(d=>d.orderedHash===nat.orderedHash),degreeAtFinalBack:nat.audit.degrees[row.capture.interferenceId]??null,
      interferenceInputIndex:index,permutation:entries.map((d,i)=>({order:plan.orders[i],selectedHash:d.selectedHash,orderedHash:d.orderedHash,pathsHash:d.pathsHash,
        targetRanks:d.targets.map(t=>t.rank),actual:d.audit.actualTotal,charged:d.audit.charged,forward:d.resources.forward,reverseYielded:d.audit.actualReverse,
        interferenceNodeYields:d.audit.visitsAtSelectedNodes[row.capture.interferenceId]??0,input:d.audit.input}))};
    s.resources.actualEdges=nat.audit.actualTotal;s.resources.actualSource='counted-matching-natural-order-diagnostic';
  }
}
const rows=sets.flatMap(s=>s.rows.map(r=>({set:s.name,horizon:s.horizon,...r})));
function summarize(rs){
  const out={cases:rs.length,plannedPositive:rs.reduce((n,r)=>n+r.positive.filter(Boolean).length,0),negativeCases:rs.filter(r=>!r.positive.some(Boolean)).length,
    mixedCases:rs.filter(r=>r.positive.some(Boolean)&&r.positive.some(v=>!v)).length,unpaired:rs.filter(r=>r.status!=='paired').map(r=>[r.set,r.id,r.status])};
  for(const k of versions){
    const all=rs.filter(r=>r[k]?.status==='produced').map(r=>r[k]),ms={};
    for(const key of keys)ms[key]=all.reduce((n,s)=>n+s.metrics[key],0);
    const unknown=all.filter(s=>s.unknown).length,states={};
    for(const x of all.flatMap(s=>s.targets).filter(t=>t.positive))states[x.state]=(states[x.state]??0)+1;
    out[k]={...ms,conservativeMRR:out.plannedPositive?ms.worstReciprocal/out.plannedPositive:null,unknown,produced:all.length,
      selected:all.reduce((n,s)=>n+s.coverage.selectedTotal,0),selectedPositive:all.flatMap(s=>s.targets).filter(x=>x.positive&&x.selected).length,states,
      edges:quant(all.map(s=>s.resources.actualEdges)),chargedEdges:quant(all.map(s=>s.resources.charged)),
      maxEdgeExcess:Math.max(0,...all.map(s=>s.resources.actualEdges-s.resources.cap)),
      wallMs:quant(all.map(s=>s.ms)),workerMs:quant(all.map(s=>s.resources.elapsedMs)),rssKiB:quant(all.map(s=>s.resources.maxRssKiB))};
  }
  const paired=rs.filter(r=>r.status==='paired');
  out.sameSelection=paired.filter(r=>r.r4.selectedHash===r.r10.selectedHash).length;
  out.identicalRankings=paired.filter(r=>r.r4.rankingHash===r.r10.rankingHash).length;
  out.identicalPaths=paired.filter(r=>r.r4.pathsHash===r.r10.pathsHash).length;
  out.identicalEvidence=paired.filter(r=>r.r4.evidenceHash===r.r10.evidenceHash).length;
  out.identicalMarkdown=paired.filter(r=>r.r4.markdownHash===r.r10.markdownHash).length;
  out.extraReviews=paired.filter(r=>(!r.positive.some(Boolean)||r.positive.some(v=>!v))&&[3,10].some(n=>r.r10.metrics['nonTarget'+n]>r.r4.metrics['nonTarget'+n]))
    .map(r=>({set:r.set,horizon:r.horizon,id:r.id,delta3:r.r10.metrics.nonTarget3-r.r4.metrics.nonTarget3,delta10:r.r10.metrics.nonTarget10-r.r4.metrics.nonTarget10}));
  out.lostHits=paired.flatMap(r=>r.r4.targets.flatMap((x,i)=>{
    const y=r.r10.targets[i];return x.positive&&[3,10].some(k=>(x.rank&&x.rank<=k&&!(y.rank&&y.rank<=k))||(x.tie&&x.tie[1]<=k&&!(y.tie&&y.tie[1]<=k)))?[{set:r.set,id:r.id,target:x.id,old:x.rank,new:y.rank}]:[];}));
  return out;
}
const summary={},gates={},serial={};
for(const group of ['primary','repeat']){
  const rs=rows.filter(r=>primary(r.set)===(group==='primary'));
  const fresh=rs.filter(r=>isFresh(r.set)),history=rs.filter(r=>!isFresh(r.set));
  summary[group]={history:summarize(history),r3to8:summarize(history.filter(r=>r.horizon==='original')),
    r9prefix:summarize(history.filter(r=>r.horizon==='prefix')),r9full:summarize(history.filter(r=>r.horizon==='full')),
    fresh:summarize(fresh),development:summarize(fresh.filter(r=>r.split==='development')),heldout:summarize(fresh.filter(r=>r.split==='held-out')),
    overall:summarize(rs)};
  const s=summary[group];
  const same=s.overall.sameSelection===rs.length,heldoutGain=s.heldout.r10.conservativeMRR>s.heldout.r4.conservativeMRR||s.heldout.r10.worstHit3>s.heldout.r4.worstHit3||s.heldout.r10.worstHit10>s.heldout.r4.worstHit10;
  const safe=s.overall.r10.maxEdgeExcess===0&&s.overall.r10.rssKiB.max<=plan.limits.maxPeakRssMiB*1024&&s.overall.r10.workerMs.max<=plan.limits.maxWorkerMs&&s.overall.r10.unknown===rs.length;
  const fair=fresh.every(r=>r.orderChecks?.r10.stockEquivalent&&r.orderChecks.r10.stable);
  gates[group]={allPaired:!s.overall.unpaired.length,sameSelection:same,stablePermutations:fair,resourceAndUnknown:safe,retainsHistoricalHits:!s.history.lostHits.length,heldoutGain,
    noAddedControlReviews:!s.overall.extraReviews.length};
  gates[group].rankingGate=Object.values(gates[group]).every(Boolean);
}
for(const id of ['D0','D3','H2']){
  serial[id]={};
  for(const k of versions){const a=latency.filter(x=>x.id===id&&x.method===k);serial[id][k]={wallMs:quant(a.map(s=>s.wallMs)),workerMs:quant(a.map(s=>s.workerMs)),rssKiB:quant(a.map(s=>s.maxRssKiB)),charged:quant(a.map(s=>s.edges))};}
}
const captures={};
for(const name of ['r10-primary','r10-repeat']){
  const frozen=await json(join(inputs,name,'freeze.json'));let rawBytes=0,snapshots=0;
  for(const c of frozen.cases)for(const file of Object.keys(c.files))if(file.endsWith('.heapsnapshot')){snapshots++;rawBytes+=(await stat(join(inputs,name,c.id,file))).size;}
  captures[name]={rawBytes,snapshots,browser:frozen.browser,node:frozen.node,observedCaptureMs:sets.find(s=>s.name===name).rows.reduce((n,r)=>n+r.capture.ms,0)};
}
const result={refs,platform:{system:process.platform,architecture:process.arch,node:process.version,localOnly:true},preRegistration:'fdaa374',captureFreeze:'3a7bdbe',scope:'Same bytes per version and order. A repeat is a reproducibility check. R9 prefix and full are overlapping horizons. Anomaly remains unknown. Timings in the batch include concurrent load; serial measurements separately.',summary,gates,serial,latency,captures,qa,compat,witnessAudit,baselineProbe,scheduledProbe,sets};
await writeFile(join(out,'results.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
const F=n=>Number.isFinite(n)?n.toFixed(3):'–';
const pair=(a,b)=>a+' → '+b;
const lines=['# Candidate path scheduling on Windows','',
  'R4 '+refs.r4+' and R10 '+refs.r10+' were run as archived, uninstrumented CLI programs against identical local bytes. The historical and new captures have separate denominators. Each fresh collection contains 15 controlled workloads in actual Chromium. The two collections are repeats of the same 15 workloads. The named-property owner cases were first scored after the implementation commit.',
  '','## Ranking and review costs','','Each row gives R4 → R10. The last rank in an evidence tie determines conservative MRR. Unranked targets contribute zero. Negative review counts include all visible entries. Mixed review counts include every entry outside the preregistered positive labels, including later unlabelled cohorts.',
  '','| Collection and window | Positive targets | Hit@3 | Hit@10 | Conservative Hit@3 / Hit@10 | Conservative MRR | Negative reviews @3 / @10 | Mixed reviews @3 / @10 |',
  '|---|---:|---:|---:|---|---:|---|---|'];
for(const [name,groups] of Object.entries(summary))for(const key of ['r3to8','r9prefix','r9full','fresh','heldout','overall']){
  const s=groups[key],a=s.r4,b=s.r10;
  lines.push('| '+[name+' '+key,s.plannedPositive,pair(a.hit3,b.hit3),pair(a.hit10,b.hit10),
    pair(a.worstHit3+'/'+a.worstHit10,b.worstHit3+'/'+b.worstHit10),pair(F(a.conservativeMRR),F(b.conservativeMRR)),
    pair(a.negative3+'/'+a.negative10,b.negative3+'/'+b.negative10),pair(a.mixed3+'/'+a.mixed10,b.mixed3+'/'+b.mixed10)].join(' | ')+' |');
}
lines.push('','Both R9 horizons use the same 17 underlying workloads per collection. Historical + fresh totals describe evaluated target/window occurrences. They do not represent additional independent cases. The historical references in R5–R9 retain their own opt-in ranking results in the R9 archive. The comparison here reruns R4 and the isolated R10 fix.',
  '','## Short-path regression','',
  'In the original 133-node fixture the forward prefix examines 32 edges. With 96 charged reverse edges left, R4 decodes 97. If the 130-incoming-edge node is first, it consumes the interval and the one-edge target remains incomplete. Reversing the input lets the target through. R10 reads and charges 96 reverse edges in either order. One slot reaches the one-edge target and the other 95 go to the high-degree object, whose result remains incomplete.',
  '','The live reverse searches retain their own incoming cursor and BFS queue. A single visited incoming edge ends a turn. A canonical full-width snapshot ID decides only partial-round ordering. Forward search, candidate selection, score, weak-edge exclusion, supported data slots, depth limit, node limit and the global 200,000-edge limit use the R4 implementation. The result map preserves the caller’s order.',
  '','## New cases','',
  'Ranks are for the first-mounted, independently identified objects in label order. Parentheses give the conservative tie-end rank. A and B denote independent captures. Review counts include every non-target row visible at each cutoff. A bounded search that ends before furnishing a literal witness is distinguished from a returned literal route whose edge kinds the ranker cannot verify.',
  '','| Case | Split and mode | Truth | A ranks R4 → R10 | B ranks R4 → R10 | A reviews @3 / @10 | B reviews @3 / @10 |',
  '|---|---|---|---|---|---|---|');
const rankText=rs=>rs.map(t=>t.rank?(t.rank+(t.tie[0]===t.tie[1]?'':' ('+t.tie[1]+')')):t.state).join(', ');
const ranks=r=>pair(rankText(r.r4.targets),rankText(r.r10.targets));
const review=r=>pair(r.r4.metrics.nonTarget3+'/'+r.r4.metrics.nonTarget10,r.r10.metrics.nonTarget3+'/'+r.r10.metrics.nonTarget10);
for(const c of plan.cases){const a=rows.find(r=>r.set==='r10-primary'&&r.id===c.id),b=rows.find(r=>r.set==='r10-repeat'&&r.id===c.id);
  lines.push('| '+[c.id,c.split+' '+c.mode,c.positive.map(v=>v?'positive':'normal').join(', '),ranks(a),ranks(b),review(a),review(b)].join(' | ')+' |');}
lines.push('','D4 and H6 are normal unsaturated caches. D6 adds ordinary strong array slots to WeakRef wrapper objects. The independent referent stays outside the ranking. H3 retains a normal sibling through an independent owner. All bystanders and additional cohorts remain visible. The direct and named-owner complete-release and saturated eviction controls really removed the first target. No additional application evidence or object lifetime verdict was supplied.',
  '','## Historical cases','','The two original capture manifests are verified before and after each pair of stock runs. Positive and normal object IDs, nominal and conservative ranks, omissions, process exit codes, resource use, exact stop reasons, input hashes and full visible object order are in results.json.',
  '','| Original set and window | Case | Truth | A ranks R4 → R10 | B ranks R4 → R10 | A reviews @3 / @10 | B reviews @3 / @10 |',
  '|---|---|---|---|---|---|---|');
const historical=sets.filter(s=>!isFresh(s.name));
for(let i=0;i<historical.length;i+=2){const first=historical[i],second=historical[i+1];
  for(const a of first.rows){const b=second.rows.find(r=>r.id===a.id);
    lines.push('| '+[first.name+' '+first.horizon,a.id,a.positive.map(v=>v?'positive':'normal').join(', '),ranks(a),ranks(b),review(a),review(b)].join(' | ')+' |');}}
lines.push('','## Order, work and runtime','',
 'The order probe instruments only a temporary archive import. It permutes the whole selected list and counts decoded incoming edges. The stock CLI supplies the headline rankings. The natural diagnostic must match its complete by-ID paths and rankings. Probes read acquisition labels only after both implementations have run. Counts by adjacency node may include that node when visited from another target.',
 '','| Acquisition | Method | Natural confirms stock | Stable paths and ranking across three orders | Stable visible ranking | Maximum decoded edges | Cases decoding over 200,000 |','|---|---|---:|---:|---:|---:|---:|');
for(const name of ['r10-primary','r10-repeat'])for(const k of versions){
  const q=sets.find(s=>s.name===name).rows.map(r=>r.orderChecks[k]);
  lines.push('| '+[name,k,q.filter(x=>x.stockEquivalent).length+'/'+q.length,q.filter(x=>x.stable).length+'/'+q.length,
    q.filter(x=>x.rankStable).length+'/'+q.length,Math.max(...q.flatMap(x=>x.permutation.map(p=>p.actual))),q.filter(x=>x.permutation.some(p=>p.actual>plan.limits.maxEdges)).length].join(' | ')+' |');
}
lines.push('','Serial timings use the stock CLI with alternating ABBA/BAAB order, four invocations per implementation and workload across the two captures. The median averages the middle two samples for even counts. P95 uses nearest rank. Peak RSS is for the worker process. The full-set timing distributions in JSON also include concurrent batch load. The edge counter covers scheduled path traversal, excluding heap validation, index construction, census and downstream checkpoint replay.',
  '','| Case | Wall median ms R4 → R10 | Wall p95 ms | Worker median ms | Peak RSS MiB | Charged edges, median |','|---|---:|---:|---:|---:|---:|');
for(const [id,s] of Object.entries(serial))lines.push('| '+[id,pair(s.r4.wallMs.median,s.r10.wallMs.median),pair(s.r4.wallMs.p95,s.r10.wallMs.p95),
  pair(F(s.r4.workerMs.median),F(s.r10.workerMs.median)),pair(F(s.r4.rssKiB.max/1024),F(s.r10.rssKiB.max/1024)),pair(s.r4.charged.median,s.r10.charged.median)].join(' | ')+' |');
lines.push('','## Gate and limitations','',
 'Historical selection, historical hit preservation, per-control review deltas, conditional path losses, order checks, anomaly status and resource gates are recorded separately for each capture. The preregistered ranking gate was '+(Object.values(gates).every(g=>g.rankingGate)?'met.':'missed. Keep R4 as the accepted default ranking and retain R10 as an independent scheduler correction.'),
 '','The operating point is one fixed global edge cap and at most 64 previously selected objects. Equal access to edge work cannot certify all high-degree objects, identify the expected business lifetime, recover objects omitted by sampling, or guarantee the best route through V8 native or opaque nodes. Partial witnesses keep their shortest-proof status. Anomaly assessment remained unknown. These controlled browser examples establish no unknown production leak.',
 '','The diagnostic explicitly replays the three registered orders on both fresh collections. Synthetic tests exercise zero headroom, more active objects than available slots, weak-only and disconnected graphs, exact decoding counts and the existing 2,100 independent distance comparisons. The compatibility check exercised unchanged help, incoming, standalone paths, zero-budget and invalid-epoch CLI output. Normal unranked candidates and pressure cases were also run without the ranking flag. Heap identity remains a caller declaration.',
 '','The tracked test suite on R4 passed '+qa.r4.pass+'/'+qa.r4.tests+' and on R10 passed '+qa.r10.pass+'/'+qa.r10.tests+'. The remaining failure is the pre-existing missing scripts/rxjs-lineage-gc-control.mjs fixture. All test names and diagnostics are in results.json.',
 '','## Reproduction','','Run from the R10 worktree in PowerShell with the original local history directories available. Every output path must be new. The two new manifests in this checkout identify the original bytes. To collect fresh identities, capture into a separate parent, then pass that parent and recapture as the final two scoring arguments.',
 '','~~~powershell','node --test test/candidate-paths.test.mjs test/fair-path-scheduling.test.mjs','node examples/fair-paths/probe.mjs',
 '$out = "runs/recheck-r10"','New-Item -ItemType Directory -Path $out',
 'foreach ($part in @("h3","h4","h5","h6","h7","h8","prefix","full","fresh","orders")) { node examples/fair-paths/evaluate.mjs "$out/eval-$part" $part runs }',
 'node examples/fair-paths/qa.mjs "$out/qa-installed"','node examples/fair-paths/compat.mjs "$out/compat" "$out/eval-fresh"',
 'node examples/fair-paths/verify-witness.mjs "$out/witness" runs "$out/eval-fresh"','node examples/fair-paths/latency.mjs "$out/latency" "$out/eval-fresh"',
 'node examples/fair-paths/report.mjs $out "$out/report" runs',
 'node src/cli.mjs candidates --rank-retention --series runs/r10-primary/H2/series.json --output runs/manual-case',
 '~~~','',
 'The machine-readable file includes full per-target results for every case/window, every independently verified ranked path from the fresh captures, and the test, performance and compatibility measurements. Original CLI JSON, Markdown, invocation arguments, logs and raw heap snapshots remain in the local ignored runs directories.');
const diagnosis=[];
for(const group of ['primary','repeat']){
  const s=summary[group],w=s.history.r10.states;
  diagnosis.push(group+' historical window count '+s.history.cases+', exact semantic JSON '+s.history.identicalEvidence+', exact Markdown '+s.history.identicalMarkdown+
    ', ranked positive '+(w.ranked??0)+', literal route returned but unsupported '+(w['literal-path-unsupported']??0)+'.');
}
const controlFlags=rows.filter(r=>r.r4.unrankedDefault).map(r=>({set:r.set,id:r.id,semanticEqual:r.r4.unrankedDefault.hash===r.r10.unrankedDefault.hash,
  markdownEqual:r.r4.unrankedDefault.markdownHash===r.r10.unrankedDefault.markdownHash}));
lines.push('','## Output checks','',...diagnosis,'','Unranked candidates used their original flags. JSON comparison removed only measured worker resources. Markdown was compared as raw bytes. D0, D1 and H0 are ordinary controls. D3 and H2 exercise exactly the corrected path behavior.',
 '','| Collection | Case | Same semantic JSON | Same Markdown |','|---|---|---|---|',
 ...controlFlags.map(c=>'| '+[c.set,c.id,c.semanticEqual,c.markdownEqual].join(' | ')+' |'),
 '','Independent flat-heap scans validated '+witnessAudit.reduce((n,r)=>n+r.proofs.length,0)+' ranked per-version witnesses against literal object slots, final-back owners, occupancy and every checkpoint for all 30 fresh case captures. Repeat and version observations overlap. These are verification counts, not extra evaluation targets.');
await writeFile(join(out,'comparison.md'),lines.join('\n')+'\n',{flag:'wx'});
console.log('case windows',rows.length,'gates',JSON.stringify(gates));
