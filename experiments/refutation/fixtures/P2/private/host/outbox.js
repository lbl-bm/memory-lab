// 本地发送队列。编辑区在交付结束后从本次请求恢复，发件记录从排队开始跟踪。
export class Outbox {
  constructor(library,archive,transport){
    this.library=library;
    this.archive=archive;
    this.transport=transport;
    this.pending=new Map();
    this.serial=0;
  }
  enqueue(file,recipient){
    const request='local-'+(++this.serial);
    const copy=file.snapshot();
    this.pending.set(request,{copy,recipient});
    this.transport.post(request,{type:'receipt',state:'排队中'});
    this.archive.append(request,copy);
    queueMicrotask(()=>this.deliver(request));
  }
  deliver(request){
    const {copy,recipient}=this.pending.get(request);
    const number='Q'+(300+this.library.issues.size+1);
    this.library.publish(number,copy);
    this.transport.post(number,{type:'receipt',state:'已发出'});
    this.transport.post(request,{type:'assigned',number});
    this.pending.delete(request);
    recipient.confirm(request);
  }
  update(number,state){
    if(this.library.issues.has(number))
      this.transport.post(number,{type:'receipt',state});
  }
}
