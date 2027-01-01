import assert from 'node:assert/strict';
import {join} from 'node:path';
import {ts} from '../../src/build-dependencies.mjs';

// Compile in memory against the accepted discriminated union. No source data
// or generated TypeScript is written to the journal.
export function checkTypes(events){
  const options={strict:true,noEmit:true,skipLibCheck:true,types:[],module:ts.ModuleKind.ESNext,
    moduleResolution:ts.ModuleResolutionKind.Bundler,target:ts.ScriptTarget.ES2022};
  const file=join(import.meta.dirname,'../natural-repairs/typecheck.ts').replaceAll('\\','/');
  const host=ts.createCompilerHost(options),load=host.getSourceFile.bind(host);
  const text="import type {RepairEvent} from './records';\nconst events:RepairEvent[]="+JSON.stringify(events);
  host.getSourceFile=(name,...a)=>name.replaceAll('\\','/')===file?
    ts.createSourceFile(name,text,options.target,true):load(name,...a);
  const program=ts.createProgram([file],options,host);
  assert(program.getSourceFiles().some(v=>v.fileName.endsWith('records.d.ts')));
  assert.deepEqual(ts.getPreEmitDiagnostics(program).map(e=>ts.flattenDiagnosticMessageText(e.messageText,' ')),[]);
}
