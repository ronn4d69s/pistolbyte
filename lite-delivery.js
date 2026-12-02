"use strict";
(function(root){
  function createDelivery({store,api,queueApi}){
    let active=null;
    const fields=["id","robot_id","before_pistol","after_pistol","reason","operator_name","occurred_at"];
    function matches(a,b){return fields.every(k=>k==="occurred_at"?Date.parse(a[k])===Date.parse(b[k]):a[k]===b[k]);}
    async function run(){
      const pending=await store.read("queue")||[];
      let confirmed=0;
      for(const event of pending){
        const path="pb_lite_events?select="+fields.join(",")+"&id=eq."+encodeURIComponent(event.id);
        await api("pb_lite_events?on_conflict=id",{method:"POST",headers:{Prefer:"resolution=ignore-duplicates,return=minimal"},body:JSON.stringify(event)});
        const rows=await api(path);
        if(!Array.isArray(rows)||rows.length!==1||!matches(event,rows[0]))throw Error("Server confirmation mismatch");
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
