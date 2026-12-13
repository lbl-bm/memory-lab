import ts from 'typescript';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { sha256 } from '../heap-identity.mjs';

// Work on one syntax tree. Never resolve imports, execute code or consult a heap.
export function scan(source, filename) {
  const ext = extname(filename);
  assert.ok(['.js', '.mjs', '.ts'].includes(ext), 'Expected a local JS or TS source');
  const name = 'input' + ext;
  const options = { noLib: true, noResolve: true, allowJs: true, checkJs: true, target: ts.ScriptTarget.ESNext };
  const unit = ts.createSourceFile(name, source, options.target, true);
  const host = { ...ts.createCompilerHost(options), getCurrentDirectory: () => '',
    getSourceFile: n => n === name ? unit : undefined, fileExists: n => n === name,
    readFile: n => n === name ? source : undefined };
  const program = ts.createProgram([name], options, host);
  assert.equal(program.getSyntacticDiagnostics(unit).length, 0, 'Syntax error');
  const checker = program.getTypeChecker();
  const calls = [], refs = new Map();
  function visit(node) {
    if (ts.isIdentifier(node)) {
      const symbol = checker.getSymbolAtLocation(node);
      if (symbol) {
        if (!refs.has(symbol)) refs.set(symbol, []);
        refs.get(symbol).push(node);
      }
    }
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === 'subscribe') calls.push(node);
    ts.forEachChild(node, visit);
  }
  visit(unit);
  const where = node => {
    const pos = unit.getLineAndCharacterOfPosition(node.getStart(unit));
    return { line: pos.line + 1, column: pos.character + 1 };
  };
  function classify(call) {
    const decl = call.parent;
    if (ts.isReturnStatement(decl)) return { reason: 'returned-to-caller' };
    if (!ts.isVariableDeclaration(decl) || !ts.isIdentifier(decl.name) ||
        !(decl.parent.flags & ts.NodeFlags.Const) || call.questionDotToken ||
        call.expression.questionDotToken) return { reason: 'unsupported-binding' };
    const stmt = decl.parent.parent, block = stmt.parent;
    if (!ts.isVariableStatement(stmt) || !ts.isBlock(block) || !ts.isFunctionLike(block.parent) ||
        decl.parent.declarations.length !== 1 || !ts.isIdentifier(call.expression.expression))
      return { reason: 'outside-local-model' };
    const symbol = checker.getSymbolAtLocation(decl.name);
    if (!symbol || symbol.declarations?.length !== 1) return { reason: 'unresolved-symbol' };
    const uses = refs.get(symbol)?.filter(n => n !== decl.name);
    if (!uses) return { reason: 'unresolved-symbol' };
    // Shorthand properties may have a property symbol instead of the local
    // variable symbol. Resolve their value explicitly before inferring no uses.
    if (shorthand.has(symbol) || dynamicScope) return { reason: 'possible-escape-or-dynamic-scope' };
    if (!uses.length) return { status: 'suspect', reason: 'no-local-handle-use' };
    const next = block.statements[block.statements.indexOf(stmt) + 1];
    const release = next && ts.isTryStatement(next) ? next.finallyBlock?.statements[0] : next;
    if (release && ts.isExpressionStatement(release) && uses.length === 1) {
      const expr = release.expression;
      if (ts.isCallExpression(expr) && !expr.questionDotToken && expr.arguments.length === 0 &&
          ts.isPropertyAccessExpression(expr.expression) && !expr.expression.questionDotToken &&
          expr.expression.name.text === 'unsubscribe' && expr.expression.expression === uses[0])
        return { status: 'paired', reason: next === release ? 'adjacent-call' : 'finally-first-call',
          release: where(expr) };
    }
    return { reason: 'conditional-or-escaped' };
  }
  const shorthand = new Set();
  let dynamicScope = false;
  function escapes(node) {
    if (ts.isShorthandPropertyAssignment(node)) shorthand.add(checker.getShorthandAssignmentValueSymbol(node));
    if (ts.isWithStatement(node) || ts.isCallExpression(node) && ts.isIdentifier(node.expression) &&
        node.expression.text === 'eval') dynamicScope = true;
    ts.forEachChild(node, escapes);
  }
  escapes(unit);
  return calls.map(call => {
    let fn = call.parent;
    while (fn && !ts.isFunctionLike(fn)) fn = fn.parent;
    return { function: fn?.name?.getText(unit) ?? null, acquire: where(call), status: 'unknown', ...classify(call) };
  });
}

export function inspectSource(path) {
  const raw = readFileSync(path);
  const findings = scan(raw.toString('utf8'), basename(path));
  return { schemaVersion: '1.0.0', status: findings.length ? 'completed' : 'abstain',
    mode: 'static-only', compiler: ts.version, file: basename(path), sha256: sha256(raw),
    findings, integrated: false, leakVerdict: null };
}
