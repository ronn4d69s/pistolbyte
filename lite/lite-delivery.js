"use strict";
(function(root){
  function createDelivery({store,api,queueApi,accountId,sessionGeneration,isCurrent}){
    let active=null;
    if(!accountId||!Number.isInteger(sessionGeneration)||typeof isCurrent!=="function")throw Error("Account binding required");
    function guard(){if(!isCurrent(accountId,sessionGeneration))throw Error("Session changed");}
    const request=(path,options={})=>{guard();return api(path,{...options,accountId,sessionGeneration});};
    const fields=["id","robot_id","before_pistol","after_pistol","reason","operator_name","occurred_at"];
    function matches(a,b){return fields.every(k=>k==="occurred_at"?Date.parse(a[k])===Date.parse(b[k]):a[k]===b[k]);}
    async function run(){
      guard();
      const pending=await store.read("queue")||[];
      let confirmed=0;
      for(const event of pending){
        const path="pb_lite_events?select="+fields.concat("user_id").join(",")+"&id=eq."+encodeURIComponent(event.id);
        await request("pb_lite_events?on_conflict=id",{method:"POST",headers:{Prefer:"resolution=ignore-duplicates,return=minimal"},body:JSON.stringify(event)});
        const rows=await request(path);
        if(!Array.isArray(rows)||rows.length!==1||rows[0].user_id!==accountId||!matches(event,rows[0]))throw Error("Server confirmation mismatch");
        guard();
        await store.mutate("queue",current=>queueApi.acknowledge(current||[],[event.id]));
        confirmed++;
      }
      return confirmed;
    }
    function flush(){
      if(active)return active;
      active=run().finally(()=>{active=null;});
      return active;
    }
    return Object.freeze({flush});
  }
  const api={createDelivery};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.pbLiteDelivery=api;
})(globalThis);
