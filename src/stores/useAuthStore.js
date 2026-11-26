import { create } from 'zustand';
import api, {
  initialiseCsrfToken,
  registerSessionExpiredHandler,
  registerSessionRefreshedHandler,
  setCsrfToken,
} from '../services/api';
import useToastStore from './useToastStore';
import { publishSessionEvent } from '../utils/sessionSync';
import { currentSessionEpoch, invalidateBusinessAccess, setCurrentAccountId } from '../permissions/accessEpoch';

let initializationPromise = null;
let initializationId = 0;

const DEFAULT_SESSION_POLICY = {
  idle_timeout_seconds: 600,
  idle_warning_seconds: 60,
  absolute_timeout_seconds: 43200,
  heartbeat_interval_seconds: 60,
  max_active_sessions: 2,
};

const normalizeSessionPolicy = (policy) => ({
  ...DEFAULT_SESSION_POLICY,
  ...(policy || {}),
});

const notifySessionEnd = (reason, message) => {
  if (!reason) return;

  const fallbackMessages = {
    idle_timeout: 'You were signed out after 10 minutes of inactivity.',
    absolute_timeout: 'Your session reached its maximum duration. Please sign in again.',
    deactivated: 'Your account is unavailable. Please contact the administrator.',
    security_change: 'Your session changed for security reasons. Please sign in again.',
    device_mismatch: 'This session is no longer valid on this device. Please sign in again.',
    revoked: 'This device session was signed out. Please sign in again.',
  };

  const resolvedMessage = message || fallbackMessages[reason];
  if (resolvedMessage) {
    useToastStore.getState().showToast(resolvedMessage, 'warning');
  }
};

