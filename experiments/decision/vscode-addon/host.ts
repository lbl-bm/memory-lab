// Local data provider for the real Code - OSS web workbench.
import { create, commands, URI } from './vs/workbench/workbench.web.main.internal.js';
import { CommandsRegistry } from './vs/platform/commands/common/commands.js';
import { IEditorService } from './vs/workbench/services/editor/common/editorService.js';
import { IFileService } from './vs/platform/files/common/files.js';
import { VSBuffer } from './vs/base/common/buffer.js';
import { INotebookService } from './vs/workbench/contrib/notebook/common/notebookService.js';
import { IEditorGroupsService } from './vs/workbench/services/editor/common/editorGroupsService.js';
import { IViewsService } from './vs/workbench/services/views/common/viewsService.js';
import { IExtensionService } from './vs/workbench/services/extensions/common/extensions.js';
import { ITimelineService } from './vs/workbench/contrib/timeline/common/timeline.js';

const api = globalThis.lab = {};
const left = URI.parse('tmp:/left.txt'), right = URI.parse('tmp:/right.txt');
CommandsRegistry.registerCommand('lab.start', async accessor => {
  const groups = accessor.get(IEditorGroupsService);
  const views = accessor.get(IViewsService);
  const editor = accessor.get(IEditorService);
  const files = accessor.get(IFileService);
  const notebooks = accessor.get(INotebookService);
  const timeline = accessor.get(ITimelineService);
  await accessor.get(IExtensionService).whenInstalledExtensionsRegistered();
  const widget = () => editor.activeEditorPane?.getControl();
  const cells = () => widget()?.getViewModel?.()?.viewCells ?? [];
  api.state = () => ({
    groups: groups.count, open: editor.visibleEditorPanes.length, type: editor.activeEditorPane?.getId(),
    cells: cells().map(c => c.model.getValue()), focus: widget()?.getFocus?.()?.start,
    texts: editor.visibleEditorPanes.map(p => {
      const m = p.getControl()?.getModel?.();
      return m?.original ? [m.original.getValue(), m.modified.getValue()] : null;
    }),
  });
  api.cells = cells;
  api.inStore = cell => widget().getViewModel()._localStore._toDispose.has(cell);
  if (labCase === 'VS01') {
    const id = 'lab.notebook';
    const extension = { value: 'local.lab' };
    notebooks.registerContributedNotebookType(id, { extension, displayName: 'Notebook', providerDisplayName: 'Local', filenamePattern: ['*.labnb'] });
    notebooks.registerNotebookSerializer(id, { id: extension, location: URI.parse('tmp:/') }, {
      options: { transientOutputs: false, transientCellMetadata: {}, transientDocumentMetadata: {} },
      async dataToNotebook(data) { return JSON.parse(data.toString()); },
      async notebookToData(data) { return VSBuffer.fromString(JSON.stringify(data)); },
    });
    const resource = URI.parse('tmp:/sample.labnb');
    const sample = ['alpha\nbeta', 'peer'].map(source => ({ source, cellKind: 2, language: 'plaintext', outputs: [], metadata: {} }));
    await files.writeFile(resource, VSBuffer.fromString(JSON.stringify({ metadata: {}, cells: sample })));
    await editor.openEditor({ resource, options: { override: id, pinned: true } });
  } else {
    await files.writeFile(left, VSBuffer.fromString('one\ntwo\nthree'));
    await files.writeFile(right, VSBuffer.fromString('one\nchanged\nthree'));
    api.gutters = () => editor.visibleEditorPanes.map(p => {
      const gutter = p.getControl()._gutter?.get();
      const owner = [...(gutter?._store._toDispose ?? [])].find(item => item.views?.values);
      return owner ? [...owner.views.values()] : [];
    });
    api.timeline = () => views.getActiveViewWithId('timeline');

    if (labCase === 'VS03') {
      api.refreshes = 0;
      api.listeners = pane => [pane._onDidFocus, editor._onDidActiveEditorChange]
        .map(event => [event._listeners].flat().filter(Boolean));
      timeline.registerTimelineProvider({ id: 'local', label: 'Local', scheme: 'tmp', dispose() {},
        async provideTimeline(uri) {
          return { source: 'local', items: [{ handle: 'local', id: '1', source: 'local', label: 'Revision ' + ++api.refreshes, timestamp: Date.now() }] };
        } });
      await editor.openEditor({ resource: left, options: { pinned: true } });
    }
  }
});
create(document.body, {
  commands: [{ id: 'lab.compare', label: 'Compare Local Samples', handler: () => commands.executeCommand('vscode.diff', left, right) }],
  webviewEndpoint: 'http://{{uuid}}.localhost:' + location.port + '/pre/',
  configurationDefaults: { 'workbench.startupEditor': 'none', 'telemetry.telemetryLevel': 'off', 'workbench.enableExperiments': false,
    'extensions.autoUpdate': false, 'extensions.autoCheckUpdates': false, 'editor.minimap.enabled': false },
  productConfiguration: { enableTelemetry: false, extensionsGallery: undefined },
});
commands.executeCommand('lab.start').then(() => api.ready = true, error => api.error = String(error));
