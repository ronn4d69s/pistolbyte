"use strict";
const {serverFilter,beforeCursor,compareHistory}=window.pbHistoryQueries;
const $=id=>document.getElementById(id), ids=Array.from({length:30},(_,i)=>String(i+1)).concat("Ny"), boxes=["PR1","PR2","TC1","TC2"], robots=boxes.flatMap(b=>[1,2,3,4].map(n=>"R"+n+b));
let db,state, syncing=false,robot="",mode="byte",chosen="",cause="",busy=false;
let serverConfirmed=false, confirmingPending=false;
const confirmedPending=new Set(), voidDrafts=new Map();
let correctionFromPending=false, transferInProgress=false, transferAvailable=false, searchEpoch=0, searchMore=false, searchBusy=false;
let filteredRows=[], historyPageVersion=0, historyClockAvailable=null, voidAvailable=null, voidInProgress=false;
const motionBehavior=()=>window.matchMedia?.("(prefers-reduced-motion: reduce)").matches?"auto":"smooth";
const PAGE=10;let extraLogs=[],pendingRobots=new Set(),historyMore=true,historyLoading=false,historyEpoch=0,lastEditing=null;
const seed=()=>({mounted:Object.fromEntries(robots.map((r,i)=>[r,ids[i]])),logs:[],operator:"",queue:[],revisions:{},ready:false});
function open(){return new Promise((resolve,reject)=>{const q=indexedDB.open("pistolbyte-shared-demo",1);q.onupgradeneeded=()=>q.result.createObjectStore("data");q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});}
function load(){return new Promise((resolve,reject)=>{const q=db.transaction("data").objectStore("data").get("state");q.onsuccess=()=>resolve(q.result||seed());q.onerror=()=>reject(q.error);});}
async function mutate(update,successMessage="Sparat på den här enheten"){
  if(!window.pbCanEdit?.()){
    $("saveStatus").textContent="Logga in för att redigera";
    return false;
  }
  if(busy)return false;
  busy=true;
  try{
    state=await new Promise((resolve,reject)=>{
      const transaction=db.transaction("data","readwrite");
      const store=transaction.objectStore("data");
      const request=store.get("state");
      let next;
      request.onsuccess=()=>{
        try{
          next=request.result||seed();
          update(next);
          next.logs=next.logs.slice(-PAGE);
          store.put(next,"state");
        }catch(error){
          reject(error);
          transaction.abort();
        }
      };
      transaction.oncomplete=()=>resolve(next);
      transaction.onabort=()=>reject(transaction.error||Error("Avbruten"));
      transaction.onerror=()=>reject(transaction.error||Error("Databasfel"));
    });
  }catch(error){
    $("saveStatus").textContent="Kunde inte spara på den här enheten · "+error.message;
    return false;
  }finally{
    busy=false;
    if(syncAgain&&!syncing){syncAgain=false;setTimeout(requestSync,0);}
  }
  render();
  if(successMessage)$("saveStatus").textContent=successMessage;
  return true;
}
function el(tag,text,parent){const x=document.createElement(tag);x.textContent=text;parent.append(x);return x;}
function btn(parent,text,fn,cls=""){const b=el("button",text,parent);b.className=cls;b.onclick=fn;return b;}
function owner(s,id,except){return robots.find(r=>r!==except&&s.mounted[r]===id);}
function pending(s,r){return pendingRobots.has(r)||s.logs.some(l=>l.type==="byte"&&l.status==="pending"&&l.robot===r);}
let startupPositioned=false;
function positionOnStartup(){if(startupPositioned||!state||!window.pbCanEdit?.())return;startupPositioned=true;mode="byte";robot="";chosen="";cause="";render();if(state.operator)requestAnimationFrame(()=>{if(window.pbCanEdit?.())$("normal").parentElement.scrollIntoView({block:"start",behavior:"instant"});});}
function queuedForRobot(snapshot,id){return snapshot.queue.find(event=>event.robot_id===id);}
function choose(r){if(!window.pbCanEdit?.()||!state.ready||queuedForRobot(state,r))return;robot=r;chosen="";cause="";$("removed").value=state.mounted[r]||"";render();$("entry").scrollIntoView({behavior:motionBehavior()});}
function showSendStatus(){
  const waiting=state.queue.length;
  $("sendStatus").textContent=waiting
    ? waiting+" väntar på att skickas"
    : serverConfirmed?"Sparat i gemensam databas":"";
}
const offlineStatus="Offline · när anslutningen återkommer, tryck på Uppdatera om synkroniseringen inte startar.";
function render(){const focusKey=document.activeElement?.dataset?.pbFocus;showSendStatus();const editable=!!window.pbCanEdit?.();for(const id of ["normal","correct","changeOperator","saveOperator","operator"])$(id).disabled=!editable;if(!editable&&navigator.onLine)robot="";$("operatorEdit").hidden=!editable||!!state.operator;$("export").hidden=!editable;const layout=$("layout");layout.replaceChildren();el("strong","LINE 1",layout);el("span","↓",layout);el("strong","LINE 2",layout);boxes.forEach((b,i)=>{if(i%2)el("span","↓",layout).className="arrow";const box=el("div","",layout);box.className="booth";el("strong",b,box);const grid=el("div","",box);grid.className="robots";for(const side of [[2,4],[1,3]]){const col=el("div","",grid);for(const n of side){const r="R"+n+b;const button=btn(col,"R"+n,()=>choose(r),robot===r?"active":"");button.setAttribute("aria-pressed",String(robot===r));button.setAttribute("aria-label",r);button.setAttribute("data-pb-focus","robot-"+r);const local=queuedForRobot(state,r);const mountedLabel=el("small","P: "+(state.mounted[r]||"?")+(pending(state,r)?" ⚠":""),button);mountedLabel.id="mounted-"+r;button.setAttribute("aria-describedby",mountedLabel.id);if(local)el("small","Ej skickat → "+(local.after_pistol||"?"),button);button.disabled=!editable||!!local;}}});$("normal").className=mode==="byte"?"active":"";$("correct").className=mode==="correct"?"active":"";$("normal").setAttribute("aria-pressed",String(mode==="byte"));$("correct").setAttribute("aria-pressed",String(mode==="correct"));$("entry").hidden=!robot;if(robot){$("selected").textContent=robot;$("removedLabel").hidden=mode==="correct";$("newLabel").textContent=mode==="correct"?"Bekräftat pistolnummer":"Monterad pistol";$("reason").hidden=mode==="correct";const grid=$("numbers");grid.replaceChildren();for(const id of ids.concat(mode==="correct"?["?"]:[])){const other=owner(state,id,robot);const b=btn(grid,id+(other?" · "+other:""),()=>{chosen=id;render();if(mode==="byte")requestAnimationFrame(()=>{const a=$("reason").getBoundingClientRect(),b=$("save").getBoundingClientRect();window.scrollBy({top:(a.top+b.bottom)/2-window.innerHeight/2,behavior:motionBehavior()});});},chosen===id?"active":other?"conflict":"");b.setAttribute("aria-pressed",String(chosen===id));b.setAttribute("data-pb-focus","pistol-"+id);b.disabled=mode==="byte"&&id===$("removed").value;}const reasons=$("reasons");reasons.replaceChildren();for(const c of ["Läck","Dropp","Nål","Stopp","Övrigt"]){const reasonButton=btn(reasons,c,()=>{cause=c;render();},cause===c?"active":"");reasonButton.setAttribute("aria-pressed",String(cause===c));reasonButton.setAttribute("data-pb-focus","reason-"+c);}$("warning").textContent=mode==="byte"&&($("removed").value!==state.mounted[robot]||owner(state,chosen,robot))?"Avvikelse – kontrollera och korrigera. Byte sparas som väntande.":mode==="correct"&&owner(state,chosen,robot)?"Numret finns på en annan robot. Kontrollera den först.":"";$("save").disabled=!editable||!!queuedForRobot(state,robot)||!state.operator||!chosen||(mode==="byte"&&(!cause||!$("removed").value||chosen===$("removed").value||pending(state,robot)));}renderHistory();if(!editable)for(const button of $("history").querySelectorAll("button"))button.disabled=true;
if(focusKey){
  for(const control of document.querySelectorAll("[data-pb-focus]")){
    if(control.dataset.pbFocus===focusKey&&!control.disabled){control.focus({preventScroll:true});break;}
  }
}}
function record(type,fields){return {id:crypto.randomUUID(),type,time:new Date().toISOString(),operator:state.operator||"Demo",...fields};}
function eventLog(e){return {id:e.id,robot:e.robot_id,type:e.kind==="BYTE"?"byte":"korrigering",before:e.before_pistol,after:e.after_pistol,time:e.occurred_at,operator:e.operator_name||"",cause:e.reason,receivedAt:e.received_at,confirmedAt:e.confirmed_at,confirmationOrder:e.confirmation_order,transferredAt:e.transferred_at??null,status:e.is_voided?"voided":e.status==="pending"?"pending":e.kind==="KORRIGERING"?"confirmed":e.transferred_at?"transferred":"untransferred"};}
function eventQuery(editing){return "pb_events?select=id,robot_id,kind,occurred_at,before_pistol,after_pistol,reason,status,transferred_at"+(voidAvailable?",is_voided":"")+(editing?",operator_name"+(historyClockAvailable?",received_at,confirmed_at,confirmation_order":""):"")+"&order=occurred_at.desc,id.desc";}
function startCorrectionFromPending(log){
  if(!window.pbCanEdit?.()||!state.ready||queuedForRobot(state,log.robot))return;
  correctionFromPending=true;
  mode="correct";
  choose(log.robot);
  $("historyStatus").textContent="Kontrollera det fysiska pistolnumret. Bekräfta bytet separat efter korrigeringen.";
}
async function searchHistory(append=false){
  const filter=$("filter").value;
  if(filter==="all"||(append&&(searchBusy||!searchMore)))return;
  const epoch=++searchEpoch,editing=!!window.pbCanEdit?.();
  const cursor=append?filteredRows.at(-1):null;
  if(!append){filteredRows=[];searchMore=false;}
  searchBusy=true;
  renderHistory();
  try{
    if(filter==="voided"&&!voidAvailable)return;
    const validity=voidAvailable?(filter==="voided"?"&is_voided=eq.true":"&is_voided=eq.false"):"";
    const page=await window.pbApi(eventQuery(editing)+serverFilter(filter)+validity+"&limit="+PAGE+(cursor?beforeCursor(cursor):""));
    if(epoch!==searchEpoch||filter!==$("filter").value||editing!==!!window.pbCanEdit?.())return;
    filteredRows=[...new Map([...filteredRows,...page.map(eventLog)].map(log=>[log.id,log])).values()];
    searchMore=page.length===PAGE;
    $("searchStatus").textContent=filteredRows.length?"":"Inga träffar";
  }catch(error){
    if(epoch===searchEpoch)$("searchStatus").textContent="Kunde inte söka i historiken · "+error.message;
  }finally{
    if(epoch===searchEpoch){searchBusy=false;renderHistory();}
  }
}
async function refreshUntransferredCount(){
  const epoch=historyEpoch;
  if(!window.pbCanEdit?.()){$("untransferredCount").textContent="";return;}
  try{
    const count=await window.pbApi("rpc/pb_untransferred_count");
    if(epoch!==historyEpoch||!window.pbCanEdit?.())return;
    if(!Number.isSafeInteger(count)||count<0)throw Error("Ogiltigt antal");
    $("untransferredCount").textContent="Ej överförda: "+count;
    if(!transferAvailable){transferAvailable=true;renderHistory();}
  }catch{
    if(epoch===historyEpoch&&window.pbCanEdit?.())$("untransferredCount").textContent="Antal ej överförda kunde inte hämtas.";
  }
}
async function changeTransfer(log){
  if(!transferAvailable||transferInProgress||!window.pbCanEdit?.()||!navigator.onLine||!state.operator)return;
  const epoch=historyEpoch,transfer=log.status==="untransferred";
  if(!transfer&&!log.transferredAt){$("historyStatus").textContent="Uppdatera historiken innan du försöker igen.";return;}
  transferInProgress=true;
  renderHistory();
  try{
    const result=await window.pbApi("rpc/pb_set_transferred",{
      method:"POST",
      body:JSON.stringify({event_id:log.id,transfer,expected_transferred_at:log.transferredAt??null,operator_name:state.operator})
    });
    if(epoch!==historyEpoch||!window.pbCanEdit?.())return;
    if(result!==(transfer?"transferred":"untransferred")){
      $("historyStatus").textContent="Historiken har ändrats. Uppdatera innan du försöker igen.";
      return;
    }
    const rows=await window.pbApi(eventQuery(true)+"&id=eq."+encodeURIComponent(log.id));
    if(epoch!==historyEpoch||!window.pbCanEdit?.())return;
    if(rows.length!==1||rows[0].id!==log.id)throw Error("Posten kunde inte läsas tillbaka");
    const next=eventLog(rows[0]);
    state.logs=state.logs.map(item=>item.id===log.id?next:item);
    extraLogs=extraLogs.map(item=>item.id===log.id?next:item);
    filteredRows=filteredRows.filter(item=>item.id!==log.id);
    $("historyStatus").textContent=transfer?"Markerat som överfört.":"Markeringen har tagits bort.";
  }catch(error){
    if(epoch===historyEpoch)$("historyStatus").textContent="Kunde inte bekräfta överföringsstatus · "+error.message;
  }finally{
    transferInProgress=false;
    renderHistory();
    requestSync();
  }
}
async function voidExchange(log,reason){
  if(!voidAvailable||voidInProgress||!window.pbCanEdit?.()||!navigator.onLine||!state.operator)return;
  const epoch=historyEpoch,explanation=reason.trim();
  if(!explanation)return;
  voidInProgress=true;
  try{
    const result=await window.pbApi("rpc/pb_void_event",{
      method:"POST",body:JSON.stringify({event_id:log.id,operator_name:state.operator,reason:explanation})
    });
    if(epoch!==historyEpoch||!window.pbCanEdit?.())return;
    if(result==="transferred"){
      $("historyStatus").textContent="Bytet har överförts. Kontrollera den externa loggen innan överföringen ångras.";
      return;
    }
    if(result!=="voided"&&result!=="already_voided")throw Error("Bytet kunde inte annulleras");
    const rows=await window.pbApi(eventQuery(true)+"&id=eq."+encodeURIComponent(log.id));
    if(epoch!==historyEpoch||!window.pbCanEdit?.())return;
    if(rows.length!==1||rows[0].id!==log.id||rows[0].is_voided!==true)throw Error("Annulleringen kunde inte läsas tillbaka");
    const next=eventLog(rows[0]);
    voidDrafts.delete(log.id);
    state.logs=state.logs.map(item=>item.id===log.id?next:item);
    extraLogs=extraLogs.map(item=>item.id===log.id?next:item);
    filteredRows=filteredRows.filter(item=>item.id!==log.id||$("filter").value==="voided");
    $("historyStatus").textContent="Bytet har annullerats. Kontrollera monteringen och använd Korrigering vid behov.";
  }catch(error){
    if(epoch===historyEpoch)$("historyStatus").textContent="Kunde inte bekräfta annulleringen · "+error.message;
  }finally{
    voidInProgress=false;
    renderHistory();
    requestSync();
  }
}
function addVoidAction(card,log){
  if(!voidAvailable||!window.pbCanEdit?.()||log.type!=="byte"||
    !["pending","untransferred"].includes(log.status))return;
  const details=el("details","",card);
  const draft=voidDrafts.get(log.id);
  details.open=!!draft?.open;
  details.ontoggle=()=>{if(details.isConnected)voidDrafts.set(log.id,{open:details.open,reason:reason.value});};
  el("summary","Annullera felregistrerat byte",details);
  el("p","Originalet bevaras. Annulleringen ändrar inte monteringen.",details);
  const label=el("label","Orsak ",details);
  const reason=el("input","",label);
  reason.maxLength=300;
  reason.value=draft?.reason??"";
  reason.oninput=()=>voidDrafts.set(log.id,{open:details.open,reason:reason.value});
  const confirm=btn(details,"Bekräfta annullering",async()=>{
    if(!reason.value.trim())return;
    confirm.disabled=true;
    await voidExchange(log,reason.value);
  });
  confirm.disabled=!navigator.onLine||!state.operator||voidInProgress;
}
function historyRows(){return [...new Map([...extraLogs,...state.logs].map(l=>[l.id,l])).values()].map(log=>confirmedPending.has(log.id)&&log.status==="pending"
  ? {...log,status:"untransferred"} : log
).sort(compareHistory);}
async function rebuildExpandedHistory(latestRows,boundary,editing,visibleCount){
  let page=latestRows, older=[];
  const limit=Math.ceil(visibleCount/PAGE)+20;
  for(let attempt=0;attempt<limit;attempt++){
    if(page.length<PAGE)return {older,more:false};
    const last=eventLog(page.at(-1));
    if(compareHistory(last,boundary)>=0)return {older,more:true};
    page=await window.pbApi(eventQuery(editing)+"&limit="+PAGE+beforeCursor(last));
    older.push(...page.map(eventLog));
  }
  return null;
}
async function moreHistory(){if(historyLoading||!historyMore||!state.ready)return;historyLoading=true;const epoch=historyEpoch,editing=!!window.pbCanEdit?.();renderHistory();try{const last=historyRows().at(-1);if(!last)return;const t=encodeURIComponent(last.time),id=encodeURIComponent(last.id);const rows=await window.pbApi(eventQuery(editing)+"&limit="+PAGE+"&or=(occurred_at.lt."+t+",and(occurred_at.eq."+t+",id.lt."+id+"))");if(epoch!==historyEpoch||editing!==!!window.pbCanEdit?.())return;extraLogs.push(...rows.map(eventLog));historyPageVersion++;historyMore=rows.length===PAGE;$("historyStatus").textContent="";}catch(e){if(epoch===historyEpoch)$("historyStatus").textContent=e.message;}finally{historyLoading=false;renderHistory();}}
async function trimCache(){await new Promise((resolve,reject)=>{const tx=db.transaction("data","readwrite"),store=tx.objectStore("data"),q=store.get("state");q.onsuccess=()=>{if(q.result){const s=q.result;s.logs=s.logs.slice(-PAGE);store.put(s,"state");}};tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);});}
async function confirmPendingByte(log){
  if(confirmingPending||!window.pbCanEdit?.()||!navigator.onLine||!state.operator)return;
  const revision=state.revisions[log.robot];
  if(!Number.isSafeInteger(revision))return;
  const epoch=historyEpoch;
  confirmingPending=true;
  renderHistory();
  try{
    const result=await window.pbApi("rpc/pb_confirm_pending_byte",{
      method:"POST",
      body:JSON.stringify({event_id:log.id,expected_robot_revision:revision,resolver_name:state.operator})
    });
    if(epoch!==historyEpoch||!window.pbCanEdit?.())return;
    if(result==="confirmed"){
      confirmedPending.add(log.id);
      filteredRows=filteredRows.filter(item=>item.id!==log.id);
      $("historyStatus").textContent="Bytet har bekräftats i gemensam databas.";
    }else if(result==="stale_state"){
      $("historyStatus").textContent="Robotens uppgifter har ändrats. Kontrollera dem innan du försöker igen.";
    }else if(result==="conflict"){
      $("historyStatus").textContent="Bytet väntar fortfarande. Kontrollera monterade pistolnummer och korrigera vid behov.";
    }else if(result==="not_pending"){
      $("historyStatus").textContent="Bytet väntar inte längre på bekräftelse.";
    }else{
      throw Error("Okänt svar från databasen");
    }
  }catch(error){
    if(epoch===historyEpoch)$("historyStatus").textContent="Kunde inte bekräfta bytet · "+error.message;
  }finally{
    confirmingPending=false;
    renderHistory();
    requestSync();
  }
}

