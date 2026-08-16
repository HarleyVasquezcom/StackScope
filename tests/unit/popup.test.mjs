import test from 'node:test';
import assert from 'node:assert/strict';
import { boot, makeChrome, plain, read } from './harness.mjs';

const tick = () => new Promise((r) => setImmediate(r));

const RESULT = {
  result: {
    count: 3,
    found: [
      { name: 'Gatsby', kind: 'meta', slug: 'gatsby', confidence: 1.0, evidence: 'meta[name=generator] content="Gatsby 5"' },
      { name: 'jQuery', kind: 'script', slug: 'jquery', confidence: 0.85, evidence: 'script[src] /jquery.js' },
      { name: 'data-theme', kind: 'attribute', slug: 'data-theme', confidence: 0.45, evidence: 'documentElement.dataset.theme="dark"' },
    ],
  },
};

/** Boots popup.html with i18n.js + popup.js, as Chrome would. */
async function bootPopup({ storage = { 'st:lang': 'en' }, tabs = [{ id: 7 }], sendMessage, clipboard = 'ok' } = {}) {
  const chrome = makeChrome({ storage, tabs, sendMessage });
  const copied = [];
  const { window } = boot({
    html: read('popup.html'),
    scripts: [],
    chrome,
    url: 'chrome-extension://stackscope/popup.html',
  });
  Object.defineProperty(window.navigator, 'clipboard', {
    configurable: true,
    value: {
      writeText: async (t) => {
        if (clipboard.startsWith('reject')) throw new Error('denied');
        copied.push(t);
      },
    },
  });
  window.document.execCommand = (cmd) => {
    if (clipboard.endsWith('exec-throws')) throw new Error('no execCommand');
    if (cmd === 'copy') copied.push(window.document.querySelector('textarea').value);
    return !clipboard.endsWith('exec-fails');
  };
  window.__stRun('i18n.js');
  window.__stRun('popup.js');
  await tick();
  return { window, chrome, copied, $: (id) => window.document.getElementById(id) };
}

const items = (window) => Array.from(window.document.querySelectorAll('#list li'));

test('confidence dots are bucketed high / medium / low', async () => {
  const { window } = await bootPopup();
  const cls = (conf) => /class="([a-z]+)"/.exec(window.dot(conf))[1];
  assert.equal(cls(1.0), 'hi');
  assert.equal(cls(0.9), 'hi');
  assert.equal(cls(0.85), 'mid');
  assert.equal(cls(0.5), 'mid');
  assert.equal(cls(0.45), 'low');
  assert.equal(cls(0), 'low');
});

test('copyText writes through the clipboard API when it is available', async () => {
  const { window, copied } = await bootPopup();
  assert.equal(await window.copyText('hello'), true);
  assert.deepEqual(copied, ['hello']);
});

test('copyText falls back to a detached textarea when the clipboard API rejects', async () => {
  const { window, copied } = await bootPopup({ clipboard: 'reject' });
  assert.equal(await window.copyText('fallback'), true);
  assert.deepEqual(copied, ['fallback']);
  assert.equal(window.document.querySelector('textarea'), null, 'textarea is removed again');
});

test('copyText reports failure when the fallback also fails', async () => {
  assert.equal(await (await bootPopup({ clipboard: 'reject+exec-fails' })).window.copyText('x'), false);
  assert.equal(await (await bootPopup({ clipboard: 'reject+exec-throws' })).window.copyText('x'), false);
});

test('renderResult lists every technology with kind label, percentage and evidence', async () => {
  const { window, $ } = await bootPopup();
  window.renderResult(RESULT);
  const lis = items(window);
  assert.equal(lis.length, 3);
  assert.match(lis[0].querySelector('.name').textContent, /Gatsby$/);
  assert.equal(lis[0].querySelector('.kind').textContent, 'meta generator');
  assert.equal(lis[0].querySelector('.conf').textContent, '100%');
  assert.equal(lis[0].querySelector('.conf').title, 'evidence: meta[name=generator] content="Gatsby 5"');
  assert.equal(lis[0].querySelector('[data-st-dot]').className, 'hi');
  assert.equal(lis[1].querySelector('.conf').textContent, '85%');
  assert.equal(lis[1].querySelector('[data-st-dot]').className, 'mid');
  assert.equal(lis[2].querySelector('.kind').textContent, 'data-* attribute');
  assert.equal(lis[2].querySelector('.conf').textContent, '45%');
  assert.equal($('results').style.display, 'block');
});