const useAuthStore = create((set, get) => ({
  user: null,
  status: 'checking',
  initialized: false,
  sessionPolicy: DEFAULT_SESSION_POLICY,

  initialize: async ({ force = false } = {}) => {
    if (initializationPromise && !force) return initializationPromise;
    if (get().initialized && !force) return;
    const requestId = ++initializationId;

    // Remove the legacy persisted JWT left by earlier releases.
    try { localStorage.removeItem('auth-storage'); } catch { /* storage may be disabled */ }
    set({ status: 'checking', user: null });
    const epoch = currentSessionEpoch();
    const isCurrent = () => requestId === initializationId && epoch === currentSessionEpoch();
    const task = (async () => {
      try {
        await initialiseCsrfToken();
        if (!isCurrent()) return;
        const response = await api.get('/auth/session', { authBootstrap: true });
        if (!isCurrent()) return;
        const data = response.data?.data || {};
        const authenticated = data.authenticated !== false && Boolean(data.user);

        set({
          user: authenticated ? data.user : null,
          status: authenticated ? 'authenticated' : 'guest',
          initialized: true,
          sessionPolicy: authenticated
            ? normalizeSessionPolicy(data.session_policy)
            : DEFAULT_SESSION_POLICY,
        });
      } catch {
        if (!isCurrent()) return;
        // Bootstrap is intentionally silent. A first-time visitor or a browser
        // whose old refresh cookie has expired should simply land as a guest.
        set({
          user: null,
          status: 'guest',
          initialized: true,
          sessionPolicy: DEFAULT_SESSION_POLICY,
        });
      }
    })();
    initializationPromise = task;
    try { await task; } finally { if (initializationPromise === task) initializationPromise = null; }
  },

  login: async (email, password) => {
    try {
      const response = await api.post('/auth/login', { email, password }, { skipAuthRefresh: true });
      const data = response.data?.data || {};

      if (response.data?.status === 'success' && data.user) {
        setCsrfToken(data.csrf_token);
        set({
          user: data.user,
          status: 'authenticated',
          initialized: true,
          sessionPolicy: normalizeSessionPolicy(data.session_policy),
        });
        publishSessionEvent('authenticated');
        return { success: true };
      }

      if (response.data?.reason === 'mfa_required') {
        return {
          success: false,
          mfaRequired: true,
          message: response.data?.message,
          mfaChallenge: data.mfa_challenge || null,
          maskedEmail: data.masked_email || '',
          expiresIn: Number(data.expires_in) || 600,
          resendAfter: Number(data.resend_after) || 60,
          maxAttempts: Number(data.max_attempts) || 5,
        };
      }

      return { success: false, error: 'Invalid credentials.' };
    } catch (error) {
      const payload = error.response?.data || {};
      if (error.response?.status === 409 && payload.reason === 'device_limit_reached') {
        return {
          success: false,
          deviceLimit: true,
          error: payload.message,
          loginChallenge: payload.data?.login_challenge || null,
          maxDevices: payload.data?.max_devices || 2,
          sessions: payload.data?.sessions || [],
        };
      }

      return {
        success: false,
        error: payload.message || 'Login failed. Please try again.',
      };
    }
  },

  verifyEmailMfa: async (mfaChallenge, code) => {
    try {
      const response = await api.post('/auth/mfa/verify', {
        mfa_challenge: mfaChallenge,
        code,
      }, { skipAuthRefresh: true });
      const data = response.data?.data || {};

      if (response.data?.status === 'success' && data.user) {
        setCsrfToken(data.csrf_token);
        set({
          user: data.user,
          status: 'authenticated',
          initialized: true,
          sessionPolicy: normalizeSessionPolicy(data.session_policy),
        });
        publishSessionEvent('authenticated');
        return { success: true };
      }

      return { success: false, error: 'Unable to verify the sign-in code.' };
    } catch (error) {
      const payload = error.response?.data || {};
      if (error.response?.status === 409 && payload.reason === 'device_limit_reached') {
        return {
          success: false,
          deviceLimit: true,
          error: payload.message,
          loginChallenge: payload.data?.login_challenge || null,
          maxDevices: payload.data?.max_devices || 2,
          sessions: payload.data?.sessions || [],
        };
      }

      return {
        success: false,
        error: payload.message || 'Unable to verify the sign-in code.',
        verificationFailed: ['mfa_verification_failed'].includes(payload.reason),
      };
    }
  },

  resendEmailMfa: async (mfaChallenge) => {
    try {
      const response = await api.post('/auth/mfa/resend', {
        mfa_challenge: mfaChallenge,
      }, { skipAuthRefresh: true });
      const data = response.data?.data || {};
      return {
        success: true,
        message: response.data?.message,
        maskedEmail: data.masked_email || '',
        expiresIn: Number(data.expires_in) || 600,
        resendAfter: Number(data.resend_after) || 60,
      };
    } catch (error) {
      return {
        success: false,
        error: error.response?.data?.message || 'Unable to resend the verification code.',
      };
    }
  },

  replaceDeviceForLogin: async (loginChallenge, sessionKey) => {
    try {
      const response = await api.post('/auth/device-limit/revoke', {
        login_challenge: loginChallenge,
        session_key: sessionKey,
      }, { skipAuthRefresh: true });
      const data = response.data?.data || {};

      if (response.data?.status === 'success' && data.user) {
        setCsrfToken(data.csrf_token);
        set({
          user: data.user,
          status: 'authenticated',
          initialized: true,
          sessionPolicy: normalizeSessionPolicy(data.session_policy),
        });
        publishSessionEvent('authenticated');
        return { success: true };
      }

      return { success: false, error: 'Unable to complete sign in.' };
    } catch (error) {
      const payload = error.response?.data || {};
      if (error.response?.status === 409 && payload.reason === 'device_limit_reached') {
        return {
          success: false,
          deviceLimit: true,
          error: payload.message,
          loginChallenge: payload.data?.login_challenge || loginChallenge,
          maxDevices: payload.data?.max_devices || 2,
          sessions: payload.data?.sessions || [],
        };
      }

      return {
        success: false,
        error: payload.message || 'Unable to complete sign in.',
      };
    }
  },

  logout: async ({ callApi = true, reason = null, message = null, broadcast = true } = {}) => {
    const accountId = get().user?.id;
    const epoch = currentSessionEpoch();
    if (callApi) {
      try {
        await api.post('/auth/logout', {}, { skipAuthRefresh: true });
      } catch (error) {
        if (error.response?.data?.reason === 'account_changed' || epoch !== currentSessionEpoch()) return;
        // Clear local UI state even when the server session already expired.
      }
    }

    if (epoch !== currentSessionEpoch()) return;
    setCsrfToken(null);
    set({
      user: null,
      status: 'guest',
      initialized: true,
      sessionPolicy: DEFAULT_SESSION_POLICY,
    });

    notifySessionEnd(reason, message);
    if (broadcast) publishSessionEvent('signed_out', { reason, message, accountId });
  },

  clearSession: ({ reason = null, message = null, broadcast = true } = {}) => {
    const accountId = get().user?.id;
    setCsrfToken(null);
    set({
      user: null,
      status: 'guest',
      initialized: true,
      sessionPolicy: DEFAULT_SESSION_POLICY,
    });

    notifySessionEnd(reason, message);
    if (broadcast) publishSessionEvent('signed_out', { reason, message, accountId });
  },

  updateUserData: (user, sessionPolicy = null) => {
    if (!user) return;
    set((state) => ({
      user,
      sessionPolicy: sessionPolicy
        ? normalizeSessionPolicy(sessionPolicy)
        : state.sessionPolicy,
    }));
  },

  isAuthenticated: () => get().status === 'authenticated' && Boolean(get().user),
}));

// Clear business state synchronously before React paints a different account.
useAuthStore.subscribe((next, previous) => {
  if (next.user?.id !== previous.user?.id || (['guest', 'checking'].includes(next.status) && next.status !== previous.status)) {
    setCurrentAccountId(next.user?.id);
    invalidateBusinessAccess({ session: true });
  }
});

registerSessionExpiredHandler(({ reason = null, message = null } = {}) => {
  if (reason === 'account_changed') {
    void useAuthStore.getState().initialize({ force: true });
    return;
  }
  useAuthStore.getState().clearSession({ reason, message });
});

registerSessionRefreshedHandler((user, sessionPolicy) => {
  const state = useAuthStore.getState();
  if (state.status !== 'authenticated') return; // initialize owns bootstrap identity
  if (String(state.user?.id) !== String(user?.id)) {
    void state.initialize({ force: true });
    return;
  }
  state.updateUserData(user, sessionPolicy);
});

export default useAuthStore;
