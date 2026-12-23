import ReturnToDraft from '../../components/documents/ReturnToDraft';
import PermissionGate from '../../components/PermissionGate';
import { usePermissions } from '../../permissions/usePermissions';
// pages/invoices/Invoices.jsx
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import NavBar from '../../components/NavBar';
import Header from '../../components/Header';
import PageNav from '../../components/PageNav';
import useThemeStore from '../../stores/useThemeStore';
import useInvoiceStore from '../../stores/useInvoiceStore';
import useToastStore from '../../stores/useToastStore';
import SelectInput from '../../components/SelectInput';
import DatePicker from '../../components/DatePicker';
import ConfirmModal from '../../components/modals/ConfirmModal';
import automationService from '../../services/automationService';
import './Invoices.css';

const STATUS_META = {
  draft:     { label: 'Draft',     cls: 'inv-draft',     icon: 'fa-pen' },
  sent:      { label: 'Pending',      cls: 'inv-sent',      icon: 'fa-paper-plane' },
  partial:   { label: 'Partial',   cls: 'inv-partial',   icon: 'fa-circle-half-stroke' },
  paid:      { label: 'Paid',      cls: 'inv-paid',      icon: 'fa-circle-check' },
  overdue:   { label: 'Overdue',   cls: 'inv-overdue',   icon: 'fa-triangle-exclamation' },
  credited:  { label: 'Credited',  cls: 'inv-partial',   icon: 'fa-file-circle-minus' },
  reversed:  { label: 'Reversed',  cls: 'inv-cancelled', icon: 'fa-rotate-left' },
  cancelled: { label: 'Cancelled', cls: 'inv-cancelled', icon: 'fa-ban' },
};

const StatusBadge = ({ status }) => {
  const s = STATUS_META[status] || STATUS_META.draft;
  return (
    <span className={`inv-badge ${s.cls}`}>
      <i className={`fas ${s.icon}`} /> {s.label}
    </span>
  );
};

const statCards = [
  { key: 'total',     label: 'Total',     icon: 'fa-file-invoice',            g: ['#1a56db','#1e3a8a'], glow: 'rgba(26,86,219,0.25)' },
  { key: 'draft',     label: 'Drafts',    icon: 'fa-pen',                     g: ['#64748b','#475569'], glow: 'rgba(100,116,139,0.25)' },
  { key: 'sent',      label: 'Pending',      icon: 'fa-paper-plane',             g: ['#3b82f6','#2563eb'], glow: 'rgba(59,130,246,0.25)' },
  { key: 'partial',   label: 'Partial',   icon: 'fa-circle-half-stroke',      g: ['#f59e0b','#d97706'], glow: 'rgba(245,158,11,0.25)' },
  { key: 'paid',      label: 'Paid',      icon: 'fa-circle-check',            g: ['#10b981','#059669'], glow: 'rgba(16,185,129,0.25)' },
  { key: 'overdue',   label: 'Overdue',   icon: 'fa-triangle-exclamation',    g: ['#ef4444','#dc2626'], glow: 'rgba(239,68,68,0.25)' },
];

const STATUS_OPTS = [
  { value: '',          label: 'All Statuses' },
  { value: 'draft',     label: 'Draft',     icon: 'fa-pen' },
  { value: 'sent',      label: 'Pending',      icon: 'fa-paper-plane' },
  { value: 'partial',   label: 'Partial',   icon: 'fa-circle-half-stroke' },
  { value: 'paid',      label: 'Paid',      icon: 'fa-circle-check' },
  { value: 'overdue',   label: 'Overdue',   icon: 'fa-triangle-exclamation' },
  { value: 'credited',  label: 'Credited',  icon: 'fa-file-circle-minus' },
  { value: 'reversed',  label: 'Reversed',  icon: 'fa-rotate-left' },
  { value: 'cancelled', label: 'Cancelled', icon: 'fa-ban' },
];

const SORT_OPTS = [
  { value: 'created_at',   label: 'Date Added' },
  { value: 'issue_date',   label: 'Issue Date' },
  { value: 'due_date',     label: 'Due Date' },
  { value: 'total_amount', label: 'Total Amount' },
  { value: 'balance_due',  label: 'Balance Due' },
];

