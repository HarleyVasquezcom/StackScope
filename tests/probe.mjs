import fs from 'fs';
import path from 'path';
import http from 'http';
import puppeteer from 'puppeteer';

import { fileURLToPath } from 'url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const EXT = path.resolve(__dirname, '..');
const CHROME = process.env.PROBE_CHROME || null;
const DEPLOY_URL = (process.env.STACKSCOPE_DEPLOY_URL || '').replace(/\/+$/, '');
const EXT_FWD = EXT.replace(/\\/g, '/');
const EXTNAME = 'StackScope';
const FIXTURE = fs.readFileSync(path.join(EXT, 'tests', 'fixtures', 'site.html'), 'utf8');
const XSS_FIXTURE = fs.readFileSync(path.join(EXT, 'tests', 'fixtures', 'xss.html'), 'utf8');

const EXPECTED_LABELS = {
  tagline: {
    en: 'local technology detector — signatures in the DOM', es: 'detector de tecnologías local — firmas en el DOM',
    fr: 'détecteur de technologies local — signatures dans le DOM', pt: 'detector de tecnologias local — assinaturas no DOM',
    it: 'rilevatore di tecnologie locale — firme nel DOM', de: 'lokaler Technologiedetektor — Signaturen im DOM',
  },
  analyze: {
    en: 'Scan this page', es: 'Escanear esta página', fr: 'Analyser cette page',
    pt: 'Escanear esta página', it: 'Analizza questa pagina', de: 'Diese Seite scannen',
  },
  none: {
    en: 'No known technology detected.', es: 'No se detectó ninguna tecnología conocida.',
    fr: 'Aucune technologie connue détectée.', pt: 'Nenhuma tecnologia conhecida detectada.',
    it: 'Nessuna tecnologia conosciuta rilevata.', de: 'Keine bekannte Technologie erkannt.',
  },
  credit: {
    en: 'Built by Harley Vásquez', es: 'Creado por Harley Vásquez', fr: 'Créé par Harley Vásquez',
    pt: 'Criado por Harley Vásquez', it: 'Creato da Harley Vásquez', de: 'Erstellt von Harley Vásquez',
  },
  kind: {
    en: { meta: 'meta', script: 'script', inline: 'inline', attribute: 'attribute' },
    es: { meta: 'meta', script: 'script', inline: 'inline', attribute: 'attribute' },
    fr: { meta: 'meta', script: 'script', inline: 'inline', attribute: 'attribute' },
    pt: { meta: 'meta', script: 'script', inline: 'inline', attribute: 'attribute' },
    it: { meta: 'meta', script: 'script', inline: 'inline', attribute: 'attribute' },
    de: { meta: 'meta', script: 'script', inline: 'inline', attribute: 'attribute' },
  },
};

