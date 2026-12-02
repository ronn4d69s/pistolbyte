"use strict";
(()=> {
const config=window.pbLiteConfig;
if(!config?.projectUrl||!config?.publishableKey?.startsWith("sb_publishable_"))throw Error("Lite configuration required");
const endpoint=new URL(config.projectUrl);
if(endpoint.protocol!=="https:"||endpoint.pathname!=="/"||endpoint.search||endpoint.hash||endpoint.username||endpoint.password)throw Error("Invalid Lite endpoint");
const base=endpoint.origin,key=config.publishableKey,storage="pb-lite-auth-v1:"+base;
const get=id=>document.getElementById(id);
const invalidSessionCodes=new Set([
  "refresh_token_not_found","refresh_token_already_used","session_not_found",
  "session_expired","user_not_found","user_banned"
]);
let session=null, verified=false, refreshInFlight=null, authGeneration=0;
try{
  const saved=JSON.parse(localStorage.getItem(storage)||"null");
  if(saved?.refresh_token)session=saved;
}catch{}

function show(message){
  get("authStatus").textContent=message;
  get("logout").hidden=!session;
  get("login").hidden=!!session;
  get("password").hidden=!!session;
  get("email").hidden=!!session;
}

function setVerified(next,message){
  const changed=verified!==next;
  verified=next;
  show(message);
  if(changed)window.dispatchEvent(new Event("pb-auth-change"));
}

function save(next){
  if(!next?.access_token||!next.refresh_token||!next.user?.id)throw Error("Ofullständig session");
  if(!Number.isFinite(next.expires_at)&&Number.isFinite(next.expires_in)){
    next={...next,expires_at:Math.floor(Date.now()/1000)+next.expires_in};
  }
  localStorage.setItem(storage,JSON.stringify(next));
  session=next;
}

function clearSession(){
  session=null;
  try{localStorage.removeItem(storage);}catch{}
}

async function request(path,body){
  const response=await fetch(base+"/auth/v1/"+path,{
    method:"POST",headers:{apikey:key,"Content-Type":"application/json"},
    body:JSON.stringify(body)
  });
  if(!response.ok){
    const data=await response.json().catch(()=>null);
    const error=Error("Autentisering misslyckades ("+response.status+")");
    error.code=data?.error_code||data?.code||data?.error;
    throw error;
  }
  return response.json();
}

function refresh(){
  if(refreshInFlight)return refreshInFlight;
  if(!session||!navigator.onLine)return Promise.resolve(false);
  const generation=authGeneration;
  const refreshToken=session.refresh_token;
  const pending=(async()=>{
    try{
      const next=await request("token?grant_type=refresh_token",{refresh_token:refreshToken});
      if(generation!==authGeneration)return false;
      save(next);
      setVerified(true,"Inloggad");
      return true;
    }catch(error){
      if(generation!==authGeneration)return false;
      if(invalidSessionCodes.has(error.code)){
        clearSession();
        setVerified(false,"Sessionen har gått ut. Logga in igen.");
      }else{
        setVerified(false,"Sessionen kunde inte verifieras. Försöker igen när anslutningen återkommer.");
      }
      return false;
    }
  })();
  refreshInFlight=pending;
  const clear=()=>{if(refreshInFlight===pending)refreshInFlight=null;};
  pending.then(clear,clear);
  return pending;
}

function canEdit(){
  return verified&&(navigator.onLine||
    (Number.isFinite(session?.expires_at)&&session.expires_at*1000>Date.now()));
}
let offlineExpiryTimer;
window.addEventListener("offline",()=>{
  clearTimeout(offlineExpiryTimer);
  if(!canEdit())return;
  offlineExpiryTimer=setTimeout(()=>{
    if(!navigator.onLine&&!canEdit()){
      show("Sessionen har gått ut. Anslut till nätet för att fortsätta redigera.");
      window.dispatchEvent(new Event("pb-offline-expired"));
    }
  },Math.max(0,session.expires_at*1000-Date.now()+1));
});
window.addEventListener("online",()=>clearTimeout(offlineExpiryTimer));
window.pbCanEdit=canEdit;
window.pbRefreshSession=refresh;
window.pbLiteAccount=()=>verified?session?.user?.id||null:null;
window.pbLiteSessionGeneration=()=>authGeneration;
window.pbApi=async(path,options={})=>{
  if(!/^pb_lite_(events|actions)(?:\?|$)/.test(path))throw Error("Lite endpoint not allowed");
  const generation=authGeneration;
  const method=(options.method||"GET").toUpperCase();
  if(refreshInFlight)await refreshInFlight;
  if(generation!==authGeneration)throw Error("Sessionen har ändrats");
  const usedSession=verified?session:null;
  if(options.accountId!==usedSession?.user?.id||options.sessionGeneration!==generation)throw Error("Sessionen har ändrats");
  if(!usedSession)throw Error("Logga in");
  const send=token=>fetch(base+"/rest/v1/"+path,{
    method,body:options.body,redirect:"error",headers:{apikey:key,Authorization:"Bearer "+token,
      "Content-Type":"application/json",...(options.headers?.Prefer?{Prefer:options.headers.Prefer}:{})}
  });
  let response=await send(usedSession?.access_token);
  if(response.status===401&&usedSession&&generation===authGeneration){
    const recovered=verified&&session!==usedSession||await refresh();
    if(recovered&&generation===authGeneration&&verified&&session?.user?.id===usedSession.user.id){
      response=await send(session.access_token);
      if(response.status===401&&generation===authGeneration){
        setVerified(false,"Sessionen kunde inte verifieras. Uppdatera eller logga in igen.");
      }
    }
  }
  if(generation!==authGeneration)throw Error("Sessionen har ändrats");
  if(!response.ok){const data=await response.json().catch(()=>null);const error=Error("Databas HTTP "+response.status);error.status=response.status;error.code=data?.code;throw error;}
  const body=await response.text();
  if(generation!==authGeneration||session?.user?.id!==usedSession.user.id)throw Error("Sessionen har ändrats");
  return body.trim()?JSON.parse(body):null;
};

get("login").onclick=async()=>{
  const password=get("password");
  get("login").disabled=true;
  try{
    const next=await request("token?grant_type=password",{email:get("email").value.trim(),password:password.value});
    authGeneration++;
    save(next);
    setVerified(true,"Inloggad");
  }catch(error){
    show(error.message);
  }finally{
    password.value="";
    get("login").disabled=false;
  }
};
get("logout").onclick=async()=>{
  const previous=session;
  authGeneration++;
  refreshInFlight=null;
  clearSession();
  setVerified(false,"Visningsläge");
  if(previous){
    try{
      await fetch(base+"/auth/v1/logout?scope=local",{
        method:"POST",headers:{apikey:key,Authorization:"Bearer "+previous.access_token}
      });
    }catch{}
  }
};

show(session?"Kontrollerar session…":"Visningsläge");
if(session)refresh();
window.addEventListener("online",refresh);

})();
