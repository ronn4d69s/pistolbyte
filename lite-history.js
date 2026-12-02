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
    return [
      {direction:"UT",robotCode:robotCode(log.robot),pistol:log.before,date:log.time,operator:log.operator},
      {direction:"IN",robotCode:robotCode(log.robot),pistol:log.after,date:log.time,operator:log.operator}
    ];
  }
  const api={robotCode,transferRows};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.pbLiteHistory=api;
})(typeof globalThis!=="undefined"?globalThis:this);
