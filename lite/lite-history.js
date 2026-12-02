"use strict";
// Pure Lite history formatting. No network or storage dependencies.
(function(root){
  function robotCode(id){
    const m=/^R([1-4])(PR|TC)([12])$/.exec(id);
    if(!m) throw new RangeError("Invalid robot ID");
    return m[3]+(m[2]==="PR"?"1":"2")+m[1];
  }
  function transferRows(log){
    if(log.type!=="byte" || log.status==="voided") return [];
    return [      {direction:"IN",robotCode:robotCode(log.robot),pistol:log.after,date:log.time,operator:log.operator},

      {direction:"UT",robotCode:robotCode(log.robot),pistol:log.before,date:log.time,operator:log.operator}
    ];
  }
  function buildHistory(events,actions){
    const byEvent=new Map();
    for(const action of actions){
      if(!byEvent.has(action.event_id))byEvent.set(action.event_id,[]);
      byEvent.get(action.event_id).push(action);
    }
    return events.map(e=>{
      let status="untransferred";
      const ordered=(byEvent.get(e.id)||[]).slice().sort((a,b)=>Date.parse(a.received_at)-Date.parse(b.received_at)||a.id.localeCompare(b.id));
      for(const a of ordered){
        if(status==="voided")break;
        if(a.kind==="void")status="voided";
        else if(a.kind==="transfer")status="transferred";
        else if(a.kind==="untransfer")status="untransferred";
      }
      return {id:e.id,type:"byte",robot:e.robot_id,before:e.before_pistol,after:e.after_pistol,time:e.occurred_at,operator:e.operator_name,cause:e.reason,status};
    });
  }
  const api={robotCode,transferRows,buildHistory};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.pbLiteHistory=api;
})(typeof globalThis!=="undefined"?globalThis:this);