test('renderResult shows a localized empty state and replaces earlier output', async () => {
  const { window } = await bootPopup({ storage: { 'st:lang': 'es' } });
  window.renderResult(RESULT);
  window.renderResult({ result: { count: 0, found: [] } });
  const lis = items(window);
  assert.equal(lis.length, 1);
  assert.equal(lis[0].className, 'empty');
  assert.equal(lis[0].textContent, 'No se detectó ninguna tecnología conocida.');
});

test('scanning renders the content script result and records it for export', async () => {
  const sent = [];
  const { window, $ } = await bootPopup({
    sendMessage: (id, msg) => {
      sent.push([id, msg]);
      return RESULT;
    },
  });
  $('goBtn').click();
  await tick();
  await tick();
  assert.deepEqual(plain(sent), [[7, { type: 'st:scan' }]]);
  assert.equal(items(window).length, 3);
  assert.equal(window.__lastResult.result.count, 3);
  assert.equal($('status').textContent, '');
  assert.equal($('goBtn').disabled, false);
  assert.equal($('goBtn').textContent, 'Scan this page');
});

test('scanning without an addressable tab asks the user for a local page', async () => {
  const { window, $ } = await bootPopup({ tabs: [] });
  await window.runScan();
  assert.equal($('status').textContent, 'Open a local page first (http://127.0.0.1) and scan it there.');
  assert.equal($('results').style.display, 'none');
  assert.equal($('goBtn').disabled, false);
});

test('an error reported by the content script is surfaced in the status line', async () => {
  const { window, $ } = await bootPopup({ sendMessage: () => ({ error: 'boom' }) });
  await window.runScan();
  assert.equal($('status').textContent, 'boom');
  assert.equal($('results').style.display, 'none');
});

test('an unusable response is surfaced as a generic error', async () => {
  const { window, $ } = await bootPopup({ sendMessage: () => ({}) });
  await window.runScan();
  assert.equal($('status').textContent, 'st:error');
});

test('a messaging failure (no content script on the page) is surfaced', async () => {
  const { window, $ } = await bootPopup({
    sendMessage: () => {
      throw new Error('Could not establish connection.');
    },
  });
  await window.runScan();
  assert.equal($('status').textContent, 'Could not establish connection.');
  assert.equal($('goBtn').disabled, false);
});

test('export copies the scan result as pretty JSON and confirms on the button', async () => {
  const { window, $, copied } = await bootPopup({ sendMessage: () => RESULT });
  await window.runScan();
  $('exportBtn').click();
  await tick();
  await tick();
  assert.equal(copied.length, 1);
  assert.deepEqual(JSON.parse(copied[0]).found.map((x) => x.name), ['Gatsby', 'jQuery', 'data-theme']);
  assert.equal(copied[0], JSON.stringify(RESULT.result, null, 2));
  assert.equal($('exportBtn').textContent, '\u2713');
});

test('export marks failure when copying is impossible', async () => {
  const { window, $ } = await bootPopup({ sendMessage: () => RESULT, clipboard: 'reject+exec-fails' });
  await window.runScan();
  $('exportBtn').click();
  await tick();
  await tick();
  assert.equal($('exportBtn').textContent, '!');
});

test('export does nothing before a scan has produced a result', async () => {
  const { $, copied } = await bootPopup();
  $('exportBtn').click();
  await tick();
  assert.deepEqual(copied, []);
  assert.equal($('exportBtn').textContent, 'Copy JSON');
});

test('the popup localizes its chrome on load from stored language', async () => {
  const { window, $ } = await bootPopup({ storage: { 'st:lang': 'fr' } });
  assert.equal($('goBtn').textContent, 'Analyser cette page');
  assert.equal(window.document.querySelector('[data-i18n="tagline"]').textContent, 'détecteur de technologies local — signatures dans le DOM');
  assert.equal(window.document.querySelector('[data-i18n-lang]').value, 'fr');
});
