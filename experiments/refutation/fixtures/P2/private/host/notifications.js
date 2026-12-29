class Topic {
  constructor(){
    this.members=new Map();
    this.latest=null;
  }
  add(id,receiver){
    this.members.set(id,receiver);
    if(this.latest)receiver.receive(this.latest);
  }
  push(message){
    this.latest=message;
    for(const [id,receiver] of [...this.members]){
      if(this.members.has(id))receiver.receive(message);
    }
  }
}

export class Notifications {
  constructor(){
    this.topics=new Map();
    this.nextId=0;
  }
  topic(key){
    if(!this.topics.has(key))this.topics.set(key,new Topic());
    return this.topics.get(key);
  }
  post(key,event){
    this.topic(key).push({key,...event});
  }
  listen(key,receiver){
    const id=++this.nextId;
    const topic=this.topic(key);
    topic.add(id,receiver);
    return {key,id};
  }
  remove(ticket){
    if(ticket)this.topics.get(ticket.key).members.delete(ticket.id);
  }
}
