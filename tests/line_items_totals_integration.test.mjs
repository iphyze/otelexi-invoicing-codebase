import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {documentTotals} from '../src/utils/documentTotals.js';
const s=fs.readFileSync(new URL('../src/pages/quotations/LineItemsBuilder.jsx',import.meta.url),'utf8');
const helpers=s.slice(s.indexOf('const round2 ='),s.indexOf('const EMPTY_ITEM ='));
const {calcItem,calcTotals}=vm.runInNewContext(helpers+'\n({calcItem,calcTotals})',{documentTotals});
const item=calcItem({quantity:2,unit_price:180000,tax_rate:7.5,discount_type:'none',discount_value:0});
const discounted=calcItem({...item,discount_type:'fixed',discount_value:36000});
for(const [rows,mode,value,expected] of [
 [[item],'percentage',10,[360000,36000,324000,24300,348300]],
 [[discounted],'none',0,[324000,0,324000,24300,348300]],
 [[item],'none',0,[360000,0,360000,27000,387000]],
 [[calcItem({quantity:10,unit_price:15000,tax_rate:7.5,discount_type:'none',discount_value:0})],'none',0,[150000,0,150000,11250,161250]],
 [[item,calcItem({quantity:1,unit_price:100000,tax_rate:0,discount_type:'none',discount_value:0})],'percentage',10,[460000,46000,414000,24300,438300]],
]){
 const t=calcTotals(rows,mode,value);
 assert.deepEqual([t.subtotal,t.discount_amount,t.taxable_amount,t.tax_amount,t.total_amount],expected);
 assert.equal(t.lines.reduce((sum,i)=>sum+i.tax_amount,0),t.tax_amount);
}
assert.ok(s.includes('item={totals.lines[i]}'));
assert.ok(s.includes('Net amount (before VAT)'));
console.log('PASS 5 shared line-item calculation fixtures, adjusted VAT chips and net amount row');
