import {readFile} from 'node:fs/promises';
const file=process.argv[2];if(!file)throw Error('Pass the candidates.json produced with --active-release');
const raw=JSON.parse(await readFile(file)),a=raw.activeRelease,p=raw.pairedWorkflow;
if(!a||!p)throw Error('This report lacks an active-release comparison');
console.log(JSON.stringify({status:a.status,reason:a.reason,anomaly:a.anomalyAssessment,selectedLeads:a.leads,
 deliveredAndSiblingPreserved:!!a.destination,localPathAudit:p.transitions.map((t,i)=>({index:i,scope:t.scope,receiver:t.usualReceiver,
   ordinarySuffix:t.usualSuffix,sampledReferenceCounts:t.referenceCounts,localMembershipOutcome:t.actionEvidence?.outcome??'unknown',
   destinationJoinedStatus:a.review.find(r=>r.kind==='path'&&r.index===i)?.deliveryOutcome??'unknown'})),
 humanReviewRows:a.review,limitations:a.scope},null,2));
