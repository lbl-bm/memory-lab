// Evaluator only. Application names, expectations and source keys never enter the probe.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, join, basename, relative } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { hash } from '../../src/config.mjs';
import { assessOwnership, projection } from '../../src/ownership-report.mjs';
import { markWrites } from '../../src/write-sites.mjs';
import { checkChain } from '../decision/vscode-addon/evaluator/check-chain.mjs';

const [baseline, current, cache, output] = process.argv.slice(2);
const read = f => JSON.parse(readFileSync(f));
const load = f => read(new URL(f, import.meta.url));
const version = load('runtime.json');
const h = load('../probe-evidence/evaluator/key.json');
const vs = load('../decision/vscode-addon/evaluator/key.json').cases.find(c => c.id === 'VS02');
const actionHash = load('../probe-evidence/h01.json').scriptSha;
const digest = file => hash(readFileSync(file));
const expectedPhases = ['warmup', 'return-1', 'return-2', 'return-3'];
const median = values => [...values].sort((a,b) => a-b)[1];
const normalized = obj => JSON.parse(JSON.stringify(obj));
const registry = load('cases.json');
const sourceDigest = (revision, file) => hash(execFileSync('git', ['show', revision + ':' + file], { windowsHide: true }));
const lfHash = path => hash(readFileSync(path, 'utf8').replaceAll('\r\n','\n'));
const archived = async name => {
  const file = 'src/' + name + '.mjs';
  const local = join(baseline,file);
  assert.equal(lfHash(local),sourceDigest(registry.baseline,file));
  return import(pathToFileURL(local).href);
};
const cli = import.meta.filename === process.argv[1];
const legacy = cli && { ...await archived('ownership-report'), ...await archived('write-sites'), parsed:new Map() };
const updated = { assessOwnership, projection, markWrites, parsed:new Map() };
function verifyArchive(root, revision, files) {
  for (const [file, sha] of Object.entries(files)) {
    const path = resolve(root, file);
    assert.ok(!relative(root, path).startsWith('..'));
    assert.equal(digest(path), sha);
    assert.equal(lfHash(path), sourceDigest(revision, file), file);
  }
}

