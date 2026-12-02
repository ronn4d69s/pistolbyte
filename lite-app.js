"use strict";
(()=>{
const $=id=>document.getElementById(id);
let context=null,robot="",chosen="",cause="",busy=false,epoch=0;
const ids=Array.from({length:30},(_,i)=>String(i+1)).concat("Ny");
const current=(id,g)=>window.pbLiteAccount()===id&&window.pbLiteSessionGeneration()===g;
function render(){
 const c=context,editable=!!c&&current(c.id,c.g)&&window.pbCanEdit()&&!busy;
 window.pbLiteInput.renderLayout({layout:$("layout"),robot,reference:c?.reference||{},editable,choose:r=>{
 robot=r;chosen="";cause="";$("removed").value=c.reference[r]||"";render();$("entry").scrollIntoView({behavior:"smooth"});
 }});
 $("entry").hidden=!robot||!c;
 $("operatorDisplay").textContent=c?.operator||"";
 $("operatorEdit").hidden=!c||!!c.operator;
 $("changeOperator").disabled=!editable;$("saveOperator").disabled=!editable;$("refresh").disabled=!editable;
 if(robot&&c){$("selected").textContent=robot;window.pbLiteInput.renderChoices({getElement:$,chosen,cause,editable,onPistol:v=>{chosen=v;render();},onCause:v=>{cause=v;render();}});}
 $("save").disabled=!editable||!robot||!chosen||!cause||!$("removed").value||!c?.operator;
}
async function activate(){
 const n=++epoch,id=window.pbLiteAccount(),g=window.pbLiteSessionGeneration();
 context?.store.close();context=null;robot=chosen=cause="";render();
 if(!id)return;
 const store=await window.pbLiteStore.openLiteStore(indexedDB,id);
 if(n!==epoch||!current(id,g)){store.close();return;}
 const operator=await store.read("operator")||"";
 if(n!==epoch||!current(id,g)){store.close();return;}
 const queueApi=window.pbLiteQueue;
 context={id,g,store,operator,reference:{},exchange:window.pbLiteExchange.createExchangeController({store,queueApi,canEdit:()=>current(id,g)&&window.pbCanEdit(),makeId:()=>crypto.randomUUID(),now:()=>new Date().toISOString()}),delivery:window.pbLiteDelivery.createDelivery({store,api:window.pbApi,queueApi,accountId:id,sessionGeneration:g,isCurrent:current})};
 render();
}
async function refresh(c){
 if(!c||!current(c.id,c.g))return;
 await c.delivery.flush();
 const rows=await window.pbApi("pb_lite_events?select=*&order=occurred_at.desc,id.desc&limit=10",{accountId:c.id,sessionGeneration:c.g});
 if(context!==c||!current(c.id,c.g))return;
 $("history").replaceChildren();
 for(const r of rows){const p=document.createElement("p");p.textContent=[r.robot_id,r.before_pistol+" → "+r.after_pistol,r.reason,r.operator_name,r.occurred_at].join(" · ");$("history").append(p);}
 $("lastSync").textContent="Uppdaterad: "+new Date().toLocaleString("sv-SE");
 $("sendStatus").textContent="Sparat i gemensam databas";
}
function report(e){$("sendStatus").textContent=e.message;}
$("removed").replaceChildren(...["",...ids].map(v=>{const o=document.createElement("option");o.value=v;o.textContent=v||"Välj";return o;}));
$("removed").onchange=render;
$("changeOperator").onclick=()=>{$("operator").value=context?.operator||"";$("operatorEdit").hidden=false;};
$("saveOperator").onclick=async()=>{const c=context,v=$("operator").value.trim();if(!c||!v||!current(c.id,c.g))return;try{await c.store.write("operator",v);if(context===c){c.operator=v;render();}}catch(e){report(e);}};
$("save").onclick=async()=>{const c=context;if(!c||busy)return;busy=true;try{
 const event=await c.exchange.save({robot,before:$("removed").value,after:chosen,cause,operator:c.operator});
 if(context!==c)return;
 c.reference[event.robot_id]=event.after_pistol;robot=chosen=cause="";$("saveStatus").textContent="Sparat på den här enheten";render();
 await refresh(c);
 }catch(e){report(e);}finally{busy=false;render();}};
$("refresh").onclick=()=>refresh(context).catch(report);
window.addEventListener("pb-auth-change",()=>activate().catch(report));
window.addEventListener("pb-offline-expired",render);
activate().catch(report);
})();
