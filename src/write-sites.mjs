import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { ts } from './build-dependencies.mjs';

const digest = value => createHash('sha256').update(value).digest('hex');
const subscription = /^(?:on[A-Z]\w*|subscribe|addListener|addEventListener|on|once)$/;
const closing = /^(?:dispose|destroy|unsubscribe|disconnect)$/;

// Only a direct lexical reference in an arrow establishes the subscriber identity.
// A different function, a nested callback or a class introduces a separate scope.
function usesThis(node) {
  if (node.kind === ts.SyntaxKind.ThisKeyword) return true;
  if (ts.isFunctionLike(node) || ts.isClassLike(node) || ts.isTypeNode(node)) return false;
  return ts.forEachChild(node, usesThis);
}

// A callback can close over this before super() without evaluating this.
// Reading it eagerly in such a constructor would change the program.
function safeReceiver(node) {
  const ctor = ts.findAncestor(node, ts.isConstructorDeclaration);
  if (!ctor?.parent.heritageClauses?.some(c => c.token === ts.SyntaxKind.ExtendsKeyword)) return true;
  return ctor.body.statements.some(s => s.end <= node.pos && ts.isExpressionStatement(s) &&
    ts.isCallExpression(s.expression) && s.expression.expression.kind === ts.SyntaxKind.SuperKeyword);
}

function safeArrow(arrow, args, index) {
  return !arrow.modifiers?.length && arrow.parameters.every(p => ts.isIdentifier(p.name) &&
    !p.initializer && !p.dotDotDotToken && p.name.text !== 'globalThis') &&
    !args.slice(0, index).some(ts.isSpreadElement);
}

function timerCall(node) {
  if (!ts.isCallExpression(node) || ts.isOptionalChain(node)) return;
  const ref = node.expression;
  const op = ts.isPropertyAccessExpression(ref) ? ref.name.text : ts.isIdentifier(ref) && ref.text;
  if (op !== 'setInterval' && op !== 'setTimeout') return;
  if (ts.isIdentifier(ref)) return { op };
  if (ts.isIdentifier(ref.expression) && ['window','globalThis','self'].includes(ref.expression.text))
    return { op, host:ref.expression.text };
}

// Only expose references already used by this closure, never free globals,
// callback parameters, dynamic this, locals, or values in nested functions.
function captures(fn) {
  if (!fn?.body || !(ts.isArrowFunction(fn) || ts.isFunctionExpression(fn) || ts.isFunctionDeclaration(fn)) ||
      !safeArrow(fn, [], 0) || fn.asteriskToken) return [];
  const first = ts.isBlock(fn.body) && fn.body.statements[0];
  if (first && ts.isExpressionStatement(first) && ts.isStringLiteral(first.expression)) return [];
  const outer = new Set(), own = new Set(fn.parameters.map(p => p.name.text)), used = new Set();
  for (let p = fn.parent; p; p = p.parent) {
    if (ts.isFunctionLike(p)) for (const a of p.parameters) if (ts.isIdentifier(a.name)) outer.add(a.name.text);
    if (ts.isBlock(p) || ts.isSourceFile(p)) {
      for (const s of p.statements) if (ts.isVariableStatement(s)) {
        for (const d of s.declarationList.declarations) if (ts.isIdentifier(d.name)) outer.add(d.name.text);
      }
    }
  }
  function collect(n) {
    if (ts.isFunctionLike(n) || ts.isClassLike(n) || ts.isTypeNode(n)) return;
    if (ts.isVariableDeclaration(n) || ts.isBindingElement(n)) own.add(n.name.text);
    if (n.kind === ts.SyntaxKind.ThisKeyword && ts.isArrowFunction(fn)) used.add('this');
    if (ts.isIdentifier(n) && outer.has(n.text) && n.parent.name !== n) used.add(n.text);
    ts.forEachChild(n, collect);
  }
  collect(fn.body);
  if (own.has('globalThis') || outer.has('globalThis')) return [];
  return [...used].filter(k => !own.has(k) && k !== 'arguments').slice(0, 4);
}

