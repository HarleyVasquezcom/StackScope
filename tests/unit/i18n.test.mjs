import test from 'node:test';
import assert from 'node:assert/strict';
import { boot, makeChrome, page } from './harness.mjs';

const LANGS = ['en', 'es', 'fr', 'pt', 'it', 'de'];

const bootI18n = ({ html = page(''), storage = {}, language = 'en-US', storageThrows = false } = {}) => {
  const chrome = makeChrome({ storage, storageThrows });
  const { window } = boot({ html, scripts: ['i18n.js'], chrome, language });
  return { window, chrome, storage };
};

const tick = () => new Promise((r) => setImmediate(r));

test('every supported language exposes the same key set', () => {
  const { window } = bootI18n();
  const keys = Object.keys(window.__stDict('en')).sort();
  assert.ok(keys.length > 10);
  for (const l of LANGS) assert.deepEqual(Object.keys(window.__stDict(l)).sort(), keys, l);
});

test('__stDict falls back to English for unknown or missing languages', () => {
  const { window } = bootI18n();
  assert.equal(window.__stDict('es').analyze, 'Escanear esta página');
  assert.equal(window.__stDict('xx'), window.__stDict('en'));
  assert.equal(window.__stDict(undefined), window.__stDict('en'));
});

test('__stT translates per language and falls back for unknown keys', () => {
  const { window } = bootI18n();
  assert.equal(window.__stT('analyze', 'de'), 'Diese Seite scannen');
  assert.equal(window.__stT('analyze', 'xx'), 'Scan this page');
  assert.equal(window.__stT('nope', 'de'), 'nope');
  assert.equal(window.__stT('analyze'), 'Scan this page');
});

test('__stT substitutes every occurrence of a placeholder', () => {
  const { window } = bootI18n();
  window.__stDict('en').tpl = '{{a}} and {{a}} then {{b}}';
  assert.equal(window.__stT('tpl', 'en', { a: 1, b: 'x' }), '1 and 1 then x');
  assert.equal(window.__stT('tpl', 'en'), '{{a}} and {{a}} then {{b}}');
});

test('__stT uses the language applied to the document when none is given', async () => {
  const { window } = bootI18n({ storage: { 'st:lang': 'fr' } });
  await window.__stApply(window.document);
  assert.equal(window.__stT('analyze'), 'Analyser cette page');
});

test('__stNow prefers a supported stored language', async () => {
  const { window } = bootI18n({ storage: { 'st:lang': 'it' }, language: 'de-DE' });
  assert.equal(await window.__stNow(), 'it');
});

test('__stNow ignores an unsupported or non-string stored language', async () => {
  assert.equal(await bootI18n({ storage: { 'st:lang': 'jp' }, language: 'pt-BR' }).window.__stNow(), 'pt');
  assert.equal(await bootI18n({ storage: { 'st:lang': 7 }, language: 'es-MX' }).window.__stNow(), 'es');
});

test('__stNow derives the language from the browser locale, then falls back to English', async () => {
  assert.equal(await bootI18n({ language: 'DE-at' }).window.__stNow(), 'de');
  assert.equal(await bootI18n({ language: 'ja-JP' }).window.__stNow(), 'en');
});

test('__stNow survives storage errors', async () => {
  const { window } = bootI18n({ language: 'fr-FR', storageThrows: true });
  assert.equal(await window.__stNow(), 'fr');
});

test('__stApply localizes text, titles and placeholders, and returns the dictionary', async () => {
  const html = page(
    '<title>old</title>',
    '',
    '<p data-i18n="none"></p>'
      + '<span data-i18n-title="evidence">?</span>'
      + '<input data-i18n="analyze">'
      + '<textarea data-i18n="analyze"></textarea>'
      + '<b data-i18n="missingKey">keep</b>',
  );
  const { window } = bootI18n({ html, storage: { 'st:lang': 'es' } });
  const dict = await window.__stApply(window.document);
  const $ = (sel) => window.document.querySelector(sel);
  assert.equal(dict.analyze, 'Escanear esta página');
  assert.equal($('p').textContent, 'No se detectó ninguna tecnología conocida.');
  assert.equal($('span').title, 'evidencia');
  assert.equal($('span').textContent, '?');
  assert.equal($('input').placeholder, 'Escanear esta página');
  assert.equal($('textarea').placeholder, 'Escanear esta página');
  assert.equal($('b').textContent, 'missingKey');
  assert.equal(window.document.title, 'StackScope');
});

test('__stApply defaults to the whole document and tolerates a page without a title', async () => {
  const { window } = bootI18n({ html: page('', '', '<p data-i18n="results"></p>'), storage: { 'st:lang': 'de' } });
  await window.__stApply();
  assert.equal(window.document.querySelector('p').textContent, 'Erkannte Technologien');
});

test('__stApply selects the current language in the language picker', async () => {
  const html = page('', '', '<select data-i18n-lang><option value="en"></option><option value="pt"></option></select>');
  const { window } = bootI18n({ html, storage: { 'st:lang': 'pt' } });
  await window.__stApply(window.document);
  assert.equal(window.document.querySelector('[data-i18n-lang]').value, 'pt');
});

test('changing the language picker persists the choice and re-renders the page', async () => {
  const html = page('', '', '<select data-i18n-lang><option value="en"></option><option value="it"></option></select><p data-i18n="results"></p>');
  const { window, storage } = bootI18n({ html });
  await window.__stApply(window.document);
  assert.equal(window.document.querySelector('p').textContent, 'Detected technologies');

  const sel = window.document.querySelector('[data-i18n-lang]');
  sel.value = 'it';
  sel.dispatchEvent(new window.Event('change'));
  await tick();

  assert.equal(storage['st:lang'], 'it');
  assert.equal(window.document.querySelector('p').textContent, 'Tecnologie rilevate');
});

test('kind labels used by the popup exist in every language', () => {
  const { window } = bootI18n();
  for (const l of LANGS) {
    for (const kind of ['meta', 'script', 'inline', 'attribute']) {
      assert.equal(typeof window.__stDict(l)[kind], 'string', l + '.' + kind);
      assert.ok(window.__stDict(l)[kind].length > 0);
    }
  }
});
