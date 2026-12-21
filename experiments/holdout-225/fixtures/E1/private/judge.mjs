import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {setup, action, back, peer} from '../public/scenario.mjs';
export async function assertBaseline(page) {
  const base = await ui.assertBaseline(page);
  assert(await page.evaluate(() => {
    const services = globalThis.lab.services();
    const {editor, history} = services.get('draft');
    return history.current === null && history.undoStack.length === 0 && history.redoStack.length === 0
      && editor.getEditorState().toJSON().root.children.length === 0;
  }));
  return base;
}
export function subject(role) {
  const services = globalThis.lab.services();
  const lexical = services.get('lexical');
  const opened = role === 'opened';
  const {editor} = services.get(opened ? 'draft' : 'article');
  return editor.getEditorState().read(() => {
    const node = lexical.$getRoot().getFirstChild().getChildren()[1];
    if (!lexical.$isTextNode(node) || !node.isAttached() || !node.hasFormat('bold') ||
         node.getTextContent() !== (opened ? '北厅' : '南馆')) throw Error('Unexpected run');
    return node;
  });
}
