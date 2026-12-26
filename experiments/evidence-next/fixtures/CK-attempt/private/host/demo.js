import Model from './packages/ckeditor5-engine/src/model/model.ts';
import EditingController from './packages/ckeditor5-engine/src/controller/editingcontroller.ts';
import DowncastHelpers from './packages/ckeditor5-engine/src/conversion/downcasthelpers.ts';
import {StylesProcessor} from './packages/ckeditor5-engine/src/view/stylesmap.ts';

const panel=document.getElementById('app');
panel.innerHTML='<h1>活动通知</h1><article></article><button id="show">附加日程</button><button id="edit">标为待定</button><button id="hide">撤下日程</button><button id="change">切换场地</button>';
const model=new Model();
model.schema.register('paragraph',{inheritAllFrom:'$block'});
const editing=new EditingController(model,new StylesProcessor());
new DowncastHelpers([editing.downcastDispatcher]).elementToElement({model:'paragraph',view:'p'});
const root=model.document.createRoot();
editing.view.attachDomRoot(panel.querySelector('article'));
function insert(writer,text){
  const block=writer.createElement('paragraph');
  writer.append(block,root);
  writer.insertText(text,block,0);
  writer.setSelection(block,'end');
}
model.change(w=>insert(w,'地点：礼堂'));
panel.querySelector('#show').onclick=()=>model.change(w=>{if(root.childCount===1)insert(w,'日程：周五');});
panel.querySelector('#edit').onclick=()=>model.change(w=>{
  if(root.childCount===2)w.insertText('待定',root.getChild(1),'end');
});
panel.querySelector('#hide').onclick=()=>model.change(w=>{
  if(root.childCount===2){
    w.setSelection(root.getChild(0),'end');
    w.remove(root.getChild(1));
  }
});
panel.querySelector('#change').onclick=()=>model.change(w=>{
  const first=root.getChild(0);
  const text=first.getChild(0).data==='地点：礼堂'?'地点：北馆':'地点：礼堂';
  w.remove(w.createRangeIn(first));
  w.insertText(text,first,0);
  w.setSelection(first,'end');
});
globalThis.lab={services:()=>new Map(Object.entries({editing,model}))};
