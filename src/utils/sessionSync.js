const CHANNEL_NAME = 'otelex-auth-session';
const STORAGE_KEY = 'otelex:auth-session-event';
const TAB_ID = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;

let sharedChannel = null;
let eventSequence = 0;

const getChannel = () => {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!sharedChannel) {
    try { sharedChannel = new BroadcastChannel(CHANNEL_NAME); } catch { return null; }
  }
  return sharedChannel;
};

export const publishSessionEvent = (type, payload = {}) => {
  if (typeof window === 'undefined') return;

  const event = {
    id: `${TAB_ID}:${++eventSequence}`,
    type,
    payload,
    source: TAB_ID,
    at: Date.now(),
  };

  try { getChannel()?.postMessage(event); } catch { /* storage fallback below */ }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(event));
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Cross-tab synchronization is best-effort; authentication remains server-enforced.
  }
};

export const subscribeSessionEvents = (callback) => {
  if (typeof window === 'undefined' || typeof callback !== 'function') return () => {};

  const seen = new Set();
  const handleEvent = (event) => {
    if (!event || event.source === TAB_ID) return;
    const key = event.id || `${event.source}:${event.type}:${event.at}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (seen.size > 128) seen.delete(seen.values().next().value);
    callback(event);
  };

  const channel = getChannel();
  const channelHandler = (message) => handleEvent(message.data);
  channel?.addEventListener('message', channelHandler);

  const storageHandler = (event) => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      handleEvent(JSON.parse(event.newValue));
    } catch {
      // Ignore malformed cross-tab events.
    }
  };

  window.addEventListener('storage', storageHandler);

  return () => {
    channel?.removeEventListener('message', channelHandler);
    window.removeEventListener('storage', storageHandler);
  };
};
