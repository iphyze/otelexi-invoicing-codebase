import React, {useEffect,useId,useState} from 'react';
import numberingService from '../../services/documentNumberingService';
import './DocumentNumberField.css';
import './ChangeDocumentNumber.css';
import QuickNumberingSettings from './QuickNumberingSettings';

// The saved number is always the default. Only an explicit change is submitted.
export function useEditDocumentNumber(type,id,original,clientId,issueDate) {
  const key=JSON.stringify([type,id,original]);
  const [entry,setEntry]=useState({key,override:null,reason:''});
  const [result,setResult]=useState(null);
  const [attempt,setAttempt]=useState(0);
  const [confirmedKey,setConfirmedKey]=useState(null);
  const override=entry.key===key?entry.override:null;
  const value=override??original;
  const normalized=String(value||'').trim().toUpperCase();
  const changed=override!==null&&normalized!==original;
  const reason=entry.key===key?entry.reason:'';
  const ready=!!original&&!!id&&!!clientId&&/^\d{4}-\d{2}-\d{2}$/.test(issueDate||'');
  const localError=changed&&!/^[A-Z0-9][A-Z0-9 /._-]{0,49}$/.test(normalized)?'Enter a valid document number.':'';
  const requestKey=JSON.stringify([key,clientId,issueDate,normalized,attempt]);
  const current=result?.key===requestKey?result:null;
  useEffect(()=>{
    setResult(null);
    if (!ready||!changed||localError) return;
    const controller=new AbortController(); let active=true;
    const timer=setTimeout(()=>{
      numberingService.preview({type,client_id:clientId,issue_date:issueDate,edit_id:id,expected_document_number:original,manual_document_number:normalized},controller.signal)
        .then(data=>{if(active)setResult({key:requestKey,validation:data.manual_validation});})
        .catch(e=>{if(active)setResult({key:requestKey,error:e?.response?.data?.message||'Unable to check the number. Please retry.'});});
    },250);
    return()=>{active=false;clearTimeout(timer);controller.abort();};
  },[requestKey,ready,changed,localError]);
  const historical=current?.validation?.historical===true,mayReuse=current?.validation?.can_reuse_history===true,confirmed=confirmedKey===requestKey;
  const valid=current?.validation?.valid===true&&current.validation.number===normalized&&(!historical||(mayReuse&&confirmed));
  const error=localError||current?.error||(historical&&!mayReuse?'Only an authorized user may reuse a historically assigned number.':historical&&!confirmed?'Confirm historical number reuse before saving.':'')||(current?.validation?.valid===false?current.validation.message:'');
  return {clientId,issueDate,value,original,changed,reason,ready,valid,error,historical,mayReuse,confirmed,confirmReuse:v=>setConfirmedKey(v?requestKey:null),skipped:current?.validation?.skipped||0,
    blocked:!ready||(changed&&(!valid||!reason.trim()||new TextEncoder().encode(reason.trim()).length>2000)),
    change:v=>{setEntry({key,override:v.toUpperCase(),reason});setAttempt(a=>a+1);},
    setReason:v=>setEntry({key,override,reason:v}),
    reset:()=>{setEntry({key,override:null,reason:''});setResult(null);},
    retry:()=>setAttempt(a=>a+1),
    payload:changed?{manual_document_number:normalized,expected_document_number:original,number_change_reason:reason.trim(),confirm_historical_number:historical&&confirmed}:{} };
}
export default function EditDocumentNumberField({field,type,saving}) {
  const id=useId();
  const label={invoice:'Invoice number',quotation:'Quotation number',proforma:'Proforma number'}[type];
  return <div className="dn-number-field dn-number-form-card">
    <div className="dn-number-heading"><label className="dn-number-title" htmlFor={id}><span className="dn-number-title-icon" aria-hidden="true"><i className="fas fa-hashtag"/></span>Internal {label.toLowerCase()}</label>
      <div className="dn-number-heading-actions">
      <QuickNumberingSettings clientId={field.clientId} issueDate={field.issueDate} type={type} editing disabled={saving||!field.ready} onSaved={field.retry}/>
      {field.changed&&<button className="dn-number-mode" type="button" onClick={field.reset} disabled={saving}>Keep original number</button>}</div></div>
    <input id={id} className="dn-number-input" value={field.value||''} onChange={e=>field.change(e.target.value)} disabled={saving||!field.ready} maxLength={50} autoComplete="off" spellCheck={false} aria-invalid={!!field.error} aria-describedby={`${id}-status`}/>
    <div id={`${id}-status`} aria-live="polite" className={`dn-number-status ${field.error?'dn-number-error':field.changed&&field.valid?'dn-number-success':''}`}>
      {field.error||(!field.changed?'Keep this number or enter a different available reference.':field.valid?'New number is available.':'Checking availability…')}
    </div>
    {field.changed&&<>
      <div className="dn-number-warning">The original number remains in the audit history. Previously downloaded or emailed copies will still show it. {field.skipped>0?`The automatic sequence advances after saving. `:''}Reissue the document if necessary.</div>
      {field.historical&&field.mayReuse&&<label className="dn-flex-check"><input type="checkbox" checked={field.confirmed} onChange={e=>field.confirmReuse(e.target.checked)} disabled={saving}/> I confirm historical number reuse.</label>}
      <label htmlFor={`${id}-reason`}>Reason for changing number *</label>
      <textarea id={`${id}-reason`} className="dn-number-input" rows={2} maxLength={2000} value={field.reason} onChange={e=>field.setReason(e.target.value)} disabled={saving} required/>
      {field.error&&<button type="button" className="dn-number-mode" onClick={field.retry} disabled={saving}>Retry check</button>}
    </>}
  </div>;
}
