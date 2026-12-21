import assert from 'node:assert/strict';
import { join, relative } from 'node:path';
import { inside, portable, read, save } from '../../toolbox/lib.mjs';
import { project } from '../../toolbox/run.mjs';
import { execute } from '../../toolbox/cli.mjs';
import { config, old, pub, run, text } from './study.mjs';

const dynamic=arm=>arm==='C'||arm==='D';
export function brief(q,arm) {
  const p=project(config(q)), entry=portable(relative(old(q),p.app.entry));
  return [
    text(join(pub(q),'brief.txt')), 'UI driver (read only)',text(p.scenario),
    'Host entry (read only): '+entry+' — read via view',
    'Commands: files {q?} and find {q,in?} use case-insensitive regex q; in = optional path regex. view {file,from?,n?} lines 1-based. Any output paginates by character offset skip. Supply options as a single JSON object via stdin.',
    ...(arm==='A'?[]:['Required mem {} returns default Meta MemLab paths. Optional mem {again:true} for another fresh browser report (once).']),
    ...(dynamic(arm)?['dom {} returns unsigned UI root observations + paths. Required probe {} once: second run adds probe, or choose probe {opened:"document.querySelector(...)",peer:"..."} with JS property lookups ONLY from window, document, globalThis, numeric indexes and literal querySelector/querySelectorAll/getElementById. Use quoted selectors. No shared object or reused identity. Peer evaluated at baseline, opened after each action. No declarations if {}. Use probe {skip:N} to read further. DOM survival and definition hints alone are not source-write proof. No second mem run in this group.']:[]),
    ...(arm!=='D'?[]:['Required safe {files:["..."]} once: MemSafe static hints only on selected 1–12 JS/TS files <=256 KiB as virtual TS, not execution. Use safe {skip:N} to read further.']),
    'submit {"top":[{"file":"relative/path.js","line":123,"target":"closed instance","holder":"live owner","edge":"actual strong references","reason":"why, cleanup and old lines","evidence":"observed vs inferred"}],"edits":[{"file":"relative/path.js","old":"unique literal text","new":"replacement"}],"note":"uncertainty"}',
    'Submit once, at most 3 ordered claims, one minimal fix (edits may be empty); literal unique before-text per edit with LF. Do not edit driver, demo or dependencies. No fix testing before sealing.'
  ].join('\n');
}
export function selector({opened,peer}) {
  if (opened===undefined && peer===undefined) return;
  for (const x of [opened,peer]) {
    assert(typeof x==='string' && x.length<=280 && !/__|prototype|constructor/.test(x));
    let rest=x.replace(/^(window|globalThis|document)\b/,'');
    assert(rest!==x);
    const step=/^(?:\.(?:querySelector(?:All)?|getElementById)\((?:'[^'\\\r\n]+'|"[^"\\\r\n]+")\)|\.[a-zA-Z_$][\w$]*|\[\d{1,4}\])/;
    while (rest) {
      const m=rest.match(step); assert(m); rest=rest.slice(m[0].length);
    }
  }
  // Only evaluated by the browser, exactly as for a local scenario's subject(role).
  return Function('role','return role==="opened"?('+opened+'):('+peer+')');
}
export function content(q,files,f) {
  assert(files.includes(f));
  return text(inside(old(q),f));
}
export function lookup(op,a,q,files) {
  if (op==='view') {
    const from=Math.max(1,a.from||1);
    return content(q,files,a.file).split('\n').slice(from-1,from-1+(Number(a.n)||80))
      .map((s,i)=>(i+from)+' '+s).join('\n');
  }
  const re=new RegExp(a.q??'','i');
  if (op==='files') return files.filter(f=>re.test(f)).join('\n');
  assert(op==='find' && a.q);
  const inc=new RegExp(a.in??'','i'),result=[];
  for(const f of files) if(inc.test(f)) {
    for (const [i,line] of content(q,files,f).split('\n').entries()) if (re.test(line)) {
      result.push(f+':'+(i+1)+' '+line.trim().slice(0,320));
      if (result.length>=5000) return result.join('\n')+'\nNarrow query';
    }
  }
  return result.join('\n');
}
const paths=r=>r.dom.map(({phase,slots,limited,found})=>({phase,limited,found,
  roots:slots.map(s=>({...s,trace:r.heap.paths[s.slot]}))}));
export function display(dir) {
  const g=read(join(dir,'sidecars/capture/display.json'));
  return ['MemLab default groups: '+g.length,...g.map((row,i)=>'#'+(i+1)+' '+row.map(p=>p.text).join(' → '))].join('\n');
}
export async function capture(op,a,q,parent,files) {
  if (op==='safe') {
    const sources=a.files.map(file=>({path:file.replace(/\.[cm]?[jt]sx?$/,'').replace(/[^a-zA-Z0-9_/-]/g,'_')+'.ts',
      text:content(q,files,file)}));
    assert(a.files.every(f=>/\.[cm]?[jt]sx?$/.test(f)));
    const file=join(parent,'virtual.json');
    save(file,{stage:{kind:'observed-boundary',scope:'ended',task:'settled',durationMs:null,settleMs:null},sources});
    const {result}=await execute(['memsafe','--input',file]);
    save(join(parent,'static.json'),result);
    const {opaqueImports,typeErrors}=result.index;
    return {files:a.files,virtual:sources.map(x=>x.path),typeErrors,hints:result.projection.hints,opaqueImports};
  }
  const {dir,r}=await run(project(config(q)),op==='probe'?'combined':'heap',parent,
    op==='probe'?selector(a):undefined);
  if (!r.probe) return display(dir);
  const {top,report,errors,used,coverage}=r.probe;
  return {top,report,errors,used,facts:r.facts.map(f=>({...f,trace:r.heap.paths[f.slot]})),
    dom:paths(r),coverage};
}
export async function material({arm,q},dir,parent,op,a,files) {
  if (op==='open') return brief(q,arm);
  if (op==='mem' && !a.again && arm!=='A') return display(dir);
  if (op==='dom' && dynamic(arm)) return paths(read(join(dir,'session.json')));
  if (op==='mem' && arm==='B' || op==='probe' && dynamic(arm) || op==='safe' && arm==='D') {
    const cache=join(parent,op+'.json');
    if (a.skip) return read(cache);
    let data;
    try {data=await capture(op,a,q,parent,files);}
    catch(e) {save(join(parent,op+'-error.json'),{error:String(e)});data={status:'unavailable',reason:'Failed input, budget or runtime check. No retries.'};}
    save(cache,data);
    return data;
  }
  return lookup(op,a,q,files);
}
