// In-memory boundaries; never persist permissions or trust cross-tab messages as grants.
let accessEpoch = 0;
let sessionEpoch = 0;
let accountId = null;
const resets = new Set();
export const currentAccessEpoch = () => accessEpoch;
export const currentSessionEpoch = () => sessionEpoch;
export const currentAccountId = () => accountId;
export const setCurrentAccountId = id => { accountId = id == null ? null : String(id); };
export const isCurrentAccess = epoch => epoch === accessEpoch;
export const staleAccessError = () => Object.assign(new Error('Account or permissions changed. Reload the current data before trying again.'), { code: 'ERR_CANCELED' });
export const assertCurrentAccess = epoch => { if (!isCurrentAccess(epoch)) throw staleAccessError(); };
export function invalidateBusinessAccess({ session = false } = {}) {
  if (session) sessionEpoch++;
  accessEpoch++;
  for (const reset of resets) reset();
  return accessEpoch;
}

// Zustand initializer wrapper (inside persist, where applicable). Each reset creates
// fresh action closures. An old async action cannot write to or read the new store.
export const scopedBusinessState = initializer => (set, get, store) => {
  const makeState = () => {
    const epoch = currentAccessEpoch();
    const scopedSet = (...args) => { if (isCurrentAccess(epoch)) set(...args); };
    const scopedGet = () => { assertCurrentAccess(epoch); return get(); };
    const state = initializer(scopedSet, scopedGet, store, epoch);
    for (const [key, value] of Object.entries(state)) {
      if (typeof value !== 'function') continue;
      state[key] = (...args) => {
        if (!isCurrentAccess(epoch)) return; // old mounted UI/cleanup cannot start work
        return value(...args);
      };
    }
    return state;
  };
  resets.add(() => {
    const previous = get();
    // Notifications own a timer, which cannot be left running across account changes.
    if (previous?.pollInterval != null) clearInterval(previous.pollInterval);
    set(makeState());
  });
  return makeState();
};
