import React, { useEffect, useState } from 'react';
import numberingService from '../../services/documentNumberingService';
import './Numbering.css';

export default function DocumentNumberPreview({ type, clientId, issueDate, sourceType, sourceId, enabled = true }) {
  const ready = enabled && (sourceType ? !!sourceId : !!clientId && /^\d{4}-\d{2}-\d{2}$/.test(issueDate || ''));
  const key = JSON.stringify([type,clientId,issueDate,sourceType,sourceId,ready]);
  const [state,setState] = useState(null);
  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    let active = true;
    const params = { type, ...(sourceType ? {source_type:sourceType,source_id:sourceId} : {client_id:clientId,issue_date:issueDate}) };
    numberingService.preview(params,controller.signal).then(data => {
      if (active) setState({key,data});
    }).catch(() => { if (active) setState({key,error:true}); });
    return () => {active=false;controller.abort();};
  }, [key]);
  const current=state?.key===key?state:null;
  if (!enabled) return null;
  return <div className="dn-document-preview" aria-live="polite">
    <div className="dn-document-preview-label"><i className="fas fa-hashtag" aria-hidden="true"/> Next document number</div>
    <strong>{!ready?'Select a client and issue date':!current?'Loading preview…':current.error?'Preview unavailable':current.data?.number || 'Sequence exhausted'}</strong>
    <small>{current?.data?.mode === 'custom' ? 'Client-specific series. ' : current?.data?.mode === 'standard' ? 'Company series. ' : ''}The actual number is assigned when the document is saved successfully.</small>
  </div>;
}
