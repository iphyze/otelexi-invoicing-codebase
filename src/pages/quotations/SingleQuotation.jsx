import HistoricalDetails, { historicalHeaderValue, historicalLineValue } from '../../components/numbering/HistoricalDetails';
import ChangeDocumentNumber from '../../components/numbering/ChangeDocumentNumber';
import ConversionConfirmModal from '../../components/numbering/ConversionConfirmModal';
import ReturnToDraft from '../../components/documents/ReturnToDraft';
import DocumentBankDetails from '../../components/documents/DocumentBankDetails';
import PermissionGate from '../../components/PermissionGate';
import { usePermissions } from '../../permissions/usePermissions';
// pages/quotations/SingleQuotation.jsx
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import NavBar from '../../components/NavBar';
import Header from '../../components/Header';
import PageNav from '../../components/PageNav';
import useThemeStore from '../../stores/useThemeStore';
import useQuotationStore from '../../stores/useQuotationStore';
import useToastStore from '../../stores/useToastStore';
import useAuthStore from '../../stores/useAuthStore';
import ConfirmModal from '../../components/modals/ConfirmModal';
import SendToClientModal from '../../components/modals/SendToClientModal';
import RejectModal from './RejectModal';
import './SingleQuotation.css';
import PDFDownloadButton from '../../components/pdf/PDFDownloadButton';
import { formatCurrencyDecimals, STATUS_META } from '../../utils/helper';
import Skeleton from '../../components/Sekeleton';


// ── Main page ─────────────────────────────────────────────────────

const quotationConversionMessage = (status, target) => {
  const targetLabel = target === 'proforma' ? 'a proforma invoice' : 'a final invoice';
  const invoiceNote = target === 'invoice' ? ' Stock will be handled according to the inventory preference when the invoice is finalized.' : '';

  if (status === 'draft') {
    return `This quotation is still in Draft and has not been emailed or accepted. You can still convert it to ${targetLabel}. No email will be sent. The quotation will be marked as converted.${invoiceNote}`;
  }

  if (status === 'sent') {
    return `This quotation has been sent but has not been accepted. You can still convert it to ${targetLabel}. No additional email will be sent. The quotation will be marked as converted.${invoiceNote}`;
  }

  return `Convert this quotation to ${targetLabel}? The quotation will be marked as converted.${invoiceNote}`;
};

