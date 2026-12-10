// Run with node, plus TypeScript available locally or through NODE_PATH.
const ts = require('typescript');
const fs = require('fs');
const assert = require('node:assert/strict');
const path = require('path');
const root = process.env.SOURCE_ROOT || path.join(__dirname, '..');
let checks = 0;
function check(x, label) { assert.ok(x, label); checks++; }
function equal(x, y) { assert.deepEqual(x,y); checks++; }
const source = fs.readFileSync(path.join(root,'src/stores/useProductStore.js'),'utf8');
const table = fs.readFileSync(path.join(root,'src/pages/products/ProductTable.jsx'),'utf8');
const code = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2020},reportDiagnostics:true});
let state, calls = [], pageRows = [{id:1,is_active:1},{id:2,is_active:0},{id:3,is_active:1}];
let lastPage = 1, fail = false;
const res = {data:{message:'Updated',meta:{deactivated_count:2,already_inactive_count:1}}};
const api = {
 getProducts:async()=>({data:{data:pageRows,meta:{total:pageRows.length,total_pages:lastPage}}}),
 getLowStock:async()=>({data:{data:[],meta:{}}}),
 activateProducts:async ids=>{calls.push(['activate',ids]);if(fail)throw Error('failed');return res;},
 deactivateProducts:async ids=>{calls.push(['deactivate',ids]);if(fail)throw Error('failed');return res;}
};
const set = fn=>{state={...state,...(typeof fn==='function'?fn(state):fn)};};
const fakeRequire = name=>({
 zustand:{create:init=>{state=init(set,()=>state,{});return ()=>state;}},
 'zustand/middleware':{persist:x=>x},
 '../permissions/accessEpoch':{scopedBusinessState:init=>(s,g,o)=>init(s,g,o,1),assertCurrentAccess:()=>{}},
 '../services/productService':{default:api}
}[name]);
const moduleObj = {exports:{}};
new Function('require','module','exports',code.outputText)(fakeRequire,moduleObj,moduleObj.exports);
(async()=>{
 await state.fetchProducts();
 state.toggleSelectAll([1,2,3]); equal(state.selectedIds,[1,2,3]);
 state.toggleSelectAll([1,2,3]); equal(state.selectedIds,[]);
 state.toggleSelect(1);state.toggleSelect(2);state.toggleSelectAll([2,3]);equal(state.selectedIds,[2,3]);
 state.setFilter('status','');equal(state.selectedIds,[]);
 state.toggleSelect(2);state.setFilter('page',2);equal(state.selectedIds,[]);
 state.setFilter('page',1);state.toggleSelect(3);state.resetFilters();equal(state.selectedIds,[]);
 state.toggleSelect(1);state.toggleSelect(2);state.toggleSelect(3);
 equal(await state.deactivateProducts([1,2,3]),res.data); equal(calls.pop(),['deactivate',[1,2,3]]);equal(state.selectedIds,[]);
 state.toggleSelect(2);equal(await state.activateProducts([2]),res.data);equal(calls.pop(),['activate',[2]]);equal(state.selectedIds,[]);
 state.toggleSelect(2);fail=true;await assert.rejects(()=>state.activateProducts([2]));checks++;equal(state.selectedIds,[2]);fail=false;
 pageRows=[{id:1,is_active:1}];await state.fetchProducts();equal(state.selectedIds,[]);
 state.setFilter('page',2);await state.fetchProducts();equal(state.filters.page,1);
 check(table.includes('Activate Selected ({inactiveSelected.length})'),'activation button');
 check(table.includes('Deactivate Selected ({activeSelected.length})'),'deactivation button');
 check(!table.includes("{filters.status === 'active' && ("),'no active filter gating');
 check(table.includes('disabled={bulkBusy || inactiveSelected.length === 0}'),'disable no targets');
 check(table.includes('disabled={bulkBusy || activeSelected.length === 0}'),'disable no targets');
 check(table.includes('ids: visibleSelectedIds, changes: inactiveSelected.length'),'activate all visible selection');
 check(table.includes('ids: visibleSelectedIds, changes: activeSelected.length'),'deactivate all visible selection');
 console.log(`${checks} frontend store and structural checks passed.`);
})().catch(e=>{console.error(e);process.exit(1);});
