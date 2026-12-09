import { documentTotals } from '../src/utils/documentTotals.js';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const item=(line_total,tax_rate=7.5)=>({line_total,tax_rate,tax_amount:999999});
const cases=[
 {items:[item(360000)],type:'percentage',value:10,expected:[360000,36000,324000,24300,348300]},
 {items:[item(324000)],type:'none',value:0,expected:[324000,0,324000,24300,348300]},
 {items:[item(324000)],type:'percentage',value:10,expected:[324000,32400,291600,21870,313470]},
 {items:[item(100,7.5),item(200,0),item(300,5)],type:'percentage',value:10,expected:[600,60,540,20.25,560.25]},
 {items:[item(360000)],type:'percentage',value:100,expected:[360000,360000,0,0,0]},
 {items:[item(0),item(0,0)],type:'percentage',value:20,expected:[0,0,0,0,0]},
 {items:[item(.05,7.5),item(.05,7.5)],type:'percentage',value:50,expected:[.1,.05,.05,0,.05]},
];
let seed=1234567; const rand=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n);
for(let i=0;i<500;i++)cases.push({items:Array.from({length:1+rand(12)},()=>item(rand(50000000)/100,[0,5,7.5,10,17.25,100][rand(6)])),type:i%4?'percentage':'none',value:rand(10001)/100});
const p=spawnSync('php',['-r',`require 'api/utils/documentTotals.php'; $cases=json_decode(stream_get_contents(STDIN),true); $out=[]; foreach($cases as $case){$items=$case['items'];$totals=otDocumentTotals($items,$case['type'],$case['value']);$out[]=[$totals,array_column($items,'tax_amount')];} echo json_encode($out);`],{input:JSON.stringify(cases),encoding:'utf8',maxBuffer:8*1024*1024});
assert.equal(p.status,0,p.stderr);const results=JSON.parse(p.stdout);
for(const [i,c] of cases.entries()) {const t=documentTotals(c.items,c.type,c.value);const actual=[t.subtotal,t.discount_amount,t.taxable_amount,t.tax_amount,t.total_amount];assert.deepEqual([actual,t.lines.map(l=>l.tax_amount)],results[i]);if(c.expected)assert.deepEqual(actual,c.expected);assert.equal(Math.round(t.lines.reduce((sum,l)=>sum+l.tax_amount,0)*100),Math.round(t.tax_amount*100));}
console.log(`${cases.length} frontend/PHP VAT parity fixtures passed.`);
