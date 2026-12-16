import Chart from 'upstream/index.js';
import {mount} from '../../../toolbox/sample/ui.mjs';

// The dashboard keeps empty chart configurations as templates. Dataset objects
// are no longer part of those templates after the preview is closed.
const templates=[];
mount(host=>{
  const canvas=host.appendChild(document.createElement('canvas'));
  const series={label:'Trend',data:[1,2,3],borderColor:'#2362ce'};
  const chart=new Chart(canvas,{type:'line',data:{labels:['A','B','C'],datasets:[series]},
    options:{animation:false,responsive:false,events:[]}});
  return {
    subject:()=>series,
    change(){
      series.data[2]++;
      chart.update('none');
      return chart.data.datasets[0]===series && chart.getDatasetMeta(0).data.length===3;
    },
    close(){
      chart.destroy();
      chart.config.data={labels:[],datasets:[]};
      templates.push(chart.config);
      return !chart.canvas && templates.every(t=>!t.data.datasets.length);
    }
  };
});
