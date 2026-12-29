// Post-submission analysis only. Reconstruct what the frozen desk returned,
// including clipping and paging. Do not count the requested range as delivered.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {text} from '../agent-blind/study.mjs';
import {charge} from '../ablation/record.mjs';
import {hash} from '../../src/config.mjs';

export function sourcePages(dir,files,budget){
  const cache=new Map();
  function lines(f){
    assert(files.includes(f));
    if(!cache.has(f))cache.set(f,text(join(dir,f)).split('\n'));
    return cache.get(f);
  }
  function render(op,a){
    if(op==='view'){
      const from=Math.max(1,Number(a.from)||1);
      return lines(a.file).slice(from-1,from-1+(Number(a.n)||70)).map((l,i)=>(i+from)+' '+l).join('\n');
    }
    const re=new RegExp(a.q,'i'),inc=new RegExp(a.in??'','i'),out=[];
    for(const f of files)if(inc.test(f)){
      const ls=lines(f);
      if(!a.q.includes('^')&&!a.q.includes('$')&&!re.test(ls.join('\n')))continue;
      for(const [i,l] of ls.entries())if(re.test(l)){
        out.push(f+':'+(i+1)+' '+l.trim().slice(0,280));
        if(out.length===1500)return out.join('\n');
      }
    }
    return out.join('\n');
  }
  return (log,meta,boundary,sites)=>{
    const pages=[];
    let left=budget.bytes;
    for(const [i,row] of log.entries()){
      const {op,a,bytes}=row;
      if(row.valid&&['view','find'].includes(op)){
        const raw=render(op,a),skip=Math.max(0,Number(a.skip)||0);
        let body=raw.slice(skip,skip+13000);
        while(Buffer.byteLength(body)>Math.min(14000,left)-130)body=body.slice(0,Math.floor(body.length*.95));
        const elapsed=row.at+row.ms-log[0].at+(i>boundary?charge(meta,log.slice(0,i),true):0);
        const seconds=Math.floor((budget.seconds*1000-elapsed)/1000);
        const more=skip+body.length<raw.length?' skip='+(skip+body.length):'';
        assert([seconds,seconds+1].some(s=>{
          const msg='['+(i+1)+'/'+budget.reads+' '+s+'s '+Math.floor((left-Buffer.byteLength(body)-130)/1024)+'KiB left'+more+']\n'+body+'\n';
          return bytes===Buffer.byteLength(msg)&&hash(msg)===row.sha;
        }),'Cannot verify source page '+(i+1));
        for(const [file,line] of sites){
          if(op==='view'&&a.file!==file)continue;
          const content=lines(file)[line-1];
          const needle=op==='find'?file+':'+line+' '+content.trim():line+' '+content;
          if(body.split('\n').includes(needle))pages.push({file,line,op,page:i+1,before:i<boundary,sha:row.sha});
        }
      }
      left-=bytes;
    }
    return pages;
  };
}