export function markWrites(source, file) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  if (tree.parseDiagnostics.length) throw Error('Cannot instrument ' + file);
  const edits = [], sites = [];
  const sourceHash = digest(source);
  const handlers = new Set();
  const timerFile = /\bset(?:Timeout|Interval)\b/.test(source);
  function collectTimers(node) {
    if (timerCall(node)) {
      const fn = node.arguments[0];
      if (fn && ts.isIdentifier(fn)) handlers.add(fn.text);
      if (fn && ts.isPropertyAccessExpression(fn)) handlers.add(fn.name.text);
    }
    ts.forEachChild(node, collectTimers);
  }
  if (timerFile) collectTimers(tree);
  function site(node, op, binding = false) {
    const start = node.getStart(tree), end = node.end;
    const { line, character } = tree.getLineAndCharacterOfPosition(start);
    const id = digest(JSON.stringify([file, sourceHash, start, end, op])).slice(0, 24);
    const owner = ts.findAncestor(node, ts.isClassLike);
    const method = ts.findAncestor(node, n => ts.isMethodDeclaration(n) || ts.isConstructorDeclaration(n));
    const symbol = [owner?.name?.text, method && (ts.isConstructorDeclaration(method) ? 'constructor' : method.name.getText(tree))].filter(Boolean).join('.');
    const expression = ts.isCallExpression(node) ? node.expression.getText(tree) : op;
    const access = /^[\w$.#]{1,120}$/.test(expression) ? expression : op;
    sites.push({ id, file, sourceHash, start, end, line: line + 1, column: character + 1, op, symbol, access,
      ...(binding && { binding: 'lexical-this' }) });
    return id;
  }
  function guard(fn, id, expression) {
    const pos = fn.body.getStart(tree);
    const first = 'if(globalThis.__mlPrepare.check("' + id + '"))return ' + expression + ';';
    if (ts.isBlock(fn.body)) edits.push([pos + 1, pos + 1, first]);
    else {
      edits.push([pos, pos, '{' + first + 'return (']);
      edits.push([fn.body.end, fn.body.end, ');}']);
    }
  }
  function markCapture(fn, id) {
    const names = captures(fn);
    if (!names.length) return;
    id ??= site(fn,'capture');
    sites.at(-1).captures = names;
    guard(fn,id,'[' + names.join(',') + ']');
  }
  function visit(node) {
    const timer = timerFile && timerCall(node);
    if (timer) {
      const {op,host} = timer, expr = node.expression, id = site(node,op);
      markCapture(node.arguments[0],id);
      edits.push([expr.getStart(tree),expr.end,'globalThis.__mlPrepare.timer(' +
        (host || 'void 0') + ',' + (host ? 'null' : op) + ',"' + op + '","' + id + '")']);
    }
    if (timerFile && (ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isFunctionDeclaration(node))) {
      const parent = node.parent;
      const name = ts.isFunctionDeclaration(node) ? node.name?.text :
        ts.isVariableDeclaration(parent) || ts.isPropertyDeclaration(parent) ? parent.name.text :
        ts.isBinaryExpression(parent) && parent.right === node ? parent.left.name?.text : null;
      if (ts.isReturnStatement(parent) || handlers.has(name)) markCapture(node);
    }
    if (ts.isMethodDeclaration(node) && node.body && ts.isIdentifier(node.name) && closing.test(node.name.text)) {
      const pos = node.body.getStart(tree) + 1;
      edits.push([pos, pos, 'globalThis.__mlWrites?.closing(this,"' + site(node.name, node.name.text) + '");']);
    }
    if (ts.isCallExpression(node) && !ts.isOptionalChain(node) && ts.isPropertyAccessExpression(node.expression)) {
      const access = node.expression, receiver = access.expression;
      const op = access.name.text;
      const index = op === 'addEventListener' || op === 'addListener' || op === 'on' || op === 'once' ? 1 : 0;
      const cb = node.arguments[index];
      const listen = subscription.test(op) && cb && ts.isArrowFunction(cb) && usesThis(cb.body) &&
        safeReceiver(node) && safeArrow(cb, node.arguments, index);
      const set = (op === 'set' && node.arguments.length >= 2) || (op === 'add' && node.arguments.length === 1);
      if ((set || listen) && !ts.isOptionalChain(access) && receiver.kind !== ts.SyntaxKind.SuperKeyword && ts.isIdentifier(access.name)) {
        const self = listen || (ts.isPropertyAccessExpression(receiver) && receiver.expression.kind === ts.SyntaxKind.ThisKeyword);
        const start = receiver.getStart(tree);
        const id = site(node, op, listen);
        let extra = '';
        if (listen) {
          // The original arrow is the only function passed to the app. A
          // synchronous identity read returns before any application statement.
          guard(cb,id,'this');
          extra = ',true';
        } else if (self && ts.isPrivateIdentifier(receiver.name)) {
          // Re-read the actual field, including after a collection swap.
          // A private method is shared by the class and unbound. No getter,
          // captured instance, new public property or prototype patch.
          const cls = ts.findAncestor(node, ts.isClassLike);
          const name = receiver.name.text;
          const declared = cls?.members.some(m => ts.isPropertyDeclaration(m) && m.name?.text === name &&
            !m.modifiers?.some(mod => mod.kind === ts.SyntaxKind.StaticKeyword));
          if (declared) {
            const reader = '#mlRead' + id;
            const pos = cls.members.pos;
            edits.push([pos, pos, reader + '(){return this.' + name + ';}']);
            extra = ',false,this.' + reader + ',"' + name + '"';
          }
        }
        if (op === 'set') markCapture(node.arguments[1],id);
        edits.push([start, start, 'globalThis.__mlPrepare(']);
        edits.push([receiver.end, access.end, ',"' + op + '","' + id + '",' + (self ? 'this' : 'null') + ',' + index + extra + ')']);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  let code = '', cursor = 0;
  for (const [start, end, value] of edits.sort((a, b) => a[0] - b[0])) {
    if (start < cursor) throw Error('Overlapping instrumentation in ' + file);
    code += source.slice(cursor, start) + value;
    cursor = end;
  }
  return { code: code + source.slice(cursor), sites };
}

// Look up the method before evaluating arguments. Keep the receiver, result,
// exceptions and actual callback unchanged. No callback is wrapped here.
function makePrepare() {
  let frame, request;
  function read(fn, site) {
    if (request || !Function.prototype.toString.call(fn).includes(site)) return;
    request = { site, checked: false };
    try {
      const receiver = Reflect.apply(fn, undefined, []);
      if (request.checked) return receiver;
    } finally { request = undefined; }
  }
  function prepare(receiver, op, site, self, index, binding, reader, field) {
    const fn = receiver[op];
    return function (...args) {
      const observer = globalThis.__mlWrites;
      if (!observer) return Reflect.apply(fn, receiver, args);
      if (binding) {
        const previous = frame;
        const call = frame = { receiver, callback: args[index], stored: null };
        let result;
        try { result = Reflect.apply(fn, receiver, args); }
        finally { frame = previous; }
        observer.write(receiver, op, site, self, args, index, result, { read, stored: call.stored });
        return result;
      }
      const result = Reflect.apply(fn, receiver, args);
      const seq = observer.write(receiver, op, site, self, args, index, result, reader && { reader, field });
      if (seq && frame && self === frame.receiver && args[op === 'set' ? 1 : 0] === frame.callback) {
        frame.stored = frame.stored === null ? seq : 'ambiguous';
      }
      return result;
    };
  }
  prepare.check = site => {
    if (request && request.site === site) return request.checked = true;
    return false;
  };
  function readCapture(fn) {
    if (globalThis.__mlPrepare !== prepare) return;
    // Only a generated guard immediately after a simple argument list can
    // run. In particular a guard inside a nested callback is not enough.
    const match = /^(?:function\s*[\w$]*\s*\([\w\s$,]*\)|(?:\([\w\s$,]*\)|[\w$]+)\s*=>)\s*\{\s*if\s*\(\s*globalThis\.__mlPrepare\.check\("([a-f0-9]{24})"\)\s*\)\s*return\s*\[/.exec(Function.prototype.toString.call(fn));
    if (!match) return;
    const values = read(fn, match[1]);
    if (Array.isArray(values)) return { site: match[1], values };
  }
  prepare.timer = (host, fn, op, site) => {
    if (host !== undefined) fn = host[op];
    return function (...args) {
      const timers = globalThis.__mlWrites?.timers;
      return timers ? timers.schedule(host,fn,op,site,args,readCapture) : Reflect.apply(fn,host,args);
    };
  };
  return prepare;
}

export function writePlugin(root, registry) {
  return { name: 'memory-lab-write-sites', setup(build) {
    build.initialOptions.banner = { js: 'globalThis.__mlPrepare = (' + makePrepare.toString() + ')();' };
    build.onLoad({ filter: /\.[jt]sx?$/ }, ({ path }) => {
      const file = relative(resolve(root), path).replaceAll('\\', '/');
      if (file.startsWith('../') || file.endsWith('.d.ts')) return;
      const source = readFileSync(path, 'utf8');
      if (!/\.(?:set|add|on\w*|subscribe|addListener|addEventListener)\b|\b(?:setInterval|setTimeout|dispose|destroy|unsubscribe|disconnect)\s*\(/.test(source)) return;
      const { code, sites } = markWrites(source, file);
      if (!sites.length) return;
      registry.push(...sites);
      return { contents: code, loader: file.split('.').at(-1) };
    });
  } };
}

// Match only the small set of actually used sites. An ID alone or a line
// number guessed from a stack is insufficient to establish provenance.
export function verifyWrites(journal, sites, bundle, readSource) {
  const wanted = new Set(), sources = {}, checked = new Map();
  for (const timer of journal.timers?.rows ?? []) {
    wanted.add(timer.site);
    for (const step of timer.registered?.path ?? []) if (step.capture) wanted.add(step.capture);
  }
  for (const row of journal.rows) {
    for (const item of [row, ...row.links]) {
      if (item.site) wanted.add(item.site);
      if (item.storage) wanted.add(item.storage.site);
      for (const end of Object.values(item.ends)) wanted.add(end.site);
    }
  }
  const registry = new Map(sites.map(s => [s.id, s]));
  if (registry.size !== sites.length) throw Error('ambiguous-write-registry');
  for (const id of wanted) {
    const site = registry.get(id);
    if (!site || !bundle.includes(id)) continue;
    if (!checked.has(site.file)) {
      const source = readSource(site.file);
      if (digest(source) !== site.sourceHash) continue;
      checked.set(site.file, markWrites(source, site.file).sites);
    }
    const original = checked.get(site.file).find(s => s.id === id);
    if (original && JSON.stringify(site) === JSON.stringify(original)) sources[id] = original;
  }
  return sources;
}
