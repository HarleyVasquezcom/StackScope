import test from 'node:test';
import assert from 'node:assert/strict';
import { boot, dispatchMessage, page, plain } from './harness.mjs';

const scan = (html) => {
  const { window } = boot({ html, scripts: ['content.js'] });
  return { result: plain(window.__stScan()), window };
};

const names = (found) => found.map((x) => x.name);
const byName = (found, name) => found.find((x) => x.name === name);

test('meta generator matches a known signature at confidence 1.0', () => {
  const { result } = scan(page('<meta name="generator" content="WordPress 6.5">'));
  assert.deepEqual(names(result.found), ['WordPress']);
  assert.equal(result.count, 1);
  const hit = result.found[0];
  assert.equal(hit.kind, 'meta');
  assert.equal(hit.confidence, 1.0);
  assert.equal(hit.slug, 'wordpress');
  assert.equal(hit.evidence, 'meta[name=generator] content="WordPress 6.5"');
});

test('meta generator slug strips non-alphanumerics and edge dashes', () => {
  const { result } = scan(page('<meta name="generator" content="Next.js 14">'));
  assert.equal(byName(result.found, 'Next.js').slug, 'next-js');
});

test('a single generator string can match several signatures', () => {
  const { result } = scan(page('<meta name="generator" content="Hugo 0.1 with Jekyll import">'));
  assert.deepEqual(names(result.found).sort(), ['Hugo', 'Jekyll']);
});

test('meta generator with blank or whitespace-only content is ignored', () => {
  assert.equal(scan(page('<meta name="generator" content="   ">')).result.count, 0);
  assert.equal(scan(page('<meta name="generator">')).result.count, 0);
});

test('generator content is matched word-bounded for Hugo', () => {
  assert.equal(scan(page('<meta name="generator" content="Hugonaut">')).result.count, 0);
});

test('script src substrings are detected with their own confidences', () => {
  const { result } = scan(page('<script src="/vendor/jquery-3.7.0.min.js"></script><script src="/vendor/lodash.js"></script>'));
  assert.equal(byName(result.found, 'jQuery').confidence, 0.85);
  assert.equal(byName(result.found, 'jQuery').kind, 'script');
  assert.equal(byName(result.found, 'jQuery').evidence, 'script[src] /vendor/jquery-3.7.0.min.js');
  assert.equal(byName(result.found, 'Lodash').confidence, 0.7);
});

test('each script signature is reported once even across several tags', () => {
  const { result } = scan(page('<script src="/a/react.js"></script><script src="/b/react-dom.js"></script>'));
  assert.deepEqual(names(result.found), ['React']);
});

test('scripts without src are not matched as script signatures', () => {
  const { result } = scan(page('<script>var reactish = 1;</script>'));
  assert.equal(result.count, 0);
});

test('inline markers are detected with their marker confidences', () => {
  const { result } = scan(page('<script>window.__NEXT_DATA__={};</script><script>window.dataLayer=[];</script><script>createApp({});</script>'));
  assert.equal(byName(result.found, 'Next.js').confidence, 0.9);
  assert.equal(byName(result.found, 'Next.js').kind, 'inline');
  assert.equal(byName(result.found, 'Next.js').evidence, 'inline script marker');
  assert.equal(byName(result.found, 'GTM').confidence, 0.65);
  assert.equal(byName(result.found, 'Vue').confidence, 0.75);
});

test('empty inline scripts are skipped', () => {
  assert.equal(scan(page('<script></script>')).result.count, 0);
});

test('a technology already found via meta is not duplicated by an inline marker', () => {
  const { result } = scan(page('<meta name="generator" content="Next.js 14"><script>window.__NEXT_DATA__={};</script>'));
  assert.deepEqual(names(result.found), ['Next.js']);
  assert.equal(result.found[0].confidence, 1.0);
  assert.equal(result.found[0].kind, 'meta');
});

test('script matches win over inline matches for the same technology', () => {
  const { result } = scan(page('<script src="/vue.js"></script><script>new Vue({});</script>'));
  assert.deepEqual(names(result.found), ['Vue']);
  assert.equal(result.found[0].kind, 'script');
  assert.equal(result.found[0].confidence, 0.85);
});

test('documentElement data-* attributes are reported at 0.45', () => {
  const { result } = scan(page('', 'data-theme="dark" data-framework="astro"'));
  assert.deepEqual(names(result.found), ['data-framework', 'data-theme']);
  const hit = byName(result.found, 'data-theme');
  assert.equal(hit.kind, 'attribute');
  assert.equal(hit.confidence, 0.45);
  assert.equal(hit.slug, 'data-theme');
  assert.equal(hit.evidence, 'documentElement.dataset.theme="dark"');
});

test('camelCased dataset keys keep their dataset spelling in the slug', () => {
  const { result } = scan(page('', 'data-app-name="shop"'));
  assert.deepEqual(names(result.found), ['data-appName']);
});

test('results are sorted by confidence, then by name', () => {
  const { result } = scan(page(
    '<meta name="generator" content="Gatsby 5">'
      + '<script src="/react.js"></script><script src="/angular.js"></script>'
      + '<script>window.dataLayer=[];</script>',
    'data-theme="dark"',
  ));
  assert.deepEqual(names(result.found), ['Gatsby', 'Angular', 'React', 'GTM', 'data-theme']);
  assert.equal(result.count, result.found.length);
  assert.ok(result.found.every((x) => x.confidence >= 0 && x.confidence <= 1));
});

test('a page with no signatures yields an empty result', () => {
  const { result } = scan(page('', '', '<p>plain</p>'));
  assert.deepEqual(result, { found: [], count: 0 });
});

test('window exposes both scan aliases', () => {
  const { window } = scan(page('<meta name="generator" content="Ghost">'));
  assert.equal(typeof window.__stScan, 'function');
  assert.equal(window.__stDetected, window.__stScan);
});

test('st:scan messages are answered with the scan result', () => {
  const { chrome } = boot({ html: page('<meta name="generator" content="Drupal 10">'), scripts: ['content.js'] });
  const [resp] = dispatchMessage(chrome, { type: 'st:scan' });
  assert.deepEqual(resp.result.found.map((x) => x.name), ['Drupal']);
});

test('unknown or missing messages are not answered', () => {
  const { chrome } = boot({ html: page(''), scripts: ['content.js'] });
  assert.deepEqual(dispatchMessage(chrome, { type: 'st:other' }), []);
  assert.deepEqual(dispatchMessage(chrome, null), []);
});

test('a scan failure is reported as an error response instead of throwing', () => {
  const { window, chrome } = boot({ html: page(''), scripts: ['content.js'] });
  window.document.querySelector = () => {
    throw new Error('boom');
  };
  const [resp] = dispatchMessage(chrome, { type: 'st:scan' });
  assert.deepEqual(resp, { error: 'boom' });
});

test('the message listener answers synchronously', () => {
  const { chrome } = boot({ html: page(''), scripts: ['content.js'] });
  assert.equal(chrome.listeners.length, 1);
  assert.equal(chrome.listeners[0]({ type: 'st:scan' }, {}, () => {}), false);
});
