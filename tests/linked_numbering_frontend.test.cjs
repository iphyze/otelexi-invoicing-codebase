// Static integration checks (no browser runtime required).
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');const read=p=>fs.readFileSync(path.join(root,p),'utf8');
for(const file of ['quotations/SingleQuotation','quotations/Quotations','proformas/SingleProforma','proformas/Proformas']){
 test(`${file} passes conversion payload to store`,()=>{
  const s=read(`src/pages/${file}.jsx`);assert.match(s,/<ConversionConfirmModal/);assert.match(s,/onConfirm=\{\(payload\) => (?:doAction\(confirm.type, payload\)|handleAction\(confirm.type, confirm.id, payload\))/);assert.match(s,/convertToInvoice\(id, extra\)/);if(file.startsWith('quotations'))assert.match(s,/convertToProforma\(id, extra\)/);
 });
}
test('quotation store forwards both payloads',()=>{const s=read('src/stores/useQuotationStore.js');for(const m of ['convertToInvoice','convertToProforma'])assert.ok(s.includes(`quotationService.${m}(id, payload)`));});
test('conversion checks destination availability and prevents confirmation',()=>{const s=read('src/components/numbering/ConversionConfirmModal.jsx');assert.match(s,/data.linked_number\?\?data.number/);assert.match(s,/manual_document_number:number/);assert.match(s,/expected_source_number:preview.source_number/);assert.match(s,/confirmDisabled=\{!ready\}/);assert.match(s,/validation\?\.valid/);assert.match(s,/validation.can_reuse_history&&reuse/);assert.match(read('src/components/modals/ConfirmModal.jsx'),/disabled=\{loading \|\| confirmDisabled\}/);});
test('sync options are unchecked and selected rows are sent with expected numbers',()=>{const s=read('src/components/numbering/ChangeDocumentNumber.jsx');assert.match(s,/\[selected,setSelected\]=useState\(\[\]\)/);assert.match(s,/expected_document_number:r.number/);assert.match(s,/linked_documents:JSON.stringify\(linkedDocuments\)/);assert.match(s,/linked_documents:linkedDocuments/);assert.match(s,/result\.valid&&result.changed!==false/);assert.match(s,/result\?\.issued===true/);});
