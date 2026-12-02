"use strict";
(function(root){
  function createExchangeController({store,queueApi,canEdit,makeId,now}){
    let busy=false;
    async function save(fields){
      if(!canEdit())throw Error("Logga in");
      if(busy)throw Error("Sparning pågår");
      busy=true;
      try{
        const event=queueApi.makeExchange({...fields,id:makeId(),time:now()});
        await store.mutate("queue",current=>queueApi.enqueue(current||[],event));
        return event;
      }finally{busy=false;}
    }
    async function confirm(id){
      await store.mutate("queue",current=>queueApi.acknowledge(current||[],[id]));
    }
    return Object.freeze({save,confirm});
  }
  const api={createExchangeController};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.pbLiteExchange=api;
})(globalThis);
