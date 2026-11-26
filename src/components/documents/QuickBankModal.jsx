import React, { useEffect, useId, useRef, useState } from 'react';
import { SlideOver } from '../../pages/clients/ClientModals';
import { usePermissions } from '../../permissions/usePermissions';
import settingsService from '../../services/settingsService';
import useThemeStore from '../../stores/useThemeStore';
import useToastStore from '../../stores/useToastStore';

const EMPTY = { bank_name: '', account_name: '', account_number: '', bank_branch: '' };
const FIELDS = [
  ['bank_name', 'Bank Name', 'e.g. United Bank for Africa', 150],
  ['account_name', 'Account Name', 'Name on the bank account', 150],
  ['account_number', 'Account Number', 'Enter account number', 50],
  ['bank_branch', 'Bank Branch (optional)', 'e.g. Lagos Main Branch', 150],
];

export default function QuickBankModal({ open, onClose, onCreated }) {
  const theme = useThemeStore(s => s.theme);
  const showToast = useToastStore(s => s.showToast);
  const { can } = usePermissions();
  const permitted = can('company_settings.update');
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const id = useId();
  useEffect(() => {
    if (open) { setForm({ ...EMPTY }); setErrors({}); }
  }, [open]);
  useEffect(() => {
    if (open && !permitted) onClose();
  }, [open, permitted, onClose]);

  const save = async (event) => {
    event.preventDefault(); event.stopPropagation();
    if (!permitted || pending.current) return;
    const payload = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim()]));
    const next = {};
    for (const [key, label] of FIELDS) {
      if (key !== 'bank_branch' && !payload[key]) next[key] = `${label} is required.`;
    }
    setErrors(next);
    if (Object.keys(next).length) return;
    pending.current = true;
    setSaving(true);
    try {
      const res = await settingsService.createBankAccount(payload);
      onCreated(res.data.data);
      showToast(res.data.message || 'Bank account added successfully.', 'success');
      onClose();
    } catch (error) {
      if (error.code !== 'ERR_CANCELED') showToast(error.response?.data?.message || 'Failed to add bank account. Please try again.', 'error');
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  return <SlideOver open={open && permitted} onClose={onClose} disabled={saving} title="Add New Bank Account" subtitle="Save a company bank account and use it on this document." theme={theme}>
    <form className="qf-bank-quick-form" onSubmit={save} noValidate>
      {FIELDS.map(([key, label, placeholder, max]) => <div className="cf-field" key={key}>
        <label className="cf-label" htmlFor={`${id}-${key}`}>{label}{key !== 'bank_branch' && <span className="cf-required">*</span>}</label>
        <input id={`${id}-${key}`} className={`cf-input ${errors[key] ? 'has-error' : ''}`} type="text" maxLength={max} placeholder={placeholder} value={form[key]} disabled={saving} required={key !== 'bank_branch'} aria-invalid={!!errors[key]} aria-describedby={errors[key] ? `${id}-${key}-error` : undefined} onChange={e => { setForm(f => ({ ...f, [key]: e.target.value })); setErrors(f => ({ ...f, [key]: '' })); }} />
        {errors[key] && <span className="cf-error" id={`${id}-${key}-error`}><i className="fas fa-circle-exclamation" /> {errors[key]}</span>}
      </div>)}
      <div className="qf-bank-quick-note"><i className="fas fa-circle-info" /> This account will be saved in Company Settings and selected for this document. Your primary bank and previously saved documents will not change.</div>
      <div className="cf-actions">
        <button type="button" className="cf-btn cf-cancel" disabled={saving} onClick={onClose}>Cancel</button>
        <button type="submit" className="cf-btn cf-submit" disabled={saving || !permitted}>{saving ? <><span className="cf-spinner" /> Saving...</> : <><i className="fas fa-plus" /> Add Bank Account</>}</button>
      </div>
    </form>
  </SlideOver>;
}
