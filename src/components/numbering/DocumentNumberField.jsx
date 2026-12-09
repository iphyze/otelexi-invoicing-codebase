import React, { useEffect, useId, useState } from 'react';
import numberingService from '../../services/documentNumberingService';
import './DocumentNumberField.css';
import QuickNumberingSettings from './QuickNumberingSettings';

// The suggestion is advisory, not a reservation. Untouched input uses automatic
// allocation; editing the text opts into exact, validated manual allocation.
export function useDocumentNumberField(type, clientId, issueDate) {
  const context = JSON.stringify([type, clientId, issueDate]);
  const [entry, setEntry] = useState(() => ({context, override: null}));
  const [revision, setRevision] = useState(0);
  const [response, setResponse] = useState(null);
  // Reset before committing a render for a different client/date, including
  // A -> B -> A switches. Never carry a manual override to a different series.
  const sameContext = entry.context === context;
  if (!sameContext) {
    setEntry({context, override:null});
    setRevision(n => n+1);
    setResponse(null);
  }
  const override = sameContext ? entry.override : null;
  const manual = override !== null;
  const ready = !!clientId && /^\d{4}-\d{2}-\d{2}$/.test(issueDate || '');
  const normalized = (override ?? '').trim().toUpperCase();
  const key = JSON.stringify([context, manual, normalized, revision]);
  const current = sameContext && response?.key === key ? response : null;
  const localError = manual && !normalized ? 'Enter a document number.' : manual && !/^[A-Z0-9/]{1,50}$/.test(normalized) ? 'Use only letters, digits and slashes (up to 50 characters).' : '';
  useEffect(() => {
    setResponse(null);
    if (!ready || localError) return;
    const controller = new AbortController();
    let active = true;
    const timer = setTimeout(() => {
      numberingService.preview({ type, client_id: clientId, issue_date: issueDate,
        ...(manual ? {manual_document_number:normalized} : {}) }, controller.signal)
        .then(data => { if (active) setResponse({key,data}); })
        .catch(error => { if (active) setResponse({key,error:error?.response?.data?.message || 'Unable to check the number. Please retry.'}); });
    }, manual ? 250 : 0);
    return () => { active=false; clearTimeout(timer); controller.abort(); };
  }, [key, ready, localError]);
  const validation = current?.data?.manual_validation;
  const valid = manual && ready && !localError && validation?.valid === true && validation.number === normalized;
  const automaticReady = ready && typeof current?.data?.number === 'string' && current.data.number.length > 0;
  const exhausted = ready && !manual && current?.data?.number === null;
  const manualError = localError || current?.error || (validation?.valid === false ? validation.message || 'This document number is unavailable.' : current?.data && !valid ? 'Number validation is unavailable. Please retry or reset to automatic.' : '');
  const blockMessage = manual && !valid ? manualError || 'Checking document number availability…' : exhausted ? 'This document numbering series is exhausted. Contact your administrator.' : '';
  const retry = () => setRevision(n => n+1);
  return {
    clientId, issueDate, manual, ready, value: manual ? override : current?.data?.number || '', normalized, current, localError, validation, valid, automaticReady,
    // Missing client/date is handled by the existing required-field checks.
    // Only a manual override requires a successful preview. The transactional
    // create endpoint validates and allocates automatic numbers independently.
    exhausted, blockMessage, manualError,
    blocked: ready && (manual ? !valid : exhausted),
    automatic: () => {setEntry({context,override:null}); retry();},
    change: v => {setEntry({context,override:v.toUpperCase()}); retry();}, retry,
    payload: manual ? {manual_document_number:normalized} : {},
  };
}

export default function DocumentNumberField({ field, saving, type }) {
  const id = useId();
  const label = {quotation:'Quotation number',proforma:'Proforma number',invoice:'Invoice number'}[type];
  const error = field.ready && (field.manual ? field.manualError : field.exhausted ? field.blockMessage : '');
  const message = !field.ready ? 'Select a client and issue date first.' : error || (field.manual ? (field.valid ? 'Number is available.' : 'Checking availability…') : field.automaticReady ? 'Edit this number if needed. If unchanged, the system allocates the next available number when saved.' : field.current ? 'Preview unavailable. You can still save with automatic numbering; the server will assign and validate the number.' : 'Loading the next automatic number. You can save without waiting for the preview.');
  return <div className="dn-number-field">
    <div className="dn-number-heading">
      <label htmlFor={id}>{label}</label>
      <div className="dn-number-heading-actions">
      <QuickNumberingSettings clientId={field.clientId} issueDate={field.issueDate} type={type} disabled={saving} onSaved={field.retry}/>
      {field.manual ? <button type="button" className="dn-number-mode" disabled={saving || !field.ready} onClick={field.automatic}>
        <i className="fas fa-rotate-left" aria-hidden="true"/> Reset to automatic
      </button> : <span className="dn-number-auto-label"><i className="fas fa-hashtag" aria-hidden="true"/> Auto-suggested</span>}
      </div>
    </div>
    <input id={id} className="dn-number-input" type="text" autoComplete="off" spellCheck={false} maxLength={50}
      value={field.value}
      placeholder={!field.ready?'Select a client and issue date':field.manual?'Enter document number':field.exhausted?'Sequence exhausted':field.current?'Preview unavailable — automatic on save':'Loading automatic number…'}
      disabled={saving || !field.ready} onChange={e=>field.change(e.target.value)}
      aria-invalid={!!error} aria-describedby={`${id}-status`}/>
    <div id={`${id}-status`} className={`dn-number-status ${error?'dn-number-error':field.valid?'dn-number-success':''}`} aria-live="polite">{message}</div>
    {field.manual && field.valid && field.validation.skipped>0 && <div className="dn-number-warning">Saving will skip and reserve {field.validation.skipped} unused sequence number(s). The next automatic number will continue after this one.</div>}
    {field.manual && <small>Use the current client and year format. Previously allocated or reserved numbers cannot be reused.</small>}
    {(field.current?.error || (field.current?.data && (field.manual ? !field.valid && field.validation?.valid !== false : !field.automaticReady && !field.exhausted))) && <button type="button" className="dn-number-mode dn-number-retry" onClick={field.retry} disabled={saving}>Retry check</button>}
  </div>;
}
