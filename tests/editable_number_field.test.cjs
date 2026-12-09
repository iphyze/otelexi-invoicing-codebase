// Isolated hook-state tests: execute the actual hook with controlled requests,
// timers and a minimal React hook adapter. Not a browser/React integration test.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname,'../src/components/numbering/DocumentNumberField.jsx'),'utf8');
const hook = source.slice(source.indexOf('export function useDocumentNumberField'),source.indexOf('export default function')).replace('export function','function');
function harness() {
  let slots=[], cursor=0, changed=false, pending=[], timers=new Map(), tid=0, requests=[];
  let args=['invoice',10,'2026-12-07'], result;
  const useState=initial=>{
    const i=cursor++;
    if (!(i in slots)) slots[i]={value:typeof initial==='function'?initial():initial};
    return [slots[i].value, next=>{const v=typeof next==='function'?next(slots[i].value):next;if(!Object.is(v,slots[i].value)){slots[i].value=v;changed=true;}}];
  };
  const useEffect=(fn,deps)=>{const i=cursor++;const prev=slots[i];if(!prev||deps.some((d,j)=>!Object.is(d,prev.deps[j])))pending.push(()=>{prev?.cleanup?.();slots[i]={deps,cleanup:fn()};});};
  const ctx=vm.createContext({useState,useEffect,AbortController,numberingService:{preview:(params,signal)=>new Promise((resolve,reject)=>requests.push({params,signal,resolve,reject}))},setTimeout:(fn,ms)=>{timers.set(++tid,{fn,ms});return tid;},clearTimeout:id=>timers.delete(id)});
  const use=vm.runInContext(hook+'\nuseDocumentNumberField',ctx);
  function render(next=args){args=next;for(let i=0;i<20;i++){cursor=0;changed=false;pending=[];result=use(...args);if(changed)continue;for(const fn of pending)fn();if(!changed)return result;}throw Error('render loop');}
  function flush(){const entries=[...timers.values()];timers.clear();entries.forEach(x=>x.fn());return requests.at(-1);}
  async function answer(request,data,error=false){error?request.reject(data):request.resolve(data);await Promise.resolve();await Promise.resolve();return render();}
  return {render,flush,answer,requests};
}
const auto=(number='INV/LAM/2026/047')=>({number});
const valid=(number='INV/LAM/2026/055')=>({number:'INV/LAM/2026/047',manual_validation:{valid:true,number,skipped:8}});
(async()=>{
 const h=harness();let f=h.render(); assert.equal(f.blocked,false); assert.equal(f.manual,false);
 let r=h.flush();assert.equal(r.params.manual_document_number,undefined);
 f=await h.answer(r,auto());assert.equal(f.value,'INV/LAM/2026/047');assert.equal(f.blocked,false);assert.equal(JSON.stringify(f.payload),'{}');
 f.change('inv/lam/2026/055');f=h.render();assert.equal(f.value,'INV/LAM/2026/055');assert.equal(f.blocked,true);r=h.flush();assert.equal(r.params.manual_document_number,f.value);
 f=await h.answer(r,valid());assert.equal(f.blocked,false);assert.equal(f.payload.manual_document_number,'INV/LAM/2026/055');
 f.change('INV/LAM/2026/046');f=h.render();assert.equal(f.blocked,true);r=h.flush();f=await h.answer(r,{number:'INV/LAM/2026/047',manual_validation:{valid:false,message:'Already exists'}});assert.equal(f.blocked,true);assert.equal(f.validation.message,'Already exists');
 f.change('');f=h.render();assert.equal(f.blocked,true);assert.equal(f.localError,'Enter a document number.');
 f.automatic();f=h.render();assert.equal(f.manual,false);assert.equal(f.blocked,false);r=h.flush();f=await h.answer(r,auto('INV/LAM/2026/048'));assert.equal(f.value,'INV/LAM/2026/048');assert.equal(f.blocked,false);
 f.change('INV/LAM/2026/056');f=h.render();const stale=h.flush();f.change('INV/LAM/2026/057');f=h.render();const latest=h.flush();assert.equal(stale.signal.aborted,true);f=await h.answer(stale,valid('INV/LAM/2026/056'));assert.equal(f.blocked,true);f=await h.answer(latest,valid('INV/LAM/2026/057'));assert.equal(f.blocked,false);
 f=h.render(['invoice',20,'2026-12-07']);assert.equal(f.manual,false);assert.equal(f.value,'');assert.equal(f.blocked,false);r=h.flush();f=await h.answer(r,auto('INV/2026/013'));assert.equal(f.value,'INV/2026/013');
 f=h.render(['invoice',10,'2026-12-07']);assert.equal(f.manual,false);r=h.flush();f=await h.answer(r,auto());assert.equal(f.value,'INV/LAM/2026/047');
 f.change('INV/LAM/2026/050');f=h.render();r=h.flush();f=await h.answer(r,{response:{data:{message:'Network error'}}},true);assert.equal(f.blocked,true);assert.equal(f.current.error,'Network error');
 f.retry();f=h.render();r=h.flush();f=await h.answer(r,auto());assert.equal(f.blocked,true); // outdated API without manual_validation
 f.automatic();f=h.render();r=h.flush();f=await h.answer(r,auto(null));assert.equal(f.blocked,true);
 f.retry();f=h.render();r=h.flush();f=await h.answer(r,auto());assert.equal(f.blocked,false);
 f.change('INV/LAM/2026/060');f=h.render();r=h.flush();f=h.render(['invoice',10,'2027-01-01']);assert.equal(r.signal.aborted,true);assert.equal(f.manual,false);r=h.flush();f=await h.answer(r,auto('INV/LAM/2027/001'));assert.equal(f.value,'INV/LAM/2027/001');
 // Failed preview, failed save/refresh, and late response must not disable automatic save.
 for (const type of ['quotation','proforma','invoice']) {
   f=h.render([type,20,'2026-12-09']); assert.equal(f.blocked,false); assert.equal(JSON.stringify(f.payload),'{}');
   r=h.flush(); f=await h.answer(r,{response:{data:{message:'Internal server error'}}},true); assert.equal(f.blocked,false); assert.equal(f.current.error,'Internal server error');
   f.retry(); f=h.render(); assert.equal(f.blocked,false); r=h.flush(); f=await h.answer(r,auto('INV/2026/105')); assert.equal(f.blocked,false);
   f.retry(); f=h.render(); assert.equal(f.blocked,false); r=h.flush(); f=await h.answer(r,{}); assert.equal(f.blocked,false);
   f.change('INV/2026/105'); f=h.render(); assert.equal(f.blocked,true); r=h.flush(); f=await h.answer(r,{manual_validation:{valid:false,message:'Already exists'}}); assert.equal(f.blocked,true); assert.equal(f.blockMessage,'Already exists');
   f.automatic(); f=h.render(); assert.equal(f.blocked,false); r=h.flush(); f=await h.answer(r,auto(null)); assert.equal(f.exhausted,true); assert.equal(f.blocked,true);
 }
 console.log('PASS all three automatic paths while pending, failed, refreshed, malformed response; manual duplicate and exhaustion still blocked');
 console.log('PASS default editable suggestion, manual payload, duplicate/empty rejection, reset, stale request, client/date reset, network/old backend/exhaustion, retry');
})().catch(e=>{console.error(e);process.exitCode=1;});