// Each ablation is independent. Do not change or replace scored receipts.
function ablate(journal, facts, sources, label) {
  const variants = [
    l => { l.proof.final.member = 'other'; },
    l => { l.proof.final.container = 'other'; },
    l => { l.proof.final.receiver = 'other'; },
    l => { delete l.proof.watch; },
    (l,s) => { delete s[l.site]; },
    (l,s,f) => { f.ended = false; },
  ];
  if (journal.rows.find(r => r.label === label).links.some(l => l.storage)) variants.push(
    l => { l.storage.ids.value = 'other'; },
    l => { l.storage.ids.parent = 'other'; },
    l => { l.proof.final.related.objectId = 'other'; },
    (l,s) => { delete s[l.storage.site]; },
  );
  for (const change of variants) {
    const [j,s,f] = structuredClone([journal,sources,facts]);
    const target = j.rows.find(r => r.label === label);
    change(target.links.find(l => l.kind === 'subscription'), s, f.find(r => r.label === label));
    const p = assessOwnership(j,s,f);
    assert.equal(p.outcomes.find(r => r.label === label).status, 'insufficient-evidence');
    assert.ok(!p.top.some(g => g.instances.some(i => i.label === label)));
  }
  return variants.length;
}
function validateLocations(sources, src, {parsed, markWrites}) {
  for (const [id, site] of Object.entries(sources)) {
    const file = resolve(src, site.file);
    assert.ok(!relative(src, file).startsWith('..'));
    if (!parsed.has(file)) parsed.set(file, markWrites(readFileSync(file, 'utf8'), site.file).sites);
    assert.deepEqual(parsed.get(file).find(s => s.id === id), site, 'source mismatch ' + site.file);
  }
}
function validateReport(journal, facts, sources, counts, report, budget, ranking, src, base) {
  const api = base ? legacy : updated;
  assert.equal(journal.errors, 0);
  assert.equal(journal.at, 'followup');
  validateLocations(sources, src, api);
  assert.deepEqual(api.projection(counts, report, journal), budget);
  assert.deepEqual(normalized(api.assessOwnership(journal, sources, facts)), ranking);
  assert.ok(ranking.top.length <= 3);
  const retired = new Set(facts.filter(f => f.role === 'retired' && f.ended).map(f => f.label));
  assert.ok(ranking.top.every(c => c.instances.every(i => retired.has(i.label))));
  assert.equal(new Set(journal.rows.map(r => r.identity)).size, facts.length);
}
function reviewH01(root, base, cache) {
  const trials = [];
  for (const side of ['before', 'fixed']) {
    const dir = join(root, side);
    const sums = new Map(readFileSync(join(dir,'SHA256SUMS'),'utf8').trim().split(/\r?\n/).map(line => {
      const [sha, file] = line.split('  ');
      assert.ok(file === '../editor-trial.mjs' || /^[\w-]+\.json$/.test(file));
      assert.equal(digest(join(dir,file)), sha);
      return [file, sha];
    }));
    const get = name => {
      assert.ok(sums.has(name + '.json'));
      return read(join(dir, name + '.json'));
    };
    const frozen = get('frozen');
    assert.equal(sums.size,14);
    assert.equal(frozen.scriptSha, actionHash);
    assert.equal(frozen.node, 'v' + version.node);
    assert.deepEqual(frozen.order, ['off-1','off-2','off-3','on-1','on-2','on-3']);
    assert.deepEqual(frozen.phases, expectedPhases);
    assert.deepEqual([frozen.uiTimeout,frozen.sessionTimeout,frozen.settleMs,frozen.followupDelayMs], [10000,120000,250,1000]);
    if (side === 'before') verifyArchive(root, read(join(root, 'run.json')).revision, frozen.tools);
    else assert.deepEqual(frozen.tools, read(join(root,'before/frozen.json')).tools);
    const src = resolve(cache, side === 'before' ? 'sealed-old' : 'sealed-fixed', 'handsontable/src');
    for (const name of frozen.order) {
      const r = get(name), m = r.measurement, old = side === 'before';
      assert.equal(r.name,name);
      assert.equal(r.version,frozen.version);
      assert.equal(r.probe, name.startsWith('on-'));
      assert.equal(r.status, 'completed');
      assert.equal(r.scriptSha, actionHash);
      assert.equal(r.browser.version, version.chrome);
      assert.ok(r.elapsedMs <= 120000 && r.browser.fresh && r.browser.chromiumSandbox);
      assert.deepEqual([r.pageErrors,r.consoleErrors,r.blocked], [[],[],[]]);
      assert.deepEqual(r.samples.map(s => s.phase), [...expectedPhases,'followup']);
      assert.deepEqual(r.rounds.map(s => s.phase),expectedPhases);
      assert.ok(r.samples.every(s => s.forcedGC));
      assert.equal(r.reopen.phase,'reopen');
      for (const t of [...r.rounds,r.reopen]) {
        assert.ok(t.returned.peerLive && t.returned.lastClose.destroyed && t.returned.lastClose.detached);
        assert.ok([t.tempEdit,t.peerEdit,t.restored].every(e => e.modelAndCellMatched && e.editorFocused));
      }
      const facts = m.facts.map(({objectId,...other}) => other);
      const live = facts.filter(f => f.role === 'companion');
      const ended = facts.filter(f => f.role === 'retired');
      assert.ok(live.length === 7 && live.every(f => f.alive && !f.ended));
      assert.ok(ended.length === 21 && ended.every(f => f.ended));
      assert.equal(ended.filter(f => f.alive).length, old ? 18 : 0);
      const row = { side, on: r.probe, repeat: Number(name.at(-1)), ms: r.elapsedMs,
        actions: hash(JSON.stringify([r.bundles['/host.js'],r.rounds,r.reopen])), facts: hash(JSON.stringify(facts)),
        remaining: ended.filter(f => f.label.endsWith('.grid') && f.alive).length };
      assert.equal(row.remaining, old ? 3 : 0);
      trials.push(row);
      if (!r.probe) continue;
      const v = get(name + '-verification'), p = get(name + '-prediction');
      row.used = v.budget.used;
      row.drops = m.report.coverage.dropped;
      row.candidates = p.top.length;
      row.subscriptions = expectedPhases.slice(1).map(phase => {
        const {writes,unverified} = m.counts[phase];
        return [writes.subscription.received, writes.subscription.kept, unverified?.subscription?.dropped ?? 0];
      });
      row.rejected = 0;
      validateReport(m.journal,m.facts,v.sources,m.counts,m.report,v.budget,p,src,base);
      if (base) continue;
      const manager = phase => m.journal.rows.find(t => t.label === phase + '.themeManager');
      const sibling = manager('companion').links.find(l => l.kind === 'subscription');
      assert.equal(sibling.after, 'present');
      if (!old) assert.deepEqual(p.top, []);
      row.proofs = [];
      for (const phase of expectedPhases.slice(1)) {
        const target = manager(phase), label = target.label;
        const edge = target.links.find(l => l.kind === 'subscription' && l.storage);
        const grid = m.journal.rows.find(r => r.label === phase + '.grid');
        assert.equal(grid.alive, old);
        assert.deepEqual(edge.proof.watch.related, {field:'hot',identity:grid.identity,objectId:grid.objectId});
        const point = p.outcomes.find(o => o.label === label);
        assert.equal(target.alive, old);
        assert.equal(point.status, old ? 'retained' : 'released');
        assert.ok(point.targetEnd && target.ends.target.phase === phase);
        assert.equal(edge.storage.ids.owner, sibling.storage.ids.owner);
        assert.notEqual(edge.ids.value, sibling.ids.value);
        assert.equal(edge.after, old ? 'present' : 'member-collected');
        if (old) {
          assert.deepEqual(edge.proof.final,edge.proof.watch);
          row.rejected += ablate(m.journal,m.facts,v.sources,label);
          const pair = [v.sources[edge.site], v.sources[edge.storage.site]];
          for (const [i,k] of h.beforeSites.entries()) {
            assert.equal('handsontable/src/' + pair[i].file, k.file);
            assert.equal(pair[i].line,k.line);
            assert.equal(pair[i].op,k.operation);
          }
          const rank = p.top.findIndex(g => g.site === edge.site && g.holdingSite === edge.storage.site &&
            g.instances.some(i => i.label === label && i.identity === target.identity && i.member === edge.ids.value));
          assert.ok(rank >= 0 && rank < 3);
          row.rank = rank + 1;
        }
        row.proofs.push({ grid: grid.identity, id: target.identity, member: edge.ids.value,
          holder: edge.storage.ids.owner, after: edge.after });
      }
      assert.equal(new Set(row.proofs.map(t => t.member)).size, 3);
    }
  }
  return trials;
}
function reviewVS(root, run, base) {
  const all = read(run.vs02);
  assert.equal(run.vs02Exit, 0);
  assert.deepEqual(all.runtime, {node:version.node,pnpm:version.pnpm,chrome:version.chrome,platform:'win32'});
  assert.equal(all.head,run.launch ?? run.host);
  assert.deepEqual(all.policy,load('../decision/cases.json').browser);
  assert.deepEqual(all.manifest,load('../decision/vscode-addon/manifest.json'));
  const path = 'experiments/decision/vscode-addon/';
  const actions = {}, tools = {};
  for (const [name, sha] of Object.entries(all.digests)) {
    if (name.startsWith('../../../src/')) tools[name.slice(9)] = sha;
    else actions[path + name] = sha;
  }
  assert.equal(Object.keys(tools).length,6);
  assert.equal(Object.keys(actions).length,8);
  verifyArchive(root, run.revision, tools);
  verifyArchive(root, run.host, actions);
  for (const name of ['actions.mjs','host.ts','manifest.json','build.mjs','run.mjs','evaluator/check-chain.mjs']) {
    assert.equal(lfHash(join(root,path,name)),sourceDigest(registry.baseline,path + name));
  }
  const [c] = all.cases;
  assert.ok(all.cases.length === 1 && c.id === 'VS02' && c.parentVerified && c.parity && c.evidenceGate);
  assert.equal(c.trials.length,12);
  assert.equal(new Set(c.trials.map(t => t.isolate)).size,12);
  for (const side of ['before','fixed']) {
    const b = c.builds[side], i = c.instrumented[side];
    assert.equal(b.sha,vs[side]);
    for (const field of ['sha','tree','node','npm','esbuild','locks']) assert.deepEqual(i[field],b[field]);
    assert.equal(b.node,'22.21.1');
    assert.deepEqual(b.locks,c.builds.before.locks);
  }
  return c.trials.map(t => {
    const old = t.side === 'before';
    assert.ok(t.started && t.completed && t.isolate && t.sibling && t.actions && t.ms <= 120000);
    assert.equal(t.chrome,version.chrome);
    assert.deepEqual([t.blocked,t.missing,t.pageErrors], [0,[],0]);
    assert.deepEqual([t.retained,t.released],[old,!old]);
    assert.deepEqual(t.cycles.map(o => o.ids), [[1,2],[1,3],[1,4],[1,5]]);
    assert.deepEqual(t.live,old ? [1,2,3,4,5] : [1]);
    assert.deepEqual(t.extra,old ? [3,4,5] : []);
    assert.equal(t.reopened,1);
    const row = {side:t.side,on:t.probe,repeat:t.repeat,ms:t.ms,
      actions:hash(JSON.stringify([t.cycles.map(o => o.ids),t.actions,t.sibling,t.reopened])),
      facts:hash(JSON.stringify([t.cycles,t.live,t.extra])),remaining:t.extra.length};
    if (!t.probe) return row;
    assert.deepEqual(checkChain(t,vs.source),t.review);
    assert.equal(t.review.status,'verified');
    row.used = t.projection.used;
    row.drops = t.coverage.dropped;
    row.candidates = t.evidence.top.length;
    validateReport(t.journal,t.lifecycle,t.sources,t.counts,t.report,t.projection,t.evidence,resolve('runs',vs[t.side]),base);
    if (base) return row;
    row.rejected = 0;
    row.proofs = t.review.targets.map(({ label, write, callback }) => {
      const target = t.journal.rows.find(r => r.label === label);
      const owner = target.links.find(l => l.seq === write);
      const edge = target.links.find(l => l.seq === callback);
      assert.equal(target.alive,old);
      assert.equal(edge.ids.parent,target.identity);
      assert.equal(edge.proof.watch.receiver,target.identity);
      if (old) {
        assert.deepEqual(edge.proof.watch,edge.proof.final);
        assert.equal(t.sources[owner.site].line,119);
        assert.equal(t.sources[owner.ends.parent.site].line,64);
        assert.equal(t.sources[edge.site].line,276);
        assert.ok(t.sources[edge.site].file.endsWith('/features/gutterFeature.ts'));
        const rank = t.evidence.top.findIndex(g => g.site === owner.site && g.holdingSite === edge.site &&
          g.instances.some(i => i.label === label && i.identity === target.identity && i.member === edge.ids.value));
        assert.ok(rank >= 0 && rank < 3);
        row.rank = rank + 1;
        row.rejected += ablate(t.journal,t.lifecycle,t.sources,label);
      } else {
        assert.ok(!edge.proof.final && edge.ends.token.slot === 'changed');
      }
      return { label, id:target.identity, member:edge.ids.value, holder:edge.ids.owner, after:edge.after };
    });
    assert.equal(new Set(row.proofs.map(t => t.member)).size,3);
    return row;
  });
}
export function review(root, base, cache, vsRoot = root) {
  const run = read(join(root,'run.json'));
  const vsRun = read(join(vsRoot,'run.json'));
  for (const key of ['revision','host','runtime','baseline']) assert.deepEqual(run[key],vsRun[key]);
  assert.equal(run.baseline,base);
  assert.deepEqual(run.runtime,version);
  if (base) assert.equal(run.revision,registry.baseline);
  const data = { H01: reviewH01(root, base, cache), VS02: reviewVS(vsRoot, vsRun, base) };
  const v = read(vsRun.vs02).cases[0];
  const sessions = {}, prepMs = {}, measures = {};
  for (const [id,rows] of Object.entries(data)) {
    assert.equal(rows.length,12);
    assert.equal(new Set(rows.map(t => t.actions)).size,1);
    sessions[id] = {};
    prepMs[id] = {};
    measures[id] = {};
    for (const side of ['before','fixed']) {
      const part = rows.filter(t => t.side === side);
      assert.equal(new Set(part.map(t => t.facts)).size,1);
      const batch = read(join(root,side,'off-1.json'));
      const control = id === 'H01' ? batch.bundles['/grid.js'] : v.builds[side].hashes.js;
      const by = flag => part.filter(t => t.on === flag);
      for (const flag of [false,true]) assert.deepEqual(by(flag).map(t => t.repeat), [1,2,3]);
      const off = by(false).map(r => r.ms), on = by(true).map(r => r.ms);
      const msOff = median(off), msOn = median(on);
      prepMs[id][side] = id === 'H01' ? {outsideSessions:run[side+'BatchMs'] - part.reduce((a,t) => a+t.ms,0)} :
        {off:v.builds[side].ms,on:v.instrumented[side].ms};
      sessions[id][side] = {control, actions:part[0].actions, facts:part[0].facts, remaining:part[0].remaining,
        off, on, observed:by(true).map(({used,drops,candidates,rank,rejected,proofs,subscriptions}) =>
          ({used,drops,candidates,rank,rejected,proofs,subscriptions}))};
      measures[id][side] = {msOff,msOn,deltaMs:msOn-msOff,deltaPct:Number(((msOn/msOff-1)*100).toFixed(2))};
    }
  }
  const inputs = { run:basename(root),runSha256:digest(join(root,'run.json')),vs02:vsRun.vs02,
    vs02Sha256:digest(vsRun.vs02),before:digest(join(root,'before/SHA256SUMS')),fixed:digest(join(root,'fixed/SHA256SUMS')) };
  if (vsRoot !== root) {
    assert.ok(run.finished < vsRun.started);
    inputs.vsRun = basename(vsRoot);
    inputs.vsRunSha256 = digest(join(vsRoot,'run.json'));
  }
  return {revision:run.revision,host:run.host,started:run.started,finished:vsRun.finished,inputs,sessions,measures,prepMs};
}

if (cli) {
  const a = review(baseline,true,cache), b = review(current,false,cache);
  assert.equal(a.host,b.host);
  for (const id of ['H01','VS02']) {
    for (const side of ['before','fixed']) {
      const left = a.sessions[id][side], right = b.sessions[id][side];
      for (const name of ['control','actions','facts','remaining']) assert.equal(left[name],right[name],id + ' ' + name);
      if (id === 'H01') assert.ok(left.observed.every(t => !t.candidates));
      const m = b.measures[id][side], previous = a.measures[id][side];
      m.changeOnMs = m.msOn - previous.msOn;
      m.changeDeltaMs = m.deltaMs - previous.deltaMs;
    }
  }
  const result = { status:'verified', version, drops:'native only',
    subscriptions:['received','kept','unverified'], baseline:a, current:b };
  if (output) writeFileSync(output,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
  else assert.deepEqual(normalized(result), load('regressions.json'));
  console.log(JSON.stringify({status:result.status,baseline:a.measures,current:b.measures,prepMs:b.prepMs}, null, 2));
}
