import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { JSDOM } from 'jsdom';
import { SourceMap } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { install } from './event-probe.mjs';

export function providerPair(arm) {
  const base = fileURLToPath(new URL('.', import.meta.url));
  const entry = arm === 'before' ? 'before-provider' : 'after-provider';
  const pkg = JSON.parse(readFileSync(join(base, 'node_modules', entry, 'package.json')));
  assert.equal(pkg.version, arm === 'before' ? '1.3.15' : '1.3.16');
  const bundle = buildSync({ stdin: { contents:
    'export { WebsocketProvider as Provider } from "./node_modules/' + entry + '/' + pkg.module + '";' +
    'export { Doc, applyUpdate, encodeStateAsUpdate } from "yjs"; export { Awareness } from "y-protocols/awareness";',
    resolveDir: base }, bundle: true, write: false, globalName: 'Lab', platform: 'browser',
    format: 'iife', sourcemap: 'external', outfile: 'transfer.js' });
  const script = bundle.outputFiles.find(f => f.path.endsWith('.js'));
  const sourceMap = new SourceMap(JSON.parse(bundle.outputFiles.find(f => f.path.endsWith('.map')).text));
  const { window: win } = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only', url: 'https://local.invalid' });
  let attempts = 0, revision = 0;
  class Offline { constructor() { attempts++; throw Error('Transport is disabled'); } }
  Object.assign(win, { TextEncoder, TextDecoder, WebSocket: Offline });
  win.eval(script.text + '\n//# sourceURL=transfer.js');
  const { Doc, Awareness, Provider, applyUpdate, encodeStateAsUpdate } = win.Lab;
  const doc = new Doc(), peer = new Doc(), awareness = new Awareness(doc);
  const events = install(win, sourceMap), subjects = {}, live = {};
  const frames = e => e ? [e.file + ':' + e.line + ':' + e.column] : [];
  return {
    subjects,
    open(name) {
      const provider = events.scope(name, false, () => new Provider('ws://local.invalid', 'workspace', doc, {
        connect: false, WebSocketPolyfill: Offline, awareness
      }));
      live[name] = provider;
      subjects[name] = { receiver: new WeakRef(provider), victim: new WeakRef(provider) };
    },
    close(name) {
      live[name].destroy();
      events.close(name);
      delete live[name];
    },
    check() {
      doc.getMap('sheet').set('revision', ++revision);
      applyUpdate(peer, encodeStateAsUpdate(doc));
      assert.equal(peer.getMap('sheet').get('revision'), revision);
      awareness.setLocalStateField('current', revision);
      assert.equal(awareness.getLocalState().current, revision);
      for (const provider of Object.values(live)) {
        assert.equal(provider.awareness.getLocalState().current, revision);
        assert.equal(provider.doc, doc);
      }
      assert.equal(attempts, 0);
      return { live: Object.keys(live), replication: true, awareness: true, attempts };
    },
    async sample(heapId) {
      const { entries } = await events.sample(heapId);
      return entries.map(r => ({ token: r.id, scope: r.scope, kind: 'window', op: r.type, holder: r.impl,
        resource: r.callback, entry: r.entry, wrapper: r.wrapper, active: r.active, ambiguous: r.ambiguous,
        frames: frames(r.site), release: frames(r.releasedAt) }));
    },
    detach(token) { events.detach(token); },
    dispose() { awareness.destroy(); doc.destroy(); peer.destroy(); win.close(); }
  };
}
