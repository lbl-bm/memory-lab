#!/usr/bin/env node
// Local stdio. Only the operator can bind trusted scenarios and output paths.
// No shell, filesystem paths, executable code, downloads or HTTP listener in tool arguments.
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { execute } from './cli.mjs';
import { modes, parse, read, version } from './lib.mjs';

const protocol='2025-06-18';
const serverInfo={name:'memory-lab',version};
const object=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const tool=(name,description,fields={})=>({name,description,inputSchema:object(fields)});
export function provider(config) {
  const names=['before','after'].filter(k=>config[k]);
  const sessions=new Map();
  const project={type:'string',enum:names};
  const tools=[
    tool('memory_lab_info','Show local tools, version and enabled projects.'),
    tool('memory_lab_cases','List known calibration cases without starting a build.')
  ];
  if (names.length) tools.push(
    tool('memory_lab_inspect','Run one operator-bound scenario in a fresh sandboxed browser.',{
      project,mode:{type:'string',enum:modes}}),
    tool('memory_lab_evidence','Read the last successful session for this project, including paths and tagged writes.',{project}));
  if (names.length===2) tools.push(tool('memory_lab_compare','Compare the latest before and after sessions with the same policy.'));
  async function call(name,args) {
    const def=tools.find(t=>t.name===name);
    if (!def || !args || typeof args!=='object' || Array.isArray(args)) throw Error('Unknown tool or invalid arguments');
    const {properties,required}=def.inputSchema;
    if (Object.keys(args).length!==required.length ||
        required.some(k=>!Object.hasOwn(args,k) || !properties[k].enum.includes(args[k]))) throw Error('Unexpected tool arguments');
    if (name==='memory_lab_info') return {...await execute(['help']),projects:names};
    if (name==='memory_lab_cases') return execute(['list']);
    if (name==='memory_lab_inspect') {
      sessions.delete(args.project);
      const result=await execute(['inspect','--config',config[args.project],'--mode',args.mode,
        ...(config.output?['--output',config.output]:[])],undefined,{role:args.project,journal:config.journal});
      if (result.status!=='completed') throw Error(result.stage+': '+result.error);
      sessions.set(args.project,result);
      return result;
    }
    const dir=async key=>{
      const latest=sessions.get(key);
      if (!latest) throw Error('Missing current session for '+key);
      const verified=await execute(['review','--session',latest.directory]);
      if (verified.sessionSha256!==latest.sessionSha256) throw Error('Session changed');
      return latest.directory;
    };
    if (name==='memory_lab_evidence') {
      const path=await dir(args.project);
      const {facts,dom,probe,heap}=read(join(path,'session.json'));
      const {exitDiscovery,repairCoverage}=sessions.get(args.project);
      const leads=exitDiscovery?.candidates.slice(0,4).flatMap(c=>c.slots.map((slot,i)=>({
        slot,cycle:c.cycles[i],grade:'candidate',...heap.paths[slot]})));
      return {facts,dom,top:probe?.top??null,reasons:probe?.rank.outcomes??null,coverage:probe?.coverage??null,
        paths:heap?facts.map(f=>({label:f.label,...heap.paths[f.slot]})):null,
        exitDiscovery,repairCoverage,candidatePaths:leads};
    }
    return execute(['compare','--before',await dir('before'),'--after',await dir('after')]);
  }
  let ready=false,initialized=false;
  return async request=>{
    const {method,id,params={}}=request??{};
    const error=(code,message)=>({jsonrpc:'2.0',id:id??null,error:{code,message}});
    const ok=result=>({jsonrpc:'2.0',id,result});
    if (request?.jsonrpc!=='2.0' || typeof method!=='string') return error(-32600,'Invalid Request');
    if (id===undefined) {
      if (method==='notifications/initialized' && initialized) ready=true;
      return;
    }
    if (method==='initialize') {
      initialized=true;
      return ok({protocolVersion:protocol,capabilities:{tools:{}},serverInfo});
    }
    if (method==='ping') return ok({});
    if (!ready) return error(-32002,'Server not initialized');
    if (method==='tools/list') return ok({tools});
    if (method!=='tools/call') return error(-32601,'Method not found');
    if (!tools.some(t=>t.name===params?.name)) return error(-32602,'Unknown tool');
    try {
      const data=await call(params.name,params.arguments??{});
      return ok({content:[{type:'text',text:JSON.stringify(data)}],structuredContent:data});
    } catch (e) {return ok({content:[{type:'text',text:e.message}],isError:true});}
  };
}

if (process.argv[1]===import.meta.filename) {
  const handle=provider(parse(process.argv.slice(2),['before','after','output']));
  const lines=createInterface({input:process.stdin,crlfDelay:Infinity});
  for await (const line of lines) {
    let response;
    try {response=await handle(JSON.parse(line));}
    catch {response={jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}};}
    if (response) process.stdout.write(JSON.stringify(response)+'\n');
  }
}
