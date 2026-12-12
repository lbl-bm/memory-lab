// Resolve the exact package versions already pinned in this workspace.
import assert from 'node:assert/strict';
import { registerHooks, createRequire } from 'node:module';
import { observe } from './observe.mjs';
import { window } from './runtime.mjs';
import * as Y from 'yjs';

function surface() {
  const node = document.createElement('div');
  document.body.append(node);
  return node;
}
const pair = (receiver, victim) => ({ receiver: new WeakRef(receiver), victim: new WeakRef(victim) });

export async function documentPair(arm) {
  const binding = import.meta.resolve(arm === 'before' ? 'y-tiptap-before' : '@tiptap/y-tiptap');
  const hook = registerHooks({ resolve(specifier, context, next) {
    return specifier === '@tiptap/y-tiptap' ? { url: binding, shortCircuit: true } : next(specifier, context);
  } });
  const { Editor } = await import('@tiptap/core');
  const { default: Document } = await import('@tiptap/extension-document');
  const { default: Text } = await import('@tiptap/extension-text');
  const { default: Paragraph } = await import('@tiptap/extension-paragraph');
  const { default: Collaboration } = await import('@tiptap/extension-collaboration');
  const { yUndoPluginKey } = await import(binding);
  hook.deregister();
  const doc = new Y.Doc(), peer = new Y.Doc(), trace = observe(doc);
  const live = {}, subjects = {};
  const section = doc.getMap('section');
  const history = trace.scope('document', 'history', 'shared', () => new Y.UndoManager(section));
  let revision = 0, queued = null, expected = null, exported = false;
  function open(name) {
    const element = surface();
    const editor = trace.scope('editor', name, 'at-end', () => new Editor({
      element, extensions: [Document, Paragraph, Text, Collaboration.configure({ document: doc })]
    }));
    live[name] = { editor, element };
    subjects[name] = pair(yUndoPluginKey.getState(editor.state).undoManager, editor);
    assert.ok(editor.commands.insertContent('<p>writer-' + name + '</p>'));
  }
  function close(name, hold) {
    const { editor, element } = live[name];
    if (hold) {
      queued = editor.state;
      expected = queued.doc.textContent;
      assert.ok(expected.includes('writer-a') && expected.includes('writer-b'));
    }
    editor.destroy();
    assert.ok(editor.isDestroyed);
    element.remove();
    trace.end(name);
    delete live[name];
  }
  function check() {
    for (const { editor, element } of Object.values(live)) {
      assert.ok(element.isConnected && editor.commands.insertContent('!'));
      assert.ok(editor.getText().includes('writer-a') && editor.getText().includes('writer-b'));
    }
    const old = section.get('index');
    history.stopCapturing();
    section.set('index', ++revision);
    history.undo();
    assert.equal(section.get('index'), old);
    history.redo();
    assert.equal(section.get('index'), revision);
    Y.applyUpdate(peer, Y.encodeStateAsUpdate(doc, Y.encodeStateVector(peer)));
    assert.equal(peer.getMap('section').get('index'), revision);
    assert.equal(peer.getXmlFragment('default').toString(), doc.getXmlFragment('default').toString());
    peer.getMap('remote').set('seen', revision);
    Y.applyUpdate(doc, Y.encodeStateAsUpdate(peer, Y.encodeStateVector(doc)));
    assert.equal(doc.getMap('remote').get('seen'), revision);
    return { live: Object.keys(live), undoRedo: true, replication: true, exportPending: !!queued, exported };
  }
  return {
    subjects, open, close, check,
    finish() {
      const text = queued.doc.textContent;
      assert.equal(text, expected);
      exported = true;
      queued = null;
      return text;
    },
    async sample(heapId) {
      const o = await trace.sample(heapId);
      return o.registrations.map(r => ({ token: r.id, scope: r.scope, kind: 'set', op: r.event,
        holder: o.holder, resource: r.callback, set: r.set, active: r.active, ambiguous: r.ambiguous,
        frames: r.frames.slice(0, 2), release: r.releaseFrames }));
    },
    detach(id) { trace.detach([id]); },
    dispose() { history.destroy(); doc.destroy(); peer.destroy(); window.close(); }
  };
}

