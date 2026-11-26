import React from 'react';
import './DocumentRevision.css';

export default function DocumentBankDetails({ bank }) {
  return <section className="doc-bank-details" aria-label="Selected bank details">
    <h3><i className="fas fa-building-columns" aria-hidden="true" /> Bank Details</h3>
    {bank ? <dl>
      <div><dt>Bank name</dt><dd>{bank.bank_name}</dd></div>
      <div><dt>Account name</dt><dd>{bank.account_name}</dd></div>
      <div><dt>Account number</dt><dd className="doc-bank-number">{bank.account_number}</dd></div>
      {bank.bank_branch && <div><dt>Branch</dt><dd>{bank.bank_branch}</dd></div>}
    </dl> : <p><i className="fas fa-eye-slash" aria-hidden="true" /> Bank details are hidden on this document.</p>}
  </section>;
}
