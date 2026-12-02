"use strict";
(()=>{
const $=id=>document.getElementById(id);
let context=null,robot="",chosen="",cause="",busy=false,epoch=0;
const ids=Array.from({length:30},(_,i)=>String(i+1)).concat("Ny");
const current=(id,g)=>window.pbLiteAccount()===id&&window.pbLiteSessionGeneration()===g;
function render(){
 const c=context,editable=!!c&&current(c.id,c.g)&&window.pbCanEdit()&&!busy&&!c.loading;
 window.pbLiteInput.renderLayout({layout:$("layout"),robot,reference:c?.reference||{},editable,choose:r=>{
 robot=r;chosen="";cause="";$("removed").value=c.reference[r]||"";render();$("entry").scrollIntoView({behavior:"smooth"});
 }});
 $("entry").hidden=!robot||!c;
 $("operatorDisplay").textContent=c?.operator||"";
 $("operatorEdit").hidden=!c||!!c.operator;
 $("changeOperator").disabled=!editable;$("saveOperator").disabled=!editable;$("refresh").disabled=!editable||!!c?.loading;
 if(robot&&c){$("selected").textContent=robot;window.pbLiteInput.renderChoices({getElement:$,chosen,cause,editable,onPistol:v=>{chosen=v;render();},onCause:v=>{cause=v;render();}});}
 $("save").disabled=!editable||!robot||!chosen||!cause||!$("removed").value||!c?.operator;
}
async function activate(){
 const n=++epoch,id=window.pbLiteAccount(),g=window.pbLiteSessionGeneration();
 context?.store.close();context=null;robot=chosen=cause="";$("history").replaceChildren();$("moreHistory").hidden=true;$("lastSync").textContent="";$("saveStatus").textContent="";$("sendStatus").textContent="";$("removed").value="";render();
 if(!id)return;
 const store=await window.pbLiteStore.openLiteStore(indexedDB,id);
 if(n!==epoch||!current(id,g)){store.close();return;}
 const operator=await store.read("operator")||"";
 if(n!==epoch||!current(id,g)){store.close();return;}
 const queueApi=window.pbLiteQueue;
 context={id,g,store,operator,reference:{},exchange:window.pbLiteExchange.createExchangeController({store,queueApi,canEdit:()=>current(id,g)&&window.pbCanEdit(),makeId:()=>crypto.randomUUID(),now:()=>new Date().toISOString()}),delivery:window.pbLiteDelivery.createDelivery({store,api:window.pbApi,queueApi,accountId:id,sessionGeneration:g,isCurrent:current})};
 render();await updatePending(context);
}
async function refresh(c,more=false){
 if(!c||c.loading)return;
 c.loading=true;$("moreHistory").disabled=true;$("refresh").disabled=true;
 try{
 if(!c||!current(c.id,c.g))return;
 if(!more){await c.delivery.flush();await flushActions(c);}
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
 if(!more){
   const reference={};
   const opts={accountId:c.id,sessionGeneration:c.g};
   for(const booth of ["PR1","PR2","TC1","TC2"]){
     for(let n=1;n<=4;n++){
       const robotId="R"+n+booth;
       let found=false;
       for(let offset=0;!found;offset+=20){
         const candidates=await window.pbApi("pb_lite_events?select=id,after_pistol&robot_id=eq."+robotId+"&order=occurred_at.desc,id.desc&limit=20&offset="+offset,opts);
         if(candidates.length){
           const voids=await window.pbApi("pb_lite_actions?select=event_id&kind=eq.void&event_id=in.("+candidates.map(e=>encodeURIComponent(e.id)).join(",")+")&limit=20",opts);
           const excluded=new Set(voids.map(v=>v.event_id));
           const event=candidates.find(e=>!excluded.has(e.id));
           if(event){reference[robotId]=event.after_pistol;found=true;}
         }
         if(candidates.length<20)break;
       }
     }
   }
   for(const event of await c.store.read("queue")||[])reference[event.robot_id]=event.after_pistol;
   if(context!==c||!current(c.id,c.g))return;
   c.reference=reference;
 }
 c.history=more?[...(c.history||[]),...page.filter(x=>!(c.history||[]).some(y=>y.id===x.id))]:page;
 c.cursor=rows.at(-1)||(more?c.cursor:null);
 c.rejectedActions=rejectedActions;
 await updatePending(c);
 if(context!==c||!current(c.id,c.g))return;
 $("moreHistory").hidden=!hasMore;
 renderHistory(c);
 $("lastSync").textContent="Uppdaterad: "+new Date().toLocaleString("sv-SE");
 const pending=(await c.store.read("queue")||[]).length+(await c.store.read("actionQueue")||[]).length;
 if(context!==c||!current(c.id,c.g))return;
 $("sendStatus").textContent=[pending?"Väntar på överföring: "+pending:"",rejected?"Avvisade åtgärder: "+rejected:""].filter(Boolean).join(" · ")||"Sparat i gemensam databas";
 }finally{c.loading=false;if(context===c){$("moreHistory").disabled=false;render();renderHistory(c);}}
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
 for(const event of c.pendingExchanges||[]){const p=document.createElement("p");p.textContent="Väntar på överföring: "+event.robot_id+" · "+event.before_pistol+" → "+event.after_pistol;target.append(p);}
 for(const action of c.pendingActions||[]){const p=document.createElement("p");p.textContent="Väntande åtgärd: "+action.kind+" · "+action.event_id;target.append(p);}
 for(const action of c.rejectedActions||[]){
   const p=document.createElement("p");p.textContent="Avvisad åtgärd: "+action.kind+" · "+action.event_id+" · "+action.errorCode;target.append(p);
 }
 for(const log of c.history||[]){
   if(filter!=="all"&&filter!==log.status)continue;
   const box=document.createElement("article"),title=document.createElement("strong");
   title.textContent=log.robot+" · "+window.pbLiteHistory.robotCode(log.robot);
   box.append(title);
   const detail=document.createElement("p");
   detail.textContent=[log.cause,log.operator,new Date(log.time).toLocaleString("sv-SE"),({untransferred:"Ej överförd",transferred:"Överförd",voided:"Annullerad"})[log.status]].join(" · ");
   box.append(detail);
   for(const row of window.pbLiteHistory.transferRows(log)){
     const p=document.createElement("p");p.textContent=[row.direction,row.robotCode,row.pistol,new Date(row.date).toLocaleDateString("sv-SE"),row.operator].join(" · ");box.append(p);
   }
   if(log.status!=="voided"){
     for(const [kind,label] of [[log.status==="transferred"?"untransfer":"transfer",log.status==="transferred"?"Ångra överföring":"Markera som överförd"],["void","Annullera"]]){
       const button=document.createElement("button");button.type="button";button.textContent=label;
       button.disabled=busy||!current(c.id,c.g)||!window.pbCanEdit()||!!c.loading||(c.pendingActions||[]).some(a=>a.event_id===log.id);
       button.onclick=()=>changeHistory(c,log,kind);box.append(button);
     }
   }
   target.append(box);
 }
}
$("filter").onchange=()=>{if(context)renderHistory(context);};
function report(e){$("sendStatus").textContent=e.message;}
$("removed").replaceChildren(...["",...ids].map(v=>{const o=document.createElement("option");o.value=v;o.textContent=v||"Välj";return o;}));
$("removed").onchange=render;
$("changeOperator").onclick=()=>{$("operator").value=context?.operator||"";$("operatorEdit").hidden=false;};
$("saveOperator").onclick=async()=>{const c=context,v=$("operator").value.trim();if(!c||!v||!current(c.id,c.g))return;try{await c.store.write("operator",v);if(context===c){c.operator=v;render();}}catch(e){report(e);}};
$("save").onclick=async()=>{const c=context;if(!c||busy||c.loading||!current(c.id,c.g)||!window.pbCanEdit())return;busy=true;try{
 const event=await c.exchange.save({robot,before:$("removed").value,after:chosen,cause,operator:c.operator});
 if(context!==c)return;
 c.reference[event.robot_id]=event.after_pistol;robot=chosen=cause="";$("removed").value="";$("saveStatus").textContent="Sparat på den här enheten";render();await updatePending(c);
 if(navigator.onLine)await refresh(c);else $("sendStatus").textContent="Väntar på överföring";
 }catch(e){if(context===c)report(e);}finally{busy=false;render();}};
$("refresh").onclick=()=>{if(!busy)refresh(context).catch(report);};
$("moreHistory").onclick=()=>{if(!busy)refresh(context,true).catch(report);};
window.addEventListener("pb-auth-change",()=>activate().catch(report));
window.addEventListener("pb-offline-expired",render);
activate().catch(report);
})();
