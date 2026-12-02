"use strict";
// Derived from Full v1.0.0 app.js; presentation only.
(function(root){
function el(tag,text,parent){const x=document.createElement(tag);x.textContent=text;parent.append(x);return x;}
function btn(parent,text,fn,cls=""){const b=el("button",text,parent);b.className=cls;b.onclick=fn;return b;}

function renderLayout({layout:container,robot,editable,choose}){
const $=()=>container,boxes=["PR1","PR2","TC1","TC2"];
const layout=$("layout");layout.replaceChildren();el("strong","LINE 1",layout);el("span","↓",layout);el("strong","LINE 2",layout);boxes.forEach((b,i)=>{if(i%2)el("span","↓",layout).className="arrow";const box=el("div","",layout);box.className="booth";el("strong",b,box);const grid=el("div","",box);grid.className="robots";for(const side of [[2,4],[1,3]]){const col=el("div","",grid);for(const n of side){const r="R"+n+b;const button=btn(col,"R"+n,()=>choose(r),robot===r?"active":"");button.setAttribute("aria-pressed",String(robot===r));button.setAttribute("aria-label",r);button.setAttribute("data-pb-focus","robot-"+r);button.disabled=!editable;}}});
}

const motionBehavior=()=>window.matchMedia?.("(prefers-reduced-motion: reduce)").matches?"auto":"smooth";
function renderChoices({getElement,chosen,removed,cause,editable,onPistol,onRemoved,onCause}){
 const $=getElement,ids=Array.from({length:30},(_,i)=>String(i+1)).concat("Ny");
 for(const [gridId,value,choose,next] of [["numbers",chosen,onPistol,"utLabel"],["utNumbers",removed,onRemoved,"reason"]]){
 const grid=$(gridId);grid.replaceChildren();for(const id of ids){const b=btn(grid,id,()=>{choose(id);requestAnimationFrame(()=>$(next).scrollIntoView({block:"start",behavior:motionBehavior()}));},value===id?"active":"");b.setAttribute("aria-pressed",String(value===id));b.disabled=!editable;}
 }
 const reasons=$("reasons");reasons.replaceChildren();for(const c of ["Läck","Dropp","Nål","Stopp","Övrigt"]){const b=btn(reasons,c,()=>onCause(c),cause===c?"active":"");b.setAttribute("aria-pressed",String(cause===c));b.disabled=!editable;}
}
root.pbLiteInput=Object.freeze({renderLayout,renderChoices});
})(globalThis);
