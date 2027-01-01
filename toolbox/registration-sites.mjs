import {readFileSync,statSync} from 'node:fs';
import {ts} from '../src/build-dependencies.mjs';
import {hash} from '../src/config.mjs';
import {inside} from './lib.mjs';

const add=/^(?:addEventListener|addListener|on|once|listen|subscribe|register)$/i;
const remove=/^(?:removeEventListener|removeListener|off|unlisten|unsubscribe|unregister)$/i;
const ancestor=(node,test)=>{
  for(let n=node;n;n=n.parent)if(test(n))return n;
};
const member=n=>n&&ts.isPropertyAccessExpression(n)&&n.expression.kind===ts.SyntaxKind.ThisKeyword?
  n.name.text:undefined;
const symbol=n=>n&&ts.isIdentifier(n)?n.text:undefined;
const key=n=>member(n)?'this.'+member(n):symbol(n);

function scan(file,source,definition,event){
  const {line,column}=definition;
  const pos=source.getPositionOfLineAndCharacter(line-1,column-1);
  const token=ts.getTokenAtPosition(source,pos);
  const fn=ancestor(token,ts.isFunctionLike);
  if(!fn)return;
  const parent=fn.parent,scope=ancestor(fn,ts.isClassLike);
  const field=symbol(fn.name??parent.name);
  const binding=ts.isBinaryExpression(parent)&&parent.right===fn?key(parent.left):
    ts.isVariableDeclaration(parent)?symbol(parent.name):
    field&&(ts.isMethodDeclaration(fn)||ts.isPropertyDeclaration(parent))?'this.'+field:undefined;
  const sites={register:[],remove:[]};
  function visit(node){
    if(ts.isCallExpression(node)){
      const callee=node.expression.name?.text??symbol(node.expression);
      const kind=add.test(callee)?'register':remove.test(callee)?'remove':null;
      if(kind&&node.arguments.some(arg=>arg===fn||binding&&key(arg)===binding)){
        const literals=node.arguments.filter(ts.isStringLiteralLike).map(a=>a.text);
        // Enum expressions may not carry the runtime spelling. Only a literal
        // disagreement excludes a call. Ambiguous matches are not selected.
        if(!event||!literals.length||literals.includes(event)){
          const loc=source.getLineAndCharacterOfPosition(node.expression.getStart(source));
          const method=ancestor(node,ts.isMethodDeclaration);
          sites[kind].push({file,line:loc.line+1,column:loc.character+1,callee,
            method:symbol(method?.name),basis:'source-match'});
        }
      }
    }
    if(node!==scope&&ts.isClassLike(node))return;
    ts.forEachChild(node,visit);
  }
  if(binding&&scope)visit(scope);
  else{
    const call=ancestor(parent,ts.isCallExpression);
    if(call)visit(call);
  }
  return {registration:sites.register.length===1?sites.register[0]:null,
    cleanup:sites.remove.length===1?sites.remove[0]:null,
    ambiguous:sites.register.length>1||sites.remove.length>1};
}

// Per-session source maps already constrain the exact file and hash. Never
// scan a patch, diff or foreign source tree. A matched call is a source hint.
export function registrationSites(base){
  const cache=new Map(),sites=new Map();
  return (definition,event)=>{
    if(!base||!definition?.sha256)return;
    const {file,line,column,sha256}=definition,id=JSON.stringify([file,line,column,event,sha256]);
    if(sites.has(id))return sites.get(id);
    sites.set(id,undefined);
    try{
      if(!cache.has(file)){
        const target=inside(base,file);
        if(statSync(target).size>12*1024**2)return;
        const bytes=readFileSync(target);
        if(hash(bytes)!==sha256)return;
        cache.set(file,{sha256,source:ts.createSourceFile(file,bytes.toString(),ts.ScriptTarget.Latest,true)});
      }
      const match=cache.get(file);
      if(match.sha256===sha256)sites.set(id,scan(file,match.source,definition,event));
    }catch{/* Optional hint unavailable. The observed path remains valid. */}
    return sites.get(id);
  };
}
