"use strict";

(function exposeHistoryQueries(){
function serverFilter(filter){
  switch(filter){
    case "pending": return "&status=eq.pending";
    case "untransferred": return "&kind=eq.BYTE&status=eq.confirmed&transferred_at=is.null";
    case "transferred": return "&kind=eq.BYTE&status=eq.confirmed&transferred_at=not.is.null";
    default: return "";
  }
}
function beforeCursor(log){
  const time=encodeURIComponent(log.time),id=encodeURIComponent(log.id);
  return "&or=(occurred_at.lt."+time+",and(occurred_at.eq."+time+",id.lt."+id+"))";
}
function compareHistory(a,b){return b.time.localeCompare(a.time)||b.id.localeCompare(a.id);}
window.pbHistoryQueries=Object.freeze({serverFilter,beforeCursor,compareHistory});
})();
