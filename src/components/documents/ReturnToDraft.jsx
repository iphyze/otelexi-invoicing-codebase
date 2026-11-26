import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ConfirmModal from '../modals/ConfirmModal';
import { usePermissions } from '../../permissions/usePermissions';
import useAuthStore from '../../stores/useAuthStore';
import useToastStore from '../../stores/useToastStore';
import api from '../../services/api';
import './DocumentRevision.css';

const types = {
  invoice: { module: 'invoices', endpoint: 'invoices', label: 'Invoice' },
  proforma: { module: 'proformas', endpoint: 'proforma', label: 'Proforma' },
  quotation: { module: 'quotations', endpoint: 'quotation', label: 'Quotation' },
};
export default function ReturnToDraft({ kind, document: doc, className, compact = false }) {
  const { can } = usePermissions();
  const user = useAuthStore(s => s.user);
  const { showToast } = useToastStore();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [removeDraftChildren, setRemoveDraftChildren] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const { module, endpoint, label } = types[kind];
  const owner = doc?.created_by?.id ?? doc?.created_by;
  if (!doc || !doc.id || doc.status === 'draft' || !can([`${module}.view`, `${module}.update`, `${module}.reopen`]) || !(can(`${module}.view_all`) || (user?.id != null && Number(owner) === Number(user.id)))) return null;
  const converted = kind !== 'invoice' && doc.status === 'converted';
  const submit = async () => {
    if (pending.current) return;
    if (reason.trim().length < 8) { setError('Enter a reason of at least 8 characters.'); return; }
    if (converted && !removeDraftChildren) { setError('Confirm removal of unissued converted drafts.'); return; }
    pending.current = true; setLoading(true); setError('');
    try {
      const response = await api.post(`/${endpoint}/${doc.id}/reopen`, { reason: reason.trim(), confirmRollback: true, removeDraftChildren, expectedStatus: doc.status, expectedUpdatedAt: doc.updated_at });
      showToast(response.data?.message || `${label} returned to draft.`, 'success');
      setOpen(false);
      navigate(`/${module}/${doc.id}/edit`);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to return this document to draft. Refresh and check its status before retrying.');
    } finally { pending.current = false; setLoading(false); }
  };
  return <>
    <button className={`${className || ''} doc-revision-action`} type="button" title="Return to draft for modification" aria-label="Return to draft for modification" onClick={() => { setReason(''); setRemoveDraftChildren(false); setError(''); setOpen(true); }}>
      <i className="fas fa-rotate-left" aria-hidden="true" />{!compact && ' Return to Draft'}
    </button>
    <ConfirmModal open={open} onClose={() => setOpen(false)} onConfirm={submit} loading={loading} title={`Return ${label} to Draft`} variant="warning" size="wide" confirmText="Return to Draft & Edit" message={kind === 'invoice' ? 'Restore the net stock deduction, clear draft deliveries, local payment/portal links and reminder state, and make this invoice editable again. Financial activity, external checkouts and non-draft deliveries must be reconciled first. The number and earlier version are retained.' : 'Reopen this document for editing. Its number and previous version are retained. Only unissued converted drafts can be removed automatically, with the appropriate deletion permissions. Issued descendants must be resolved separately.'} extraContent={<div className="doc-revision-form">
      <label htmlFor={`revision-reason-${kind}-${doc.id}`}>Reason for modification *</label>
      <textarea id={`revision-reason-${kind}-${doc.id}`} value={reason} onChange={e => setReason(e.target.value)} rows={3} maxLength={1000} disabled={loading} placeholder="Explain why the document needs to be modified…" />
      {converted && <label className="doc-revision-check"><input type="checkbox" checked={removeDraftChildren} onChange={e => setRemoveDraftChildren(e.target.checked)} disabled={loading} /> I authorize permanent removal of unissued converted draft descendants.</label>}
      <p>Previously sent PDFs and emails cannot be recalled. Send the revised document to the customer after saving and issuing it again.</p>
      {error && <p className="doc-revision-error" role="alert">{error}</p>}
    </div>} />
  </>;
}