const LIMIT_OPTS = [
  { value: 10,  label: '10 / page' },
  { value: 20,  label: '20 / page' },
  { value: 50,  label: '50 / page' },
  { value: 100, label: '100 / page' },
  { value: 200, label: '200 / page' },
  { value: 300, label: '300 / page' },
  { value: 400, label: '400 / page' },
  { value: 500, label: '500 / page' },
];

const SkeletonRow = () => (
  <tr className="invt-skel-row">
    {[...Array(9)].map((_, i) => <td key={i}><div className="invt-skel-cell" /></td>)}
  </tr>
);

const EmptyState = ({ onNew, error, onRetry, theme, canCreate }) => (
  <div className={`invt-empty theme-${theme}`}>
    <div className={`invt-empty-icon ${error ? 'error-icon' : ''}`}>
      <i className={`fas ${error ? 'fa-triangle-exclamation' : 'fa-file-invoice'}`} />
    </div>
    <h4>{error ? 'Failed to Load Invoices' : 'No Invoices Found'}</h4>
    <p>{error || 'No invoices match your filters. Create your first one.'}</p>
    <div className="invt-empty-actions">
      {error
        ? <button className="invt-empty-btn primary" onClick={onRetry}><i className="fas fa-rotate-right" /> Retry</button>
        : canCreate ? <PermissionGate permission="invoices.create"><button className="invt-empty-btn primary" onClick={onNew}><i className="fas fa-plus" /> New Invoice</button></PermissionGate> : null
      }
    </div>
  </div>
);

const fmt = (n, cur = 'NGN') => {
  const sym = cur === 'USD' ? '$' : '₦';
  return sym + Number(n || 0).toLocaleString('en-NG', { minimumFractionDigits: 2 });
};

