import ts from 'typescript';
import { limits, mapEffect } from './project.mjs';

const flag=(node,f)=>!!(ts.getCombinedModifierFlags(node)&f);
const fixed=d=>ts.isVariableDeclarationList(d.parent) && !!(d.parent.flags&ts.NodeFlags.Const);
const unwrap=n=>{
  while(n && (ts.isParenthesizedExpression(n)||ts.isNonNullExpression(n))) n=n.expression;
  return n;
};
const string=n=>n && ts.isStringLiteral(n)?n.text:null;
const add=(v,step)=>v && {...v,flow:[...v.flow,step]};
const isValue=v=>v?.type==='value';
const isRoot=v=>v?.type==='root';

function roots(ctx) {
  const result=new Map();
  for(const f of ctx.files) for(const s of f.statements){
    if(!ts.isVariableStatement(s) || !flag(s,ts.ModifierFlags.Export)) continue;
    for(const d of s.declarationList.declarations){
      const n=unwrap(d.initializer);
      if(!fixed(d) || !ts.isIdentifier(d.name) || !n) continue;
      let storage;
      if(ts.isNewExpression(n) && ts.isIdentifier(n.expression) && !n.arguments?.length &&
        ctx.builtIn(ctx.symbol(n.expression)) && ctx.symbol(n.expression).name===Map.name) storage='native-map';
      if(ts.isObjectLiteralExpression(n) && n.properties.every(p=>ts.isPropertyAssignment(p) &&
        ts.isIdentifier(p.name) && p.initializer.kind===ts.SyntaxKind.NullKeyword)) storage='plain-record';
      if(storage) result.set(ctx.symbol(d.name),{type:'root',storage,flow:[],
        fields:storage==='plain-record'?n.properties.map(p=>p.name.text):[],at:ctx.position(d.name,'alias')});
    }
  }
  return result;
}

