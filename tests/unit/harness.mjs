import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Copies a value out of the jsdom realm so assert.deepEqual sees plain Node objects. */
export const plain = (v) => JSON.parse(JSON.stringify(v));

export const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

/** In-memory stand-in for the slice of chrome.* the extension scripts touch. */
export function makeChrome({ storage = {}, tabs = [], sendMessage, storageThrows = false } = {}) {
  const listeners = [];
  return {
    listeners,
    runtime: {
      onMessage: {
        addListener: (fn) => listeners.push(fn),
      },
    },
    storage: {
      local: {
        get: async (key) => {
          if (storageThrows) throw new Error('storage unavailable');
          if (key === null || key === undefined) return { ...storage };
          if (typeof key === 'string') return key in storage ? { [key]: storage[key] } : {};
          return Object.fromEntries(Object.keys(key).map((k) => [k, k in storage ? storage[k] : key[k]]));
        },
        set: async (obj) => {
          if (storageThrows) throw new Error('storage unavailable');
          Object.assign(storage, obj);
        },
        clear: async () => {
          for (const k of Object.keys(storage)) delete storage[k];
        },
      },
    },
    tabs: {
      query: async () => tabs,
      sendMessage: async (id, msg) => (sendMessage ? sendMessage(id, msg) : { result: { found: [], count: 0 } }),
    },
  };
}

/**
 * Boots a jsdom window with the given HTML, installs a chrome mock, and evaluates
 * the extension scripts as classic scripts (so their function declarations land on window).
 */
export function boot({ html = '<!doctype html><html><head></head><body></body></html>', scripts = [], chrome = makeChrome(), url = 'http://127.0.0.1/site.html', language = 'en-US' } = {}) {
  const dom = new JSDOM(html, { url, pretendToBeVisual: true, runScripts: 'outside-only' });
  const { window } = dom;
  window.chrome = chrome;
  Object.defineProperty(window.navigator, 'language', { value: language, configurable: true });
  const context = dom.getInternalVMContext();
  window.__stRun = (rel) => new vm.Script(read(rel), { filename: path.join(ROOT, rel) }).runInContext(context);
  for (const rel of scripts) window.__stRun(rel);
  return { dom, window, chrome };
}

/** Sends a chrome.runtime message to every listener content.js registered. */
export function dispatchMessage(chrome, msg) {
  const responses = [];
  for (const fn of chrome.listeners) fn(msg, {}, (r) => responses.push(plain(r)));
  return responses;
}

export const page = (head = '', bodyAttrs = '', body = '') =>
  '<!doctype html><html lang="en" ' + bodyAttrs + '><head>' + head + '</head><body>' + body + '</body></html>';
