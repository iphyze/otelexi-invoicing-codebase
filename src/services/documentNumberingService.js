import api from './api';
const endpoint = '/admin/document-numbering';
export default {
  preview: (params, signal) => api.get('/documents/number-preview', { params, signal, skipRetry:true }).then(r => r.data.data),
  configuration: (clientId, year) => api.get(endpoint, { params: { client_id: clientId, ...(year ? {year} : {}) }, skipServerErrorRetry: true }).then(r => r.data.data),
  clients: (search, page) => api.get(endpoint, { params: { kind:'clients', search, page } }).then(r => r.data.data),
  history: (clientId, feed, page) => api.get(endpoint, { params: { kind:'history', client_id:clientId, feed, page } }).then(r => r.data.data),
  save: (clientId, configuration) => api.put(endpoint, { client_id:clientId, configuration }),
};
