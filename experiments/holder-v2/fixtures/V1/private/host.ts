// Local documents for the upstream Code - OSS web workbench.
import { create, commands, URI } from './vs/workbench/workbench.web.main.internal.js';
import { CommandsRegistry } from './vs/platform/commands/common/commands.js';
import { IEditorService } from './vs/workbench/services/editor/common/editorService.js';
import { IFileService } from './vs/platform/files/common/files.js';
import { VSBuffer } from './vs/base/common/buffer.js';
import { IExtensionService } from './vs/workbench/services/extensions/common/extensions.js';
import { IEditorGroupsService } from './vs/workbench/services/editor/common/editorGroupsService.js';
import { IHistoryService } from './vs/workbench/services/history/common/history.js';
import { IModelService } from './vs/editor/common/services/model.js';

const api = globalThis.lab = {};
CommandsRegistry.registerCommand('lab.start', async accessor => {
  const editor = accessor.get(IEditorService);
  const files = accessor.get(IFileService);
  const refs = [IEditorService, IEditorGroupsService, IHistoryService, IModelService, IFileService].map(id => new WeakRef(accessor.get(id)));
  api.roots = () => refs.map(x => x.deref());
  await accessor.get(IExtensionService).whenInstalledExtensionsRegistered();
  const peer = URI.parse('tmp:/notes.txt');
  await files.writeFile(peer, VSBuffer.fromString('Overview\nStatus'));
  await files.writeFile(URI.parse('tmp:/draft.txt'), VSBuffer.fromString('Draft\nRevision\nEnd'));
  await editor.openEditor({ resource: peer, options: { pinned: true } });
  api.current = () => editor.activeEditor;
  api.state = () => {
    const widget = editor.activeEditorPane?.getControl();
    return {
      active: editor.activeEditor?.resource?.path,
      open: editor.editors.map(e => e.resource?.path).sort(),
      content: widget?.getModel?.()?.getValue(),
      line: widget?.getPosition?.()?.lineNumber
    };
  };
});
create(document.body, {
  workspaceProvider: { workspace: { folderUri: URI.parse('tmp:/') }, trusted: true, async open() { return false; } },
  configurationDefaults: { 'workbench.startupEditor': 'none', 'telemetry.telemetryLevel': 'off', 'workbench.enableExperiments': false,
    'extensions.autoUpdate': false, 'extensions.autoCheckUpdates': false, 'editor.minimap.enabled': false },
  productConfiguration: { enableTelemetry: false, extensionsGallery: undefined },
});
commands.executeCommand('lab.start').then(() => api.ready = true, error => api.error = String(error));
