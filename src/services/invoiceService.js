// services/invoiceService.js
import api from './api';

const invoiceService = {
  // ── List / Single ──────────────────────────────────────────────
  getInvoices:       (params)        => api.get('/invoices', { params, skipServerErrorRetry: true }),
  getSingleInvoice:  (id)            => api.get(`/invoices/${id}`),

  // ── CRUD ───────────────────────────────────────────────────────
  createInvoice:     (data)          => api.post('/invoices/create', data),
  editInvoice:       (id, data)      => api.put(`/invoices/edit/${id}`, data),
  deleteInvoices:    (invoiceIds)    => api.delete('/invoices/delete', { data: { invoiceIds, confirmRollback: true } }),

  // ── Lifecycle ──────────────────────────────────────────────────
  finalizeInvoice:   (id)            => api.post(`/invoices/${id}/finalize`),
  cancelInvoice:     (id, reason)    => api.post(`/invoices/${id}/cancel`, { reason }),
  markOverdue:       ()              => api.post('/invoices/mark-overdue'),
  sendOverdueReminder: (id, mailProvider = 'system') => api.post(`/invoices/${id}/send-reminder`, { mail_provider: mailProvider }),

  // ── Controlled financial adjustments ─────────────────────────
  createCreditNote: (id, data)          => api.post(`/invoices/${id}/credit-notes`, data),
  processRefund: (creditNoteId, data)   => api.post(`/credit-notes/${creditNoteId}/refunds`, data),
  reverseInvoice: (id, reason)          => api.post(`/invoices/${id}/reverse`, { reason }),
};

export default invoiceService;
