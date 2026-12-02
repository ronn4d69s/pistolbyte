"use strict";
// Candidate-only adapter. No default endpoint, no Full fallback, no automatic requests.
(function(root){
  function createLiteTransport({projectUrl,fullProjectUrl,publishableKey,getAccessToken,fetchImpl}){
    const url=new URL(projectUrl),full=new URL(fullProjectUrl);
    if(url.protocol!=="https:"||url.origin===full.origin||url.pathname!=="/"||url.search||url.hash||url.username||url.password)throw Error("Lite requires a separate HTTPS project");
    if(!publishableKey?.startsWith("sb_publishable_"))throw Error("Lite publishable key required");
    if(typeof getAccessToken!=="function"||typeof fetchImpl!=="function")throw Error("Explicit auth and transport required");
    async function request(path,options={}){
      if(!/^\/rest\/v1\/pb_lite_events(?:\?|$)/.test(path))throw Error("Lite endpoint not allowed");
      const token=await getAccessToken();
      if(!token)throw Error("Login required");
      const response=await fetchImpl(url.origin+path,{...options,redirect:"error",headers:{"Content-Type":"application/json",apikey:publishableKey,Authorization:"Bearer "+token,...(options.headers?.Prefer?{Prefer:options.headers.Prefer}:{})}});
      if(!response.ok)throw Error("Lite request failed: "+response.status);
      return response.status===204?null:response.json();
    }
    return Object.freeze({request});
  }
  const api={createLiteTransport};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.pbLiteTransport=api;
})(typeof globalThis!=="undefined"?globalThis:this);
