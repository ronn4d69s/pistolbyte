"use strict";
(()=>{
 const scope=new URL("./",location.href);
 if(scope.pathname.endsWith("/lite/")&&location.pathname===scope.pathname+"lite.html"&&"serviceWorker" in navigator){
   navigator.serviceWorker.register(new URL("lite-sw.js",scope),{scope:scope.pathname,updateViaCache:"none"}).catch(()=>{console.warn("Lite offline shell unavailable");});
 }
 const config=window.pbLiteConfig;
 if(!config?.projectUrl||!config?.publishableKey){
   document.getElementById("login").disabled=true;
   document.getElementById("refresh").disabled=true;
   document.getElementById("save").disabled=true;
   document.getElementById("authStatus").textContent="Ej konfigurerad – utvecklingsversion";
   return;
 }
 async function load(src){await new Promise((resolve,reject)=>{const s=document.createElement("script");s.src=src+"?v=5";s.onload=resolve;s.onerror=reject;document.head.append(s);});}
 (async()=>{await load("lite-auth.js");if(typeof window.pbLiteAccount!=="function")throw Error("Auth initialization failed");await load("lite-app.js");})().catch(()=>{document.getElementById("authStatus").textContent="Startfel";});
})();
