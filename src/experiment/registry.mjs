import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { sha256 } from '../heap-identity.mjs';

// A separate syntax witness, not a change to subscription classification.
// Accept only two occurrences of the registry name: its definition and one
// direct write. Even an additional harmless use or shadow forces abstention.
export function registryHint(path, registry, digest) {
  const raw = readFileSync(path);
  assert.equal(sha256(raw), digest, 'Source changed during scan');
  const unknown = { registry, status: 'unknown', boundary: 'unknown', leakVerdict: null };
  if (!path.endsWith('.ts') || path.endsWith('.d.ts') || registry === 'Map') return unknown;
  const unit = ts.createSourceFile('input.ts', raw.toString('utf8'), ts.ScriptTarget.ESNext, true);
  const names = [], maps = [];
  let dynamic = false;
  function visit(n) {
    if (ts.isIdentifier(n)) {
      if (n.text === registry) names.push(n);
      if (n.text === 'Map') maps.push(n);
      if (n.text === 'eval') dynamic = true;
    }
    if (ts.isWithStatement(n)) dynamic = true;
    ts.forEachChild(n, visit);
  }
  visit(unit);
  if (dynamic || names.length !== 2 || maps.length !== 1) return unknown;
  const [name, use] = names, decl = name.parent, access = use.parent;
  if (!ts.isVariableDeclaration(decl) || decl.name !== name || !decl.initializer ||
      !ts.isNewExpression(decl.initializer) || decl.initializer.expression !== maps[0] ||
      decl.initializer.arguments?.length !== 0 || !(decl.parent.flags & ts.NodeFlags.Const)) return unknown;
  const statement = decl.parent.parent;
  if (!ts.isVariableStatement(statement) || statement.parent !== unit ||
      !statement.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) return unknown;
  if (!ts.isPropertyAccessExpression(access) || access.expression !== use || access.questionDotToken ||
      access.name.text !== 'set') return unknown;
  const call = access.parent;
  if (!ts.isCallExpression(call) || call.questionDotToken || call.arguments.length !== 2 ||
      !ts.isStringLiteral(call.arguments[0]) || call.arguments[1].kind !== ts.SyntaxKind.ThisKeyword ||
      !ts.isExpressionStatement(call.parent)) return unknown;
  const block = call.parent.parent, attempt = block.parent;
  if (!ts.isTryStatement(attempt) || attempt.tryBlock !== block || !attempt.finallyBlock) return unknown;
  const method = attempt.parent.parent;
  if (!method || !ts.isMethodDeclaration(method) || !ts.isIdentifier(method.name) || !ts.isClassDeclaration(method.parent) ||
      method.modifiers?.some(m => m.kind === ts.SyntaxKind.StaticKeyword)) return unknown;
  const pos = unit.getLineAndCharacterOfPosition(call.getStart(unit));
  return { ...unknown, status: 'possible-escape', assumption: 'named registry outlives this method, standard Map',
    method: method.name.text, key: call.arguments[0].text, value: 'this',
    write: { line: pos.line + 1, column: pos.character + 1 } };
}
