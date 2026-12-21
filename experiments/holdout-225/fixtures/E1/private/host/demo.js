globalThis.__DEV__ = false;
const lexical = require('lexical');
const {registerHistory, createEmptyHistoryState} = require('@lexical/history');
const {registerRichText} = require('@lexical/rich-text');
const {createEditor, $getRoot, $createParagraphNode, $createTextNode, $setSelection,
  UNDO_COMMAND, REDO_COMMAND, CLEAR_HISTORY_COMMAND} = lexical;

document.getElementById('app').innerHTML = `
  <style>
    main { width: 680px; margin: 4rem auto; font: 16px system-ui; color: #24324b }
    [role=textbox] { padding: 1rem; border: 1px solid #bac6d9; min-height: 72px; margin: 1rem auto }
    button { padding: 6px 14px; margin-right: 8px }
  </style>
  <h2>活动通讯</h2>
  <div id="article" contenteditable="true" role="textbox" aria-label="正文"></div>
  <button id="undo">撤销</button><button id="redo">重做</button>
  <button id="open">试写活动通知</button>
  <section hidden>
    <h3>通知草稿</h3>
    <div id="draft" contenteditable="true" role="textbox" aria-label="草稿"></div>
    <button id="prev">撤销草稿编辑</button><button id="next">重做草稿编辑</button>
    <button id="cancel">放弃并返回</button>
  </section>`;

const byId = id => document.getElementById(id);
function surface(id, undo, redo) {
  const editor = createEditor({namespace:id, onError(error) { throw error; }});
  const history = createEmptyHistoryState();
  editor.setRootElement(byId(id));
  registerRichText(editor);
  registerHistory(editor, history, 0);
  byId(undo).onclick = () => editor.dispatchCommand(UNDO_COMMAND, undefined);
  byId(redo).onclick = () => editor.dispatchCommand(REDO_COMMAND, undefined);
  return {editor, history};
}

function template(editor, title, location, time) {
  editor.update(() => {
    $getRoot().clear().append($createParagraphNode().append(
      $createTextNode(title), $createTextNode(location).toggleFormat('bold'), $createTextNode(time)
    ));
  }, {tag:'history-push'});
}

const article = surface('article', 'undo', 'redo');
const draft = surface('draft', 'prev', 'next');
template(article.editor, '展览地点 ', '南馆', ' 周五');
const panel = document.querySelector('section');
byId('open').onclick = () => {
  panel.hidden = false;
  byId('open').disabled = true;
  template(draft.editor, '读书会 ', '北厅', ' 周六');
};
byId('cancel').onclick = () => {
  draft.editor.update(() => {
    $setSelection(null);
    $getRoot().clear();
  }, {discrete:true});
  draft.editor.dispatchCommand(CLEAR_HISTORY_COMMAND, undefined);
  panel.hidden = true;
  byId('open').disabled = false;
};
globalThis.lab = {services: () => new Map(Object.entries({article, draft, lexical}))};
