import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../services/api';
import { usePermissions } from '../../permissions/usePermissions';
import useAuthStore from '../../stores/useAuthStore';
import useThemeStore from '../../stores/useThemeStore';
import useToastStore from '../../stores/useToastStore';
import './HistoricalDetails.css';
import './HistoricalPayments.css';

export default function HistoricalPayments({document:doc,onSaved}) {
  const {can}=usePermissions(), user=useAuthStore(s=>s.user);
  const [open,setOpen]=useState(false);
  const eligible=doc?.historical_details && doc.historical_entry && doc.deduct_stock===false && !doc.stock_deducted && !doc.sample_linked && ['sent','partial','paid','overdue'].includes(doc.status) && can(['invoices.view','payments.view','payments.record']) && (can('invoices.view_all')||Number(user?.id)===Number(doc.created_by?.id)) && (can('payments.view_all')||Number(user?.id)===Number(doc.created_by?.id));
  if(!eligible)return null;
  return <><button type="button" className="sinv-act-btn payment" onClick={()=>setOpen(true)}><i className="fas fa-money-check-dollar"/> Reconcile Historical Payments</button>{open&&<Correction key={`${doc.id}:${doc.historical_details.revision}`} doc={doc} reverse={can('payments.reverse')} onClose={()=>setOpen(false)} onSaved={()=>{setOpen(false);onSaved?.();}}/>}</>;
}
function Correction({doc,reverse,onClose,onSaved}){
  const {theme}=useThemeStore(),{showToast}=useToastStore();const title=useId(),dialog=useRef(null),busy=useRef(false);
  const [operation,setOperation]=useState('add'),[selected,setSelected]=useState(''),[amount,setAmount]=useState(''),[date,setDate]=useState(''),[method,setMethod]=useState('bank_transfer'),[reference,setReference]=useState(''),[reason,setReason]=useState(''),[complete,setComplete]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState('');
  const payments=(doc.payments||[]).filter(p=>!p.receipt), choose=id=>{setSelected(id);const p=payments.find(v=>String(v.id)===id);setAmount(p?String(p.amount):'');setDate(p?.payment_date||'');setMethod(p?.payment_method||'bank_transfer');setReference(p?.reference||'');};
  useEffect(()=>{const el=dialog.current;if(el&&!el.open)el.showModal();return()=>{if(el?.open)el.close();};},[]);
  const close=()=>{if(!busy.current)onClose();};
  const fields=operation==='add'||operation==='edit';
  const changeOp=value=>{setOperation(value);choose('');setComplete(false);setError('');};
  const save=async e=>{e.preventDefault();if(busy.current)return;busy.current=true;setSaving(true);setError('');try{
    const correction={operation,expected_revision:doc.historical_details.revision,reason,complete_evidence:complete,...(['edit','remove'].includes(operation)?{payment_id:Number(selected)}:{}),...(fields?{amount,payment_date:date,payment_method:method,reference}:{})};
    const response=await api.post('/payments/record',{invoice_id:Number(doc.id),historical_payment_correction:correction});
    if(response.data?.status!=='success')throw new Error(response.data?.message||'Unable to reconcile payment.');
    showToast(response.data.message,'success');onSaved();
  }catch(err){setError(err.response?.data?.message||err.message||'Unable to reconcile payment.');}finally{busy.current=false;setSaving(false);}};
  return createPortal(<dialog ref={dialog} className={`hist-dialog hist-payment-dialog theme-${theme}`} style={{width:'min(660px,96vw)'}} aria-labelledby={title} onCancel={e=>{e.preventDefault();close();}}><form className="hist-form" onSubmit={save}>
    <header className="hist-head"><div><h2 id={title}>Reconcile historical payments</h2><p>{doc.invoice_number} · {doc.historical_details.recon_id}</p></div><button type="button" className="hist-close" onClick={close} disabled={saving} aria-label="Close"><i className="fas fa-xmark"/></button></header>
    <div className="hist-body"><p className="hist-note">Use original bank or client evidence. This changes recorded allocations, not the invoice face value or stock. No receipt, refund, email or reminder is issued. Shared bank credits and issued receipts require separate review.</p>
    <p className="hist-note">Recorded paid: {doc.currency} {Number(doc.amount_paid).toLocaleString(undefined,{minimumFractionDigits:2})} · Face value: {doc.currency} {Number(doc.total_amount).toLocaleString(undefined,{minimumFractionDigits:2})}</p>
    <fieldset disabled={saving} className="hist-fields" style={{display:'grid',gap:10}}><legend>Correction</legend>
      <label className="hist-label">Operation<select value={operation} onChange={e=>changeOp(e.target.value)}><option value="add">Add evidenced payment</option><option value="review">Review evidence classification only</option>{reverse&&payments.length>0&&<><option value="edit">Correct existing payment</option><option value="remove">Remove incorrect allocation</option></>}</select></label>
      {['edit','remove'].includes(operation)&&<label className="hist-label">Payment<select required value={selected} onChange={e=>choose(e.target.value)}><option value="">Select payment</option>{payments.map(p=><option key={p.id} value={p.id}>{p.payment_date} · {p.amount} · {p.reference||'No reference'}</option>)}</select></label>}
      {fields&&<><label className="hist-label">Amount<input required type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/></label><label className="hist-label">Actual payment date<input required type="date" value={date} onChange={e=>setDate(e.target.value)}/></label><label className="hist-label">Payment method<select value={method} onChange={e=>setMethod(e.target.value)}>{['bank_transfer','cash','cheque','pos','online','other'].map(m=><option key={m} value={m}>{m.replaceAll('_',' ')}</option>)}</select></label><label className="hist-label">Unique evidence reference<input required maxLength={200} value={reference} onChange={e=>setReference(e.target.value)}/></label></>}
      <label className="hist-label">Evidence and reason<textarea required minLength={8} maxLength={1000} rows={3} value={reason} onChange={e=>setReason(e.target.value)}/></label><label className="hist-link" style={{whiteSpace:'normal'}}><input type="checkbox" checked={complete} onChange={e=>setComplete(e.target.checked)}/> All receipts and the remaining balance have been verified against the source evidence.</label>
      <p className="hist-note">A remaining balance stays unverified unless evidence is confirmed. Removing an allocation corrects the record; it does not send money back.</p>
    </fieldset></div><footer className="hist-foot">{error&&<p className="hist-error" role="alert">{error}</p>}<div><button type="button" className="hist-secondary" disabled={saving} onClick={close}>Cancel</button><button type="submit" className="hist-primary" disabled={saving}>{saving?'Saving…':'Save reconciliation'}</button></div></footer>
  </form></dialog>,document.body);
}