const Invoices = () => {
  const { theme } = useThemeStore();
  const navigate = useNavigate();
  const { showToast } = useToastStore();
  const { can } = usePermissions();
  const canDeleteInvoice = can('invoices.delete');
  const canFinalize = can('invoices.finalize');
  const canCreate = can('invoices.create');

  const {
    invoices, meta, filters, loading, error, selectedIds, stats,
    fetchInvoices, setFilter, clearFilters, fetchStats,
    toggleSelect, toggleSelectAll, clearSelection,
    deleteInvoices, finalizeInvoice,
    downloadInvoicesExcel,
  } = useInvoiceStore();

  const [nav, setNav] = useState(false);
  const [confirm, setConfirm] = useState({ open: false, type: '', id: null, ids: [] });
  const [actionLoading, setActionLoading] = useState(false);
  const [stockErrors, setStockErrors] = useState([]);
  const [searchInput, setSearchInput] = useState(filters.search || '');
  const searchRef = useRef(null);

  useEffect(() => { fetchInvoices(); }, [filters]);
  useEffect(() => { fetchStats(); document.title = 'Otelex | Invoices'; }, []);

  const submitSearch = useCallback(() => setFilter('search', searchInput.trim()), [searchInput]);
  const clearSearch = () => { setSearchInput(''); setFilter('search', ''); };
  const handleClearFilters = () => { setSearchInput(''); clearFilters(); };
  const hasActiveFilters = Boolean(filters.search || filters.status || filters.client_id || filters.from || filters.to || filters.sortBy !== 'created_at' || filters.sortOrder !== 'DESC');

  const handleConfirmAction = async () => {
    setActionLoading(true);
    setStockErrors([]);
    try {
      switch (confirm.type) {
        case 'delete':
          await deleteInvoices(confirm.ids);
          showToast(`${confirm.ids.length} invoice(s) deleted.`, 'success');
          break;
        case 'finalize':
          await finalizeInvoice(confirm.id);
          showToast('Invoice finalized and inventory processed according to the selected handling.', 'success');
          break;
        case 'document-maintenance': {
          const response = await automationService.runDocumentMaintenance();
          const result = response.data?.data || {};
          await Promise.all([fetchInvoices(), fetchStats()]);
          showToast(
            `Checks complete: ${result.invoices_marked_overdue || 0} overdue invoice(s), ${result.quotation_expired_count || 0} expired quotation(s), ${result.proforma_expired_count || 0} expired proforma(s), ${result.reminders_sent || 0} reminder(s) sent.`,
            'success'
          );
          break;
        }
      }
      setConfirm({ open: false, type: '', id: null, ids: [] });
    } catch (err) {
      // Special case: stock errors from finalize
      if (err.response?.data?.errors) {
        setStockErrors(err.response.data.errors);
      } else {
        showToast(err.response?.data?.message || 'Action failed.', 'error');
        setConfirm({ open: false, type: '', id: null, ids: [] });
      }
    } finally { setActionLoading(false); }
  };


  const allIds = invoices.filter(inv=>!inv.sample_linked||inv.status==='draft').map(inv=>inv.id);
  const totalPages = meta?.total_pages || 1;
  const currentPage = filters.page;

  const pageRange = () => {
    const pages = [], delta = 2;
    for (let i = Math.max(1, currentPage - delta); i <= Math.min(totalPages, currentPage + delta); i++) pages.push(i);
    return pages;
  };

  const confirmConfig = {
    delete:       { title: 'Delete Invoice(s)',   msg: `Permanently delete ${confirm.ids?.length} selected document(s), including any converted descendants, payments, receipts, credit notes, refunds, delivery notes and links? Stock and source status will be rolled back. This does not refund money, recall emails or retrieve delivered goods. Confirm only after reconciling external activity. This cannot be undone.`,  btn: 'Delete & Roll Back',  variant: 'danger' },
    finalize:     { title: 'Finalize Invoice',    msg: 'Finalize the invoice using its selected inventory preference. You can email the PDF from the invoice details page afterwards.',  btn: 'Finalize Invoice',  variant: 'primary' },
    'document-maintenance': { title: 'Run Document Checks', msg: 'Mark past-due invoices as overdue, expire sent quotations/proformas and send reminders currently due?', btn: 'Run Checks', variant: 'warning' },
  };

  return (
    <div className={`main-container theme-${theme}`}>
      <Header setNav={setNav} nav={nav} />
      <NavBar setNav={setNav} nav={nav} />

      <div className="page-content">
        <PageNav
          pageTitle="Invoices"
          links={[{ label: 'Dashboard', to: '/' }, { label: 'Invoices', active: true }]}
        />

        {/* ── Stat Cards ── */}
        <div className="inv-stats-grid">
          {statCards.map((card, i) => (
            <motion.div
              key={card.key}
              className="inv-stat-card"
              initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: i * 0.05 }}
              onClick={() => setFilter('status', card.key === 'total' ? '' : card.key)}
              style={{ cursor: 'pointer' }}
            >
              <div className="inv-stat-icon" style={{ background: `linear-gradient(135deg, ${card.g[0]}, ${card.g[1]})`, boxShadow: `0 6px 16px ${card.glow}` }}>
                <i className={`fas ${card.icon}`} />
              </div>
              <div className="inv-stat-body">
                <p className="inv-stat-label">{card.label}</p>
                <h3 className="inv-stat-value">{stats[card.key] ?? '—'}</h3>
              </div>
            </motion.div>
          ))}
        </div>

        {/* ── Table Card ── */}
        <div className={`invt-wrapper theme-${theme}`}>

          {/* Toolbar */}
          <div className="invt-toolbar">
            <div className="invt-toolbar-left">
              <div className="invt-search-wrap">
                <i className="fas fa-magnifying-glass invt-search-icon" />
                <input
                  ref={searchRef}
                  className={`invt-search theme-${theme}`}
                  placeholder="Search invoice #, client..."
                  value={searchInput}
                  onChange={(e) => { setSearchInput(e.target.value); if (!e.target.value) clearSearch(); }}
                  onKeyDown={(e) => { if (e.key === 'Enter') submitSearch(); }}
                />
                {searchInput && (
                  <button className="invt-search-clear" onClick={clearSearch} type="button"><i className="fas fa-xmark" /></button>
                )}
                <button className="invt-search-go" onClick={submitSearch} type="button"><i className="fas fa-arrow-right" /></button>
              </div>
              <SelectInput options={STATUS_OPTS} value={filters.status} onChange={(v) => setFilter('status', v)} className="invt-filter-sel" clearable/>
              <DatePicker value={filters.from} onChange={(v) => setFilter('from', v)} placeholder="From date"/>
              <DatePicker value={filters.to}   onChange={(v) => setFilter('to', v)}   placeholder="To date" />
              <button className="list-clear-filters-btn" onClick={handleClearFilters} type="button" disabled={!hasActiveFilters} title="Clear all invoice filters">
                <i className="fas fa-filter-circle-xmark" /> Clear Filters
              </button>
            </div>
            <div className="invt-toolbar-right">
              <SelectInput options={SORT_OPTS}  value={filters.sortBy}  onChange={(v) => setFilter('sortBy', v)}  className="invt-filter-sel" />
              <SelectInput options={LIMIT_OPTS} value={filters.limit}   onChange={(v) => setFilter('limit', Number(v))} className="invt-filter-sel" />
              {can('document_maintenance.run') && (
                <button className="invt-btn-overdue" onClick={() => setConfirm({ open: true, type: 'document-maintenance' })} type="button" title="Run overdue, expiry and reminder checks">
                  <i className="fas fa-arrows-rotate" /> Document Checks
                </button>
              )}
              <PermissionGate permission="invoices.export"><button className="invt-btn-dl" onClick={downloadInvoicesExcel} type="button" disabled={!invoices.length} title="Export">
                <i className="fas fa-file-excel" /> Export
              </button></PermissionGate>
              {canCreate && (
                <PermissionGate permission="invoices.create"><button className="invt-btn-primary" onClick={() => navigate('/invoices/new')} type="button">
                  <i className="fas fa-plus" /> New Invoice
                </button></PermissionGate>
              )}
            </div>
          </div>

          {/* Bulk bar */}
          {selectedIds.length > 0 && canDeleteInvoice && (
            <div className={`invt-bulk-bar theme-${theme}`}>
              <span className="invt-bulk-count"><i className="fas fa-square-check" /> {selectedIds.length} selected</span>
              <div className="invt-bulk-actions">
                <PermissionGate permission="invoices.delete"><button className="invt-bulk-btn danger" onClick={() => setConfirm({ open: true, type: 'delete', ids: selectedIds })} type="button">
                  <i className="fas fa-trash" /> Delete
                </button></PermissionGate>
                <button className="invt-bulk-btn neutral" onClick={clearSelection} type="button">
                  <i className="fas fa-xmark" /> Clear
                </button>
              </div>
            </div>
          )}

          {/* Table */}
          <div className="invt-table-wrap">
            <table className="invt-table">
              <thead>
                <tr>
                  <th className="invt-th invt-th-check">
                    {canDeleteInvoice && (
                      <label className="invt-check-label">
                        <input type="checkbox" className="invt-check-input"
                          checked={allIds.length > 0 && allIds.every(id => selectedIds.includes(id))}
                          onChange={() => toggleSelectAll(allIds)} />
                        <span className="invt-check-box" />
                      </label>
                    )}
                  </th>
                  <th className="invt-th">Invoice #</th>
                  <th className="invt-th">Client</th>
                  <th className="invt-th sortable" onClick={() => {
                    if (filters.sortBy === 'issue_date') setFilter('sortOrder', filters.sortOrder === 'ASC' ? 'DESC' : 'ASC');
                    else setFilter('sortBy', 'issue_date');
                  }}>Issue Date <i className={`fas fa-sort${filters.sortBy === 'issue_date' ? (filters.sortOrder === 'ASC' ? '-up' : '-down') : ''} invt-sort-icon`} /></th>
                  <th className="invt-th sortable" onClick={() => {
                    if (filters.sortBy === 'due_date') setFilter('sortOrder', filters.sortOrder === 'ASC' ? 'DESC' : 'ASC');
                    else setFilter('sortBy', 'due_date');
                  }}>Due Date <i className={`fas fa-sort${filters.sortBy === 'due_date' ? (filters.sortOrder === 'ASC' ? '-up' : '-down') : ''} invt-sort-icon`} /></th>
                  <th className="invt-th sortable" onClick={() => {
                    if (filters.sortBy === 'total_amount') setFilter('sortOrder', filters.sortOrder === 'ASC' ? 'DESC' : 'ASC');
                    else setFilter('sortBy', 'total_amount');
                  }}>Total <i className={`fas fa-sort${filters.sortBy === 'total_amount' ? (filters.sortOrder === 'ASC' ? '-up' : '-down') : ''} invt-sort-icon`} /></th>
                  <th className="invt-th">Balance Due</th>
                  <th className="invt-th">Status</th>
                  <th className="invt-th invt-th-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  [...Array(6)].map((_, i) => <SkeletonRow key={i} />)
                ) : error || invoices.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ padding: 0, border: 'none' }}>
                      <EmptyState error={error} theme={theme} canCreate={canCreate} onNew={() => navigate('/invoices/new')} onRetry={fetchInvoices} />
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv) => (
                    <tr key={inv.id} className={`invt-row ${selectedIds.includes(inv.id) ? 'is-selected' : ''} ${inv.is_overdue ? 'is-overdue' : ''}`}>
                      <td>
                        {canDeleteInvoice && (!inv.sample_linked||inv.status==='draft') && (
                          <label className="invt-check-label">
                            <input type="checkbox" className="invt-check-input"
                              checked={selectedIds.includes(inv.id)} onChange={() => toggleSelect(inv.id)} />
                            <span className="invt-check-box" />
                          </label>
                        )}
                      </td>
                      <td>
                        <div className="invt-num-cell">
                          <button className="invt-num-link" onClick={() => navigate(`/invoices/${inv.id}`)} type="button">
                            {inv.invoice_number}{inv.external_document_number && inv.external_document_number !== inv.invoice_number && <small style={{display:"block",fontWeight:"normal"}}>Ext: {inv.external_document_number}</small>}
                          </button>
                          <div className="invt-num-meta">
                            <span className="invt-items-count">{inv.item_count} item{inv.item_count !== 1 ? 's' : ''}</span>
                            {inv.payment_count > 0 && (
                              <span className="invt-pay-count"><i className="fas fa-money-bill" /> {inv.payment_count} payment{inv.payment_count !== 1 ? 's' : ''}</span>
                            )}
                            {inv.deduct_stock === false && <span className="invt-stock-tag">{inv.status==='draft'?'No stock deduction selected':'Stock deduction skipped'}</span>}{inv.sample_linked&&<span className="invt-stock-tag">Sample linked</span>}{inv.stock_deducted && !inv.sample_linked && <span className="invt-stock-tag"><i className="fas fa-box" /> Stock deducted</span>}
                          </div>
                        </div>
                      </td>
                      <td><span className="invt-client">{inv.client_name}</span></td>
                      <td><span className="invt-date">{new Date(inv.issue_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span></td>
                      <td>
                        <div className="invt-due-cell">
                          <span className={`invt-date ${inv.due_date && (inv.is_overdue || inv.status === 'overdue') ? 'invt-date-overdue' : ''}`}>
                            {inv.due_date ? new Date(inv.due_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not established'}
                          </span>
                          {(inv.is_overdue || inv.status === 'overdue') && inv.days_overdue > 0 && (
                            <span className="invt-days-overdue">{inv.days_overdue}d overdue</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="invt-amount-cell">
                          <span className="invt-total">{fmt(inv.adjusted_total ?? inv.total_amount, inv.currency)}</span>
                          {Number(inv.credited_amount || 0) > 0 ? <span className="invt-disc">-{fmt(inv.credited_amount, inv.currency)} credited</span> : (inv.discount_amount > 0 && <span className="invt-disc">-{fmt(inv.discount_amount, inv.currency)} disc.</span>)}
                        </div>
                      </td>
                      <td>
                        <span className={`invt-balance ${inv.balance_due <= 0 ? 'invt-balance-zero' : inv.status === 'overdue' ? 'invt-balance-overdue' : ''}`}>
                          {fmt(inv.balance_due, inv.currency)}
                        </span>
                      </td>
                      <td>{inv.historical_payment_evidence==='Payment unverified' ? <span className="invt-stock-tag">Payment unverified</span> : <StatusBadge status={inv.status} />}</td>
                      <td>
                        <div className="invt-row-actions">
                          {!inv.sample_linked&&<ReturnToDraft kind="invoice" document={inv} className="invt-action-btn" compact />}
                          <button className="invt-action-btn view" title="View" onClick={() => navigate(`/invoices/${inv.id}`)}>
                            <i className="fas fa-eye" />
                          </button>
                          {(!inv.sample_linked||inv.status==='draft')&&<PermissionGate permission="invoices.delete"><button className="invt-action-btn delete" title="Delete" onClick={() => setConfirm({ open: true, type: 'delete', ids: [inv.id] })}>
                                      <i className="fas fa-trash" />
                                    </button></PermissionGate>}
                          {inv.status === 'draft' && (
                            <>
                              <PermissionGate permission="invoices.update"><button className="invt-action-btn edit" title="Edit" onClick={() => navigate(`/invoices/${inv.id}/edit`)}>
                                <i className="fas fa-pen" />
                              </button></PermissionGate>
                              {canFinalize && (
                                <>
                                  <PermissionGate permission="invoices.finalize"><button className="invt-action-btn finalize" title="Finalize Invoice" onClick={() => setConfirm({ open: true, type: 'finalize', id: inv.id })}>
                                    <i className="fas fa-paper-plane" />
                                  </button></PermissionGate>
                                </>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {meta && meta.total > 0 && (
            <div className={`invt-pagination theme-${theme}`}>
              <span className="invt-pag-info">
                Showing {((currentPage - 1) * filters.limit) + 1}–{Math.min(currentPage * filters.limit, meta.total)} of {meta.total} invoices
              </span>
              <div className="invt-pag-controls">
                <button className="invt-pag-btn" disabled={currentPage === 1} onClick={() => setFilter('page', 1)}><i className="fas fa-angles-left" /></button>
                <button className="invt-pag-btn" disabled={currentPage === 1} onClick={() => setFilter('page', currentPage - 1)}><i className="fas fa-chevron-left" /></button>
                {pageRange().map((pg) => (
                  <button key={pg} className={`invt-pag-btn ${pg === currentPage ? 'is-active' : ''}`} onClick={() => setFilter('page', pg)}>{pg}</button>
                ))}
                <button className="invt-pag-btn" disabled={currentPage === totalPages} onClick={() => setFilter('page', currentPage + 1)}><i className="fas fa-chevron-right" /></button>
                <button className="invt-pag-btn" disabled={currentPage === totalPages} onClick={() => setFilter('page', totalPages)}><i className="fas fa-angles-right" /></button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Confirm modal — with stock error display for finalize */}
      {confirm.type && confirmConfig[confirm.type] && (
        <ConfirmModal
          open={confirm.open}
          onClose={() => { setConfirm({ open: false, type: '', id: null, ids: [] }); setStockErrors([]); }}
          onConfirm={handleConfirmAction}
          title={confirmConfig[confirm.type].title}
          message={confirmConfig[confirm.type].msg}
          confirmText={confirmConfig[confirm.type].btn}
          variant={confirmConfig[confirm.type].variant}
          loading={actionLoading}
          extraContent={stockErrors.length > 0 ? (
            <div className="invt-stock-errors">
              <p className="invt-stock-errors-title"><i className="fas fa-triangle-exclamation" /> Insufficient stock:</p>
              {stockErrors.map((e, i) => <p key={i} className="invt-stock-error-item">{e}</p>)}
            </div>
          ) : null}
        />
      )}
    </div>
  );
};

export default Invoices;