function renderHistory(){const h=$("history");h.replaceChildren();const f=$("filter").value;const searched=f!=="all";$("moreHistory").hidden=!(searched?searchMore:historyMore)||!state.ready;$("moreHistory").disabled=searched?searchBusy:historyLoading;for(const l of searched?filteredRows:historyRows()){if(searched&&l.status!==f)continue;const d=el("div","",h);d.className="record";el("strong",l.robot+" · "+l.type+" · "+l.before+" → "+l.after,d);if(l.status==="voided")el("p","Annullerat",d);addVoidAction(d,l);el("p",new Date(l.time).toLocaleString("sv-SE")+" · "+l.operator+" · "+(l.cause||"")+" · "+(l.status||""),d);if(l.receivedAt&&window.pbCanEdit?.()){
  const details=el("details","",d);
  el("summary","Tider",details);
  el("p","Händelsetid: "+new Date(l.time).toLocaleString("sv-SE"),details);
  el("p","Mottagen: "+new Date(l.receivedAt).toLocaleString("sv-SE"),details);
  if(l.confirmedAt)el("p","Bekräftad: "+new Date(l.confirmedAt).toLocaleString("sv-SE")+" · ordning "+l.confirmationOrder,details);
}
if(l.type==="byte"&&l.status==="pending"&&window.pbCanEdit?.()){
  const correct=btn(d,"Korrigera robot",()=>startCorrectionFromPending(l));
  correct.disabled=!!queuedForRobot(state,l.robot);
  const confirm=btn(d,"Bekräfta byte",()=>confirmPendingByte(l));
  confirm.disabled=confirmingPending||!navigator.onLine||!state.operator||
    !Number.isSafeInteger(state.revisions[l.robot]);
}
if(l.type==="byte"&&window.pbCanEdit?.()&&["untransferred","transferred"].includes(l.status)){
  const transfer=btn(d,l.status==="transferred"?"Ångra överföring":"Markera överförd",()=>changeTransfer(l));
  transfer.disabled=!transferAvailable||transferInProgress||!navigator.onLine||!state.operator;
}}}
async function init(){db=await open();await trimCache();state=await load();lastEditing=!!window.pbCanEdit?.();$("moreHistory").onclick=()=>($("filter").value==="all"?moreHistory():searchHistory(true));if(!window.pbCanEdit?.()){state={...state,mounted:Object.fromEntries(robots.map(r=>[r,null])),logs:[],ready:false};}$("operator").value=state.operator||"";function showOperator(){const name=state.operator||"";$("operator").value=name;$("operatorDisplay").textContent=name||"Ej registrerad";$("operatorEdit").hidden=!!name;}$("changeOperator").onclick=()=>{$("operatorEdit").hidden=false;$("operator").focus();};$("saveOperator").onclick=async()=>{const name=$("operator").value.trim();if(!name)return;if(await mutate(s=>{s.operator=name;},"Testnamnet sparades på den här enheten")){showOperator();render();}};showOperator();el("option","", $("removed"));for(const id of ids)el("option",id,$("removed"));$("removed").onchange=()=>{chosen="";render();};$("filter").onchange=()=>{searchEpoch++;searchBusy=false;$("searchStatus").textContent="";if($("filter").value==="all")renderHistory();else searchHistory();};$("returnToPending").onclick=()=>{correctionFromPending=false;$("returnToPending").hidden=true;$("filter").value="pending";searchHistory();$("history").scrollIntoView({behavior:motionBehavior()});};for(const [id,m] of [["normal","byte"],["correct","correct"]])$(id).onclick=()=>{mode=m;robot="";chosen="";render();};$("save").onclick=async()=>{if(!window.pbCanEdit?.()||!state.ready||queuedForRobot(state,robot)||syncing)return;const r=robot,a=$("removed").value,b=chosen,c=cause,m=mode;if(!r||!b||!state.operator)return;const event={id:crypto.randomUUID(),robot_id:r,kind:m==="correct"?"KORRIGERING":"BYTE",operator_name:state.operator,occurred_at:new Date().toISOString(),before_pistol:m==="correct"?state.mounted[r]:a,after_pistol:b==="?"?null:b,reason:m==="correct"?null:c,expected_revision:state.revisions[r]};if(!await mutate(s=>{if(queuedForRobot(s,r))throw Error("Det finns redan en lokal post för roboten");s.queue.push(event);}))return;if(m==="correct"&&correctionFromPending)$("returnToPending").hidden=false;if(robot===r&&chosen===b&&cause===c&&mode===m&&$("removed").value===a){robot="";chosen="";cause="";render();}await sync();};$("export").onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({...state,logs:historyRows()},null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="pistolbyte-demo.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};render();positionOnStartup();sync();startRealtime();if("serviceWorker"in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{$("offlineStatus").textContent="Offlinefunktionen kunde inte startas.";});}

let rt=null,rtRetry=null,rtBeat=null,rtTimeout=null,rtDelay=1000,rtRef=0,rtPending=null;
const rtTopic="realtime:pb-sync";
function stopRealtime(){clearTimeout(rtRetry);clearInterval(rtBeat);clearTimeout(rtTimeout);rtRetry=rtBeat=rtTimeout=null;rtPending=null;const old=rt;rt=null;if(old)old.close();}
function startRealtime(){if(rt||document.hidden||!navigator.onLine)return;const ws=rt=new WebSocket(window.pbRealtimeUrl);const send=(topic,event,payload,ref)=>ws.send(JSON.stringify({topic,event,payload,ref,join_ref:topic===rtTopic?"1":null}));
const fail=()=>{if(rt!==ws)return;stopRealtime();if(!document.hidden&&navigator.onLine){rtRetry=setTimeout(startRealtime,rtDelay);rtDelay=Math.min(rtDelay*2,30000);}};
rtTimeout=setTimeout(fail,12000);
ws.onopen=()=>{send(rtTopic,"phx_join",{config:{broadcast:{ack:false,self:false},presence:{enabled:false},postgres_changes:[{event:"UPDATE",schema:"public",table:"pb_sync_signal"}],private:false}},"1");rtBeat=setInterval(()=>{if(rtPending){fail();return;}rtPending=String(++rtRef+1);send("phoenix","heartbeat",{},rtPending);},20000);};
ws.onmessage=e=>{let m;try{m=JSON.parse(e.data);}catch{return;}if(m.event==="phx_reply"&&m.ref===rtPending)rtPending=null;if(m.event==="phx_reply"&&m.ref==="1"){if(m.payload?.status!=="ok"){fail();return;}clearTimeout(rtTimeout);rtDelay=1000;requestSync();}if(m.event==="postgres_changes")requestSync();if(m.event==="phx_error"||m.event==="phx_close"||(m.event==="system"&&m.payload?.status==="error"))fail();};
ws.onerror=fail;ws.onclose=fail;}
let syncAgain=false;
function requestSync(){if(document.hidden)return;if(syncing||busy){syncAgain=true;return;}sync();}

async function pendingStatus(){const found=new Set();for(let offset=0;;offset+=100){const rows=await window.pbApi("pb_events?select=robot_id&kind=eq.BYTE&status=eq.pending&order=id.asc&limit=100&offset="+offset+(voidAvailable?"&is_voided=eq.false":""));for(const row of rows)found.add(row.robot_id);if(rows.length<100||found.size===robots.length)break;}return robots.map(r=>[r,found.has(r)]);}
async function sync(){if(!state||syncing||busy||!window.pbApi)return;if(!navigator.onLine){$("status").textContent=offlineStatus;return;}syncing=true;try{$("status").textContent="Synkroniserar…";const editing=!!window.pbCanEdit?.();for(const event of editing?[...state.queue]:[]){await window.pbEventDelivery.ensureEventSaved(window.pbApi,event);if(!await mutate(s=>{s.queue=s.queue.filter(e=>e.id!==event.id);},"")){$("status").textContent="Kunde inte uppdatera den lokala sändningskön. Tryck på Uppdatera för att försöka igen.";return;}serverConfirmed=true;showSendStatus();}const epoch=historyEpoch,windowVersion=historyPageVersion,visible=extraLogs.length?historyRows():[];if(voidAvailable===null){
  let available=null;
  try{available=await window.pbApi("rpc/pb_void_version")===1;}
  catch(error){if(error.message==="Databas HTTP 404")available=false;}
  if(epoch!==historyEpoch){syncAgain=true;return;}
  voidAvailable=available;
}
$("voidedFilter").hidden=!voidAvailable;
if(editing&&historyClockAvailable===null){
  let available=null;
  try{available=await window.pbApi("rpc/pb_history_clock_version")===1;}
  catch(error){if(error.message==="Databas HTTP 404")available=false;}
  if(epoch!==historyEpoch){syncAgain=true;return;}
  historyClockAvailable=available;
}const [rs,es,ps]=await Promise.all([window.pbApi("pb_robots?select=id,pistol,revision"),window.pbApi(eventQuery(editing)+"&limit="+PAGE),pendingStatus()]);if(epoch!==historyEpoch||editing!==!!window.pbCanEdit?.()){syncAgain=true;return;}pendingRobots=new Set(ps.filter(p=>p[1]).map(p=>p[0]));const rebuilt=visible.length?await rebuildExpandedHistory(es,visible.at(-1),editing,visible.length):{older:[],more:es.length===PAGE};if(epoch!==historyEpoch||editing!==!!window.pbCanEdit?.()||windowVersion!==historyPageVersion){syncAgain=true;return;}if(rs.length!==16)throw Error("Åtkomst eller robotdata saknas");const apply=s=>{s.mounted=Object.fromEntries(rs.map(r=>[r.id,r.pistol]));s.revisions=Object.fromEntries(rs.map(r=>[r.id,r.revision]));if(rebuilt)s.logs=es.map(eventLog).reverse();s.ready=true;};if(editing&&window.pbCanEdit?.()){if(!await mutate(apply,"")){$("status").textContent="Kunde inte uppdatera lokala data. Tryck på Uppdatera för att försöka igen.";return;}}else{apply(state);render();}if(rebuilt){extraLogs=rebuilt.older;historyMore=rebuilt.more;}else{$("historyStatus").textContent="Historiken har ändrats mycket. Växla filter eller öppna sidan igen för att läsa historiken från början.";}renderHistory();$("status").textContent=navigator.onLine?"Synkroniserad":offlineStatus;$("lastSync").textContent="Senast: "+new Date().toLocaleTimeString("sv-SE");if(!document.hidden)refreshUntransferredCount();}catch(e){$("status").textContent=navigator.onLine?"Kunde inte synkronisera · "+e.message+". Tryck på Uppdatera för att försöka igen.":offlineStatus;}finally{syncing=false;if(syncAgain){syncAgain=false;setTimeout(requestSync,0);}}}
window.addEventListener("pb-auth-change",()=>{if(state){const editing=!!window.pbCanEdit?.();if(lastEditing!==editing){lastEditing=editing;historyEpoch++;extraLogs=[];pendingRobots.clear();confirmedPending.clear();voidDrafts.clear();historyMore=true;historyClockAvailable=null;transferAvailable=false;filteredRows=[];searchEpoch++;searchBusy=false;searchMore=false;correctionFromPending=false;$("returnToPending").hidden=true;$("untransferredCount").textContent="";$("searchStatus").textContent="";}if(!editing){robot="";state.logs=[];state.mounted=Object.fromEntries(robots.map(r=>[r,null]));state.ready=false;}render();positionOnStartup();requestSync();if($("filter").value!=="all")searchHistory();}});window.addEventListener("online",()=>{if(state)render();requestSync();startRealtime();});window.addEventListener("pb-offline-expired",()=>{if(state)render();});window.addEventListener("offline",()=>{stopRealtime();if(state)render();$("status").textContent=offlineStatus;});document.addEventListener("visibilitychange",()=>{if(document.hidden)stopRealtime();else{requestSync();startRealtime();}});$("refresh").onclick=async()=>{if(!window.pbCanEdit?.())await window.pbRefreshSession?.();requestSync();if($("filter").value!=="all")searchHistory();};setInterval(()=>{if(!document.hidden){requestSync();startRealtime();}},900000);
init().catch(e=>{$("status").textContent="Databasfel: "+e.message;});