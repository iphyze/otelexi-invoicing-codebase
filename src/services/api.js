import axios from 'axios';
import { currentAccessEpoch, currentSessionEpoch, currentAccountId, staleAccessError } from '../permissions/accessEpoch';
import { publishSessionEvent } from '../utils/sessionSync';

const isPublicRequest = config => String(config?.url || '').startsWith('/public/');
const isAuthRequest = config => String(config?.url || '').startsWith('/auth/');
const isCurrentRequest = config => isPublicRequest(config) || (config?._sessionEpoch === currentSessionEpoch()
  && (isAuthRequest(config) || config?._accessEpoch === currentAccessEpoch()));
const ensureCurrentRequest = config => { if (!isCurrentRequest(config)) throw staleAccessError(); };
const userAccessMutations = new Set(['/users/create', '/users/edit', '/users/delete', '/users/deactivate']);


const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost/otelex-server/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
});

let csrfToken = null;
let refreshPromise = null;
let refreshSessionEpoch = null;
let onSessionExpired = () => {};
let onSessionRefreshed = () => {};

const AUTH_NO_REFRESH_ENDPOINTS = [
  '/auth/csrf',
  '/auth/login',
  '/auth/mfa/verify',
  '/auth/mfa/resend',
  '/auth/device-limit/revoke',
  '/auth/logout',
  '/auth/refresh',
  '/auth/forgot-password',
  '/auth/reset-password',
];

const RETRYABLE_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);
const MAX_FETCH_RETRIES = 2;

const isStateChangingMethod = (method = 'get') =>
  ['post', 'put', 'patch', 'delete'].includes(method.toLowerCase());

const isFetchMethod = (method = 'get') =>
  ['get', 'head'].includes(String(method).toLowerCase());

const sleep = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

const retryDelay = (error, retryNumber) => {
  const retryAfter = error.response?.headers?.['retry-after'];
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, 5000);

    const retryAt = Date.parse(retryAfter);
    if (!Number.isNaN(retryAt)) return Math.min(Math.max(0, retryAt - Date.now()), 5000);
  }

  return Math.min(350 * (2 ** Math.max(0, retryNumber - 1)), 1400);
};

const shouldRetryRequest = (error, config) => {
  if (!config || config.skipRetry || !isFetchMethod(config.method)) return false;
  if (axios.isCancel(error) || error.code === 'ERR_CANCELED') return false;

  const status = error.response?.status;
  if (!status) return true; // network / connection failure
  if (status === 500 && config.skipServerErrorRetry) return false;
  return RETRYABLE_STATUSES.has(status);
};

export const setCsrfToken = (value) => {
  csrfToken = typeof value === 'string' && value.length > 0 ? value : null;
};

export const registerSessionExpiredHandler = (handler) => {
  onSessionExpired = typeof handler === 'function' ? handler : () => {};
};

export const registerSessionRefreshedHandler = (handler) => {
  onSessionRefreshed = typeof handler === 'function' ? handler : () => {};
};

export const initialiseCsrfToken = async () => {
  const response = await api.get('/auth/csrf', {
    skipAuthRefresh: true,
    skipRetry: false,
  });
  setCsrfToken(response.data?.data?.csrf_token);
  return csrfToken;
};

api.interceptors.request.use((config) => {
  config._sessionEpoch ??= currentSessionEpoch();
  config._accessEpoch ??= currentAccessEpoch();
  ensureCurrentRequest(config);
  // The header is an identity consistency assertion, never an authorization grant.
  // Bootstrap/session checks intentionally discover the actual current cookie account.
  const accountId = currentAccountId();
  if (accountId != null && !isPublicRequest(config) && !['/auth/session', '/auth/csrf', '/auth/login', '/auth/mfa/verify', '/auth/mfa/resend', '/auth/device-limit/revoke', '/auth/forgot-password', '/auth/reset-password'].includes(config.url)) {
    config.headers['X-Otelex-Account'] = accountId;
  }
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    // Let the browser generate the multipart boundary for PDF/logo uploads.
    if (typeof config.headers?.delete === 'function') {
      config.headers.delete('Content-Type');
    } else if (config.headers) {
      delete config.headers['Content-Type'];
    }
  }

  if (isStateChangingMethod(config.method) && csrfToken) {
    config.headers['X-CSRF-Token'] = csrfToken;
  }

  return config;
}, error => { throw error; }, { synchronous: true });

