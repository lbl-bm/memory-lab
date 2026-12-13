import assert from 'node:assert/strict';
import ts from 'typescript';
import { dirname, join, posix } from 'node:path';
import { sha256 } from '../../src/heap-identity.mjs';
import { digest } from '../../src/experiment/protocol.mjs';

export const limits = Object.freeze({ hops: 6, files: 12, ms: 15000 });
export const exact = (v, keys) => assert.deepEqual(Object.keys(v).sort(), keys.split(' ').sort());
export const unknown = { kind:'unknown', scope:'unknown', task:'unknown', durationMs:null, settleMs:null };

export function common(input) {
  exact(input,'sources stage');
  const { sources, stage } = input;
  exact(stage,'kind scope task durationMs settleMs');
  assert.ok(['unknown','observed-boundary','explicit-protocol'].includes(stage.kind));
  assert.ok(['unknown','ended','active'].includes(stage.scope));
  assert.ok(['unknown','settled','pending','timeout'].includes(stage.task));
  for (const t of [stage.durationMs, stage.settleMs])
    assert.ok(t === null || (Number.isSafeInteger(t) && t >= 0));
  assert.ok(Array.isArray(sources) && sources.length && sources.length <= limits.files);
  assert.ok(new Set(sources.map(s=>s.path)).size === sources.length);
  let size=0;
  const files=sources.map(s=>{
    exact(s,'path text');
    assert.match(s.path,/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.ts$/);
    assert.equal(typeof s.text,'string');
    size+=Buffer.byteLength(s.text);
    assert.ok(size<=262144);
    return {path:s.path,fileSha256:sha256(s.text)};
  });
  return {files,stage};
}

// Resolve only the provided virtual modules and TypeScript's own default libraries.
export function project(input) {
  const info=common(input);
  const base='/slice/';
  const options={target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.ESNext,
    moduleResolution:ts.ModuleResolutionKind.Bundler,types:[],strict:true,lib:['lib.es2023.d.ts'],
    skipLibCheck:true,noEmit:true};
  const src=new Map(input.sources.map(s=>[base+s.path,s.text]));
  const host=ts.createCompilerHost(options);
  const lib=dirname(ts.getDefaultLibFilePath(options));
  const original=host.readFile;
  const standard=name=>dirname(name)===lib && /^lib\.[\w.]+\.d\.ts$/.test(posix.basename(name));
  host.getCurrentDirectory=()=>base;
  host.readFile=n=>src.get(n) ?? (standard(n)?original(n):undefined);
  host.fileExists=n=>src.has(n) || standard(n) && ts.sys.fileExists(n);
  host.getSourceFile=(n,target)=>{
    const text=host.readFile(n);
    return text===undefined?undefined:ts.createSourceFile(n,text,target,true);
  };
  const external=new Set();
  host.resolveModuleNameLiterals=(refs,from)=>refs.map(({text})=>{
    const path=join(dirname(from),text.replace(/\.(ts|js)$/,'')+'.ts');
    if(text.startsWith('.') && src.has(path))
      return {resolvedModule:{resolvedFileName:path,extension:ts.Extension.Ts}};
    external.add(text);
    return {};
  });
  const program=ts.createProgram([...src.keys()],options,host);
  assert.equal(program.getSyntacticDiagnostics().length,0,'Invalid syntax');
  const checker=program.getTypeChecker();
  const files=[...src.keys()].map(n=>program.getSourceFile(n));
  const symbol=node=>{
    const s=checker.getSymbolAtLocation(node);
    return s && s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s;
  };
  const builtIn=s=>s?.declarations?.length>0 && s.declarations.every(d=>program.isSourceFileDefaultLibrary(d.getSourceFile()));
  const ids=new Map(files.map((f,i)=>[f,info.files[i].fileSha256]));
  function position(n,op,decl=n) {
    const f=n.getSourceFile();
    const {line,character}=f.getLineAndCharacterOfPosition(n.getStart());
    const ref=decl.getSourceFile();
    const id=digest([ref.fileName.slice(base.length),ids.get(ref),decl.getStart(),decl.kind]);
    return {fileSha256:ids.get(f),symbolId:id,line:line+1,column:character+1,op};
  }
  const errors=program.getSemanticDiagnostics().filter(d=>d.category===ts.DiagnosticCategory.Error);
  return {files,symbol,builtIn,position,info,external:external.size,
    errors:errors.length, declarationsOK:errors.length===0};
}

// Learn single-key effects from native behavior on inert values, never project methods.
// Compare an absent and a present key. Bulk clears must not count as exact releases.
function classify(fn) {
  const key={},old={},value={},other={},peer={};
  try {
    const empty=new Map([[other,peer]]);
    const seeded=new Map([[key,old],[other,peer]]);
    for(const m of [empty,seeded]) Reflect.apply(fn,m,[key,value]);
    if(empty.get(other)!==peer || seeded.get(other)!==peer) return 'bulk';
    if(empty.get(key)===value && seeded.get(key)===value) return 'store';
    if(!empty.has(key) && !seeded.has(key)) return 'release';
    if(!empty.has(key) && seeded.get(key)===old) return 'read';
  } catch { /* no project code or user callbacks are invoked */ }
  return 'unknown';
}
const effects=new Map();
for(const [k,d] of Object.entries(Object.getOwnPropertyDescriptors(Map.prototype))){
  if(typeof d.value==='function' && d.value!==Map) effects.set(k,classify(d.value));
}
export function mapEffect(ctx,access) {
  if (!ts.isPropertyAccessExpression(access) || !ctx.builtIn(ctx.symbol(access.name))) return 'unknown';
  const declarations=ctx.symbol(access.name).declarations;
  if(!declarations.every(d=>ts.isInterfaceDeclaration(d.parent) && d.parent.name.text===Map.name)) return 'unknown';
  return effects.get(access.name.text) ?? 'unknown';
}
