/**
 * @file Zero-build Vanilla JS helpers: read-only retrying fetch, EventBus and StateStore.
 */
import { createLogger } from "./logger.js";

const logger = createLogger("api_client");

/**
 * Show or hide the offline banner when the local server stops responding.
 * @param {boolean} show True to display `#offlineBanner`.
 * @returns {void}
 */
export function setOfflineBanner(show) {
  let bar = document.getElementById("offlineBanner");
  if (!bar && show) {
    bar = document.createElement("div");
    bar.id = "offlineBanner";
    bar.className = "offline-banner";
    bar.setAttribute("role", "alert");
    bar.textContent = "本機伺服器沒有回應，請確認服務是否啟動後重新整理。";
    document.body.appendChild(bar);
  }
  if (bar) bar.style.display = show ? "flex" : "none";
}

/**
 * Fetch wrapper that retries GET once after 800ms on network failure, while never retrying writes.
 * @param {RequestInfo|URL} input Request URL or object.
 * @param {RequestInit} [init={}] Fetch init options.
 * @returns {Promise<Response>} HTTP response.
 */
export async function apiFetch(input, init = {}) {
  const method = String(init.method || "GET").toUpperCase();
  try {
    const res = await fetch(input, init);
    setOfflineBanner(false);
    return res;
  } catch (err) {
    if (err && err.name === "AbortError") throw err;
    if (method === "GET") {
      await new Promise((resolve) => setTimeout(resolve, 800));
      try {
        const retry = await fetch(input, init);
        setOfflineBanner(false);
        return retry;
      } catch (retryErr) {
        logger.warn("GET retry failed", retryErr);
      }
    }
    setOfflineBanner(true);
    throw err;
  }
}

/**
 * Create a lightweight publish/subscribe EventBus to decouple modular UI scripts.
 * @returns {{on: Function, off: Function, emit: Function}} Frozen bus interface.
 */
export function createEventBus() {
  const listeners = new Map();
  return Object.freeze({
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
    },
    off(event, fn) {
      listeners.get(event)?.delete(fn);
    },
    emit(event, payload) {
      for (const fn of listeners.get(event) || []) {
        try { fn(payload); } catch (err) { logger.error("bus handler error", err); }
      }
    },
  });
}

/**
 * Create a shallow UI state store backed by an EventBus.
 * @param {Record<string, unknown>} [initialState={}] Initial shallow state fields.
 * @param {{emit: Function}} [bus=createEventBus()] Event bus emitting `store:changed`.
 * @returns {{state: Record<string, unknown>, patch: Function}} Store object.
 */
export function createStateStore(initialState = {}, bus = createEventBus()) {
  const state = { ...initialState };
  return {
    state,
    patch(next) {
      Object.assign(state, next || {});
      bus.emit("store:changed", state);
    },
  };
}
