const $=require('./jquery.js');
require('./select2.js')(window,$);
require('./select2.css');

document.querySelector('#app').innerHTML=`
  <h2>配送路线</h2>
  <form id="route">
    <p id="destination"><label for="end">到达站</label> <select id="end" name="end"><option value="east">东站</option></select></p>
    <p id="transfer" hidden><label for="via">中转站</label> </p>
    <button type="button" id="change">添加中转站</button>
  </form>`;
const stations=new Map([['east','东站'],['north','北站'],['west','西站'],['coast','海滨站']]);
function lookup({data},success){
  const timer=setTimeout(()=>{
    const results=[];
    for(const [id,text] of stations)if(text.includes(data.term))results.push({id,text});
    success({results});
  },20);
  return {abort:()=>clearTimeout(timer)};
}
const fields=new Map();
function add(select){
  const control=$(select).select2({
    width:'240px',placeholder:'输入站名',minimumInputLength:1,ajax:{transport:lookup}
  });
  fields.set(select.name,control.data('select2'));
}
add(document.querySelector('#end'));
const transfer=document.querySelector('#transfer');
document.querySelector('#change').onclick=function(){
  if(fields.has('via')){
    fields.get('via').destroy();
    fields.delete('via');
    transfer.querySelector('select').remove();
    transfer.hidden=true;
    this.textContent='添加中转站';
  }else{
    const select=document.createElement('select');
    select.id=select.name='via';
    select.add(new Option('',''));
    transfer.append(select);
    transfer.hidden=false;
    add(select);
    this.textContent='移除中转站';
  }
};
globalThis.lab={services:()=>new Map(Object.entries({fields,stations}))};
