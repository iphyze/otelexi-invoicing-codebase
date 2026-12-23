import DocumentOptions, {useDocumentOptions} from './DocumentOptions';
import React,{useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {usePermissions} from '../../permissions/usePermissions';
import useAuthStore from '../../stores/useAuthStore';
import useToastStore from '../../stores/useToastStore';
import api from '../../services/api';
import './QuickNumberingSettings.css';
import './DocumentNumberField.css';
import './ChangeDocumentNumber.css';
const types={quotation:['quotations','Quotation'],proforma:['proformas','Proforma'],invoice:['invoices','Invoice']};
export default function ChangeDocumentNumber({kind,document:doc,className,onSaved}){
  const {can}=usePermissions(), user=useAuthStore(s=>s.user);
  const [open,setOpen]=useState(false);
  const [module,label]=types[kind];
  const owner=doc?.created_by?.id??doc?.created_by;
  const allowed=doc?.id&&can([`${module}.view`,`${module}.update`,'document_numbering.configure'])&&(can(`${module}.view_all`)||Number(owner)===Number(user?.id));
  if(!allowed)return null;
  return <><button type="button" className={[className,'dn-change-trigger'].filter(Boolean).join(' ')} onClick={()=>setOpen(true)}><i className="fas fa-hashtag dn-change-trigger-icon" aria-hidden="true"/> <span>Change Document Number</span></button>
    {open&&<NumberDialog key={`${kind}:${doc.id}:${doc[kind+'_number']}`} kind={kind} doc={doc} label={label} onClose={()=>setOpen(false)} onSaved={()=>{setOpen(false);onSaved?.();}}/>}</>;
}
function NumberDialog({kind,doc,label,onClose,onSaved}){
  const old=doc[kind+'_number'],id=useId(),dialog=useRef(null),busy=useRef(false),alive=useRef(false);
  const {showToast}=useToastStore();
  const [value,setValue]=useState(old),[reason,setReason]=useState(''),[issued,setIssued]=useState(false),[reuse,setReuse]=useState(false),[response,setResponse]=useState(null),[error,setError]=useState(''),[saving,setSaving]=useState(false),[retry,setRetry]=useState(0);
  const [related,setRelated]=useState([]),[selected,setSelected]=useState([]),[relatedError,setRelatedError]=useState('');
  const options=useDocumentOptions(value,doc,doc.id);
  const externalChanged=options.value.external!==(doc.external_document_number??null)||options.value.display!==(doc.document_number_display??'external');
  const number=value.trim().toUpperCase(),changed=number!==old||selected.length>0,validFormat=/^[A-Z0-9][A-Z0-9 /._-]{0,49}$/.test(number),key=JSON.stringify([number,retry,selected]);
  const result=response?.key===key?response.data:null;
  const checkError=response?.key===key?response.error:'';
  const params={type:kind,id:doc.id};
  useLayoutEffect(()=>{const d=dialog.current,prev=document.activeElement;alive.current=true;d.showModal();return()=>{alive.current=false;if(d.open)d.close();if(prev?.isConnected)prev.focus({preventScroll:true});};},[]);
  useEffect(()=>{let active=true;const ctl=new AbortController();api.get('/documents/number-change',{params:{...params,expected_document_number:old,related:1},signal:ctl.signal,skipRetry:true}).then(r=>{if(active)setRelated(r.data.data.related||[]);}).catch(e=>{if(active)setRelatedError(e.response?.data?.message||'Unable to load related documents.');});return()=>{active=false;ctl.abort();};},[kind,doc.id,old]);
  const linkedDocuments=selected.map(r=>({type:r.type,id:r.id,expected_document_number:r.number}));
  const canSync=number.startsWith(({quotation:'QUO',proforma:'PRO',invoice:'INV'})[kind]+'/')&&number.split('/').slice(1).join('/').length>0;
  const toggleRelated=r=>{setSelected(prev=>prev.some(x=>x.type===r.type&&x.id===r.id)?prev.filter(x=>x.id!==r.id||x.type!==r.type):[...prev.filter(x=>x.type!==r.type),r]);setReuse(false);setIssued(false);setResponse(null);setRetry(n=>n+1);};
  useEffect(()=>{
    if(!changed||!validFormat||(selected.length>0&&!canSync))return;
    let active=true;const controller=new AbortController();
    const timer=setTimeout(()=>api.get('/documents/number-change',{params:{...params,number,expected_document_number:old,...(selected.length?{linked_documents:JSON.stringify(linkedDocuments)}:{})},signal:controller.signal,skipRetry:true}).then(r=>{if(active)setResponse({key,data:r.data.data});}).catch(e=>{if(active)setResponse({key,error:e.response?.data?.message||'Unable to verify availability. Try again.'});}),250);
    return()=>{active=false;clearTimeout(timer);controller.abort();};
  },[key,changed,validFormat,old,kind,doc.id,canSync]);
  const historical=result?.historical===true,confirmIssued=(externalChanged&&doc.status!=='draft')||(selected.length?result?.issued===true:(result?.status??doc.status)!=='draft');
  const ready=(changed||externalChanged)&&!options.externalError&&(!externalChanged||reason.trim().length>0)&&validFormat&&(!selected.length||canSync)&&(!changed||(result?.number===number&&result.valid&&result.changed!==false))&&(!historical||(result.can_reuse_history&&reuse))&&(!confirmIssued||issued)&&new TextEncoder().encode(reason.trim()).length<=2000;
  const close=()=>{if(!busy.current)onClose();};
  const submit=async e=>{e.preventDefault();if(!ready||busy.current)return;busy.current=true;setSaving(true);setError('');try{
    await api.put('/documents/number-change',{number,expected_document_number:old,reason:reason.trim(),confirm_issued:issued,...(externalChanged?{external_document_number:options.payload.external_document_number,document_number_display:options.payload.document_number_display}:{}),confirm_historical_number:historical&&reuse,...(selected.length?{linked_documents:linkedDocuments}:{})},{params,skipRetry:true});
  }catch(e){if(alive.current){setError(e.response?.data?.message||'Unable to update the number. Refresh the document before retrying.');setSaving(false);busy.current=false;}return;}
    busy.current=false;if(alive.current){showToast(selected.length?'Linked document numbers updated.':`${label} number updated.`,'success');onSaved();}
  };
  return createPortal(<dialog ref={dialog} className="dn-quick-drawer dn-change-dialog" aria-labelledby={`${id}-title`} onCancel={e=>{e.preventDefault();close();}}>
    <form onSubmit={submit} className="dn-change-form">
      <header className="dn-quick-header"><div className="dn-quick-heading"><span className="dn-quick-icon"><i className="fas fa-hashtag" aria-hidden="true"/></span><div><h2 id={`${id}-title`}>Change {label} Number</h2><p>{old}</p></div></div><button type="button" className="dn-quick-close" onClick={close} disabled={saving} aria-label="Close"><i className="fas fa-xmark"/></button></header>
      <div className="dn-quick-body"><p className="dn-quick-help">Only the document reference changes. Payment status, amounts, stock and document relationships remain unchanged. Related numbers change only if you select them below. Earlier PDFs, emails and receipt snapshots retain their original reference.</p>
      <div className="dn-number-field"><label htmlFor={`${id}-old`}>Current number</label><input id={`${id}-old`} className="dn-number-input" value={old} readOnly/>
      <label htmlFor={`${id}-new`}>New number</label><input id={`${id}-new`} className="dn-number-input" value={value} maxLength={50} autoFocus disabled={saving} onChange={e=>{setValue(e.target.value.toUpperCase());setResponse(null);setReuse(false);setIssued(false);setError('');setRetry(n=>n+1);}} autoComplete="off" spellCheck={false}/>
      <div aria-live="polite" className="dn-number-status">{!changed?'Enter a different document number or select related documents.':selected.length&&!canSync?'Use the usual document prefix and a slash to synchronize.':!validFormat?'Enter 1–50 characters using letters, digits, spaces, slashes, dots, underscores or hyphens.':checkError||(!result?'Checking availability…':!result.valid?'One or more destination numbers already exist.':result.changed===false?'Selected numbers already match.':historical?'This number has been used previously.':'Number is available.')}</div>
      <DocumentOptions options={options} type={kind} saving={saving} numberOnly/>
      {related.length>0&&<div className="dn-linked-options"><strong>Synchronize related document numbers (optional)</strong><small>Select only the documents you want to update. The current document is included; leave its number unchanged if you only want to align the selected records.</small>{related.map(r=>{const checked=selected.some(x=>x.type===r.type&&x.id===r.id),row=result?.rows?.find(x=>x.type===r.type&&x.id===r.id),prefix=({quotation:'QUO',proforma:'PRO',invoice:'INV'})[r.type];return <div className="dn-linked-row" key={`${r.type}:${r.id}`}><label className="dn-flex-check"><input type="checkbox" checked={checked} disabled={saving} onChange={()=>toggleRelated(r)}/><span>{types[r.type][1]} · {r.number}<small>{r.status}</small></span></label>{checked&&<small>{canSync?`New: ${prefix}/${number.split('/').slice(1).join('/')}`:'Enter a conventional reference to synchronize.'}{row&&!row.valid?' — already occupied':row?.historical?' — historical reference':''}</small>}</div>})}</div>}
      {relatedError&&<small>{relatedError} You can still change this document individually.</small>}
      {checkError&&<button type="button" className="dn-number-mode" onClick={()=>setRetry(n=>n+1)}>Retry check</button>}
      {historical&&(result.can_reuse_history?<label className="dn-flex-check dn-number-warning"><input type="checkbox" checked={reuse} disabled={saving} onChange={e=>setReuse(e.target.checked)}/> I confirm reuse after checking previously issued documents and accounting records.</label>:<p className="dn-number-warning">An authorized numbering administrator must approve historical reuse.</p>)}
      {confirmIssued&&<label className="dn-flex-check"><input type="checkbox" checked={issued} disabled={saving} onChange={e=>setIssued(e.target.checked)}/> I confirm this issued document's reference change. I will reconcile or reissue external copies where needed.</label>}
      <label htmlFor={`${id}-reason`}>Reason (required for external reference changes)</label><textarea id={`${id}-reason`} className="dn-number-input" rows={3} value={reason} maxLength={2000} disabled={saving} onChange={e=>setReason(e.target.value)}/>
      </div></div>
      <footer className="dn-quick-footer">{error&&<div className="dn-quick-error" role="alert">{error}</div>}<div className="dn-quick-actions"><button type="button" className="dn-quick-secondary" onClick={close} disabled={saving}>Cancel</button><button type="submit" className="dn-quick-primary" disabled={!ready||saving}><i className="fas fa-floppy-disk"/> {saving?'Saving…':'Update Number'}</button></div></footer>
    </form>
  </dialog>,document.body);
}
