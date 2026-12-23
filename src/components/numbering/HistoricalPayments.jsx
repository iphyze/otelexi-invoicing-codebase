import React, { useRef, useState } from 'react';
import HistoricalDrawer from './HistoricalDrawer';
import DatePicker from '../DatePicker';
import SelectInput from '../SelectInput';
import api from '../../services/api';
import { usePermissions } from '../../permissions/usePermissions';
import useAuthStore from '../../stores/useAuthStore';
import useToastStore from '../../stores/useToastStore';
import './HistoricalDetails.css';

export default function HistoricalPayments({document:doc,onSaved}) {
  const {can}=usePermissions(), user=useAuthStore(s=>s.user);
  const [open,setOpen]=useState(false);
  const eligible=doc?.historical_details && doc.historical_entry && doc.deduct_stock===false && !doc.stock_deducted && !doc.sample_linked && ['sent','partial','paid','overdue'].includes(doc.status) && can(['invoices.view','payments.view','payments.record']) && (can('invoices.view_all')||Number(user?.id)===Number(doc.created_by?.id)) && (can('payments.view_all')||Number(user?.id)===Number(doc.created_by?.id));
  if(!eligible)return null;
  return <><button type="button" className="sinv-act-btn payment" onClick={()=>setOpen(true)}><i className="fas fa-money-check-dollar"/> Reconcile Historical Payments</button>{open&&<Correction key={`${doc.id}:${doc.historical_details.revision}`} doc={doc} reverse={can('payments.reverse')} onClose={()=>setOpen(false)} onSaved={()=>{setOpen(false);onSaved?.();}}/>}</>;
}
function Correction({doc,reverse,onClose,onSaved}){
  const {showToast}=useToastStore();const busy=useRef(false);
  const [operation,setOperation]=useState('add'),[selected,setSelected]=useState(''),[amount,setAmount]=useState(''),[date,setDate]=useState(''),[method,setMethod]=useState('bank_transfer'),[reference,setReference]=useState(''),[reason,setReason]=useState(''),[complete,setComplete]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState('');
  const payments=(doc.payments||[]).filter(p=>!p.receipt), choose=id=>{setSelected(id);const p=payments.find(v=>String(v.id)===id);setAmount(p?String(p.amount):'');setDate(p?.payment_date||'');setMethod(p?.payment_method||'bank_transfer');setReference(p?.reference||'');};
  const close=()=>{if(!busy.current)onClose();};
  const fields=operation==='add'||operation==='edit';
  const changeOp=value=>{setOperation(value);choose('');setComplete(false);setError('');};
  const save=async e=>{e.preventDefault();if(busy.current)return;
    if (['edit','remove'].includes(operation) && !selected) {setError('Select a payment.');return;}
    if (fields && !date) {setError('Actual payment date is required.');return;}
    busy.current=true;setSaving(true);setError('');try{
    const correction={operation,expected_revision:doc.historical_details.revision,reason,complete_evidence:complete,...(['edit','remove'].includes(operation)?{payment_id:Number(selected)}:{}),...(fields?{amount,payment_date:date,payment_method:method,reference}:{})};
    const response=await api.post('/payments/record',{invoice_id:Number(doc.id),historical_payment_correction:correction});
    if(response.data?.status!=='success')throw new Error(response.data?.message||'Unable to reconcile payment.');
    showToast(response.data.message,'success');onSaved();
  }catch(err){setError(err.response?.data?.message||err.message||'Unable to reconcile payment.');}finally{busy.current=false;setSaving(false);}};
  const operations=[{value:'add',label:'Add evidenced payment'},{value:'review',label:'Review evidence classification only'},...(reverse&&payments.length?[{value:'edit',label:'Correct existing payment'},{value:'remove',label:'Remove incorrect allocation'}]:[])];
  const methods=[['bank_transfer','Bank Transfer'],['cash','Cash'],['cheque','Cheque'],['pos','POS'],['online','Online'],['other','Other']].map(([value,label])=>({value,label}));
  return <HistoricalDrawer title="Reconcile historical payments" subtitle={`${doc.invoice_number} · ${doc.historical_details.recon_id}`} saving={saving} onClose={close} onSubmit={save} error={error} submitLabel="Save reconciliation">
    <p className="hist-note">Use original bank or client evidence. Recorded allocations change, not the invoice face value or stock. No receipt, refund, email or reminder is issued. Shared credits and issued receipts require separate review.</p>
    <div className="hist-summary"><div><span>Recorded paid</span><strong>{doc.currency} {Number(doc.amount_paid).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}</strong></div><div><span>Face value</span><strong>{doc.currency} {Number(doc.total_amount).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}</strong></div></div>
    <fieldset disabled={saving} className="hist-section hist-payment-fields"><legend>Correction</legend>
      <SelectInput label="Operation" required options={operations} value={operation} onChange={changeOp} disabled={saving}/>
      {['edit','remove'].includes(operation)&&<SelectInput label="Payment" required options={payments.map(p=>({value:String(p.id),label:`${p.payment_date} · ${p.amount} · ${p.reference||'No reference'}`}))} value={selected} onChange={choose} disabled={saving} placeholder="Select payment" searchable/>}
      {fields&&<><label className="cf-field"><span className="cf-label">Amount ({doc.currency}) <span className="cf-required">*</span></span><input className="cf-input" required type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
        <DatePicker label="Actual payment date" required value={date} onChange={setDate} disabled={saving}/>
        <SelectInput label="Payment method" required options={methods} value={method} onChange={setMethod} disabled={saving}/>
        <label className="cf-field"><span className="cf-label">Unique evidence reference <span className="cf-required">*</span></span><input className="cf-input" required maxLength={200} value={reference} onChange={e=>setReference(e.target.value)}/></label></>}
      <label className="cf-field"><span className="cf-label">Evidence and reason <span className="cf-required">*</span></span><textarea className="cf-input cf-textarea" required minLength={8} maxLength={1000} rows={3} value={reason} onChange={e=>setReason(e.target.value)}/></label>
      <label className="hist-link"><input className="brand-checkbox-input" type="checkbox" checked={complete} onChange={e=>setComplete(e.target.checked)}/> All receipts and the remaining balance have been verified against the source evidence.</label>
      <p className="hist-note">A remaining balance stays unverified unless evidence is confirmed. Removing an allocation corrects the record; it does not send money back.</p>
    </fieldset>
  </HistoricalDrawer>;
}
