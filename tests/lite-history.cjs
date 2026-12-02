"use strict";
const assert=require("node:assert/strict");
const {robotCode,transferRows}=require("../lite-history.js");
for(const [box,base] of [["PR1",110],["PR2",210],["TC1",120],["TC2",220]]){
  for(let n=1;n<=4;n++)assert.equal(robotCode("R"+n+box),String(base+n));
}
for(const bad of ["R0PR1","R5TC2","R1PR3","R1XX1",""])assert.throws(()=>robotCode(bad),RangeError);
const log={type:"byte",status:"untransferred",robot:"R3TC2",before:"7",after:"Ny",time:"2026-12-02T10:00:00Z",operator:"Demo"};
assert.deepEqual(transferRows(log),[
 {direction:"UT",robotCode:"223",pistol:"7",date:log.time,operator:"Demo"},
 {direction:"IN",robotCode:"223",pistol:"Ny",date:log.time,operator:"Demo"}
]);
assert.deepEqual(transferRows({...log,status:"voided"}),[]);
assert.deepEqual(transferRows({...log,type:"korrigering"}),[]);
console.log("Lite history: 16 mappings, 5 invalid IDs, 3 history cases passed");
