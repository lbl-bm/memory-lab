import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {home,root,historical,prior,json,save,call,verifyFiles,score,digest} from './tools.mjs';
import {histories} from '../paired-entry/common.mjs';
const [dest,rep,part,engineArg]=process.argv.slice(2),out=resolve(dest),eng=resolve(engineArg);await mkdir(out);
const previous=await json(join(historical,'examples/paired-entry/results.json')),r13=await json(join(prior,'examples/local-release/results.json')),rows=[];
for(const set of previous.sets) {
  const prefix=set.name.split('-')[0],old=!['r11','r12'].includes(prefix),letter=old?(/repeat/.test(set.name)?'b':'a'):set.name.at(-1);
  if(letter!==rep||(['quality','browser','review','dispatch','r7','r8'].includes(prefix)?'early':'late')!==part)continue;
  const base=prefix==='r12'?join(historical,'runs',set.name):resolve(root,histories[prefix],set.name);
  const manifest=await readFile(join(base,'freeze.json'));assert.equal(digest(manifest),set.sha256);
  const work=join(out,set.name+'-'+set.horizon);await mkdir(work);
  for(const rec of JSON.parse(manifest).cases){
    const key=set.name+'/'+set.horizon+'/'+rec.id,was=previous.cases.find(x=>x.key===key),rPrev=r13.original.find(x=>x.key===key);
    const row={key,rep,positive:was.positive,originalStatus:rec.status,methods:{}};rows.push(row);
    if(!['frozen','oracle-disagreement'].includes(rec.status))continue;
    const dir=join(base,rec.id),series=old?join(dir,set.horizon==='original'?'series.json':set.horizon+'.json'):join(dir,'usual/series.json');
    assert.equal(digest(await readFile(series)),was.inputHashes.series);
    if(old)await verifyFiles(dir,rec.files);
    else{for(const a of ['usual','reference'])await verifyFiles(join(dir,a),rec.arms[a].files);assert.equal(digest(await readFile(join(dir,'pair.json'))),rec.pairSha256);}
    const raw=await call(eng,'r14',series,null,join(work,rec.id)),t=was.methods.r4.targets;
    const scored=score(raw,t.map(x=>x.id),was.positive,t.map(x=>x.present));
    function brief(s){return {status:s.status,error:s.error??null,metrics:s.metrics,targets:s.targets?.map(x=>({id:x.id,positive:x.positive,rank:x.rank,tie:x.tie})),ranking:s.rankingHash,ordering:s.orderHash};}
    row.methods.r4=brief(was.methods.r4);row.methods.r11=brief(was.methods.r11??was.methods.cold);row.methods.r13={status:rPrev.status,metrics:rPrev.metrics,targets:rPrev.targets,ranking:rPrev.cli?.ranking};
    row.methods.r14=brief(scored);row.exact=was.methods.r4.evidenceHash===scored.evidenceHash&&was.methods.r4.markdownHash===scored.markdownHash&&rPrev.cli?.ranking===scored.rankingHash;
    row.inputSHA256=was.inputHashes.series;row.ms=raw.ms;
    if(!old){
      const full=await call(eng,'r14',series,join(dir,'pair.json'),join(work,rec.id+'-full'),true,true);
      const scoredFull=score(full,t.map(x=>x.id),was.positive,t.map(x=>x.present));
      row.fullR11Replay=brief(scoredFull);row.fullExact=scoredFull.rankingHash===row.methods.r11.ranking;
    }
  }
}
await save(join(out,'results.json'),{rep,part,rows});console.log(rep,part,rows.length,rows.filter(r=>r.exact).length,rows.filter(r=>r.fullExact===false).length);
