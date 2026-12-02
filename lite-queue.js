"use strict";
(function(root){
  const validRobot=/^R[1-4](PR|TC)[12]$/;
  const validPistol=/^(?:[1-9]|[12][0-9]|30|Ny)$/;
  const causes=new Set(["Läck","Dropp","Nål","Stopp","Övrigt"]);
  function makeExchange({id,robot,before,after,cause,operator,time}){
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)||!validRobot.test(robot)||!validPistol.test(before)||!validPistol.test(after)||!causes.has(cause)||typeof operator!=="string"||!operator.trim()||!Number.isFinite(Date.parse(time)))throw Error("Invalid exchange");
    return Object.freeze({id,robot_id:robot,before_pistol:before,after_pistol:after,reason:cause,operator_name:operator.trim(),occurred_at:new Date(time).toISOString()});
  }
  function enqueue(queue,event){
    const existing=queue.find(e=>e.id===event.id);
    if(existing){
      if(JSON.stringify(existing)!==JSON.stringify(event))throw Error("Conflicting event ID");
      return queue.slice();
    }
    return [...queue,event];
  }
  function acknowledge(queue,confirmedIds){
    const ids=new Set(confirmedIds);
    return queue.filter(e=>!ids.has(e.id));
  }
  const api={makeExchange,enqueue,acknowledge};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.pbLiteQueue=api;
})(typeof globalThis!=="undefined"?globalThis:this);
