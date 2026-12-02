import React, { useMemo, useState } from 'react';

const STANDARD = [['view', 'View'], ['create', 'Create'], ['update', 'Edit'], ['delete', 'Delete']];
const MODULE_ICONS = {
  dashboard: 'fa-gauge-high', clients: 'fa-users', client_contacts: 'fa-address-book',
  products: 'fa-boxes-stacked', categories: 'fa-tags', quotations: 'fa-file-pen',
  proformas: 'fa-file-circle-check', invoices: 'fa-file-invoice', credit_notes: 'fa-file-invoice-dollar',
  delivery_notes: 'fa-truck-ramp-box', payments: 'fa-money-check-dollar', receipts: 'fa-receipt',
  payment_links: 'fa-link', customer_portal: 'fa-user-shield', inventory: 'fa-warehouse',
  document_numbering: 'fa-list-ol', users: 'fa-users-gear', company_settings: 'fa-building', audit_logs: 'fa-clipboard-list',
  mail_settings: 'fa-envelope', mail_diagnostics: 'fa-envelope-open-text', security_settings: 'fa-shield-halved',
};
const iconFor = key => MODULE_ICONS[key] || (key.startsWith('report_') ? 'fa-chart-column' : 'fa-gear');

export default function PermissionMatrix({ catalogue, selected, source, onChange, onReset, disabled, theme }) {
  const [search, setSearch] = useState('');
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const modules = useMemo(() => {
    const groups = new Map();
    for (const entry of catalogue) {
      if (!groups.has(entry.module_key)) groups.set(entry.module_key, { key: entry.module_key, label: entry.module_label, entries: [] });
      groups.get(entry.module_key).entries.push(entry);
    }
    return [...groups.values()];
  }, [catalogue]);
  const query = search.trim().toLowerCase();
  const visible = modules.filter((m) => !query || `${m.label} ${m.entries.map((e) => `${e.action_label} ${e.permission_key}`).join(' ')}`.toLowerCase().includes(query));
  const totalSelected = catalogue.filter(entry => selectedSet.has(entry.permission_key)).length;
  const percent = catalogue.length ? 100 * totalSelected / catalogue.length : 0;
  const toggle = (keys, checked) => {
    const next = new Set(selected);
    keys.forEach((key) => checked ? next.add(key) : next.delete(key));
    onChange([...next]);
  };
  const checkbox = (entry) => (
    <label className={`um-perm-check ${selectedSet.has(entry.permission_key) ? 'is-checked' : ''} ${disabled ? 'is-disabled' : ''}`} key={entry.permission_key}>
      <input type="checkbox" className="um-perm-native" checked={selectedSet.has(entry.permission_key)} disabled={disabled}
        onChange={(e) => toggle([entry.permission_key], e.target.checked)} />
      <span className="um-perm-box" aria-hidden="true" />
      <span className="um-perm-check-label">{entry.action_label}</span>
    </label>
  );
  return (
    <section className="um-permissions" aria-label="User permissions">
      <div className="um-perm-heading">
        <div className="um-perm-heading-text"><span className="um-section-icon"><i className="fas fa-shield-halved" aria-hidden="true" /></span><div><h4>User Permissions</h4><p>{source === 'custom' ? 'Custom permissions — independent of role' : 'Using selected role defaults'}</p></div></div>
        <div className="um-perm-summary">
          <span className="um-perm-count" aria-live="polite"><strong>{totalSelected}</strong> / {catalogue.length} selected</span>
          <div className="um-perm-progress" aria-hidden="true"><span style={{ width: `${percent}%` }} /></div>
        </div>
      </div>
      <div className="um-perm-controls">
        <div className="um-perm-search">
          <i className="fas fa-magnifying-glass" aria-hidden="true" />
          <input type="search" className={`um-input theme-${theme}`} value={search} disabled={disabled}
            onChange={(e) => setSearch(e.target.value)} placeholder="Find a module or permission…" aria-label="Search permissions" />
        </div>
        <div className="um-perm-toolbar">
          <button type="button" disabled={disabled} onClick={() => onChange(catalogue.map((entry) => entry.permission_key))}><i className="fas fa-list-check" aria-hidden="true" /> Select All</button>
          <button type="button" disabled={disabled} onClick={() => onChange([])}><i className="fas fa-xmark" aria-hidden="true" /> Clear All</button>
          <button type="button" disabled={disabled} onClick={onReset}><i className="fas fa-rotate-left" aria-hidden="true" /> Reset to Role Defaults</button>
        </div>
      </div>
      <p className="um-perm-results">{query ? `${visible.length} of ${modules.length} modules` : `${modules.length} permission modules`} <span>·</span> Select individual actions or an entire module.</p>
      <div className="um-perm-modules">
        {visible.map((module) => {
          const keys = module.entries.map((entry) => entry.permission_key);
          const count = keys.filter((key) => selectedSet.has(key)).length;
          const standard = STANDARD.flatMap(([action, label]) => {
            const entry = module.entries.find(e => e.permission_key === `${module.key}.${action}`);
            return entry ? [{ ...entry, action_label: label }] : [];
          });
          const other = module.entries.filter((entry) => !STANDARD.some(([action]) => entry.permission_key === `${module.key}.${action}`));
          return (
            <section className="um-perm-module" key={module.key} aria-label={module.label}>
              <div className="um-perm-module-title">
                <div className="um-perm-module-name"><span className="um-perm-module-icon"><i className={`fas ${iconFor(module.key)}`} aria-hidden="true" /></span><div><h5>{module.label}</h5><span className="um-perm-module-count">{count} of {keys.length} selected</span></div></div>
                <button type="button" disabled={disabled} onClick={() => toggle(keys, count !== keys.length)} aria-label={`${count === keys.length ? 'Clear' : 'Select'} all ${module.label} permissions`}>
                  <i className={`fas ${count === keys.length ? 'fa-square-minus' : 'fa-square-check'}`} aria-hidden="true" /> {count === keys.length ? 'Clear all' : 'Select all'}
                </button>
              </div>
              <div className="um-perm-module-body">
                {standard.length > 0 && <div><span className="um-perm-special-label">Core actions</span><div className="um-perm-standard">{standard.map(checkbox)}</div></div>}
                {other.length > 0 && <div className={`um-perm-special ${standard.length ? 'has-core' : ''}`}><span className="um-perm-special-label">Additional permissions</span><div className="um-perm-extra">{other.map(checkbox)}</div></div>}
              </div>
            </section>
          );
        })}
        {!visible.length && <p className="um-perm-empty um-perm-no-results">No matching modules. Try another search.</p>}
      </div>
    </section>
  );
}
