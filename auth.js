"use strict";
(()=> {
const base="https://tlslvwiwmoqgecikvxhs.supabase.co", key="sb_publishable_8rqMVhbIU1WFb7urW-pmrA_QtU4iOic", storage="pb-auth-v1";
window.pbRealtimeUrl=base.replace("https:","wss:")+"/realtime/v1/websocket?apikey="+encodeURIComponent(key)+"&vsn=1.0.0";
const get=id=>document.getElementById(id);
let session=null, verified=false; window.pbCanEdit=()=>verified; window.pbApi=async(path,options={})=>{if((options.method||"GET")!=="GET"&&(!verified||!session))throw Error("Logga in");const r=await fetch(base+"/rest/v1/"+path,{...options,headers:{apikey:key,...(verified&&session?{Authorization:"Bearer "+session.access_token}:{}),"Content-Type":"application/json",...options.headers}});if(!r.ok)throw Error("Databas HTTP "+r.status);return r.status===204?null:r.json();};
try{session=JSON.parse(localStorage.getItem(storage)||"null");}catch{}
async function request(path,body){const r=await fetch(base+"/auth/v1/"+path,{method:"POST",headers:{apikey:key,"Content-Type":"application/json"},body:JSON.stringify(body)});if(!r.ok)throw Error("Autentisering misslyckades ("+r.status+")");return r.json();}
function save(s){session=s;localStorage.setItem(storage,JSON.stringify(s));}
function show(message){window.dispatchEvent(new Event("pb-auth-change"));get("authStatus").textContent=message;get("logout").hidden=!session;get("login").hidden=!!session;get("password").hidden=!!session;}
async function refresh(){if(!session)return;try{save(await request("token?grant_type=refresh_token",{refresh_token:session.refresh_token}));verified=true;show("Inloggad");}catch(e){verified=false;show("Sessionen kunde inte verifieras. "+e.message);}}
get("login").onclick=async()=>{const p=get("password");get("login").disabled=true;try{save(await request("token?grant_type=password",{email:"editor@pistolbyte.invalid",password:p.value}));verified=true;show("Inloggad");}catch(e){show(e.message);}finally{p.value="";get("login").disabled=false;}};
get("logout").onclick=async()=>{try{if(session)await fetch(base+"/auth/v1/logout?scope=local",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+session.access_token}});}finally{verified=false;session=null;localStorage.removeItem(storage);show("Visningsläge");}};
show(session?"Kontrollerar session…":"Visningsläge");if(session)refresh();setInterval(()=>{if(session&&navigator.onLine)refresh();},30*60*1000);
})();