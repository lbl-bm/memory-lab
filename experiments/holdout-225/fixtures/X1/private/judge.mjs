export {setup,action,back,assertBaseline,peer} from '../public/scenario.mjs';

export function subject(role){
  const services=globalThis.lab.services();
  const timeline=services.get('timeline');
  const set=timeline.itemSet;
  const opened=role==='opened';
  const ids=opened?['hall','desk','support']:['hall','desk'];
  if(services.get('groups').length!==ids.length || services.get('items').length!==(opened?7:5))
    throw Error('Wrong schedule size');
  for(const id of ids){
    const group=set.groups[id];
    if(group.groupId!==id || group.itemSet!==set || !group.dom.label.isConnected ||
       group.dom.inner.textContent!==services.get('groups').get(id).content)
      throw Error('Inactive row '+id);
    for(const key of services.get('items').getIds({filter:item=>item.group===id})){
      if(group.items[key]!==set.items[key] || set.items[key].parent!==group)
        throw Error('Invalid task '+key);
    }
  }
  if(!opened && (set.groups.support || set.items.assist || set.items.usher))throw Error('Unexpected active trial');
  return set.groups[opened?'support':'hall'];
}
