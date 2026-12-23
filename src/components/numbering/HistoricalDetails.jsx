import React, { useRef, useState } from 'react';
import HistoricalDrawer from './HistoricalDrawer';
import DatePicker from '../DatePicker';
import api from '../../services/api';
import { usePermissions } from '../../permissions/usePermissions';
import useAuthStore from '../../stores/useAuthStore';
import useToastStore from '../../stores/useToastStore';
import './HistoricalDetails.css';

const modules = {invoice:'invoices', quotation:'quotations', proforma:'proformas'};
const money = v => v === null || v === undefined ? '' : String(v);
const emptyRow = () => ({id:null, sku:'', size:'', description:'', quantity:'1', unit_price:'', line_total:'', tax_rate:'', tax_amount:'', keep_product_link:false});
export const historicalHeaderValue = (doc,key,fallback) => doc?.historical_details ? doc.historical_details.details?.header?.[key] ?? null : fallback;
export const historicalLineValue = (doc,item,key,fallback) => doc?.historical_details ? (doc.historical_details.details?.items || []).find(row=>Number(row.id)===Number(item.id))?.[key] ?? null : fallback;

export default function HistoricalDetails({kind,document:doc,className,onSaved}) {
  const {can}=usePermissions(), user=useAuthStore(s=>s.user);
  const [open,setOpen]=useState(false);
  const meta=doc?.historical_details, module=modules[kind];
  if (!meta) return null;
  const details=meta.details || {};
  const eligible=doc.historical_entry && doc.deduct_stock===false && !doc.stock_deducted && !doc.sample_linked && !['cancelled','reversed','credited','converted','rejected'].includes(doc.status) && can([`${module}.view`,`${module}.update`,'invoices.skip_stock_deduction']) && (can(`${module}.view_all`) || Number(user?.id)===Number(doc.created_by?.id));
  return <>
    <span className="hist-record-label" title={`Historical record ${meta.recon_id}${details.source_exception ? ` · ${details.source_exception}` : ''}`}>{details.provisional?'Original details pending':'Historical source record'}</span>
    {details.source_exception&&<span className="hist-record-label" title={details.source_exception}>Printed values require review</span>}
    {details.payment_state==='Payment unverified'&&<span className="hist-record-label">Payment evidence unverified</span>}
    {eligible && <button type="button" className={className} onClick={()=>setOpen(true)}><i className="fas fa-pen-to-square"/> Correct Historical Details</button>}
    {open && eligible && <CorrectionDialog key={`${kind}:${doc.id}:${meta.revision}`} kind={kind} doc={doc} onClose={()=>setOpen(false)} onSaved={()=>{setOpen(false);onSaved?.();}}/>}
  </>;
}
function CorrectionDialog({kind,doc,onClose,onSaved}) {
  const meta=doc.historical_details, details=meta.details || {}, h=details.header || {};
  const {showToast}=useToastStore();
  const busy=useRef(false), nextKey=useRef(0);
  const [header,setHeader]=useState({subtotal:money(h.subtotal),discount_amount:money(h.discount_amount),tax_amount:money(h.tax_amount),due_or_expiry_date:h.due_or_expiry_date || ''});
  const [items,setItems]=useState(()=> (details.provisional ? [emptyRow()] : (doc.items || []).map(item=>{
    const evidence=(details.items||[]).find(row=>Number(row.id)===Number(item.id));
    return {id:Number(item.id),sku:evidence?.sku||'',size:evidence?.size||'',description:item.description||'',quantity:money(item.quantity),unit_price:money(item.unit_price),line_total:money(item.line_total),tax_rate:money(evidence?.tax_rate),tax_amount:money(evidence?.tax_amount),keep_product_link:!!item.product_id};
  })).map(row=>({...row,key:++nextKey.current})));
  const [reason,setReason]=useState(''), [exception,setException]=useState(details.source_exception||''), [saving,setSaving]=useState(false), [error,setError]=useState('');
  const close=()=>{if(!busy.current)onClose();};
  const change=(key,field,value)=>setItems(rows=>rows.map(row=>row.key===key?{...row,[field]:value,...(['sku','size','description'].includes(field)?{keep_product_link:false}:{})}:row));
  const save=async e=>{
    e.preventDefault();if(busy.current)return;busy.current=true;setSaving(true);setError('');
    try{
      const payload={historical_correction:{expected_revision:meta.revision,expected_updated_at:doc.updated_at,header:{...header,due_or_expiry_date:header.due_or_expiry_date||null},items:items.map(({key,...row})=>({...row,tax_rate:row.tax_rate===''?null:row.tax_rate,tax_amount:row.tax_amount===''?null:row.tax_amount})),reason,source_exception:exception}};
      const response=await api.put(`/${modules[kind]}/edit/${doc.id}`,payload);
      if(response.data?.status!=='success')throw new Error(response.data?.message||'Correction failed.');
      showToast(response.data.message||'Historical details corrected.','success');onSaved();
    }catch(err){setError(err.response?.data?.message||err.message||'Unable to save correction.');}finally{busy.current=false;setSaving(false);}
  };
  return <HistoricalDrawer wide title="Correct historical details" subtitle={`${doc[kind+'_number']} · ${meta.recon_id}`} saving={saving} onClose={close} onSubmit={save} error={error} submitLabel="Save historical correction">
    <p className="hist-note">Enter the original printed values. The document number, client, total ({doc.currency} {Number(doc.total_amount).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}), payments and stock remain unchanged. Leave undocumented dates and line VAT blank.</p>
    {details.provisional&&<p className="hist-note">Replace the temporary item with the original invoice lines and confirmed header breakdown.</p>}
    <fieldset disabled={saving} className="hist-section"><legend>Source totals</legend><div className="hist-grid-two">
      {[['subtotal','Subtotal'],['discount_amount','Discount amount'],['tax_amount','VAT amount']].map(([key,label])=><label className="cf-field" key={key}><span className="cf-label">{label} <span className="cf-required">*</span></span><input className="cf-input" required type="number" min="0" step="0.01" value={header[key]} onChange={e=>setHeader(v=>({...v,[key]:e.target.value}))}/></label>)}
      <DatePicker label={`${kind==='invoice'?'Due date':'Expiry date'} (if printed)`} value={header.due_or_expiry_date} minDate={doc.issue_date} disabled={saving} onChange={value=>setHeader(v=>({...v,due_or_expiry_date:value}))}/>
    </div></fieldset>
    <fieldset disabled={saving} className="hist-section"><legend>Source items ({items.length})</legend>
      <div className="hist-item-list">{items.map((row,i)=><section className="hist-item" key={row.key}>
        <div className="hist-item-heading"><strong>Item {i+1}</strong><button className="hist-remove" type="button" aria-label={`Remove row ${i+1}`} disabled={saving||items.length===1} onClick={()=>setItems(rows=>rows.filter(r=>r.key!==row.key))}><i className="fas fa-trash"/></button></div>
        <div className="hist-grid-two">
          <label className="cf-field"><span className="cf-label">SKU</span><input className="cf-input" aria-label={`Row ${i+1} SKU`} placeholder="SKU" value={row.sku} maxLength={150} onChange={e=>change(row.key,'sku',e.target.value)}/></label>
          <label className="cf-field"><span className="cf-label">Size</span><input className="cf-input" aria-label={`Row ${i+1} size`} placeholder="Size" value={row.size} maxLength={1000} onChange={e=>change(row.key,'size',e.target.value)}/></label>
        </div>
        <label className="cf-field"><span className="cf-label">Description <span className="cf-required">*</span></span><textarea className="cf-input cf-textarea" required aria-label={`Row ${i+1} description`} rows={2} value={row.description} maxLength={500} onChange={e=>change(row.key,'description',e.target.value)}/></label>
        <div className="hist-grid-three">{[['quantity','Quantity'],['unit_price','Unit price'],['line_total','Line total'],['tax_rate','VAT %'],['tax_amount','VAT amount']].map(([key,label])=><label className="cf-field" key={key}><span className="cf-label">{label}{!key.startsWith('tax_')&&<span className="cf-required">*</span>}</span><input className="cf-input" aria-label={`Row ${i+1} ${label}`} type="number" min={key==='quantity'?'0.01':'0'} max={key==='tax_rate'?'100':undefined} step="0.01" required={!key.startsWith('tax_')} placeholder={key.startsWith('tax_')?'Unknown':''} value={row[key]} onChange={e=>change(row.key,key,e.target.value)}/></label>)}
          <label className="hist-link"><input className="brand-checkbox-input" type="checkbox" aria-label={`Keep existing product link for row ${i+1}`} checked={row.keep_product_link} disabled={saving||!row.keep_product_link} onChange={e=>change(row.key,'keep_product_link',e.target.checked)}/>{row.keep_product_link?'Keep product link':'Unlinked'}</label>
        </div>
      </section>)}</div>
      <button type="button" className="cf-btn cf-cancel hist-add" disabled={saving||items.length>=500} onClick={()=>setItems(rows=>[...rows,{...emptyRow(),key:++nextKey.current}])}><i className="fas fa-plus"/> Add source item</button>
    </fieldset>
    <label className="cf-field"><span className="cf-label">Source exception (if printed arithmetic differs)</span><textarea className="cf-input cf-textarea" rows={2} maxLength={1000} value={exception} onChange={e=>setException(e.target.value)} disabled={saving}/></label>
    <label className="cf-field"><span className="cf-label">Correction reason <span className="cf-required">*</span></span><textarea className="cf-input cf-textarea" required minLength={8} maxLength={1000} rows={2} value={reason} onChange={e=>setReason(e.target.value)} disabled={saving}/></label>
  </HistoricalDrawer>;
}
