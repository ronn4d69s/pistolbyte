"use strict";
(()=>{
 const config=window.pbLiteConfig;
 if(!config?.projectUrl||!config?.publishableKey){
   document.getElementById("login").disabled=true;
   document.getElementById("refresh").disabled=true;
   document.getElementById("save").disabled=true;
   document.getElementById("authStatus").textContent="Ej konfigurerad – utvecklingsversion";
   return;
 }
 async function load(src){await new Promise((resolve,reject)=>{const s=document.createElement("script");s.src=src;s.onload=resolve;s.onerror=reject;document.head.append(s);});}
 (async()=>{await load("lite-auth.js");if(typeof window.pbLiteAccount!=="function")throw Error("Auth initialization failed");await load("lite-app.js");})().catch(()=>{document.getElementById("authStatus").textContent="Startfel";});
})();
