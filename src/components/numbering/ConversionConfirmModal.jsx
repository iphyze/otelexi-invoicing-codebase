import DocumentOptions,{useDocumentOptions} from './DocumentOptions';
import React,{useEffect,useState} from 'react';
import ConfirmModal from '../modals/ConfirmModal';
import numberingService from '../../services/documentNumberingService';
import './DocumentNumberField.css';
import './ChangeDocumentNumber.css';
import './ConversionNumber.css';

export default function ConversionConfirmModal({sourceType,sourceId,targetType,onConfirm,...props}){
  if (!targetType) return <ConfirmModal {...props} onConfirm={()=>onConfirm()}/>;
  return <ConversionDialog key={`${sourceType}:${sourceId}:${targetType}:${props.open}`} {...props} sourceType={sourceType} sourceId={sourceId} targetType={targetType} onConfirm={onConfirm}/>;
}
function ConversionDialog({sourceType,sourceId,targetType,onConfirm,open,loading,...props}){
  const [preview,setPreview]=useState(null),[value,setValue]=useState(''),[mode,setMode]=useState('manual'),[check,setCheck]=useState(null),[reuse,setReuse]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0),[checkVersion,setCheckVersion]=useState(0);
  const params={type:targetType,source_type:sourceType,source_id:sourceId};
  useEffect(()=>{
    if(!open)return;
    let active=true;const ctl=new AbortController();
    setPreview(null);setCheck(null);setError('');setReuse(false);
    numberingService.preview(params,ctl.signal).then(data=>{if(!active)return;setPreview(data);setValue(data.linked_number??data.number??'');setMode(data.linked_number?'manual':data.number?'automatic':'manual');}).catch(e=>{if(active)setError(e.response?.data?.message||'Unable to load numbering. Retry.');});
    return()=>{active=false;ctl.abort();};
  },[sourceType,sourceId,targetType,open,retry]);
  const documentOptions=useDocumentOptions(mode==='automatic'?preview?.number:value,preview?.source_options,`${sourceType}:${sourceId}:${targetType}`);
  const number=value.trim().toUpperCase(),format=/^[A-Z0-9][A-Z0-9 /._-]{0,49}$/.test(number);
  useEffect(()=>{
    if(!open||!preview||mode!=='manual'||!format)return;
    let active=true;const ctl=new AbortController();
    const timer=setTimeout(()=>numberingService.preview({...params,issue_date:preview.issue_date,manual_document_number:number},ctl.signal).then(data=>{if(active)setCheck({number,source:data.source_number,result:data.manual_validation});}).catch(e=>{if(active)setCheck({number,error:e.response?.data?.message||'Unable to check number. Retry.'});}),250);
    return()=>{active=false;clearTimeout(timer);ctl.abort();};
  },[open,preview,mode,number,format,sourceType,sourceId,targetType,checkVersion]);
  const current=check?.number===number?check:null,validation=current?.result,stale=current?.source&&current.source!==preview?.source_number;
  const ready=!!preview&&!documentOptions.error&&(mode==='automatic'?!!preview.number:format&&!stale&&validation?.valid&&(!validation.historical||(validation.can_reuse_history&&reuse)));
  const statusTone=mode==='automatic'?(preview?.number?'neutral':'error'):!format||stale||current?.error||validation?.valid===false?'error':validation?.historical?'warning':validation?.valid?'success':'neutral';
  const submit=()=>{if(!ready||loading)return;onConfirm({...documentOptions.payload,numbering_mode:mode,expected_source_number:preview.source_number,issue_date:preview.issue_date,...(mode==='manual'?{manual_document_number:number,confirm_historical_number:!!validation.historical&&reuse}:{})});};
  const reset=()=>{if(mode==='manual'&&value===preview.linked_number)return;setMode('manual');setValue(preview.linked_number);setCheck(null);setReuse(false);};
  return <ConfirmModal {...props} size="wide" open={open} loading={loading} confirmDisabled={!ready} onConfirm={submit} extraContent={<div className="dn-conversion">
    {!preview?<p role="status" className={`dn-conversion-loading ${error?'dn-conversion-error':''}`}>{error||'Loading destination number…'} {error&&<button type="button" className="dn-number-mode" onClick={()=>setRetry(n=>n+1)}>Retry</button>}</p>:<>
      <div className="dn-conversion-source"><span>Source document</span><strong>{preview.source_number}</strong></div>
      <label className="dn-conversion-label">Destination document number<input className="dn-number-input" aria-invalid={mode==='manual'&&statusTone==='error'} aria-label="Destination document number" value={mode==='automatic'?preview.number??'':value} maxLength={50} disabled={loading} onChange={e=>{setMode('manual');setValue(e.target.value.toUpperCase());setCheck(null);setReuse(false);setCheckVersion(n=>n+1);}}/></label>
      <div className="dn-conversion-actions">
        {preview.linked_number&&<button type="button" className="dn-number-mode" disabled={loading} onClick={reset}>Match source</button>}
        <button type="button" className="dn-number-mode" disabled={loading} onClick={()=>{if(mode==='automatic'){setMode('manual');setValue(preview.number??'');setCheck(null);}else setMode('automatic');setReuse(false);}}>{mode==='automatic'?'Enter manually':'Use next automatic'}</button>
      </div>
      <div className={`dn-number-status dn-conversion-${statusTone}`} aria-live="polite">{mode==='automatic'?(preview.number?'Next available number is allocated at conversion.':'Automatic sequence unavailable. Enter a manual number.'):!format?'Enter a valid document number.':stale?'Source number changed. Reload numbering.':current?.error||(!validation?'Checking availability…':!validation.valid?validation.message:validation.historical?'Previously used number — confirmation required.':'Number is available.')}</div>
      {(stale||current?.error)&&<button className="dn-number-mode" type="button" disabled={loading} onClick={()=>{if(stale){setRetry(n=>n+1);}else{setCheck(null);setReuse(false);setCheckVersion(n=>n+1);}}}>{stale?'Reload numbering':'Retry availability check'}</button>}
      {mode==='manual'&&validation?.historical&&(validation.can_reuse_history?<label className="dn-flex-check"><input type="checkbox" checked={reuse} disabled={loading} onChange={e=>setReuse(e.target.checked)}/> Confirm reuse after checking earlier documents.</label>:<small>Historical reuse requires an authorized numbering administrator. Choose another reference.</small>)}
      <DocumentOptions options={documentOptions} type={targetType} saving={loading}/>
      <small>Existing source and financial records will follow the normal conversion workflow.</small>
    </>}
  </div>}/>;
}