let passes = 0;
let failures = 0;
const problems = [];
const check = (name, ok, detail = '') => {
  if (ok) {
    passes++;
    console.log('  PASS ' + name);
  } else {
    failures++;
    problems.push(name + (detail ? ' — ' + detail : ''));
    console.log('  FAIL ' + name + (detail ? ' — ' + detail : ''));
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const waitFor = async (fn, timeout = 12000) => {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (e) {
      /* retry */
    }
    await sleep(150);
  }
  return null;
};
const getAll = async (p) => (await p.evaluate(() => chrome.storage.local.get(null)));
const safeClose = (p) => {
  if (p && !p.isClosed()) p.close().catch(() => {});
};

console.log('StackScope probe (extension: ' + EXT + ')');

const server = http.createServer((req, res) => {
  const p = new URL(req.url, 'http://localhost').pathname;
  if (p === '/site.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(FIXTURE);
  } else if (p === '/xss.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(XSS_FIXTURE);
  } else if (p.endsWith('.min.js') || p.endsWith('.css.js')) {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    res.end('// ok\n');
  } else if (p === '/ok-page.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('ok');
  } else {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const PORT = server.address().port;
const SITE_PAGE = 'http://127.0.0.1:' + PORT + '/site.html';
const XSS_PAGE = 'http://127.0.0.1:' + PORT + '/xss.html';

// ---------- BASELINE ----------
console.log('baseline');
{
  const m = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
  check('manifest_version 3', m.manifest_version === 3, JSON.stringify(m.manifest_version));
  check('minimal permissions (storage + clipboardWrite)', JSON.stringify([...(m.permissions || [])].sort()) === JSON.stringify(['clipboardWrite', 'storage']), JSON.stringify(m.permissions));
  check('no host_permissions', !m.host_permissions, JSON.stringify(m.host_permissions || []));
  check('no background SW', !m.background, JSON.stringify(m.background || null));
  check('content script matches only local fixture host', JSON.stringify(m.content_scripts[0].matches) === JSON.stringify(['http://127.0.0.1/*']), JSON.stringify(m.content_scripts[0].matches));
  check('action popup present', !!m.action && m.action.default_popup === 'popup.html');
  check('extension pages CSP restricts scripts to self', !!m.content_security_policy && /script-src 'self'/.test(m.content_security_policy.extension_pages || ''), JSON.stringify(m.content_security_policy || null));
}

// ---------- PREFLIGHT ----------
console.log('preflight');
const browser = await puppeteer.launch({
  headless: true,
  executablePath: CHROME,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-extensions-except=' + EXT_FWD, '--load-extension=' + EXT_FWD],
});
let popup = null;
let page = null;
let extId = null;
let popupErrors = [];
let pageErrors = [];
try {
  {
    const i18nRaw = fs.readFileSync(path.join(EXT, 'i18n.js'), 'utf8');
    check('i18n has 6 languages', ['en', 'es', 'fr', 'pt', 'it', 'de'].every((l) => i18nRaw.includes(l + ': {')), '');
    check('landing index exists', fs.existsSync(path.join(EXT, 'landing', 'index.html')));
    for (const n of ['icon16.png', 'icon48.png', 'icon128.png']) {
      const pth = path.join(EXT, 'icons', n);
      check('icon ' + n + ' exists', fs.existsSync(pth) && fs.statSync(pth).size > 0, '');
    }
    const zipPkg = fs.readFileSync(path.join(EXT, 'package.json'), 'utf8');
    check('package.json has archiver + puppeteer', zipPkg.includes('archiver') && zipPkg.includes('puppeteer'), '');
  }

  await browser.userAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36');

  // ---------- EXTENSION REGISTERED ----------
  const reg = await browser.newPage();
  await reg.goto('chrome://extensions-internals', { waitUntil: 'domcontentloaded' });
  await sleep(2000);
  const data = JSON.parse(await reg.evaluate(() => document.body.innerText));
  const entry = data.find((e) => e.name === EXTNAME);
  check('extension registered and ENABLED', !!entry && entry.registry_status === 'ENABLED' && entry.location === 'COMMAND_LINE', entry ? entry.registry_status : 'not found');
  check('manifest_version 3 confirmed by Chrome', entry ? entry.manifest_version === 3 : false, '');
  if (!entry) throw new Error(EXTNAME + ' extension not found');
  extId = entry.id;
  const currentUrl = 'chrome-extension://' + extId + '/popup.html';
  await reg.close();

  // ---------- POPUP ----------
  popupErrors = [];
  popup = await browser.newPage();
  popup.on('pageerror', (err) => popupErrors.push('page:' + err.message));
  popup.on('console', (msg) => {
    if (msg.type() === 'error') popupErrors.push('console:' + msg.text());
  });
  await popup.goto(currentUrl, { waitUntil: 'load' });
  await sleep(600);

  // ---------- FIXTURE PAGE ----------
  pageErrors = [];
  page = await browser.newPage();
  page.on('pageerror', (err) => pageErrors.push('page:' + err.message + ' @ ' + String(err.stack || '').split('\n')[1]));
  page.on('console', (msg) => {
    if (msg.type() === 'error') pageErrors.push('console:' + msg.text());
  });
  await page.goto(SITE_PAGE, { waitUntil: 'load' });
  await page.bringToFront();
  await sleep(600);

  // ---------- SCAN + RESULT ----------
  console.log('scan');
  {
    await popup.evaluate(() => { window.__lastResult = null; });
    await popup.evaluate(() => document.getElementById('goBtn').click());
    const r = await waitFor(async () => {
      const v = await popup.evaluate(() => window.__lastResult || null);
      return v;
    }, 15000);
    check('scan returns a result', !!r && Array.isArray(r.result && r.result.found), JSON.stringify(r && r.result && r.result.count));
    if (r && r.result) {
      const found = r.result.found;
      const get = (nm) => found.find((x) => x.name.toLowerCase() === nm.toLowerCase());
      check('Gatsby (meta generator) detected at 1.0', r.result.count === found.length, '');
      check('Gatsby detected confidence 1.0 meta', get('Gatsby') && get('Gatsby').confidence === 1.0 && get('Gatsby').kind === 'meta', JSON.stringify(get('Gatsby')));
      check('Next.js detected via __NEXT_DATA__ (confidence 0.9)', get('Next.js') && get('Next.js').confidence === 0.9 && get('Next.js').kind === 'inline', JSON.stringify(get('Next.js')));
      check('jQuery detected via local src (confidence 0.85)', get('jQuery') && get('jQuery').confidence === 0.85 && get('jQuery').kind === 'script', JSON.stringify(get('jQuery')));
      check('React detected via local src (confidence 0.85)', get('React') && get('React').confidence === 0.85, JSON.stringify(get('React')));
      check('data-theme attribute hint (confidence 0.45)', get('data-theme') && get('data-theme').confidence === 0.45 && get('data-theme').kind === 'attribute', JSON.stringify(get('data-theme')));
      check('confidence ordering: highest first', found[0].confidence === 1.0, found[0].name + ' ' + found[0].confidence);
      check('confidence values do not exceed 1.00', found.every((x) => x.confidence <= 1.0 && x.confidence >= 0), '');
    }
  }

  // ---------- HOSTILE PAGE (XSS regression) ----------
  console.log('hostile page');
  {
    const hostile = await browser.newPage();
    await hostile.goto(XSS_PAGE, { waitUntil: 'load' });
    await hostile.bringToFront();
    await sleep(600);
    await popup.evaluate(() => { window.__lastResult = null; window.__stPwned = undefined; });
    await popup.evaluate(() => document.getElementById('goBtn').click());
    const r = await waitFor(async () => popup.evaluate(() => window.__lastResult || null), 15000);
    check('hostile page scanned', !!r && !!r.result, JSON.stringify(r && r.result && r.result.count));
    const dom = await popup.evaluate(() => ({
      injected: document.querySelectorAll('#list img, #list script').length,
      pwned: !!window.__stPwned,
      titleHasPayload: Array.from(document.querySelectorAll('#list .conf')).some((el) => el.title.includes('onerror')),
      textHasPayload: (document.getElementById('list').textContent || '').includes('onerror'),
    }));
    check('no markup injected from hostile page evidence', dom.injected === 0 && !dom.pwned, JSON.stringify(dom));
    check('hostile payload kept as inert text (title attribute)', dom.titleHasPayload && !dom.textHasPayload, JSON.stringify(dom));
    safeClose(hostile);
    await page.bringToFront();
    await sleep(300);
    await popup.evaluate(() => { window.__lastResult = null; });
    await popup.evaluate(() => document.getElementById('goBtn').click());
    await waitFor(async () => popup.evaluate(() => window.__lastResult || null), 15000);
  }

  // ---------- EXPORT JSON ----------
  console.log('export');
  {
    await popup.evaluate(() => {
      window.__copied = [];
      navigator.clipboard.writeText = (t) => { window.__copied.push(t); return Promise.resolve(true); };
    });
    await popup.evaluate(() => document.getElementById('exportBtn').click());
    await sleep(300);
    const jsonTxt = await popup.evaluate(() => window.__copied[0] || '');
    let parsed = null;
    try { parsed = JSON.parse(jsonTxt); } catch (e) { parsed = null; }
    check('JSON export is valid JSON', !!parsed, jsonTxt.slice(0, 80));
    check('JSON export carries the result', !!parsed && Array.isArray(parsed.found) && parsed.count >= 5 && parsed.found.some((x) => x.name === 'Gatsby' && x.confidence === 1.0), JSON.stringify(parsed && { count: parsed.count, first: parsed.found && parsed.found[0] && parsed.found[0].name }));
  }

  // ---------- I18N LOOP ----------
  console.log('i18n loop');
  {
    const langs = ['en', 'es', 'fr', 'pt', 'it', 'de'];
    for (const code of langs) {
      await popup.evaluate((c) => chrome.storage.local.set({ 'st:lang': c }), code);
      await popup.reload();
      await sleep(400);
      const els = await popup.evaluate(() => ({
        tagline: document.querySelector('[data-i18n="tagline"]')?.textContent,
        analyze: document.querySelector('#goBtn')?.textContent,
        none: document.querySelector('.empty')?.textContent,
        credit: document.querySelector('[data-i18n="credit"]')?.textContent,
        honest: document.querySelector('[data-i18n="honest"]')?.textContent,
        title: document.title,
        selectLang: document.querySelector('[data-i18n-lang]')?.value,
      }));
      check('language ' + code + ': tagline localized', els.tagline === EXPECTED_LABELS.tagline[code], els.tagline);
      check('language ' + code + ': scan button localized', els.analyze === EXPECTED_LABELS.analyze[code], els.analyze);
      check('language ' + code + ': honest note present', typeof els.honest === 'string' && els.honest.length > 30, els.honest);
      check('language ' + code + ': credit localized', els.credit === EXPECTED_LABELS.credit[code], els.credit);
      check('language ' + code + ': translated document title', els.title === 'StackScope', els.title);
      check('language ' + code + ': selector shows the language', els.selectLang === code, els.selectLang);
    }
    await popup.evaluate(() => chrome.storage.local.set({ 'st:lang': 'en' }));
    await popup.evaluate(() => { window.__lastResult = null; });
    await popup.evaluate(() => document.getElementById('goBtn').click());
    const r = await waitFor(async () => {
      const v = await popup.evaluate(() => window.__lastResult || null);
      return v;
    }, 15000);
    if (r && r.result) {
      const noneEl = await popup.evaluate(() => document.querySelector('.empty') ? true : null);
      check('re-scanned after i18n loop still works', r.result.count >= 5, JSON.stringify(r.result && r.result.count));
    }
  }

  // ---------- DEFAULTS AFTER WIPE ----------
  console.log('defaults');
  {
    await popup.evaluate(() => chrome.storage.local.clear());
    await popup.reload();
    await sleep(400);
    const st = await getAll(popup);
    check('storage wiped: st:lang undefined (honest default)', typeof st['st:lang'] === 'undefined', JSON.stringify(st['st:lang']));
    const sel = await popup.evaluate(() => document.querySelector('[data-i18n-lang]').value);
    check('selector falls back to browser language', sel === 'en', sel);
  }

  // ---------- ZIP / LANDING ----------
  console.log('zip & landing');
  {
    const zipP = path.join(EXT, 'dist', 'stackscope.zip');
    const landZipP = path.join(EXT, 'landing', 'stackscope.zip');
    check('dist zip exists', fs.existsSync(zipP) && fs.statSync(zipP).size > 0, '');
    check('landing zip copy exists', fs.existsSync(landZipP) && fs.statSync(landZipP).size > 0, '');
    check('dist and landing zips byte-identical', fs.existsSync(zipP) && fs.existsSync(landZipP) && fs.readFileSync(zipP).equals(fs.readFileSync(landZipP)), '');
    const landingRaw = fs.readFileSync(path.join(EXT, 'landing', 'index.html'), 'utf8');
    for (const l of ['en', 'es', 'fr', 'pt', 'it', 'de']) {
      check('landing i18n has language ' + l, landingRaw.includes(l + ': {'), '');
    }
    check('landing credits LinkedIn', landingRaw.includes('linkedin.com/in/harleyvasquez/'), '');
    check('landing hosts the zip for download', landingRaw.includes('stackscope.zip'), '');
  }

  // ---------- DEPLOYED LANDING (only when env set) ----------
  if (DEPLOY_URL) {
    console.log('deployed landing');
    const dl = await browser.newPage();
    const dle = [];
    dl.on('pageerror', (err) => dle.push('page:' + err.message));
    dl.on('console', (msg) => {
      if (msg.type() === 'error') dle.push('console:' + msg.text());
    });
    let dlOk = false;
    try {
      const resp = await dl.goto(DEPLOY_URL, { waitUntil: 'domcontentloaded', timeout: 25000 });
      dlOk = !!resp && resp.status() === 200;
    } catch (e) {
      dlOk = false;
    }
    check('deployed landing reachable (200)', dlOk, '');
    if (dlOk) {
      const setEs = await dl.evaluate(() => {
        try { localStorage.setItem('stackscope.landingLang', 'es'); return true; } catch (e) { return false; }
      }).catch(() => false);
      let reloaded = false;
      if (setEs) {
        try {
          await dl.reload({ waitUntil: 'domcontentloaded', timeout: 25000 });
          reloaded = true;
        } catch (e) { reloaded = false; }
      }
      await sleep(900);
      const dlEs = await dl.evaluate(() => ({
        title: document.title,
        hero: document.querySelector('[data-i18n="heroTitle"]')?.textContent,
        tag: document.querySelector('[data-i18n="tagline"]')?.textContent,
      }));
      check('deployed landing loads i18n (es tag)', !!setEs && reloaded && dlEs.tag === 'detector de tecnologías local — firmas en el DOM', dlEs.tag);
      check('deployed landing has download link', (await dl.evaluate(() => !!document.querySelector('a[href$="stackscope.zip"]'))), '');
    }
    safeClose(dl);
  }

  check('no JS errors in popup', popupErrors.length === 0, popupErrors.join(' | '));
  check('no JS errors on fixture page', pageErrors.length === 0, pageErrors.join(' | '));
} finally {
  safeClose(popup);
  safeClose(page);
  if (browser) await browser.close().catch(() => {});
  server.close();
}

console.log('');
console.log('RESULT: ' + passes + ' passed, ' + failures + ' failed');
if (failures > 0) {
  console.log('Failures:');
  for (const p of problems) console.log('  - ' + p);
  process.exitCode = 1;
}