// One context-sensitive effect trace per entry, inlining only resolved named functions.
// Abstract values are immutable bindings to this, its closure, or one exported root.
export function trace(ctx,stage,deadline) {
  const globals=roots(ctx);
  const classes=ctx.files.flatMap(f=>f.statements.filter(ts.isClassDeclaration));
  const records=[];
  let visits=0;
  function budget() {
    if(++visits>50000 || Date.now()>deadline || records.length>64) throw new Error('analysis-budget');
  }
  for(const cls of classes) for(const member of cls.members){
    if(flag(member,ts.ModifierFlags.Static)) continue;
    const fn=ts.isPropertyDeclaration(member)?member.initializer:member;
    if(!fn || !(ts.isMethodDeclaration(fn)||ts.isArrowFunction(fn)||ts.isConstructorDeclaration(fn)) || !fn.body) continue;
    const entry=ctx.position(member,'call');
    const pending=new Map();
    const local=[];
    const receiver={type:'value',flow:[entry]};
    function emit(node,val,root,slot,reason,op='unknown') {
      const site=ctx.position(node,op);
      const flow=[...(val?.flow??[entry]),...(root?.flow??[]),site];
      const record={entry,site,flow,root:root?.at??null,storage:root?.storage??null,slot,
        reason,release:null,status:'unknown'};
      local.push(record);
      budget();
      if(local.length>64) throw new Error('analysis-budget');
      return record;
    }
    function weaken(root,why) {
      for(const record of pending.values())
        if(!root || record.root.symbolId===root.at.symbolId) record.reason=why;
    }
    function effect(node,root,slot,v,kind,ambiguous) {
      if(!isRoot(root)) {
        if(isValue(v)) emit(node,v,null,null,'unresolved-owner');
        return;
      }
      if(kind==='read') return;
      if(slot===null || ambiguous || !['store','release'].includes(kind)) {
        const why=ambiguous?'uncertain-path':slot===null?'dynamic-slot':'unresolved-effect';
        weaken(root,why);
        if(isValue(v)) emit(node,v,root,slot,why);
        return;
      }
      const key=JSON.stringify([root.at.symbolId,slot]);
      const prev=pending.get(key);
      if(kind==='release') {
        if(prev && !prev.reason) {
          prev.reason='same-slot-release';
          prev.release=ctx.position(node,'call');
        }
        pending.delete(key);
      } else if(isValue(v)) {
        if(prev) prev.reason='multiple-writes';
        const r=emit(node,v,root,slot,prev?'multiple-writes':null,'field-write');
        pending.set(key,r);
      } else if(prev) prev.reason='unresolved-overwrite';
    }
    function body(fn,env,self,depth,uncertain) {
      budget();
      function value(node) {
        const n=unwrap(node);
        if(!n) return;
        if(n.kind===ts.SyntaxKind.ThisKeyword) return self;
        if(ts.isIdentifier(n)) return env.get(ctx.symbol(n));
        if(ts.isArrowFunction(n) && !ts.isBlock(n.body)) {
          let hit;
          function visit(t) {
            budget();
            if(hit || ts.isFunctionLike(t) || ts.isTypeNode(t)) return;
            if(t.kind===ts.SyntaxKind.ThisKeyword || ts.isIdentifier(t)){
              const v=value(t);
              if(isValue(v)) hit=add(v,ctx.position(t,'capture'));
            } else ts.forEachChild(t,visit);
          }
          visit(n.body);
          return hit;
        }
      }
      function call(n,ambiguous) {
        const callee=unwrap(n.expression);
        const args=n.arguments.map(value);
        const v=args.find(isValue);
        const argRoot=args.find(isRoot);
        const optional=!!(n.flags & ts.NodeFlags.OptionalChain);
        if(ts.isPropertyAccessExpression(callee)){
          const root=value(callee.expression);
          const kind=mapEffect(ctx,callee);
          if(isRoot(root) && root.storage==='native-map'){
            const key=string(n.arguments[0]);
            effect(n,root,key,v,kind,ambiguous||optional);
            return;
          }
          if(isRoot(root)) weaken(root,'unresolved-effect');
          if(kind==='store' && v){
            emit(n,v,null,null,'unresolved-owner');
            return;
          }
        }
        const sym=ts.isIdentifier(callee)?ctx.symbol(callee):null;
        const target=sym?.valueDeclaration;
        if(target && ts.isFunctionDeclaration(target) && target.body && ctx.files.includes(target.getSourceFile())){
          const ok=!optional && !target.asteriskToken && !flag(target,ts.ModifierFlags.Async) &&
            target.parameters.length===args.length && !n.arguments.some(ts.isSpreadElement) &&
            target.parameters.every(p=>ts.isIdentifier(p.name) && !p.initializer && !p.dotDotDotToken);
          if(ok && depth<limits.hops) {
            const next=new Map(globals);
            const edge=ctx.position(callee,'call',target);
            for(const [i,p] of target.parameters.entries()) if(args[i]){
              const ref=ctx.symbol(p.name);
              // Mutable parameters are unsupported even if the eventual write looks direct.
              const forwarded=add(args[i],edge);
              next.set(ref,forwarded);
            }
            body(target,next,null,depth+1,ambiguous);
            return;
          }
          weaken(null,'opaque-helper');
        }
        if(argRoot) weaken(argRoot,'unresolved-effect');
        if(v) emit(n,v,null,null,'unresolved-call');
      }
      function walk(n,ambiguous=false) {
        if(!n) return;
        budget();
        if(ts.isBlock(n)){
          for(const s of n.statements) walk(s,ambiguous);
        } else if(ts.isVariableStatement(n)) {
          for(const d of n.declarationList.declarations){
            walk(d.initializer,ambiguous);
            const v=value(d.initializer);
            if(!v) continue;
            if(ts.isIdentifier(d.name) && fixed(d)){
              env.set(ctx.symbol(d.name),add(v,ctx.position(d.name,'alias')));
            } else if(isValue(v)) emit(d,v,null,null,'mutable-binding');
          }
        } else if(ts.isExpressionStatement(n) || ts.isParenthesizedExpression(n)){
          walk(n.expression,ambiguous);
        } else if(ts.isCallExpression(n)){
          if(ts.isPropertyAccessExpression(n.expression) && ts.isCallExpression(n.expression.expression))
            walk(n.expression.expression,true);
          for(const arg of n.arguments) if(!ts.isFunctionLike(arg)) walk(arg,ambiguous);
          call(n,ambiguous);
        } else if(ts.isBinaryExpression(n) && n.operatorToken.kind===ts.SyntaxKind.EqualsToken){
          const lhs=n.left;
          const v=value(n.right);
          walk(n.right,ambiguous);
          if(ts.isPropertyAccessExpression(lhs)||ts.isElementAccessExpression(lhs)){
            const root=value(lhs.expression);
            const slot=ts.isPropertyAccessExpression(lhs)?lhs.name.text:string(lhs.argumentExpression);
            if(isRoot(root) && root.storage==='plain-record' && root.fields.includes(slot)){
              effect(n,root,slot,v,n.right.kind===ts.SyntaxKind.NullKeyword?'release':'store',ambiguous);
            } else if(isRoot(root)) effect(n,root,null,v,'unknown',ambiguous);
            else if(isValue(v)) emit(n,v,null,null,'unresolved-owner');
          } else if(ts.isIdentifier(lhs)){
            const sym=ctx.symbol(lhs);
            const old=env.get(sym);
            if(old || v) {
              weaken(null,'mutable-binding');
              emit(n,v??old,null,null,'mutable-binding');
              env.delete(sym);
            }
          }
        } else if(ts.isTryStatement(n)){
          walk(n.tryBlock,ambiguous || !!n.catchClause);
          walk(n.catchClause?.block,true);
          walk(n.finallyBlock,ambiguous);
        } else if(ts.isReturnStatement(n)){
          walk(n.expression,ambiguous);
          const v=value(n.expression);
          if(isValue(v)) emit(n,v,null,null,'unresolved-return');
        } else if(!ts.isFunctionLike(n) && !ts.isTypeNode(n)) {
          ts.forEachChild(n,c=>walk(c,true));
        }
      }
      let branching=uncertain || !!fn.asteriskToken || flag(fn,ts.ModifierFlags.Async);
      const boundParameters=new Set(fn.parameters.filter(p=>ts.isIdentifier(p.name)).map(p=>ctx.symbol(p.name)));
      function control(n){
        budget();
        if(ts.isBinaryExpression(n) && ts.isIdentifier(n.left) &&
          n.operatorToken.kind>=ts.SyntaxKind.FirstAssignment && n.operatorToken.kind<=ts.SyntaxKind.LastAssignment &&
          boundParameters.has(ctx.symbol(n.left))) branching=true;
        if(ts.isFunctionLike(n)) return;
        if(ts.isReturnStatement(n)||ts.isThrowStatement(n)||ts.isAwaitExpression(n)||
          ts.isIterationStatement(n,false)||ts.isSwitchStatement(n)||ts.isIfStatement(n)||
          ts.isConditionalExpression(n)||ts.isTryStatement(n) && n.catchClause) branching=true;
        ts.forEachChild(n,control);
      }
      control(fn.body);
      walk(fn.body,branching);
    }
    body(fn,new Map(globals),receiver,0,false);
    for(const r of local){
      if(!ctx.declarationsOK && (!r.reason || r.reason==='same-slot-release')) {
        r.reason='type-errors';
        r.release=null;
      }
      if(r.flow.length>32) throw new Error('flow-budget');
      if(!r.reason) {
        r.reason=classes.length!==1?'unbound-receiver':
          stage.task==='pending'?'legitimate-pending':
          stage.kind==='unknown'||stage.scope!=='ended'||stage.task!=='settled'?'boundary-unknown':
          'module-slot-without-local-release';
        if(r.reason==='module-slot-without-local-release') r.status='possible-escape';
      }
      records.push(r);
    }
  }
  budget();
  return records;
}
