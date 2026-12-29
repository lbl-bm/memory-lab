import { createApp, h, ref, toRaw } from 'vue';
import { ElTreeSelect } from './element-plus/dist/index.full.mjs';
import './element-plus/dist/index.css';

const person=(id,label)=>({id,label});
const teams=ref([
  {id:'local',label:'值班组',children:[person('an','小安'),person('yi','小易')]},
  {id:'night',label:'夜班组',children:[person('bo','小博')]}
]);
const selector=ref(null),owner=ref('an');
let key=0;
function invite(){
  const id='s'+(++key);
  teams.value.splice(2,1,{id,label:'支援 '+key,children:[person(id+'a','调度员 '+key)]});
}
function cancel(){
  owner.value='an';
  teams.value.splice(2);
}
createApp({
  setup(){
    return ()=>h('section',{style:'margin:60px auto;width:400px'},[
      h('h2','设备维护 · 工单转派'),
      h('p','选择班组中的调度员'),
      h(ElTreeSelect,{ref:selector,modelValue:owner.value,'onUpdate:modelValue':v=>owner.value=v,
        nodeKey:'id',data:teams.value,accordion:true,filterable:true,persistent:true,
        props:{value:'id',label:'label',children:'children'}}),
      h('p',{id:'assigned'},'当前派给 '+teams.value.flatMap(g=>g.children).find(p=>p.id===owner.value)?.label),
      h('button',{id:'next',onClick:invite},teams.value.length===2?'查找支援':'换一批'),
      h('button',{id:'cancel',onClick:cancel,disabled:teams.value.length===2},'撤回')
    ]);
  }
}).mount('#app');
globalThis.lab={services:()=>new Map(Object.entries({
  selector:selector.value,teams:toRaw(teams.value),tree:selector.value.treeRef
}))};
