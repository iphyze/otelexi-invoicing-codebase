import React, { useEffect, useState } from 'react';
import settingsService from '../../services/settingsService';
import { TAX_IDENTIFIERS } from '../../utils/documentTaxIdentifiers';
import './DocumentTaxSelector.css';
import '../BrandCheckbox.css';

export default function DocumentTaxSelector({ value, saved, onChange }) {
  const [settings, setSettings] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    settingsService.getTaxIdentifiers().then(res => { if (active) setSettings(res.data.data); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);
  const flags = value ?? Object.fromEntries(TAX_IDENTIFIERS.map(([key]) => [key, saved?.[key]?.visible ?? true]));
  return <section className="doc-tax-selector">
    <strong><i className="fas fa-id-card" /> Company registration &amp; tax details</strong>
    <p>Choose which company identifiers appear on this document. Empty identifiers are not printed. Changing these selections uses the current Company Settings values.</p>
    {failed && <p>Company identifiers could not be loaded. Your selections will be applied on save.</p>}
    <div className="doc-tax-grid">{TAX_IDENTIFIERS.map(([key,label]) => <label key={key} className={`doc-tax-option ${flags[key] ? 'is-checked' : ''}`}>
      <input className="brand-checkbox-input" type="checkbox" checked={flags[key]} onChange={e => onChange({...flags,[key]:e.target.checked})}/>
      <span><strong>{label}</strong><small>{value === undefined && saved ? saved[key]?.value || 'Not displayed / configured' : settings ? settings[key] || 'Not configured' : failed ? 'Unavailable' : 'Loading…'}</small></span>
    </label>)}</div>
  </section>;
}
