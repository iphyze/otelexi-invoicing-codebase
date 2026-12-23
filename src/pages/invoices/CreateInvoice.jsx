import DocumentOptions, {useDocumentOptions} from '../../components/numbering/DocumentOptions';
import DocumentNumberField, { useDocumentNumberField } from '../../components/numbering/DocumentNumberField';
import DocumentTaxSelector from '../../components/documents/DocumentTaxSelector';
import DocumentBankSelector from '../../components/documents/DocumentBankSelector';
import PermissionGate from '../../components/PermissionGate';
// pages/invoices/CreateInvoice.jsx
import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import NavBar from '../../components/NavBar';
import Header from '../../components/Header';
import PageNav from '../../components/PageNav';
import useThemeStore from '../../stores/useThemeStore';
import useInvoiceStore from '../../stores/useInvoiceStore';
import useToastStore from '../../stores/useToastStore';
import useClientStore from '../../stores/useClientStore';
import SelectInput from '../../components/SelectInput';
import DatePicker from '../../components/DatePicker';
import { PAYMENT_TERM_OPTIONS, calculatePaymentDueDate, getPaymentTermLabel } from '../../utils/paymentTerms';
import LineItemsBuilder, { EMPTY_ITEM, calcTotals, calcItem } from '../quotations/LineItemsBuilder';
import { ClientFormModal } from '../clients/ClientModals';
import '../quotations/QuotationForm.css';
import './InvoiceForm.css';

const CURRENCY_OPTS = [
  { value: 'NGN', label: '₦ Nigerian Naira (NGN)', icon: 'fa-money-bill' },
  { value: 'USD', label: '$ US Dollar (USD)',       icon: 'fa-dollar-sign' },
];
const TERMS_OPTS = PAYMENT_TERM_OPTIONS;

const validate = (form, items) => {
  const e = {};
  if (!form.client_id)    e.client_id  = 'Please select a client.';
  if (!form.issue_date)   e.issue_date = 'Issue date is required.';
  if (items.length === 0) e.items      = 'At least one line item is required.';
  items.forEach((item, i) => {
    if (!item.description?.trim()) e[`item_${i}`] = `Item ${i+1}: description required.`;
    if (!item.quantity || Number(item.quantity) <= 0) e[`item_${i}_q`] = `Item ${i+1}: quantity must be positive.`;
    if (item.unit_price === '' || Number(item.unit_price) < 0) e[`item_${i}_p`] = `Item ${i+1}: valid price required.`;
  });
  if (form.currency === 'USD' && (!form.exchange_rate || Number(form.exchange_rate) <= 0))
    e.exchange_rate = 'Exchange rate required for USD invoices.';
  return e;
};

