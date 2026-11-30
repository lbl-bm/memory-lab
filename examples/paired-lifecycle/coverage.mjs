import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {censusCandidateFamilies} from '../../src/candidate-families.mjs';
import {compareSurvivorFamilies} from '../../src/survivor-candidates.mjs';
import {selectCandidateInstances} from '../../src/candidates.mjs';
import {SortedSnapshotIds} from '../../src/snapshot-id-set.mjs';
const [dest,scoreRoot='runs/final',input='runs/locked']=process.argv.slice(2);await mkdir(dest);
const json=async p=>JSON.parse(await readFile(p,'utf8')),rows=[];
for(const part of ['dev','held','confirm']){
 const {sets}=await json(join(scoreRoot,'eval-'+part,'results.json'));
 for(const set of sets)for(const row of set.rows){
  if(row.status!=='paired')continue;
  const dir=resolve(input,set.name,row.id,'usual'),series=await json(join(dir,'series.json')),indexes=[],censuses=[];
  for(const p of series.points){
   const family=censusCandidateFamilies(await json(join(dir,p.path)),{collectIds:true});
   censuses.push(family.groups);indexes.push({allIds:new SortedSnapshotIds(family.allIds),byGroup:new Map([...family.byGroup].map(([k,ids])=>[k,new SortedSnapshotIds(ids)]))});
   await new Promise(done=>setImmediate(done));global.gc?.();
  }
  const comparison=compareSurvivorFamilies(series.points,indexes,censuses);
  const selection=selectCandidateInstances(series.points,comparison,indexes,series.selection);
  const ids=selection.groups.flatMap(g=>g.instances.map(x=>x.nodeId)).sort((a,b)=>a-b);
  assert.deepEqual(ids,row.r4.selected);
  // Read scored identities only after running the untouched selection for the entire population.
  const last=series.points.findLastIndex(p=>p.phase==='back'),targets=[];
  for(const t of row.r4.targets){
   const family=[...indexes[last].byGroup].find(([,members])=>members.has(t.id))?.[0];
   const rank=comparison.candidates.findIndex(g=>g.familyKey===family);
   let reason=t.selected?'selected':!family?'absent-at-last-back':rank<0?'family-not-screened':rank>=series.selection.maxGroups?'family-outside-group-budget':'instance-not-sampled';
   targets.push({id:t.id,positive:t.positive,reason,familyRank:rank<0?null:rank+1,
     familyClassification:rank<0?null:comparison.candidates[rank].classification,eligibleSurvivors:rank<0?null:comparison.candidates[rank].survivingNewIds.length,
     familyDisplayName:rank<0?null:comparison.candidates[rank].name,objectSelected:t.selected});
  }
  rows.push({batch:set.name,id:row.id,totalScreenedFamilies:comparison.candidates.length,selectedGroups:selection.groups.length,selectedObjects:ids.length,targets});
 }
}
await writeFile(join(dest,'results.json'),JSON.stringify(rows,null,2)+'\n',{flag:'wx'});console.log('checked windows',rows.length);
