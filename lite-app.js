"use strict";
(()=>{
const $=id=>document.getElementById(id);
let context=null,robot="",chosen="",removed="",cause="",busy=false,epoch=0;
const current=(id,g)=>window.pbLiteAccount()===id&&window.pbLiteSessionGeneration()===g;
function render(){
 const c=context,editable=!!c&&current(c.id,c.g)&&window.pbCanEdit()&&!busy;
 window.pbLiteInput.renderLayout({layout:$("layout"),robot,editable,choose:r=>{
 robot=r;chosen=removed=cause="";render();$("entry").scrollIntoView({behavior:"smooth"});
 }});
 $("entry").hidden=!robot||!c;
 $("operatorDisplay").textContent=c?.operator||"";
 $("operatorEdit").hidden=!c||!!c.operator;
 $("changeOperator").disabled=!editable;$("saveOperator").disabled=!editable;$("refresh").disabled=!editable||!!c?.loading;
 if(robot&&c){$("selected").textContent=robot;window.pbLiteInput.renderChoices({getElement:$,chosen,removed,cause,editable,onRemoved:v=>{removed=v;render();},onPistol:v=>{chosen=v;render();},onCause:v=>{cause=v;render();}});}
 $("save").disabled=!editable||!robot||!chosen||!cause||!removed||!c?.operator;
}
async function activate(){
 const n=++epoch,id=window.pbLiteAccount(),g=window.pbLiteSessionGeneration();
 context?.store.close();context=null;robot=chosen=removed=cause="";$("history").replaceChildren();$("moreHistory").hidden=true;$("lastSync").textContent="";$("saveStatus").textContent="";$("sendStatus").textContent="";removed="";render();
 if(!id)return;
 const store=await window.pbLiteStore.openLiteStore(indexedDB,id);
 if(n!==epoch||!current(id,g)){store.close();return;}
 const operator=await store.read("operator")||"";
 if(n!==epoch||!current(id,g)){store.close();return;}
 const queueApi=window.pbLiteQueue;
 context={id,g,store,operator,exchange:window.pbLiteExchange.createExchangeController({store,queueApi,canEdit:()=>current(id,g)&&window.pbCanEdit(),makeId:()=>crypto.randomUUID(),now:()=>new Date().toISOString()}),delivery:window.pbLiteDelivery.createDelivery({store,api:window.pbApi,queueApi,accountId:id,sessionGeneration:g,isCurrent:current})};
 const c=context;
 render();if(operator)$("layout").scrollIntoView({block:"start"});
 try{
 const cached=await store.read("historySnapshot");
 if(context!==c||!current(id,g))return;
 if(cached&&Array.isArray(cached.history)){
 c.history=cached.history;c.rejectedActions=cached.rejectedActions||[];
 $("lastSync").textContent="Senast hämtad: "+new Date(cached.time).toLocaleString("sv-SE")+" (lokal historik)";
 }
 }catch(e){if(context===c)report(e);}
 if(context!==c||!current(id,g))return;
 await updatePending(c);
 if(context===c&&current(id,g)&&navigator.onLine)scheduleSync(c);
 else if(context===c)$("sendStatus").textContent="Offline – lokal historik";
}
function scheduleSync(c){
 if(context!==c||!current(c.id,c.g))return;
 if(!navigator.onLine){$("sendStatus").textContent="Väntar på överföring";return;}
 c.syncRequested=true;
 if(c.syncTask||c.loading)return;
 c.syncTask=(async()=>{while(c.syncRequested&&context===c&&current(c.id,c.g)&&navigator.onLine){
 c.syncRequested=false;
 try{await refresh(c);}catch(e){if(context===c)report(e);c.syncRequested=false;break;}
 }})().finally(()=>{c.syncTask=null;if(c.syncRequested&&!c.loading&&navigator.onLine)scheduleSync(c);});
}
async function refresh(c,more=false){
 if(!c||c.loading)return;
 c.loading=true;c.syncWarning="";$("moreHistory").disabled=true;$("refresh").disabled=true;
 try{
 if(!c||!current(c.id,c.g))return;
 if(!more){try{await c.delivery.flush();await flushActions(c);}catch(e){if(context!==c||!current(c.id,c.g))return;report(e);c.syncWarning=e.message;}}
 const rejectedActions=await c.store.read("actionRejected")||[];
 const rejected=rejectedActions.length;
 const cursor=more&&c.cursor;
 const suffix=cursor?"&or=(occurred_at.lt."+encodeURIComponent(cursor.occurred_at)+",and(occurred_at.eq."+encodeURIComponent(cursor.occurred_at)+",id.lt."+encodeURIComponent(cursor.id)+"))":"";
 const rows=await window.pbApi("pb_lite_events?select=*&order=occurred_at.desc,id.desc&limit=11"+suffix,{accountId:c.id,sessionGeneration:c.g});
 if(context!==c||!current(c.id,c.g))return;
 const hasMore=rows.length>10;rows.splice(10);
 const actions=[];
 if(rows.length){
   for(let offset=0;;offset+=100){
     const page=await window.pbApi("pb_lite_actions?select=*&event_id=in.("+rows.map(r=>encodeURIComponent(r.id)).join(",")+")&order=received_at.asc,id.asc&limit=100&offset="+offset,{accountId:c.id,sessionGeneration:c.g});
     actions.push(...page);if(page.length<100)break;
   }
 }
 if(context!==c||!current(c.id,c.g))return;
 const page=window.pbLiteHistory.buildHistory(rows,actions);

 c.history=more?[...(c.history||[]),...page.filter(x=>!(c.history||[]).some(y=>y.id===x.id))]:page;
 c.cursor=rows.at(-1)||(more?c.cursor:null);
 c.rejectedActions=rejectedActions;
 await updatePending(c);
 if(context!==c||!current(c.id,c.g))return;
 $("moreHistory").hidden=!hasMore;
 renderHistory(c);
 const time=new Date().toISOString();
 $("lastSync").textContent="Uppdaterad: "+new Date(time).toLocaleString("sv-SE");
 if(!more){try{await c.store.write("historySnapshot",{history:c.history,rejectedActions,time});}catch(e){if(context===c)console.warn("History cache unavailable",e);}}
 if(context!==c||!current(c.id,c.g))return;
 const pending=(await c.store.read("queue")||[]).length+(await c.store.read("actionQueue")||[]).length;
 if(context!==c||!current(c.id,c.g))return;
 $("sendStatus").textContent=[c.syncWarning,pending?"Väntar på överföring: "+pending:"",rejected?"Avvisade åtgärder: "+rejected:""].filter(Boolean).join(" · ")||"Sparat i gemensam databas";
 }finally{c.loading=false;if(context===c){$("moreHistory").disabled=false;render();renderHistory(c);if(c.syncRequested&&!c.syncTask)scheduleSync(c);}}
}
async function flushActions(c){
 const opts={accountId:c.id,sessionGeneration:c.g};
 let rejected=0;
 for(const action of await c.store.read("actionQueue")||[]){
   if(!current(c.id,c.g))throw Error("Sessionen har ändrats");
   const path="pb_lite_actions?select=id,event_id,kind,user_id&id=eq."+encodeURIComponent(action.id);
   let rows=await window.pbApi(path,opts);
   if(!rows.length){
     try{await window.pbApi("pb_lite_actions",{...opts,method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify(action)});}catch(e){
       if(e.code!=="23514")throw e;
       rows=await window.pbApi(path,opts);
       if(!rows.length){
         if(!current(c.id,c.g))throw Error("Sessionen har ändrats");
         await c.store.mutate("actionRejected",q=>[...(q||[]).filter(a=>a.id!==action.id),{...action,errorCode:e.code}]);
         await c.store.mutate("actionQueue",q=>(q||[]).filter(a=>a.id!==action.id));
         rejected++;continue;
       }
     }
     rows=await window.pbApi(path,opts);
   }
   if(rows.length!==1||rows[0].event_id!==action.event_id||rows[0].kind!==action.kind||rows[0].user_id!==c.id)throw Error("Åtgärden kunde inte verifieras");
   if(!current(c.id,c.g))throw Error("Sessionen har ändrats");
   await c.store.mutate("actionQueue",q=>(q||[]).filter(a=>a.id!==action.id));
 }
 return rejected;
}
async function changeHistory(c,log,kind){
 if(context!==c||!current(c.id,c.g)||!window.pbCanEdit()||busy||c.loading||log.status==="voided")return;
 if(kind==="void"&&!window.confirm("Annullera bytet?"))return;
 busy=true;
 try{
   render();renderHistory(c);
   await c.store.mutate("actionQueue",q=>{if((q||[]).some(a=>a.event_id===log.id))throw Error("En åtgärd väntar redan på överföring");return [...(q||[]),{id:crypto.randomUUID(),event_id:log.id,kind}];});
   $("saveStatus").textContent="Åtgärd sparad på den här enheten";await updatePending(c);
   if(navigator.onLine)await refresh(c);else $("sendStatus").textContent="Väntar på överföring";
 }catch(e){if(context===c)report(e);}finally{busy=false;render();if(context===c)renderHistory(c);}
}
async function updatePending(c){
 const exchanges=await c.store.read("queue")||[];
 const actions=await c.store.read("actionQueue")||[];
 if(context!==c||!current(c.id,c.g))return;
 c.pendingExchanges=exchanges;c.pendingActions=actions;
 renderHistory(c);
}
function renderHistory(c){
 const target=$("history"),filter=$("filter").value;
 target.replaceChildren();
 for(const event of c.pendingExchanges||[]){const p=document.createElement("p");p.textContent="Väntar på överföring: "+event.robot_id+" · "+"IN "+event.after_pistol+" · UT "+event.before_pistol;target.append(p);}
 for(const action of c.pendingActions||[]){const p=document.createElement("p");p.textContent="Väntande åtgärd: "+action.kind+" · "+action.event_id;target.append(p);}
 for(const action of c.rejectedActions||[]){
   const p=document.createElement("p");p.textContent="Avvisad åtgärd: "+action.kind+" · "+action.event_id+" · "+action.errorCode;target.append(p);
 }
 for(const log of c.history||[]){
   if(filter!=="all"&&filter!==log.status)continue;
   const box=document.createElement("article"),title=document.createElement("strong"),head=document.createElement("div"),status=document.createElement("strong");
   box.className="history-card history-"+log.status;
   head.className="history-head";title.textContent=log.robot;
   status.className="history-state";status.textContent=({untransferred:"● Ej överförd",transferred:"✓ ÖVERFÖRD",voided:"Annullerad"})[log.status];
   head.append(title,status);box.append(head);
   const rows=document.createElement("div");rows.className="history-rows";
   for(const row of window.pbLiteHistory.transferRows(log)){
     const line=document.createElement("div"),main=document.createElement("div"),label=document.createElement("strong"),numbers=document.createElement("strong"),detail=document.createElement("div");
     line.className="history-line";main.className="history-main";label.className="history-direction history-"+row.direction.toLowerCase();label.textContent=row.direction;
     numbers.textContent=row.robotCode+" · "+row.pistol;main.append(label,numbers);
     detail.className="history-detail";detail.textContent=[new Date(row.date).toLocaleDateString("sv-SE"),...(row.direction==="UT"?[log.cause]:[]),row.operator].join(" · ");
     line.append(main,detail);rows.append(line);
   }
   if(log.status==="voided"){const detail=document.createElement("p");detail.textContent=[log.before+" → "+log.after,log.cause,log.operator,new Date(log.time).toLocaleString("sv-SE")].join(" · ");box.append(detail);}else box.append(rows);
   if(log.status!=="voided"){
     for(const [kind,label] of [[log.status==="transferred"?"untransfer":"transfer",log.status==="transferred"?"Ångra överföring":"Markera som överförd"],["void","Annullera"]]){
       const button=document.createElement("button");button.type="button";button.textContent=label;button.className="history-action history-action-"+kind;
       button.disabled=busy||!current(c.id,c.g)||!window.pbCanEdit()||!!c.loading||(c.pendingActions||[]).some(a=>a.event_id===log.id);
       button.onclick=()=>changeHistory(c,log,kind);box.append(button);
     }
   }
   target.append(box);
 }
}
$("filter").onchange=()=>{if(context)renderHistory(context);};
function report(e){$("sendStatus").textContent=e.message;}
$("changeOperator").onclick=()=>{$("operator").value=context?.operator||"";$("operatorEdit").hidden=false;};
$("saveOperator").onclick=async()=>{const c=context,v=$("operator").value.trim();if(!c||!v||!current(c.id,c.g))return;try{await c.store.write("operator",v);if(context===c){c.operator=v;render();}}catch(e){report(e);}};
$("save").onclick=async()=>{const c=context;if(!c||busy||!current(c.id,c.g)||!window.pbCanEdit())return;busy=true;render();try{
 await c.exchange.save({robot,before:removed,after:chosen,cause,operator:c.operator});
 if(context!==c)return;
 robot=chosen=removed=cause="";$("saveStatus").textContent="Sparat på den här enheten";render();$("layout").scrollIntoView({block:"start"});await updatePending(c);
 scheduleSync(c);
 }catch(e){if(context===c)report(e);}finally{busy=false;render();}};
$("refresh").onclick=()=>{if(!busy)refresh(context).catch(report);};
$("moreHistory").onclick=()=>{if(!busy)refresh(context,true).catch(report);};
window.addEventListener("pb-auth-change",()=>activate().catch(report));
window.addEventListener("pb-offline-expired",render);
activate().catch(report);
})();
