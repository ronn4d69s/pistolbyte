"use strict";

(function exposeEventDelivery(){
  async function ensureEventSaved(api,event){
    const matches=rows=>Array.isArray(rows)&&rows.length===1&&rows[0]?.id===event.id;
    const id=encodeURIComponent(event.id);
    const existing=await api("pb_events?id=eq."+id+"&select=id");
    if(matches(existing))return;
    if(!Array.isArray(existing)||existing.length)throw Error("Kunde inte bekräfta serverlagring");
    const saved=await api("pb_events",{
      method:"POST",
      headers:{Prefer:"return=representation"},
      body:JSON.stringify(event)
    });
    if(!matches(saved))throw Error("Kunde inte bekräfta serverlagring");
  }

  window.pbEventDelivery=Object.freeze({ensureEventSaved});
})();
