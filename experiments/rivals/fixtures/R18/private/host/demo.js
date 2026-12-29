import { Model, renderSurvey } from './survey-js-ui/fesm/survey-js-ui.mjs';
import './survey-core/survey-core.css';

const form=new Model({
  title:'配送复核',
  showQuestionNumbers:'off',
  showNavigationButtons:false,
  maxTextLength:24,
  elements:[
    {type:'text',name:'dispatcher',title:'当班调度员',placeholder:'调度姓名'},
    {type:'matrixdynamic',name:'loads',title:'今日运单',rowCount:0,pageSize:2,
      allowAddRows:false,allowRemoveRows:false,
      columns:[
        {name:'code',title:'运单号',cellType:'text',placeholder:'运单号'},
        {name:'dock',title:'收货说明',cellType:'text',placeholder:'收货说明'}
      ]}
  ]
});
form.data={
  dispatcher:'小安',
  loads:[
    {code:'CY-101',dock:'一层前台'},{code:'CY-102',dock:'后门岗亭'},
    {code:'CY-103',dock:'卸货区'},{code:'CY-104',dock:'三号仓'}
  ]
};
const summary=document.createElement('p');
summary.id='dispatch';
summary.style.cssText='text-align:center;font:16px system-ui';
document.querySelector('#app').before(summary);
function update(){
  const {dispatcher,loads}=form.data;
  summary.textContent=dispatcher+' · '+loads.map(row=>row.code+' '+row.dock).join(' / ');
}
form.onValueChanged.add(update);
update();
renderSurvey(form,document.querySelector('#app'));
globalThis.lab={services:()=>new Map([['form',form],['loads',form.getQuestionByName('loads')]])};