export function propertyPair(arm) {
  const require = createRequire(new URL('./extensions/' + arm + '/package.json', import.meta.url));
  const { Editor, Extension } = require('@tiptap/core');
  const schema = ['document', 'paragraph', 'text'].map(name => require('@tiptap/extension-' + name).default);
  const factories = {}, live = {}, writes = [], subjects = {};
  function factory(name) {
    const target = Extension.create({ name: 'tools' + name });
    const api = new Proxy(target, {
      set(obj, key, value, receiver) {
        const ok = Reflect.set(obj, key, value, receiver);
        if (!ok || typeof key !== 'string') return ok;
        const frames = new Error().stack.split('\n').slice(2, 4).map(s => s.trim()
          .replace(/(?:file:\/\/)?\/[^()]*\/node_modules\//, '')
          .replace(/(?:file:\/\/)?\/[^()]*\/experiments\//, 'experiments/'));
        for (const r of writes) if (r.obj === obj && r.key === key && !r.release) r.release = frames;
        if (value && typeof value === 'object') writes.push({ token: writes.length + 1,
          name, obj, key, value: new WeakRef(value), frames });
        return ok;
      }
    });
    return { api, target };
  }
  function open(name) {
    const element = surface();
    const f = factories[name] = factory(name);
    const ext = f.api.extend({ addOptions() { return { surface: () => element }; } });
    const editor = new Editor({ element, extensions: [...schema, ext] });
    assert.equal(ext.options.surface(), element);
    subjects[name] = pair(ext, element);
    live[name] = { editor, element };
  }
  function close(name) {
    live[name].editor.destroy();
    live[name].element.remove();
    assert.equal(live[name].element.isConnected, false);
    delete live[name];
  }
  return {
    subjects, open, close,
    check() {
      for (const [name, view] of Object.entries(live)) {
        assert.ok(view.editor.commands.insertContent('!') && view.editor.getText().includes('!'));
        assert.equal(factories[name].target.child, subjects[name].receiver.deref());
        assert.ok(view.element.isConnected);
      }
      return { live: Object.keys(live), editable: !!Object.keys(live).length };
    },
    async sample(heapId) {
      const rows = [];
      for (const r of writes) {
        const value = r.value.deref(), active = !r.release && !!value && r.obj[r.key] === value;
        rows.push({ token: r.token, scope: r.name, kind: 'property', op: r.key,
          holder: await heapId(r.obj), resource: active ? await heapId(value) : null,
          active, ambiguous: false, frames: r.frames, release: r.release });
      }
      return rows;
    },
    detach(token) {
      const r = writes.find(r => r.token === token);
      if (!r || r.release || live[r.name] || !r.value.deref() || r.obj[r.key] !== r.value.deref()) throw Error('ineligible');
      // One guard-checked property only in the isolated fixture. Do not close another view.
      factories[r.name].api[r.key] = null;
      assert.equal(r.obj[r.key], null);
    },
    dispose() { window.close(); }
  };
}

// Supplemental falsification only. The user opens an unrelated plain document.
// Do not inspect or explicitly invalidate the selector cache.
export async function nextSurface(kind, arm) {
  const element = surface();
  const local = createRequire(new URL('./extensions/' + arm + '/package.json', import.meta.url));
  const load = name => kind === 'slot' ? local(name) : import(name);
  const { Editor } = await load('@tiptap/core');
  const extensions = await Promise.all(['document', 'paragraph', 'text'].map(
    async name => (await load('@tiptap/extension-' + name)).default));
  const editor = new Editor({ element, extensions });
  assert.ok(editor.commands.insertContent('<p>other-document</p>'));
  return {
    check() {
      assert.ok(editor.commands.insertContent('!') && editor.getText().includes('other-document'));
      assert.ok(element.isConnected);
      return true;
    },
    dispose() { editor.destroy(); element.remove(); }
  };
}
