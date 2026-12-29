const names={depot:'仓库',family:'品类'};
export function label(axis,id){
  return names[axis]+String(id+1).padStart(2,'0');
}

export class Cube {
  constructor(records){
    this.records=records;
    this.partitions=new Map();
  }
  project(shape){
    const {dimension,urgent}=shape;
    const key=dimension+':'+Number(urgent);
    if(this.partitions.has(key))return this.partitions.get(key);
    const groups=new Map();
    for(const item of this.records){
      if(urgent&&!item.urgent)continue;
      const id=item[dimension];
      if(!groups.has(id)){
        const labelText=label(dimension,id);
        groups.set(id,{id,title:labelText,counts:[0,0,0],total:0});
      }
      const row=groups.get(id);
      row.counts[item.period]+=item.units;
      row.total+=item.units;
    }
    const result=[...groups.values()].sort((a,b)=>a.id-b.id);
    this.partitions.set(key,result);
    return result;
  }
}

export class Forecast {
  constructor(){
    this.corrections=new Map();
    this.undoStack=[];
  }
  materialize(rows,shape){
    return rows.map(row=>{
      const address=[shape.dimension,shape.urgent,row.id].join('/');
      const extra=this.corrections.get(address)??0;
      const counts=row.counts.slice();
      counts[2]+=extra;
      return {...row,counts,address,total:row.total+extra,extra};
    });
  }
  change(row,amount){
    this.undoStack.push([row.address,row.extra]);
    this.corrections.set(row.address,row.extra+amount);
  }
  undo(){
    const last=this.undoStack.pop();
    if(!last)return;
    const [address,extra]=last;
    if(extra)this.corrections.set(address,extra);
    else this.corrections.delete(address);
  }
}
