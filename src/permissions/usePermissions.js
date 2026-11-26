import { create } from 'zustand';
import { useEffect } from 'react';
import api from '../services/api';
import useAuthStore from '../stores/useAuthStore';
import { hasPermissions } from './access';
import { invalidateBusinessAccess } from './accessEpoch';
import { subscribeSessionEvents } from '../utils/sessionSync';

const EMPTY = Object.freeze([]);
export const PERMISSION_POLL_MS = 30000;
let generation = 0;
let pending = null;
const equalKeys = (a, b) => a.length === b.length && a.every((key, i) => key === b[i]);
export const usePermissionStore = create((set, get) => ({
  accountId: null, keys: EMPTY, status: 'idle', error: '', contentVersion: 0,
  reset: () => { generation++; pending = null; set({ accountId: null, keys: EMPTY, status: 'idle', error: '' }); },
  refresh: async (id, { force = false } = {}) => {
    const accountId = String(id);
    if (String(useAuthStore.getState().user?.id) !== accountId) return;
    if (pending?.accountId === accountId) {
      // An explicit save/403 occurring during a poll needs one fresh read AFTER it.
      if (force) pending.followUp = true;
      return pending.promise;
    }
    const version = ++generation;
    if (get().accountId !== accountId || get().status !== 'ready') {
      set({ accountId, keys: EMPTY, status: 'loading', error: '' });
    }
    const promise = (async () => {
      try {
        const response = await api.get('/auth/permissions', { timeout: 10000, skipRetry: true, permissionPoll: true });
        const snapshot = response.data?.data;
        if (version !== generation || String(useAuthStore.getState().user?.id) !== accountId) return;
        if (!snapshot || !Array.isArray(snapshot.permissions) || !snapshot.permissions.every(k => typeof k === 'string')) {
          throw new Error('Invalid permission response');
        }
        if (String(snapshot.user_id) !== accountId) {
          // Shared cookies changed in a different tab. Never apply another account's grants.
          get().reset();
          void useAuthStore.getState().initialize({ force: true });
          return;
        }
        const keys = [...new Set(snapshot.permissions)].sort();
        const current = get();
        const changed = current.status === 'ready' && !equalKeys(current.keys, keys);
        if (changed) invalidateBusinessAccess();
        set({ keys: equalKeys(current.keys, keys) ? current.keys : keys, status: 'ready', error: '',
          contentVersion: current.contentVersion + (changed ? 1 : 0) });
        const auth = useAuthStore.getState();
        if (typeof snapshot.role === 'string' && auth.user?.role !== snapshot.role) {
          auth.updateUserData({ ...auth.user, role: snapshot.role });
        }
      } catch (error) {
        if (version === generation && String(useAuthStore.getState().user?.id) === accountId) {
          const current = get();
          if (current.status === 'ready') invalidateBusinessAccess();
          set({ keys: EMPTY, status: 'error', error: error.response?.data?.message || 'Unable to load your permissions.',
            contentVersion: current.contentVersion + (current.status === 'ready' ? 1 : 0) });
        }
      } finally {
        if (version === generation) {
          const followUp = pending?.followUp;
          pending = null;
          if (followUp && String(useAuthStore.getState().user?.id) === accountId) void get().refresh(id);
        }
      }
    })();
    pending = { accountId, promise, followUp: false };
    return promise;
  },
}));

export function usePermissions() {
  const id = useAuthStore(state => state.user?.id);
  const accountId = usePermissionStore(state => state.accountId);
  const status = usePermissionStore(state => state.status);
  const rawKeys = usePermissionStore(state => state.keys);
  const keys = id != null && String(id) === accountId && status === 'ready' ? rawKeys : EMPTY;
  return { keys, can: required => hasPermissions(keys, required), ready: id != null && String(id) === accountId && status === 'ready' };
}

export function usePermissionBootstrap() {
  const id = useAuthStore(state => state.user?.id);
  const status = useAuthStore(state => state.status);
  useEffect(() => subscribeSessionEvents(event => {
    if (event.type === 'authenticated') void useAuthStore.getState().initialize({ force: true });
    if (event.type === 'permissions_changed') {
      const auth = useAuthStore.getState();
      if (auth.status === 'authenticated') void usePermissionStore.getState().refresh(auth.user.id, { force: true });
    }
  }), []);
  useEffect(() => {
    if (status !== 'authenticated' || id == null) { usePermissionStore.getState().reset(); return; }
    const refresh = () => usePermissionStore.getState().refresh(id);
    const forced = () => usePermissionStore.getState().refresh(id, { force: true });
    const visible = () => { if (document.visibilityState === 'visible') refresh(); };
    refresh();
    const timer = window.setInterval(visible, PERMISSION_POLL_MS);
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('otelex:permissions-changed', forced);
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
      window.removeEventListener('pageshow', refresh);
      window.removeEventListener('otelex:permissions-changed', forced);
      document.removeEventListener('visibilitychange', visible);
      usePermissionStore.getState().reset();
    };
  }, [id, status]);
}
