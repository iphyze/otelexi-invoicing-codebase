import React, {useId,useState} from 'react';
import {usePermissions} from '../../permissions/usePermissions';
import SelectInput from '../SelectInput';
import './DocumentNumberField.css';

const DISPLAY_OPTIONS = [
  {value:'external',label:'External document number'},
  {value:'internal',label:'Internal document number'},
];
const STOCK_OPTIONS = [
  {value:'deduct',label:'Deduct stock on invoice finalization'},
  {value:'skip',label:'Do not deduct stock'},
];

export function useDocumentOptions(internal, record=null, context='') {
  const key=JSON.stringify([context,record?.id,record?.external_document_number,record?.document_number_display,record?.deduct_stock,record?.stock_skip_reason,record?.historical_entry]);
  const defaults={external:record?.external_document_number??null,display:record?.document_number_display??'external',deduct:record?.deduct_stock!==false&&record?.deduct_stock!==0,reason:record?.stock_skip_reason??'',historical:!!record?.historical_entry};
  const [entry,setEntry]=useState(null);
  const value=entry?.key===key?entry.value:defaults;
  const set=(patch)=>setEntry(prev=>({key,value:{...(prev?.key===key?prev.value:defaults),...patch}}));
  const externalError=value.external!==null&&!/^[A-Z0-9][A-Z0-9 /._-]{0,49}$/.test(value.external.trim().toUpperCase())?'Enter a valid external number.':'';
  const error=externalError||(!value.deduct&&(!value.reason.trim()||new TextEncoder().encode(value.reason.trim()).length>500)?'Enter a stock skip reason (up to 500 bytes).':'');
  return {value,set,internal,error,externalError,payload:{external_document_number:value.external===null?null:value.external.trim().toUpperCase(),document_number_display:value.display,deduct_stock:value.deduct,stock_skip_reason:value.deduct?null:value.reason.trim(),historical_entry:value.historical}};
}
export default function DocumentOptions({options,type,saving=false,numberOnly=false}) {
  const id=useId(); const {can}=usePermissions(); const {value,set,internal,error}=options;
  const permitted=can('invoices.skip_stock_deduction');
  return <div className="dn-number-field dn-number-form-card">
    <label className="dn-number-title" htmlFor={`${id}-external`}>External document number</label>
    <input id={`${id}-external`} className="dn-number-input" maxLength={50} value={value.external??internal??''} disabled={saving} onChange={e=>set({external:e.target.value.toUpperCase()})} placeholder="Follows the allocated internal number" autoComplete="off"/>
    <label className="dn-flex-check"><input type="checkbox" checked={value.external===null} onChange={e=>set({external:e.target.checked?null:internal||''})} disabled={saving}/> Use the internal number automatically</label>
    <SelectInput label="Number shown to the customer" options={DISPLAY_OPTIONS} value={value.display} onChange={display=>set({display})} disabled={saving}/>
    <small>Customer reference: {(value.display==='external'?value.external??internal:internal)||'Assigned on save'}</small>
    {!numberOnly&&<><SelectInput label={`Inventory handling${type!=='invoice'?' on sales invoice conversion':''}`} options={STOCK_OPTIONS} value={value.deduct?'deduct':'skip'} disabled={saving||!permitted} onChange={stock=>set({deduct:stock==='deduct'})}/>
    {!value.deduct&&<><label htmlFor={`${id}-reason`}>Reason for skipping stock deduction *</label><textarea id={`${id}-reason`} className="dn-number-input" value={value.reason} maxLength={500} rows={2} disabled={saving||!permitted} onChange={e=>set({reason:e.target.value})}/><small>Current inventory will not change. Use for historical sales already reflected in stock balances.</small></>}
    <label className="dn-flex-check"><input type="checkbox" checked={value.historical} disabled={saving||!permitted} onChange={e=>set({historical:e.target.checked})}/> Historical document (pause automatic invoice reminders)</label>
    {permitted&&<button type="button" className="dn-number-mode" disabled={saving} onClick={()=>set({external:internal||'',display:'external',deduct:false,historical:true,reason:'Historical document issued before system adoption.'})}>Historical document entry</button>}</>}
    {(numberOnly?options.externalError:error)&&<div role="alert" className="dn-number-status dn-number-error">{numberOnly?options.externalError:error}</div>}
  </div>;
}
