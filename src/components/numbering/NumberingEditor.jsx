import React, {useEffect,useState} from 'react';
import SelectInput from '../SelectInput';
import {usePermissions} from '../../permissions/usePermissions';
import numberingService from '../../services/documentNumberingService';
import {SERIES,makeDraft,previewNumber,buildNumberingPayload,validCode,MAX_SEQUENCE} from './numberingModel';
import './Numbering.css';

const MODE_OPTIONS=[{value:'standard',label:'Company default'},{value:'custom',label:'Client-specific'}];
const ROLLOVER_OPTIONS=[{value:'annual',label:'Reset annually'},{value:'continuous',label:'Continuous'}];
export const numberingError = error => error.response?.data?.message || error.message || 'Unable to load numbering configuration.';
export function useNumberingEditor({enabled,clientId,year,creating=false}) {
  const [snapshot,setSnapshot]=useState(null), [draft,setDraft]=useState(null), [error,setError]=useState(''), [loading,setLoading]=useState(false), [refresh,setRefresh]=useState(0);
  useEffect(()=>{
    let active=true;
    setSnapshot(null);setDraft(null);setError('');setLoading(Boolean(enabled));
    if (!enabled) return ()=>{active=false;};
    numberingService.configuration(clientId,year).then(data=>{
      if (!active) return;
      // New client starts with company previews but has no client-specific history.
      setSnapshot(data);setDraft(makeDraft(data));
    }).catch(err=>{if(active)setError(numberingError(err));}).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[enabled,clientId,year,creating,refresh]);
  const ready=enabled && snapshot && draft && Number(snapshot.client_id)===Number(clientId) && (!year || Number(snapshot.year)===Number(year));
  return {snapshot:ready?snapshot:null,draft:ready?draft:null,setDraft,error,loading,reload:()=>setRefresh(v=>v+1)};
}
export default function NumberingEditor({editor,company=false,creating=false,disabled=false}) {
  const {can}=usePermissions();
  const {snapshot,draft,setDraft,error,loading,reload}=editor;
  const configure=can('document_numbering.configure'), advance=can('document_numbering.advance_sequence');
  const patch=(type,values)=>setDraft(d=>({...d,series:{...d.series,[type]:{...d.series[type],...values}}}));
  if (loading || (!snapshot && !error)) return <div className="dn-card dn-muted" role="status">Loading document numbering…</div>;
  if (error) return <div className="dn-card dn-error" role="alert">{error} <button type="button" className="dn-button" onClick={reload}>Retry</button></div>;
  let dirty=false, validation='';
  try {dirty=!!buildNumberingPayload(snapshot,draft,company,creating,false);} catch(e){dirty=true;validation=e.message;}
  const canCode=!company && configure && (!snapshot.code || can('document_numbering.change_code'));
  return <section className="dn-editor" aria-label="Document numbering configuration">
    <div className="dn-intro"><span className="dn-icon"><i className="fas fa-hashtag"/></span><div><h3>Document Numbering</h3><p>{company?'Shared company sequences':'Independent document series for this client'} · {snapshot.year}</p></div></div>
    <div className="dn-notice"><i className="fas fa-circle-info"/> <span>Set the automatic starting point higher or lower. Existing documents stay unchanged; occupied and historically reserved numbers are skipped automatically.</span></div>
    {!company && <label className="dn-field">Client reference code<input value={draft.code} maxLength={12} disabled={disabled||!canCode} onChange={e=>setDraft(d=>({...d,code:e.target.value.toUpperCase()}))} placeholder="e.g. LAM"/><small>1–12 letters or digits; historical codes stay reserved. One code for all custom series.</small></label>}
    <div className="dn-series-grid">
    {SERIES.map(([key,label,prefix])=>{
      const original=snapshot.series[key], value=draft.series[key], custom=!company && value.mode==='custom';
      const active=custom?original.custom:original.standard;
      const requested=value.next===''?active.next:value.next;
      const changedSeries=custom&&(draft.code.trim().toUpperCase()!==snapshot.code||value.rollover!==original.rollover);
      const proposed=value.next!==''||changedSeries;
      const proposedNumber=previewNumber(prefix,custom?draft.code.trim().toUpperCase():null,snapshot.year,requested);
      const next=custom&&!validCode(draft.code.trim().toUpperCase())?'Enter a client reference code'
        :proposed||!Object.hasOwn(active,'available_number')?proposedNumber
        :active.available_number??'No available number in scan range';
      return <div className="dn-series" key={key}>
        <div className="dn-series-heading"><strong>{label}</strong><span className="dn-tag">{prefix}</span></div>
        {!company && <><div className="dn-field"><span>Numbering method</span><SelectInput options={MODE_OPTIONS} value={value.mode} disabled={disabled||!configure} onChange={mode=>patch(key,{mode,next:''})}/></div>
          {custom && <div className="dn-field"><span>Year rollover</span><SelectInput options={ROLLOVER_OPTIONS} value={value.rollover} disabled={disabled||!configure||original.established} onChange={rollover=>patch(key,{rollover,next:''})}/>{original.established&&<small>Locked to preserve sequence continuity.</small>}</div>}
          {!custom && original.established && <small className="dn-muted">Previous custom series is retained; switching back resumes it.</small>}
        </>}
        <div className="dn-stats"><div><small>Counter position</small><strong>{active.floor}</strong></div><div><small>Configured start</small><strong>{active.next??'Exhausted'}</strong></div></div>
        {(company || custom) && <label className="dn-field">Set next starting number (optional)<input type="number" inputMode="numeric" min={1} max={MAX_SEQUENCE} step="1" value={value.next} placeholder={active.next==null?'Exhausted':String(active.next)} disabled={disabled||!advance} onChange={e=>patch(key,{next:e.target.value})}/><small>Enter any positive starting number. Occupied and historical numbers are skipped.</small></label>}
        <div className="dn-preview"><small>{proposed?'Proposed starting reference':'Next available automatic number'}</small><strong>{next}</strong>{proposed&&<small>Actual next available number will be shown after saving.</small>}</div>
      </div>;
    })}
    </div>
    {dirty && <label className="dn-field">Reason for changes <span aria-hidden="true">*</span><textarea rows={2} maxLength={2000} value={draft.reason} disabled={disabled} onChange={e=>setDraft(d=>({...d,reason:e.target.value}))} placeholder="e.g. Continue from manually issued documents"/></label>}
    {validation&&<div className="dn-error" role="alert">{validation}</div>}
    {!configure&&!advance&&<small className="dn-muted">You have read-only access to numbering.</small>}
  </section>;
}
