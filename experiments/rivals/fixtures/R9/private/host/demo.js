import * as monaco from './esm/vs/editor/editor.api.js';
import './esm/vs/editor/contrib/hover/browser/hoverContribution.js';
import './icons.css';

document.getElementById('app').innerHTML=`
  <h2>试算运费</h2>
  <p>将光标放在 weight 上，按 Ctrl+K 再按 Ctrl+I 查看说明。</p>
  <p>本单重量　<output>2.5 kg</output></p>
  <div id="formula" style="width:800px;height:370px"></div>`;
const weight=document.querySelector('output');
monaco.editor.registerCommand('pricing.units',()=>{
  weight.textContent=weight.textContent==='2.5 kg'?'2500 g':'2.5 kg';
});
function explain(summary,detail){
  monaco.languages.registerHoverProvider('plaintext',{
    provideHover(model,position,token,context){
      if(model.getWordAtPosition(position)?.word!=='weight')return;
      const expanded=context?.verbosityRequest?.verbosityDelta>0;
      return {
        contents:[{value:expanded?detail:summary,isTrusted:{enabledCommands:['pricing.units']}}],
        canIncreaseVerbosity:!expanded,canDecreaseVerbosity:expanded
      };
    }
  });
}
explain('计量单位 · [切换单位](command:pricing.units)','计量单位 · 1 千克等于 1000 克。 [切换单位](command:pricing.units)');
explain('计费规则 · 按重量计费','计费规则 · 每千克 8 元，本单运费 20 元。');
const editor=monaco.editor.create(document.getElementById('formula'),{
  value:'weight * rate',language:'plaintext',fontSize:18,minimap:{enabled:false},
  scrollBeyondLastLine:false,ariaLabel:'运费公式'
});
globalThis.lab={services:()=>new Map(Object.entries({editor,monaco}))};
