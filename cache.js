const { TTL } = require("./config");

const store = {
  sipongi: new Map(),
  summary: new Map(),
  wfs: new Map(),
  screenshot: new Map(),
};

function get(namespace, key) {
  const s = store[namespace];
  if (!s.has(key)) return null;
  const { value, expiresAt } = s.get(key);
  if (Date.now() > expiresAt) {
    s.delete(key);
    return null;
  }
  return value;
}

function set(namespace, key, value, ttl) {
  store[namespace].set(key, { value, expiresAt: Date.now() + ttl });
}

module.exports = { get, set, TTL, store };