api.interceptors.response.use(
  (response) => {
    ensureCurrentRequest(response.config);
    // Business mutations may create backend notifications. Let the authenticated
    // shell refresh the notification state immediately rather than waiting for
    // the next poll interval.
    const method = response.config?.method || 'get';
    const requestUrl = response.config?.url || '';
    const shouldSignalActivity = isStateChangingMethod(method)
      && !requestUrl.includes('/notifications/mark-read')
      && !requestUrl.includes('/auth/');

    if (shouldSignalActivity && typeof window !== 'undefined') {
      if (userAccessMutations.has(requestUrl) && response.data?.status === 'success') {
        window.dispatchEvent(new CustomEvent('otelex:permissions-changed'));
        publishSessionEvent('permissions_changed');
      }
      window.dispatchEvent(new CustomEvent('otelex:activity-completed'));
    }

    return response;
  },
  async (error) => {
    const originalRequest = error.config || {};
    if (originalRequest._sessionEpoch != null && !isCurrentRequest(originalRequest)) return Promise.reject(staleAccessError());
    if (error.code === 'ERR_CANCELED') return Promise.reject(error);
    const requestUrl = originalRequest.url || '';
    const silentBootstrap = Boolean(originalRequest.authBootstrap);
    if (error.response?.status === 409 && error.response?.data?.reason === 'account_changed') {
      onSessionExpired({ reason: 'account_changed' }); // revalidate, do not sign out the other account
      return Promise.reject(error);
    }
    const shouldSkipRefresh = originalRequest.skipAuthRefresh
      || AUTH_NO_REFRESH_ENDPOINTS.some((endpoint) => requestUrl.includes(endpoint));

    // CSRF token may have rotated. Refresh it once and replay the original
    // state-changing request. This is separate from ordinary GET retry logic.
    if (error.response?.status === 419 && !originalRequest._csrfRetry && !requestUrl.includes('/auth/csrf')) {
      originalRequest._csrfRetry = true;
      try {
        await initialiseCsrfToken();
        ensureCurrentRequest(originalRequest);
        return api(originalRequest);
      } catch (csrfError) {
        if (!isCurrentRequest(originalRequest)) return Promise.reject(staleAccessError());
        setCsrfToken(null);
        if (!silentBootstrap) onSessionExpired();
        return Promise.reject(csrfError);
      }
    }

    if (error.response?.status === 403 && !isPublicRequest(originalRequest) && !requestUrl.includes('/auth/') && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('otelex:permissions-changed'));
    }

    const sessionReason = error.response?.data?.reason;
    const terminalSessionReasons = [
      'idle_timeout',
      'absolute_timeout',
      'deactivated',
      'security_change',
      'device_mismatch',
      'revoked',
    ];

    if (error.response?.status === 401 && terminalSessionReasons.includes(sessionReason)) {
      setCsrfToken(null);
      if (!silentBootstrap) {
        onSessionExpired({
          reason: sessionReason,
          message: error.response?.data?.message || null,
        });
      }
      return Promise.reject(error);
    }

    // Try the refresh-token flow once for protected requests. A failed bootstrap
    // refresh is intentionally silent so a genuine guest never sees a false
    // "Session expired" warning on first load.
    if (error.response?.status === 401 && !originalRequest._retry && !shouldSkipRefresh) {
      originalRequest._retry = true;

      try {
        if (!refreshPromise || refreshSessionEpoch !== currentSessionEpoch()) {
          const sessionEpoch = currentSessionEpoch();
          refreshSessionEpoch = sessionEpoch;
          const refresh = async () => {
            if (sessionEpoch !== currentSessionEpoch()) throw staleAccessError();
            // Another tab may have already rotated the shared HttpOnly cookies.
            // Recheck under a browser-wide lock before rotating them again.
            if (typeof navigator !== 'undefined' && navigator.locks?.request) {
              try {
                const session = await api.get('/auth/session', { skipAuthRefresh: true, skipRetry: true, authBootstrap: true, timeout: 10000 });
                const data = session.data?.data;
                if (data?.authenticated && data.user) {
                  await initialiseCsrfToken();
                  if (sessionEpoch !== currentSessionEpoch()) throw staleAccessError();
                  onSessionRefreshed(data.user, data.session_policy);
                  return session;
                }
              } catch (error) {
                if (error.response?.status !== 401) throw error;
                if (terminalSessionReasons.includes(error.response?.data?.reason)) throw error;
              }
            }
            if (sessionEpoch !== currentSessionEpoch()) throw staleAccessError();
            await initialiseCsrfToken(); // CSRF cookie can be rotated in another tab
            if (sessionEpoch !== currentSessionEpoch()) throw staleAccessError();
            const response = await api.post('/auth/refresh', {}, {
              skipAuthRefresh: true, skipRetry: true, timeout: 15000,
            });
            if (sessionEpoch !== currentSessionEpoch()) throw staleAccessError();
            const data = response.data?.data || {};
            setCsrfToken(data.csrf_token);
            if (data.user) onSessionRefreshed(data.user, data.session_policy);
            return response;
          };
          const promise = (typeof navigator !== 'undefined' && navigator.locks?.request
            ? navigator.locks.request('otelex-auth-refresh', refresh) : refresh());
          refreshPromise = promise.finally(() => { if (refreshPromise === pendingRefresh) refreshPromise = null; });
          const pendingRefresh = refreshPromise;
        }
        await refreshPromise;
        ensureCurrentRequest(originalRequest);
        return api(originalRequest);
      } catch (refreshError) {
        if (!isCurrentRequest(originalRequest)) return Promise.reject(staleAccessError());
        setCsrfToken(null);
        const transientPassiveFailure = originalRequest.permissionPoll && ![401, 403].includes(refreshError.response?.status);
        if (!silentBootstrap && !transientPassiveFailure) {
          onSessionExpired({
            reason: refreshError.response?.data?.reason || 'session_expired',
            message: refreshError.response?.data?.message || null,
          });
        }
        return Promise.reject(refreshError);
      }
    }

    // Safe retries apply only to GET/HEAD reads and only for transient failures.
    // Mutations are deliberately excluded to avoid duplicate invoices/payments.
    if (shouldRetryRequest(error, originalRequest)) {
      const currentRetry = Number(originalRequest._fetchRetryCount || 0);
      if (currentRetry < MAX_FETCH_RETRIES) {
        const nextRetry = currentRetry + 1;
        originalRequest._fetchRetryCount = nextRetry;
        await sleep(retryDelay(error, nextRetry));
        ensureCurrentRequest(originalRequest);
        return api(originalRequest);
      }
    }

    return Promise.reject(error);
  }
);

export default api;
