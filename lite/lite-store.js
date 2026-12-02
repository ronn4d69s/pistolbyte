"use strict";
(function(root){
  function openLiteStore(indexedDB,accountId){
    if(typeof accountId!=="string"||!accountId.trim())throw Error("Account required");
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open("pistolbyte-lite-v1:"+accountId,1);
      req.onupgradeneeded=()=>req.result.createObjectStore("state");
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const db=req.result;
        function read(key){return new Promise((ok,fail)=>{
          const tx=db.transaction("state","readonly"),r=tx.objectStore("state").get(key);
          r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error);
        });}
        function write(key,value){return new Promise((ok,fail)=>{
          const tx=db.transaction("state","readwrite");
          tx.oncomplete=()=>ok();tx.onabort=()=>fail(tx.error);tx.onerror=()=>fail(tx.error);
          tx.objectStore("state").put(value,key);
        });}
        function mutate(key,update){return new Promise((ok,fail)=>{
          const tx=db.transaction("state","readwrite"),store=tx.objectStore("state"),r=store.get(key);
          let next, failure;
          r.onsuccess=()=>{try{next=update(r.result);store.put(next,key);}catch(e){failure=e;tx.abort();}};
          tx.oncomplete=()=>ok(next);
          tx.onabort=()=>fail(failure||tx.error||Error("Transaction aborted"));
          tx.onerror=()=>fail(tx.error);
        });}
        resolve(Object.freeze({read,write,mutate,close:()=>db.close()}));
      };
    });
  }
  const api={openLiteStore};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.pbLiteStore=api;
})(typeof globalThis!=="undefined"?globalThis:this);
