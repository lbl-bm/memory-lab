const plain={face:'normal',suffix:' 件',highlight:'#145f58',handler:null};

export function derive(base,props){
  const rule=Object.create(base);
  for(const [key,value] of Object.entries(props))rule[key]=value;
  return rule;
}

export function interactive(sheet){
  const style=derive(plain,{handler:sheet});
  if(sheet.kind==='trial')style.highlight='#a5431b';
  return style;
}

export function format(rule,amount){
  const value=amount.toLocaleString('en-US');
  return value+(rule.face==='small'?rule.suffix.trim():rule.suffix);
}

export function activate(rule,id){
  rule.handler?.select(id);
}

export function caption(item,rule){
  return [item.title,format(rule,item.total)].join(' · ');
}

export function summary(style){
  return derive(plain,{highlight:style.highlight,periods:true});
}

export function narrow(style){
  return derive(style,{face:'small',handler:null});
}

export function headline(key,data,style){
  const name='方案 '+key+' / '+caption(data,style);
  if(!style.periods)return name;
  return name+' ('+data.months.map(n=>format(style,n)).join(' / ')+')';
}
