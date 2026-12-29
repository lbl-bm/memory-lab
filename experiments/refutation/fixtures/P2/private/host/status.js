// 编辑区和发件记录共用状态格式。单号可在服务确认后变更。
export class StatusCursor {
  constructor(transport,target){
    this.transport=transport;
    this.target=target;
    this.key=null;
    this.ticket=null;
  }
  follow(key){
    if(key===this.key)return;
    this.transport.remove(this.ticket);
    this.key=key;
    this.ticket=this.transport.listen(key,this);
  }
  receive(event){
    if(event.key!==this.key)return;
    switch(event.type){
      case 'assigned':
        this.follow(event.number);
        break;
      case 'receipt':
        this.target.showReceipt(event.state,event.key);
        break;
    }
  }
  dispose(){
    this.key=null;
    this.transport.remove(this.ticket);
    this.ticket=null;
  }
}
