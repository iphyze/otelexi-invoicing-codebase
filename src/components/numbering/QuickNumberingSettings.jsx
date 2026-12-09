import React, {useLayoutEffect, useRef, useState, useId} from 'react';
import {createPortal} from 'react-dom';
import {usePermissions} from '../../permissions/usePermissions';
import useClientStore from '../../stores/useClientStore';
import useToastStore from '../../stores/useToastStore';
import NumberingEditor, {useNumberingEditor, numberingError} from './NumberingEditor';
import {buildNumberingPayload} from './numberingModel';
import service from '../../services/documentNumberingService';
import './QuickNumberingSettings.css';

// Open only for a real client and the document's issue year. No company-wide
// changes can be made here; those still belong to Numbering Administration.
export default function QuickNumberingSettings({clientId, issueDate, type, editing=false, disabled=false, onSaved}) {
  const {can}=usePermissions();
  const clientName=useClientStore(s=>s.clients?.find(c=>String(c.id)===String(clientId))?.company_name);
  const [openScope,setOpenScope]=useState(null);
  const year=Number(String(issueDate||'').slice(0,4));
  const ready=/^[1-9]\d*$/.test(String(clientId)) && /^\d{4}-\d{2}-\d{2}$/.test(issueDate||'') && year>=1901 && year<=2155;
  const scope=ready?`${clientId}:${year}`:null;
  // Keep a stale drawer from reopening if a client/date changes externally.
  const [lastScope,setLastScope]=useState(scope);
  if(lastScope!==scope){setLastScope(scope);setOpenScope(null);}
  const mayView=can('document_numbering.view');
  const mayWrite=can('document_numbering.configure')||can('document_numbering.advance_sequence');
  if((!mayView||disabled)&&openScope!==null)setOpenScope(null);
  if(!mayView) return null;
  return <>
    <button type="button" className="dn-number-mode dn-quick-settings-button" disabled={disabled||!ready}
      title={!ready?'Select a client and issue date first':'Manage numbering for the selected client'}
      aria-haspopup="dialog" onClick={()=>setOpenScope(scope)}>
      <i className="fas fa-sliders" aria-hidden="true"/> {mayWrite?'Numbering settings':'View numbering settings'}
    </button>
    {ready && !disabled && openScope===scope && <QuickNumberingDrawer key={scope} clientId={clientId} clientName={clientName}
      year={year} type={type} editing={editing} mayWrite={mayWrite} onClose={()=>setOpenScope(null)}
      onSaved={()=>{onSaved?.();setOpenScope(null);}}/>}
  </>;
}

function QuickNumberingDrawer({clientId,clientName,year,type,editing,mayWrite,onClose,onSaved}) {
  const editor=useNumberingEditor({enabled:true,clientId,year});
  const {showToast}=useToastStore();
  const [saving,setSaving]=useState(false),[saveError,setSaveError]=useState('');
  const dialogRef=useRef(null),busyRef=useRef(false),aliveRef=useRef(false);
  const headingId=useId(),descriptionId=useId();
  useLayoutEffect(()=>{
    const dialog=dialogRef.current;
    const previous=document.activeElement;
    dialog.showModal();aliveRef.current=true;
    return ()=>{aliveRef.current=false;if(dialog.open)dialog.close();if(previous?.isConnected)previous.focus({preventScroll:true});};
  },[]);
  let dirty=false;
  try{dirty=!!buildNumberingPayload(editor.snapshot,editor.draft,false,false,false);}catch{dirty=true;}
  const discard=()=>!dirty||window.confirm('Discard unsaved numbering settings?');
  const close=()=>{if(!busyRef.current&&discard())onClose();};
  const reload=()=>{if(!busyRef.current&&discard()){setSaveError('');editor.reload();}};
  const save=async()=>{
    if(!mayWrite||busyRef.current||!editor.snapshot||!editor.draft||editor.loading)return;
    let payload;
    try{payload=buildNumberingPayload(editor.snapshot,editor.draft,false,false,true);}catch(error){setSaveError(error.message);return;}
    if(!payload)return;
    busyRef.current=true;setSaving(true);setSaveError('');
    try{
      // Existing API performs permission checks, version validation, transactional
      // writes, audit logging and stale-counter validation and occupied-number skipping.
      await service.save(clientId,payload);
    }catch(error){if(aliveRef.current){setSaveError(numberingError(error));busyRef.current=false;setSaving(false);}return;}
    if(!aliveRef.current)return;
    busyRef.current=false;setSaving(false);
    showToast('Client numbering settings saved.','success');
    onSaved();
  };
  const label={quotation:'Quotation',proforma:'Proforma invoice',invoice:'Sales invoice'}[type];
  return createPortal(<dialog ref={dialogRef} className="dn-quick-drawer" aria-labelledby={headingId} aria-describedby={descriptionId}
    onCancel={e=>{e.preventDefault();close();}} onClick={e=>e.stopPropagation()}>
    <header className="dn-quick-header">
      <div className="dn-quick-heading"><span className="dn-quick-icon"><i className="fas fa-sliders" aria-hidden="true"/></span><div>
        <h2 id={headingId}>Client numbering settings</h2>
        <p>{clientName||`Client #${clientId}`} · {label} · {year}</p>
      </div></div>
      <button type="button" className="dn-quick-close" onClick={close} disabled={saving} aria-label="Close numbering settings"><i className="fas fa-xmark" aria-hidden="true"/></button>
    </header>
    <div className="dn-quick-body" aria-busy={saving}>
      <p id={descriptionId} className="dn-quick-help">{editing?'These settings apply to future allocations. The current document retains its assigned number unless you explicitly change it.':'The automatic suggestion refreshes after saving. Any manually entered number is retained and checked again against the updated settings.'} Your unsaved document details will remain in the form.</p>
      <NumberingEditor editor={editor} disabled={saving||!mayWrite}/>
    </div>
    <footer className="dn-quick-footer">
      {saveError&&<div className="dn-quick-error" role="alert">{saveError}</div>}
      <button type="button" className="dn-quick-secondary" onClick={reload} disabled={saving||editor.loading}><i className="fas fa-rotate" aria-hidden="true"/> Refresh</button>
      <div className="dn-quick-actions">
        <button type="button" className="dn-quick-secondary" onClick={close} disabled={saving}>{mayWrite?'Cancel':'Close'}</button>
        {mayWrite&&<button type="button" className="dn-quick-primary" onClick={save} disabled={saving||editor.loading||!editor.snapshot||!dirty}>
          <i className={`fas ${saving?'fa-spinner fa-spin':'fa-floppy-disk'}`} aria-hidden="true"/> {saving?'Saving…':'Save settings'}
        </button>}
      </div>
    </footer>
  </dialog>,document.body);
}