const SingleQuotation = () => {
  const { id } = useParams();
  const navigate  = useNavigate();
  const { theme } = useThemeStore();
  const { showToast } = useToastStore();
  const { user } = useAuthStore();

  const {
    fetchSingleQuotation, selectedQuotation: quotation, singleLoading,
    acceptQuotation, rejectQuotation,
    deleteQuotations,
    convertToProforma, convertToInvoice,
  } = useQuotationStore();

  const [nav, setNav] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [fetchError, setFetchError] = useState(null);
  const [confirm, setConfirm] = useState({ open: false, type: '' });
  const [rejectOpen, setRejectOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [sendModalOpen, setSendModalOpen] = useState(false);

  useEffect(() => {
    setFetchError(null);
    fetchSingleQuotation(id).catch((err) => {
      setFetchError(err.response?.data?.message || 'Failed to load quotation.');
    });
  }, [id, retryCount]);

  useEffect(() => {
    document.title = quotation ? `Otelex | ${quotation.quotation_number}` : 'Otelex | Quotation';
  }, [quotation]);

  const q = quotation;
  const status = q?.is_expired ? 'expired' : q?.status;
  const statusMeta = STATUS_META[status] || STATUS_META.draft;
  const { can } = usePermissions();
  const canViewAll = can('quotations.view_all');
  const isMine   = q && (Number(user?.id) === Number(q.created_by?.id) || canViewAll);

  const doAction = async (type, extra) => {
    setActionLoading(true);
    try {
      switch (type) {
        case 'accept':  await acceptQuotation(id);        showToast('Quotation accepted.', 'success'); break;
        case 'delete':
          await deleteQuotations([Number(id)]);
          showToast('Quotation deleted.', 'success');
          navigate('/quotations');
          return;
        case 'convert-proforma': {
          const result = await convertToProforma(id, extra);
          const createdProforma = result?.data?.proforma;
          showToast(
            createdProforma?.proforma_number
              ? `${createdProforma.proforma_number} created successfully.`
              : 'Converted to proforma invoice.',
            'success'
          );
          if (createdProforma?.id) {
            setConfirm({ open: false, type: '' });
            navigate(`/proformas/${createdProforma.id}`);
            return;
          }
          break;
        }
        case 'convert-invoice': {
          const result = await convertToInvoice(id, extra);
          const createdInvoice = result?.data?.invoice;
          showToast(
            createdInvoice?.invoice_number
              ? `${createdInvoice.invoice_number} created successfully.`
              : 'Converted to invoice.',
            'success'
          );
          if (createdInvoice?.id) {
            setConfirm({ open: false, type: '' });
            navigate(`/invoices/${createdInvoice.id}`);
            return;
          }
          break;
        }
      }
      setConfirm({ open: false, type: '' });
      setRetryCount((c) => c + 1);
    } catch (err) {
      showToast(err.response?.data?.message || 'Action failed.', 'error');
    } finally { setActionLoading(false); }
  };

  const doReject = async (reason) => {
    setActionLoading(true);
    try {
      await rejectQuotation(id, reason);
      showToast('Quotation rejected.', 'success');
      setRejectOpen(false);
      setRetryCount((c) => c + 1);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to reject.', 'error');
    } finally { setActionLoading(false); }
  };

  const confirmConfig = {
    accept:  { title: 'Accept Quotation',         msg: 'Accept this quotation for workflow tracking? Acceptance is optional for conversion.',    btn: 'Accept',            variant: 'success' },
    delete:  { title: 'Delete Quotation',         msg: 'Permanently delete this document and any converted descendants, payments, receipts, credit notes, refunds, delivery notes and links? Stock and source status will be rolled back. This does not refund money, recall emails or retrieve delivered goods. Confirm only after reconciling external activity. This cannot be undone.',            btn: 'Delete & Roll Back',       variant: 'danger' },
    'convert-proforma': { title: 'Convert to Proforma', msg: quotationConversionMessage(q?.status, 'proforma'), btn: 'Convert to Proforma', variant: 'primary' },
    'convert-invoice':  { title: 'Convert to Invoice',  msg: quotationConversionMessage(q?.status, 'invoice'), btn: 'Convert to Invoice', variant: 'success' },
  };

  return (
    <div className={`main-container theme-${theme}`}>
      <Header setNav={setNav} nav={nav} />
      <NavBar setNav={setNav} nav={nav} />

      <div className="page-content">
        <PageNav
          pageTitle={q?.quotation_number || 'Quotation Details'}
          links={[
            { label: 'Dashboard', to: '/' },
            { label: 'Quotations', to: '/quotations' },
            { label: q?.quotation_number || 'Details', active: true },
          ]}
        />

        <div className="sq-wrapper">

          {/* Loading */}
          {singleLoading && <Skeleton />}

          {/* Error */}
          {fetchError && !singleLoading && (
            <div className={`sq-error theme-${theme}`}>
              <div className="sq-error-icon"><i className="fas fa-triangle-exclamation" /></div>
              <h4>Failed to Load Quotation</h4>
              <p>{fetchError}</p>
              <button onClick={() => setRetryCount((c) => c + 1)} type="button" className="sq-retry-btn">
                <i className="fas fa-rotate-right" /> Retry
              </button>
            </div>
          )}

          {/* Content */}
          {q && !singleLoading && (
            <>
              {/* ── Hero ── */}
              <motion.div
                className={`sq-hero theme-${theme}`}
                initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
              >
                <div className="sq-hero-left">
                  <div className="sq-hero-icon"><i className="fas fa-file-pen" /></div>
                  <div className="sq-hero-text">
                    <h1 className="sq-hero-num">{q.quotation_number}</h1>{q.external_document_number && q.external_document_number !== q.quotation_number && <small style={{display:"block"}}>External: {q.external_document_number} · Customer: {q.customer_document_number}</small>}
                    <div className="sq-hero-meta">
                      <span className={`sq-status-badge ${statusMeta.cls}`}>
                        <i className={`fas ${statusMeta.icon}`} /> {statusMeta.label}
                      </span>
                      <span className="sq-hero-client"><i className="fas fa-building" /> {q.client?.company_name}</span>
                      <span className="sq-hero-date"><i className="fas fa-calendar" /> {new Date(q.issue_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                    </div>
                    {q.is_expired && (
                      <p className="sq-expired-notice"><i className="fas fa-triangle-exclamation" /> This quotation expired on {q.expiry_date}</p>
                    )}
                  </div>
                </div>

                {/* Action buttons */}
                <div className="sq-hero-actions">
                  <HistoricalDetails kind="quotation" document={q} className="sq-act-btn primary" onSaved={()=>setRetryCount(c=>c+1)} />
                  <ChangeDocumentNumber kind="quotation" document={q} className="sq-act-btn" onSaved={()=>setRetryCount(c=>c+1)} />
                  {!q.historical_details && <ReturnToDraft kind="quotation" document={q} className="sq-act-btn" />}

                {/* ── PDF Download — always visible when quotation is loaded ── */}
                  {/* <PDFDownloadButton type="quotation" doc={q} label="Download PDF"/> */}
                
                {<PermissionGate permission="quotations.download"><button className='pdf-dl-btn' type="button" onClick={() => navigate(`/quotations/${id}/preview`)}><i className="fas fa-file-pdf"/> Preview</button></PermissionGate>}
                <PDFDownloadButton type="quotation" doc={q} label="Print" printMode />

                  {q.status === 'draft' && isMine && (
                    <>
                      {!q.historical_details && <PermissionGate permission="quotations.update"><button className="sq-act-btn primary" onClick={() => navigate(`/quotations/${id}/edit`)} type="button">
                        <i className="fas fa-pen" /> Edit
                      </button></PermissionGate>}
                      {!q.historical_details && <PermissionGate permission="quotations.send"><button className="sq-act-btn send" onClick={() => setSendModalOpen(true)} type="button">
                        <i className="fas fa-paper-plane" /> Email PDF
                      </button></PermissionGate>}
                    </>
                  )}
                  {['sent', 'accepted'].includes(q.status) && isMine && (
                    !q.historical_details && <PermissionGate permission="quotations.send"><button className="sq-act-btn send" onClick={() => setSendModalOpen(true)} type="button">
                      <i className="fas fa-envelope" /> Email PDF
                    </button></PermissionGate>
                  )}
                  {q.status === 'sent' && !q.is_expired && isMine && (
                    <>
                      {!q.historical_details && <PermissionGate permission="quotations.accept"><button className="sq-act-btn accept" onClick={() => setConfirm({ open: true, type: 'accept' })} type="button">
                        <i className="fas fa-circle-check" /> Accept
                      </button></PermissionGate>}
                      {!q.historical_details && <PermissionGate permission="quotations.reject"><button className="sq-act-btn reject" onClick={() => setRejectOpen(true)} type="button">
                        <i className="fas fa-circle-xmark" /> Reject
                      </button></PermissionGate>}
                    </>
                  )}
                  {!q.is_expired && ['draft', 'sent', 'accepted'].includes(q.status) && isMine && (
                    <>
                      {!q.historical_details && <PermissionGate permission="quotations.convert_proforma"><button className="sq-act-btn proforma" onClick={() => setConfirm({ open: true, type: 'convert-proforma' })} type="button">
                        <i className="fas fa-file-circle-check" /> To Proforma
                      </button></PermissionGate>}
                      {!q.historical_details && <PermissionGate permission="quotations.convert_invoice"><button className="sq-act-btn invoice" onClick={() => setConfirm({ open: true, type: 'convert-invoice' })} type="button">
                        <i className="fas fa-file-invoice" /> To Invoice
                      </button></PermissionGate>}
                    </>
                  )}
                  
                  {isMine && (!q.historical_details && <PermissionGate permission="quotations.delete"><button className="sq-act-btn danger" onClick={() => setConfirm({ open: true, type: 'delete' })} type="button" title="Delete and roll back">
                      <i className="fas fa-trash" />
                    </button></PermissionGate>)}
                </div>

                {!q.is_expired && ['draft', 'sent', 'accepted'].includes(q.status) && (
                  <div className={`sq-workflow-guide is-${q.status}`}>
                    <div className="sq-workflow-copy">
                      <span className="sq-workflow-label">Conversion options</span>
                      <strong>
                        {q.status === 'draft' && 'Conversion is available now. Emailing and acceptance are optional workflow actions.'}
                        {q.status === 'sent' && 'Conversion is available now. Acceptance remains optional for workflow tracking.'}
                        {q.status === 'accepted' && 'Conversion is available now to either a proforma or invoice.'}
                      </strong>
                    </div>
                    <div className="sq-workflow-steps" aria-label="Quotation conversion options">
                      <span className={`sq-workflow-step ${['sent', 'accepted'].includes(q.status) ? 'is-done' : ''}`}>
                        <i className="fas fa-paper-plane" /> {['sent', 'accepted'].includes(q.status) ? 'Email sent' : 'Email PDF (optional)'}
                      </span>
                      <span className={`sq-workflow-step ${q.status === 'accepted' ? 'is-done' : ''}`}>
                        <i className="fas fa-circle-check" /> {q.status === 'accepted' ? 'Accepted' : 'Accept (optional)'}
                      </span>
                      <span className="sq-workflow-step is-current">
                        <i className="fas fa-arrows-turn-to-dots" /> Convert to Proforma / Invoice
                      </span>
                    </div>
                  </div>
                )}
              </motion.div>

              {/* ── Two-column grid ── */}
              <div className="sq-grid">

                {/* Client & Dates */}
                <motion.div
                  className={`sq-card theme-${theme}`}
                  initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, delay: 0.07 }}
                >
                  <h3 className="sq-card-title"><i className="fas fa-address-card" /> Client & Dates</h3>
                  <div className="sq-info-list">
                    {[
                      { icon: 'fa-building',       label: 'Company',  value: q.client?.company_name },
                      { icon: 'fa-envelope',        label: 'Email',    value: q.client?.email },
                      { icon: 'fa-phone',           label: 'Phone',    value: q.client?.phone },
                      { icon: 'fa-location-dot',    label: 'Location', value: [q.client?.city, q.client?.state, q.client?.country].filter(Boolean).join(', ') },
                      { icon: 'fa-calendar-plus',   label: 'Issued',   value: new Date(q.issue_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) },
                      { icon: 'fa-calendar-xmark',  label: 'Expires',  value: (historicalHeaderValue(q,'due_or_expiry_date',q.expiry_date)===null ? 'Not established' : new Date(q.expiry_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })) },
                    ].map((row) => row.value ? (
                      <div key={row.label} className="sq-info-row">
                        <div className="sq-info-icon"><i className={`fas ${row.icon}`} /></div>
                        <div className="sq-info-body">
                          <span className="sq-info-label">{row.label}</span>
                          <span className="sq-info-value">{row.value}</span>
                        </div>
                      </div>
                    ) : null)}
                  </div>
                  <DocumentBankDetails bank={q.bank_details} />
                </motion.div>

                {/* Financial Summary */}
                <motion.div
                  className={`sq-card theme-${theme}`}
                  initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, delay: 0.12 }}
                >
                  <h3 className="sq-card-title"><i className="fas fa-receipt" /> Financial Summary</h3>
                  <div className="sq-totals">
                    <div className="sq-total-row">
                      <span>Subtotal</span>
                      <span>{(historicalHeaderValue(q,'subtotal',q.subtotal)===null ? 'Not established' : formatCurrencyDecimals(q.subtotal, q.currency))}</span>
                    </div>
                    {q.discount_amount > 0 && (
                      <div className="sq-total-row sq-disc-row">
                        <span>
                          Discount
                          {q.discount_type === 'percentage' && ` (${q.discount_value}%)`}
                        </span>
                        <span>-{formatCurrencyDecimals(q.discount_amount, q.currency)}</span>
                      </div>
                    )}
                    <div className="sq-total-row">
                      <span>Taxable Amount</span>
                      <span>{(historicalHeaderValue(q,'taxable_amount',q.taxable_amount)===null ? 'Not established' : formatCurrencyDecimals(q.taxable_amount, q.currency))}</span>
                    </div>
                    <div className="sq-total-row">
                      <span>VAT</span>
                      <span>{(historicalHeaderValue(q,'tax_amount',q.tax_amount)===null ? 'Not established' : formatCurrencyDecimals(q.tax_amount, q.currency))}</span>
                    </div>
                    <div className="sq-total-divider" />
                    <div className="sq-total-row sq-total-grand">
                      <span>Total</span>
                      <span>{formatCurrencyDecimals(q.total_amount, q.currency)}</span>
                    </div>
                    {q.currency === 'USD' && (
                      <p className="sq-exchange-note">
                        <i className="fas fa-circle-info" /> Exchange rate: 1 USD = ₦{q.exchange_rate?.toLocaleString()}
                      </p>
                    )}
                  </div>

                  <div className="sq-card-divider" />
                  <h3 className="sq-card-title"><i className="fas fa-clock" /> System Info</h3>
                  <div className="sq-info-list">
                    {[
                      { icon: 'fa-user',            label: 'Created By', value: q.created_by?.name },
                      { icon: 'fa-money-bill',      label: 'Currency',   value: q.currency },
                      { icon: 'fa-calendar-check',  label: 'Created',    value: q.created_at ? new Date(q.created_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : null },
                      { icon: 'fa-pen-to-square',   label: 'Updated',    value: q.updated_at ? new Date(q.updated_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : null },
                    ].map((row) => row.value ? (
                      <div key={row.label} className="sq-info-row">
                        <div className="sq-info-icon"><i className={`fas ${row.icon}`} /></div>
                        <div className="sq-info-body">
                          <span className="sq-info-label">{row.label}</span>
                          <span className="sq-info-value">{row.value}</span>
                        </div>
                      </div>
                    ) : null)}
                  </div>
                </motion.div>
              </div>

              {/* ── Line Items Table ── */}
              <motion.div
                className={`sq-card theme-${theme} sq-items-card`}
                initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.17 }}
              >
                <h3 className="sq-card-title"><i className="fas fa-list" /> Line Items ({q.items?.length})</h3>
                <div className="sq-items-table-wrap">
                  <table className="sq-items-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Description</th>
                        <th className="sq-num-col">Qty</th>
                        <th className="sq-num-col">Unit Price</th>
                        <th className="sq-num-col">Discount</th>
                        <th className="sq-num-col">VAT %</th>
                        <th className="sq-num-col">VAT Amt</th>
                        <th className="sq-num-col">Line Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {q.items?.map((item, i) => (
                        <tr key={item.id}>
                          <td className="sq-item-num">{i + 1}</td>
                          <td>
                            <p className="sq-item-desc">{item.description}</p>
                          {q.historical_details && historicalLineValue(q,item,'size',null) && <p className="sq-item-sku">Size: {historicalLineValue(q,item,'size',null)}</p>}
                            {(q.historical_details ? historicalLineValue(q,item,'sku',null) : item.product_sku) && (
                              <p className="sq-item-sku">SKU: {q.historical_details ? historicalLineValue(q,item,'sku',null) : item.product_sku}</p>
                            )}
                          </td>
                          <td className="sq-num-col">{item.quantity}</td>
                          <td className="sq-num-col">{formatCurrencyDecimals(item.unit_price, q.currency)}</td>
                          <td className="sq-num-col">
                            {item.discount_amount > 0
                              ? `-${formatCurrencyDecimals(item.discount_amount, q.currency)}`
                              : '—'}
                          </td>
                          <td className="sq-num-col">{historicalLineValue(q,item,'tax_rate',item.tax_rate)===null ? 'Not established' : `${item.tax_rate}%`}</td>
                          <td className="sq-num-col">{historicalLineValue(q,item,'tax_amount',item.tax_amount)===null ? 'Not established' : formatCurrencyDecimals(item.tax_amount, q.currency)}</td>
                          <td className="sq-num-col sq-line-total">{formatCurrencyDecimals(item.line_total, q.currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {q.notes && (
                  <div className="sq-notes">
                    <i className="fas fa-note-sticky" />
                    <p>{q.notes}</p>
                  </div>
                )}
              </motion.div>
            </>
          )}
        </div>
      </div>

      {/* ── Modals ── */}
      {confirm.type && confirmConfig[confirm.type] && (
        <ConversionConfirmModal
          sourceType="quotation" sourceId={id} targetType={confirm.type === 'convert-proforma' ? 'proforma' : confirm.type === 'convert-invoice' ? 'invoice' : null}
          open={confirm.open}
          onClose={() => setConfirm({ open: false, type: '' })}
          onConfirm={(payload) => doAction(confirm.type, payload)}
          title={confirmConfig[confirm.type].title}
          message={confirmConfig[confirm.type].msg}
          confirmText={confirmConfig[confirm.type].btn}
          variant={confirmConfig[confirm.type].variant}
          loading={actionLoading}
          
        />
      )}

      <RejectModal
        open={rejectOpen}
        quotationNumber={q?.quotation_number}
        onClose={() => setRejectOpen(false)}
        onConfirm={doReject}
        loading={actionLoading}
      />

      <SendToClientModal
        open={sendModalOpen}
        onClose={() => setSendModalOpen(false)}
        onSent={() => setRetryCount((count) => count + 1)}
        documentType="quotation"
        documentNumber={q?.customer_document_number || q?.quotation_number}
        documentId={q?.id}
        documentData={q}
        clientName={q?.client?.company_name}
        clientEmail={q?.client?.email}
      />
    </div>
  );
};

export default SingleQuotation;
