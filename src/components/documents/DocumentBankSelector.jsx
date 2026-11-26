import React, { useEffect, useRef, useState } from 'react';
import SelectInput from '../SelectInput';
import { usePermissions } from '../../permissions/usePermissions';
import QuickBankModal from './QuickBankModal';
import settingsService from '../../services/settingsService';
import './DocumentBankSelector.css';

const HIDE = '__hide__';
const KEEP = '__keep__';
const AUTO = '__auto__';
const label = (bank) => `${bank.bank_name} — ${bank.account_number} (${bank.account_name})`;

export default function DocumentBankSelector({ value, onChange, savedBank, editing = false, defaultVisible = false }) {
  const { can } = usePermissions();
  const canAddBank = can('company_settings.update');
  const [bankModalOpen, setBankModalOpen] = useState(false);
  const fetchVersion = useRef(0);
  const [banks, setBanks] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    const version = ++fetchVersion.current;
    setFailed(false);
    settingsService.getBankAccounts().then((res) => {
      if (active && version === fetchVersion.current) setBanks(res.data.data);
    }).catch(() => { if (active && version === fetchVersion.current) setFailed(true); });
    return () => { active = false; };
  }, [attempt]);
  const available = banks || [];
  const selected = value === undefined
    ? editing ? KEEP : defaultVisible ? (banks ? available[0]?.id || HIDE : AUTO) : HIDE
    : value === null ? HIDE : value;
  const options = [
    ...(editing ? [{ value: KEEP, label: savedBank ? `Keep saved bank — ${label(savedBank)}` : 'Keep hidden', icon: 'fa-clock-rotate-left' }] : []),
    ...(!editing && defaultVisible && !banks ? [{ value: AUTO, label: 'Use company default on save', icon: 'fa-building-columns' }] : []),
    { value: HIDE, label: 'Do not show bank details', icon: 'fa-eye-slash' },
    ...available.map((bank) => ({ value: bank.id, label: label(bank), icon: 'fa-building-columns' })),
  ];
  const bank = selected === KEEP ? savedBank : available.find((a) => a.id === selected);
  useEffect(() => {
    if (!editing && defaultVisible && banks && value === undefined) onChange(banks[0]?.id ?? null);
  }, [banks, editing, defaultVisible, value, onChange]);
  return (
    <div className="qf-bank-section">
      <div className="qf-bank-heading"><i className="fas fa-building-columns" /> <div><strong>Bank details</strong><small>Choose the account to display on this document, or hide bank details entirely.</small></div></div>
      <div className="qf-bank-selector-row">
        <div className="qf-bank-selector-control"><SelectInput options={options} value={selected} onChange={(id) => onChange(id === HIDE ? null : id === KEEP || id === AUTO ? undefined : id)} searchable disabled={!banks && !failed} placeholder="Select bank details" /></div>
        {canAddBank && <button type="button" className="qf-new-btn qf-bank-new-btn" title="Add new bank account" aria-label="Add new bank account" onClick={() => setBankModalOpen(true)}><i className="fas fa-plus" /> New</button>}
      </div>
      <QuickBankModal open={bankModalOpen} onClose={() => setBankModalOpen(false)} onCreated={({ bank: added, banks: updated }) => {
        ++fetchVersion.current;
        setBanks(updated);
        setFailed(false);
        onChange(added.id);
      }} />
      {!banks && !failed && <small className="qf-bank-hint">Loading company bank accounts…</small>}
      {failed && <div className="qf-bank-hint">Bank accounts could not be loaded. <button type="button" className="qf-bank-retry" onClick={() => setAttempt((n) => n + 1)}>Retry</button></div>}
      {banks && !available.length && <small className="qf-bank-hint">No complete bank accounts configured. {canAddBank ? 'Use New to add a bank account.' : 'Ask an authorized user to add one in Company Settings.'}</small>}
      {bank && <div className="qf-bank-preview"><strong>{bank.bank_name}</strong><span>{bank.account_name} · {bank.account_number}</span>{bank.bank_branch && <span>{bank.bank_branch}</span>}</div>}
    </div>
  );
}