const CreateInvoice = () => {
  const { theme } = useThemeStore();
  const navigate  = useNavigate();
  const conversion = useLocation().state?.sampleConversion || null;
  const { showToast } = useToastStore();
  const { createInvoice } = useInvoiceStore();
  const { clients, fetchClients } = useClientStore();

  const [nav, setNav] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [clientModalOpen, setClientModalOpen] = useState(false);

  const [form, setFormState] = useState({
    client_id: conversion?.client_id || '', issue_date: new Date().toISOString().split('T')[0],
    currency: 'NGN', exchange_rate: '',
    payment_terms: 'due_on_receipt',
    discount_type: 'none', discount_value: 0, notes: '',
  });
  const [items, setItems] = useState(()=>conversion?.invoiceItems?.length ? conversion.invoiceItems.map(i=>calcItem({...EMPTY_ITEM,...i})) : [{ ...EMPTY_ITEM }]);
  const numbering = useDocumentNumberField('invoice', form.client_id, form.issue_date);
  const documentOptions = useDocumentOptions(numbering.value, null, String(form.client_id));

  useEffect(() => {
    document.title = 'Otelex | New Invoice';
    fetchClients({ limit: 200, status: 'active' });
  }, []);

  const setField = (key, val) => {
    setFormState((f) => ({ ...f, [key]: val }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: '' }));
  };

  const handleClientChange = (clientId) => {
    setField('client_id', clientId);
    const client = clients.find((c) => c.id === Number(clientId));
    if (client) {
      setFormState((f) => ({
        ...f, client_id: clientId,
        currency: client.currency,
        payment_terms: client.payment_terms || 'due_on_receipt',
      }));
    }
  };

  const dueDate = form.issue_date ? calculatePaymentDueDate(form.issue_date, form.payment_terms) : '—';

  const totals = calcTotals(items, form.discount_type, form.discount_value);
  const clientOptions = clients.map((c) => ({ value: c.id, label: `${c.company_name} — ${c.city}`, icon: 'fa-building' }));
  if(conversion&&!clientOptions.some(c=>String(c.value)===String(conversion.client_id)))clientOptions.push({value:conversion.client_id,label:conversion.client_name,icon:'fa-building'});

  const handleSave = async () => {
    if (saving) return;
    if(conversion&&(!documentOptions.value.deduct||documentOptions.value.historical)){showToast('Sample-linked invoices require normal stock handling. Allocated quantities are automatically excluded.','error');return;}
    if ((numbering.blocked || !!documentOptions.error)) { showToast(documentOptions.error || numbering.blockMessage || 'Check the document number before saving.', 'error'); return; }
    const errs = validate(form, items);
    if (Object.keys(errs).length) { setErrors(errs); showToast('Please fix the errors below.', 'error'); return; }
    setSaving(true);
    try {
      const payload = {
        ...numbering.payload,
        ...documentOptions.payload,
        ...(conversion?{sample_conversion:{sample_id:conversion.sample_id,revision:conversion.revision,items:conversion.items}}:{}),
        client_id:      Number(form.client_id),
        issue_date:     form.issue_date,
        currency:       form.currency,
        exchange_rate:  form.exchange_rate ? Number(form.exchange_rate) : 1,
        payment_terms:  form.payment_terms,
        discount_type:  form.discount_type,
        discount_value: Number(form.discount_value) || 0,
        notes:          form.notes || null,
        bank_account_id: form.bank_account_id,
        tax_visibility: form.tax_visibility,
        items: items.map((item, idx) => ({
          product_id:     item.product_id || null,
          description:    item.description,
          quantity:       Number(item.quantity),
          unit_price:     Number(item.unit_price),
          tax_rate:       Number(item.tax_rate),
          discount_type:  item.discount_type,
          discount_value: Number(item.discount_value) || 0,
          sort_order:     idx,
        })),
      };
      const res = await createInvoice(payload);
      // A concurrent automatic allocation can change the advisory preview.
      const assignedNumber = res.data?.invoice_number;
      if (!numbering.manual && assignedNumber && assignedNumber !== numbering.value) {
        showToast(`Invoice ${assignedNumber} created. The next available number was assigned.`, 'success');
      } else {
        showToast(res.message || 'Invoice created. A user with finalization permission must finalize the invoice.', 'success');
      }
      navigate(`/invoices/${res.data.id}`);
    } catch (err) {
      // A failed save must not turn an untouched suggestion into a validation gate.
      // Manual numbers must be rechecked because another user may have taken them.
      if (numbering.manual || err.response?.status === 409) numbering.retry();
      showToast(err.response?.data?.message || 'Failed to create invoice.', 'error');
    } finally { setSaving(false); }
  };

  return (
    <div className={`main-container theme-${theme}`}>
      <Header setNav={setNav} nav={nav} />
      <NavBar setNav={setNav} nav={nav} />
      <div className="page-content">
        <PageNav
          pageTitle="New Invoice"
          links={[{ label: 'Dashboard', to: '/' }, { label: 'Invoices', to: '/invoices' }, { label: 'New Invoice', active: true }]}
        />

        {/* Admin-only finalize notice */}
        <div className="inv-form-notice">
          <i className="fas fa-circle-info" />
          <span>Invoices are saved as <strong>Draft</strong>. An authorized user must <strong>Finalize</strong> the invoice to set it to Pending; stock is deducted only when selected.</span>
        </div>

        {conversion&&<div className="inv-form-notice"><i className="fas fa-box-open"/><span>Sample {conversion.number}: allocated quantities are already with the client. Use normal stock handling; only additional quantities will deduct stock. Prices are prefilled from sample values in NGN; confirm prices before saving.</span></div>}
        <div className="qf-layout">
          <div className="qf-main">
            <div className={`qf-card theme-${theme}`}>
              <h3 className="qf-card-title"><i className="fas fa-file-invoice" /> Invoice Details</h3>

              {/* Client */}
              <div className="qf-field">
                <label className="qf-label">Client <span className="qf-req">*</span></label>
                <div className="qf-client-row">
                  <div className="qf-client-select">
                    <SelectInput options={clientOptions} value={form.client_id} onChange={handleClientChange}
                      placeholder="Select active client..." searchable disabled={Boolean(conversion)} error={errors.client_id} />
                  </div>
                  {form.client_id && !conversion && (
                    <button
                      type="button"
                      className="qf-clear-btn"
                      onClick={() => setField('client_id', '')}
                      title="Clear client selection"
                    >
                      <i className="fas fa-xmark" />
                    </button>
                  )}
                  {!conversion&&<PermissionGate permission="clients.create"><button type="button" className="qf-new-btn" onClick={() => setClientModalOpen(true)}>
                    <i className="fas fa-plus" /> New
                  </button></PermissionGate>}
                </div>
                {errors.client_id && <span className="qf-error"><i className="fas fa-circle-exclamation" /> {errors.client_id}</span>}
              </div>

              {/* Dates & Terms */}
              <div className="qf-grid-3">
                <div className="qf-field">
                  <DatePicker label="Issue Date" required value={form.issue_date} onChange={(v) => setField('issue_date', v)} error={errors.issue_date} />
                </div>
                <div className="qf-field">
                  <label className="qf-label">Payment Terms</label>
                  <SelectInput options={TERMS_OPTS} value={form.payment_terms} onChange={(v) => setField('payment_terms', v)} />
                </div>
                <div className="qf-field">
                  <label className="qf-label">Due Date <span className="qf-hint">Auto-calculated</span></label>
                  <DatePicker value={dueDate !== '—' ? dueDate : ''} onChange={() => {}} disabled placeholder="Auto-calculated" />
                </div>
              </div>

              <DocumentNumberField field={numbering} saving={saving} type="invoice" />
              <DocumentOptions options={documentOptions} saving={saving} type="invoice" numberOnly={Boolean(conversion)} />

              {/* Currency */}
              <div className="qf-grid-2 qf-currency-row">
                <div className="qf-field">
                  <label className="qf-label">Currency</label>
                  <SelectInput options={CURRENCY_OPTS} value={form.currency} onChange={(v) => setField('currency', v)} />
                </div>
                {form.currency === 'USD' && (
                  <div className="qf-field">
                    <label className="qf-label">Exchange Rate (USD → NGN) <span className="qf-req">*</span></label>
                    <input type="number" min="1" step="0.01"
                      className={`qf-input theme-${theme} ${errors.exchange_rate ? 'has-error' : ''}`}
                      placeholder="e.g. 1550.00" value={form.exchange_rate}
                      onChange={(e) => setField('exchange_rate', e.target.value)}
                      onWheel={(e) => e.target.blur()} />
                    {errors.exchange_rate && <span className="qf-error"><i className="fas fa-circle-exclamation" /> {errors.exchange_rate}</span>}
                  </div>
                )}
              </div>


              {/* Notes */}
              <div className="qf-field">
                <label className="qf-label">Notes <span className="qf-hint">Optional</span></label>
                <textarea className={`qf-input qf-textarea theme-${theme}`}
                  placeholder="e.g. Please process payment within 7 days..." rows={3}
                  value={form.notes} onChange={(e) => setField('notes', e.target.value)} />
              </div>

              <DocumentBankSelector value={form.bank_account_id} onChange={(v) => setField('bank_account_id', v)} defaultVisible />
              <DocumentTaxSelector value={form.tax_visibility} saved={form.saved_tax_identifiers} onChange={v => setField('tax_visibility', v)} />
            </div>

            {/* Line Items */}
            <div className={`qf-card theme-${theme}`}>
              <h3 className="qf-card-title"><i className="fas fa-list" /> Line Items</h3>
              {errors.items && <p className="qf-error qf-items-error"><i className="fas fa-circle-exclamation" /> {errors.items}</p>}
              <LineItemsBuilder items={items} onChange={setItems}
                docDiscountType={form.discount_type} docDiscountValue={form.discount_value}
                onDocDiscountChange={(key, val) => setField(key === 'discount_type' ? 'discount_type' : 'discount_value', val)}
                currency={form.currency} />
            </div>
          </div>

          {/* Sidebar */}
          <div className="qf-sidebar">
            <div className={`qf-card qf-sticky theme-${theme}`}>
              <h3 className="qf-card-title"><i className="fas fa-receipt" /> Summary</h3>
              <div className="qf-summary">
                <div className="qf-sum-row"><span>Subtotal</span><span>₦{Number(totals.subtotal).toLocaleString('en-NG', { minimumFractionDigits: 2 })}</span></div>
                {totals.discount_amount > 0 && (
                  <div className="qf-sum-row qf-sum-disc">
                    <span>Discount ({form.discount_value}%)</span>
                    <span>-₦{Number(totals.discount_amount).toLocaleString('en-NG', { minimumFractionDigits: 2 })}</span>
                  </div>
                )}
                <div className="qf-sum-row"><span>Net amount (before VAT)</span><span>₦{Number(totals.taxable_amount).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>
                <div className="qf-sum-row"><span>VAT</span><span>₦{Number(totals.tax_amount).toLocaleString('en-NG', { minimumFractionDigits: 2 })}</span></div>
                <div className="qf-sum-divider" />
                <div className="qf-sum-row qf-sum-total"><span>Total</span><span>₦{Number(totals.total_amount).toLocaleString('en-NG', { minimumFractionDigits: 2 })}</span></div>
              </div>
              <div className="qf-info-chips">
                <div className="qf-info-chip"><i className="fas fa-calendar-plus" /><span>Issue: {form.issue_date || '—'}</span></div>
                <div className="qf-info-chip"><i className="fas fa-calendar-check" /><span>Due: {dueDate}</span></div>
                <div className="qf-info-chip"><i className="fas fa-clock" /><span>Terms: {getPaymentTermLabel(form.payment_terms)}</span></div>
                <div className="qf-info-chip"><i className="fas fa-list-ol" /><span>{items.length} item{items.length !== 1 ? 's' : ''}</span></div>
              </div>
              <div className="qf-actions">
                {(numbering.blocked || !!documentOptions.error) && <p className="dn-number-submit-warning" role="status">{documentOptions.error || numbering.blockMessage}</p>}
                <button className="qf-save-btn draft" onClick={handleSave} disabled={saving || (numbering.blocked || !!documentOptions.error)} type="button">
                  {saving ? <><span className="qf-spinner" /> Saving...</> : <><i className="fas fa-floppy-disk" /> Save as Draft</>}
                </button>
              </div>
              <button className="qf-cancel-link" onClick={() => navigate('/invoices')} type="button">
                <i className="fas fa-xmark" /> Cancel
              </button>
            </div>
          </div>
        </div>
      </div>
      <ClientFormModal open={clientModalOpen} onClose={() => { setClientModalOpen(false); fetchClients({ limit: 200, status: 'active' }); }} />
    </div>
  );
};

export default CreateInvoice;
