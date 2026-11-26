// services/settingsService.js
import api from './api';

const settingsService = {
  createBankAccount: (data) => api.post('/settings/bank-accounts', data),
  getPaymentCheckoutOptions: () => api.get('/settings', { params: { payment_checkout_only: 1 } }),
  getTaxIdentifiers: () => api.get('/settings', { params: { tax_identifiers_only: 1 } }),
  getBankAccounts: () => api.get('/settings', { params: { bank_accounts_only: 1 } }),
  getSettings:  ()       => api.get('/settings'),
  updateSettings: (data) => api.put('/settings/update', data),
  uploadLogo:   (file)   => {
    const formData = new FormData();
    formData.append('logo', file);
    return api.post('/settings/upload-logo', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
};

export default settingsService;
