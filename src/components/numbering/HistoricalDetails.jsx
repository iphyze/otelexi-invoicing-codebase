import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../services/api';
import { usePermissions } from '../../permissions/usePermissions';
import useAuthStore from '../../stores/useAuthStore';
import useThemeStore from '../../stores/useThemeStore';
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
  const {theme}=useThemeStore(), {showToast}=useToastStore();
  const dialog=useRef(null), busy=useRef(false), nextKey=useRef(0), titleId=useId();
  const [header,setHeader]=useState({subtotal:money(h.subtotal),discount_amount:money(h.discount_amount),tax_amount:money(h.tax_amount),due_or_expiry_date:h.due_or_expiry_date || ''});
  const [items,setItems]=useState(()=> (details.provisional ? [emptyRow()] : (doc.items || []).map(item=>{
    const evidence=(details.items||[]).find(row=>Number(row.id)===Number(item.id));
    return {id:Number(item.id),sku:evidence?.sku||'',size:evidence?.size||'',description:item.description||'',quantity:money(item.quantity),unit_price:money(item.unit_price),line_total:money(item.line_total),tax_rate:money(evidence?.tax_rate),tax_amount:money(evidence?.tax_amount),keep_product_link:!!item.product_id};
  })).map(row=>({...row,key:++nextKey.current})));
  const [reason,setReason]=useState(''), [exception,setException]=useState(details.source_exception||''), [saving,setSaving]=useState(false), [error,setError]=useState('');
  useEffect(()=>{const el=dialog.current;if(el&&!el.open)el.showModal();return()=>{if(el?.open)el.close();};},[]);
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
  return createPortal(<dialog ref={dialog} className={`hist-dialog theme-${theme}`} aria-labelledby={titleId} onCancel={e=>{e.preventDefault();close();}}>
    <form onSubmit={save} className="hist-form">
      <header className="hist-head"><div><h2 id={titleId}>Correct historical details</h2><p>{doc[kind+'_number']} · {meta.recon_id}</p></div><button type="button" className="hist-close" disabled={saving} onClick={close} aria-label="Close"><i className="fas fa-xmark"/></button></header>
      <div className="hist-body">
        <p className="hist-note">Enter the original printed values. The document number, client, total ({doc.currency} {Number(doc.total_amount).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}), payment records and stock remain unchanged. Leave undocumented dates and line VAT blank.</p>
        {details.provisional&&<p className="hist-note">This is a provisional record. Replace the temporary item with the actual invoice lines and confirmed header breakdown.</p>}
        <fieldset disabled={saving} className="hist-fields"><legend>Source totals</legend><div className="hist-header-grid">
          {[['subtotal','Subtotal'],['discount_amount','Discount amount'],['tax_amount','VAT amount']].map(([key,label])=><label key={key}>{label}<input required type="number" min="0" step="0.01" value={header[key]} onChange={e=>setHeader(v=>({...v,[key]:e.target.value}))}/></label>)}
          <label>{kind==='invoice'?'Due date':'Expiry date'} (if printed)<input type="date" value={header.due_or_expiry_date} min={doc.issue_date} onChange={e=>setHeader(v=>({...v,due_or_expiry_date:e.target.value}))}/></label>
        </div></fieldset>
        <fieldset disabled={saving} className="hist-fields"><legend>Source items</legend>
          <div className="hist-table-wrap"><table className="hist-table"><thead><tr><th>SKU / size</th><th>Description</th><th>Qty</th><th>Unit price</th><th>Line total</th><th>VAT %</th><th>VAT amount</th><th>Link</th><th><span className="hist-sr">Remove</span></th></tr></thead><tbody>
          {items.map((row,i)=><tr key={row.key}><td><input aria-label={`Row ${i+1} SKU`} placeholder="SKU" value={row.sku} maxLength={150} onChange={e=>change(row.key,'sku',e.target.value)}/><input aria-label={`Row ${i+1} size`} placeholder="Size" value={row.size} maxLength={1000} onChange={e=>change(row.key,'size',e.target.value)}/></td><td><textarea required aria-label={`Row ${i+1} description`} rows={2} value={row.description} maxLength={500} onChange={e=>change(row.key,'description',e.target.value)}/></td>
            {['quantity','unit_price','line_total','tax_rate','tax_amount'].map(key=><td key={key}><input aria-label={`Row ${i+1} ${key.replaceAll('_',' ')}`} type="number" min={key==='quantity'?'0.01':'0'} max={key==='tax_rate'?'100':undefined} step="0.01" required={!key.startsWith('tax_')} placeholder={key.startsWith('tax_')?'Unknown':''} value={row[key]} onChange={e=>change(row.key,key,e.target.value)}/></td>)}
            <td><label className="hist-link"><input type="checkbox" aria-label={`Keep existing product link for row ${i+1}`} checked={row.keep_product_link} disabled={!row.keep_product_link} onChange={e=>change(row.key,'keep_product_link',e.target.checked)}/>{row.keep_product_link?'Keep':'Unlinked'}</label></td><td><button className="hist-remove" type="button" aria-label={`Remove row ${i+1}`} disabled={items.length===1} onClick={()=>setItems(rows=>rows.filter(r=>r.key!==row.key))}><i className="fas fa-trash"/></button></td></tr>)}
          </tbody></table></div>
          <button type="button" className="hist-secondary" disabled={items.length>=500} onClick={()=>setItems(rows=>[...rows,{...emptyRow(),key:++nextKey.current}])}><i className="fas fa-plus"/> Add source item</button>
        </fieldset>
        <label className="hist-label">Source exception (if printed arithmetic differs)<textarea rows={2} maxLength={1000} value={exception} onChange={e=>setException(e.target.value)} disabled={saving}/></label>
        <label className="hist-label">Correction reason (required)<textarea required minLength={8} maxLength={1000} rows={2} value={reason} onChange={e=>setReason(e.target.value)} disabled={saving}/></label>
      </div>
      <footer className="hist-foot">{error&&<p className="hist-error" role="alert">{error}</p>}<div><button type="button" className="hist-secondary" disabled={saving} onClick={close}>Cancel</button><button type="submit" className="hist-primary" disabled={saving}>{saving?'Saving…':'Save historical correction'}</button></div></footer>
    </form>
  </dialog>,document.body);
}
