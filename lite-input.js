"use strict";
// Derived from Full v1.0.0 app.js; presentation only.
(function(root){
function el(tag,text,parent){const x=document.createElement(tag);x.textContent=text;parent.append(x);return x;}
function btn(parent,text,fn,cls=""){const b=el("button",text,parent);b.className=cls;b.onclick=fn;return b;}

function renderLayout({layout:container,robot,reference,editable,choose}){
const $=()=>container,boxes=["PR1","PR2","TC1","TC2"];
const layout=$("layout");layout.replaceChildren();el("strong","LINE 1",layout);el("span","↓",layout);el("strong","LINE 2",layout);boxes.forEach((b,i)=>{if(i%2)el("span","↓",layout).className="arrow";const box=el("div","",layout);box.className="booth";el("strong",b,box);const grid=el("div","",box);grid.className="robots";for(const side of [[2,4],[1,3]]){const col=el("div","",grid);for(const n of side){const r="R"+n+b;const button=btn(col,"R"+n,()=>choose(r),robot===r?"active":"");button.setAttribute("aria-pressed",String(robot===r));button.setAttribute("aria-label",r);button.setAttribute("data-pb-focus","robot-"+r);const mountedLabel=el("small","P: "+(reference[r]||"?"),button);mountedLabel.id="mounted-"+r;button.setAttribute("aria-describedby",mountedLabel.id);button.disabled=!editable;}}});
}
root.pbLiteInput=Object.freeze({renderLayout});
})(globalThis);
