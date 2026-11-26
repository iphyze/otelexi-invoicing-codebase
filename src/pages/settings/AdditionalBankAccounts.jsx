import React from 'react';
import PermissionGate from '../../components/PermissionGate';

const fields = [ ['bank_name','Bank name',150], ['account_name','Account name',150], ['account_number','Account number',50], ['bank_branch','Branch (optional)',150] ];
export default function AdditionalBankAccounts({ accounts = [], onChange, theme }) {
  const add = () => onChange([...accounts, { id: (globalThis.crypto.randomUUID?.() || Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')), bank_name:'', account_name:'', account_number:'', bank_branch:'' }]);
  return <div className="set-bank-list">
    <div className="set-bank-list-heading"><div><h4>Additional bank accounts</h4><p>Save as many as you need, up to 50. Choose a bank when creating or editing a document.</p></div>
      <PermissionGate permission="company_settings.update"><button className="set-bank-add" type="button" onClick={add} disabled={accounts.length >= 50}><i className="fas fa-plus" /> Add bank</button></PermissionGate>
    </div>
    {!accounts.length && <div className="set-bank-empty">No additional bank accounts yet.</div>}
    {accounts.map((bank, i) => <div className="set-bank-card" key={bank.id}>
      <div className="set-bank-list-heading"><strong><i className="fas fa-building-columns" /> {bank.bank_name || `Bank account ${i+1}`}</strong>
        <PermissionGate permission="company_settings.update"><button type="button" className="set-bank-remove" onClick={() => onChange(accounts.filter((a) => a.id !== bank.id))}><i className="fas fa-trash" /> Remove</button></PermissionGate>
      </div>
      <div className="set-grid-2">{fields.map(([key,label,max]) => <div className="set-field" key={key}><label className="set-label" htmlFor={`${bank.id}-${key}`}>{label}{key !== 'bank_branch' && <span className="set-req">*</span>}</label><input id={`${bank.id}-${key}`} className={`set-input theme-${theme}`} maxLength={max} value={bank[key] || ''} onChange={(e) => onChange(accounts.map((a) => a.id===bank.id ? {...a,[key]:e.target.value}:a))} /></div>)}</div>
    </div>)}
    <p className="set-section-note">Changes apply to future selections only. Saved document bank details remain unchanged, including when a bank is removed.</p>
  </div>;
}
