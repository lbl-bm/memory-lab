// Local, user-operated lifecycle. Works without any agent or benchmark key.
export function mount(make) {
  const area=document.querySelector('#app');
  area.innerHTML='<button id="open">Open</button><button id="change">Edit</button>'+
    '<button id="close">Close</button><button id="peer">Use companion</button>'+
    '<output id="status">ready</output><div id="peer-area"></div><div id="draft"></div>';
  const peer=make(document.querySelector('#peer-area'));
  let current,actions=0,peerChanges=0,closes=0;
  const requireState=value=>{if(!value)throw Error('Unexpected application state');};
  document.querySelector('#open').onclick=()=>{
    requireState(!current);
    const host=document.createElement('section');
    document.querySelector('#draft').append(host);
    current=make(host);
    requireState(current.subject());
  };
  document.querySelector('#change').onclick=()=>{
    requireState(current.change());
    actions++;
  };
  document.querySelector('#close').onclick=()=>{
    requireState(current.close());
    current=null;
    document.querySelector('#draft').replaceChildren();
    closes++;
  };
  document.querySelector('#peer').onclick=()=>{
    requireState(peer.change());
    peerChanges++;
  };
  globalThis.demo={
    state:()=>({opened:!!current,actions,peerChanges,closes,peer:!!peer.subject()}),
    subject:key=>(key==='peer'?peer:current).subject()
  };
}
