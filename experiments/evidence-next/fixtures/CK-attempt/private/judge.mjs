export {setup,action,back,peer,assertBaseline} from '../public/scenario.mjs';
export function subject(role){
  const {view,mapper}=lab.services().get('editing');
  const root=lab.services().get('model').document.getRoot();
  const index=role==='opened'?1:0;
  const p=view.document.getRoot().getChild(index);
  if(!p||p.name!=='p'||p!==mapper.toViewElement(root.getChild(index))||
     !view.domConverter.mapViewToDom(p)?.isConnected)throw Error('missing live paragraph');
  return p;
}
