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

export function markWrites(source, file) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  if (tree.parseDiagnostics.length) throw Error('Cannot instrument ' + file);
  const edits = [], sites = [];
  const sourceHash = digest(source);
  function site(node, op) {
    const start = node.getStart(tree), end = node.end;
    const { line, character } = tree.getLineAndCharacterOfPosition(start);
    const id = digest(JSON.stringify([file, sourceHash, start, end, op])).slice(0, 24);
    const owner = ts.findAncestor(node, ts.isClassLike);
    const method = ts.findAncestor(node, n => ts.isMethodDeclaration(n) || ts.isConstructorDeclaration(n));
    const symbol = [owner?.name?.text, method && (ts.isConstructorDeclaration(method) ? 'constructor' : method.name.getText(tree))].filter(Boolean).join('.');
    const expression = ts.isCallExpression(node) ? node.expression.getText(tree) : op;
    const access = /^[\w$.]{1,120}$/.test(expression) ? expression : op;
    sites.push({ id, file, sourceHash, start, end, line: line + 1, column: character + 1, op, symbol, access });
    return id;
  }
  function visit(node) {
    if (ts.isMethodDeclaration(node) && node.body && ts.isIdentifier(node.name) && closing.test(node.name.text)) {
      const pos = node.body.getStart(tree) + 1;
      edits.push([pos, pos, 'globalThis.__mlWrites?.closing(this,"' + site(node.name, node.name.text) + '");']);
    }
    if (ts.isCallExpression(node) && !ts.isOptionalChain(node) && ts.isPropertyAccessExpression(node.expression)) {
      const access = node.expression, receiver = access.expression;
      const op = access.name.text;
      const index = op === 'addEventListener' || op === 'addListener' || op === 'on' || op === 'once' ? 1 : 0;
      const cb = node.arguments[index];
      const listen = subscription.test(op) && cb && ts.isArrowFunction(cb) && usesThis(cb.body) && safeReceiver(node);
      const set = (op === 'set' && node.arguments.length >= 2) || (op === 'add' && node.arguments.length === 1);
      if ((set || listen) && !ts.isOptionalChain(access) && receiver.kind !== ts.SyntaxKind.SuperKeyword && ts.isIdentifier(access.name)) {
        const self = listen || (ts.isPropertyAccessExpression(receiver) && receiver.expression.kind === ts.SyntaxKind.ThisKeyword);
        const start = receiver.getStart(tree);
        edits.push([start, start, 'globalThis.__mlPrepare(']);
        edits.push([receiver.end, access.end, ',"' + op + '","' + site(node, op) + '",' + (self ? 'this' : 'null') + ',' + index + ')']);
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
function prepare(receiver, op, site, self, index) {
  const fn = receiver[op];
  return function (...args) {
    const result = Reflect.apply(fn, receiver, args);
    globalThis.__mlWrites?.write(receiver, op, site, self, args, index, result);
    return result;
  };
}

export function writePlugin(root, registry) {
  return { name: 'memory-lab-write-sites', setup(build) {
    build.initialOptions.banner = { js: 'globalThis.__mlPrepare = ' + prepare.toString() + ';' };
    build.onLoad({ filter: /\.[jt]sx?$/ }, ({ path }) => {
      const file = relative(resolve(root), path).replaceAll('\\', '/');
      if (file.startsWith('../') || file.endsWith('.d.ts')) return;
      const source = readFileSync(path, 'utf8');
      if (!/\.(?:set|add|on\w*|subscribe|addListener|addEventListener)\b|\b(?:dispose|destroy|unsubscribe|disconnect)\s*\(/.test(source)) return;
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
  for (const row of journal.rows) {
    for (const item of [row, ...row.links]) {
      if (item.site) wanted.add(item.site);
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
