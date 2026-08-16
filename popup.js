const $ = (id) => document.getElementById(id);
const STATUS = $('status');
const RESULTS = $('results');
const LIST = $('list');

let lang = 'en';
let lastResult = null;

function dot(conf) {
  const cls = conf >= 0.9 ? 'hi' : (conf >= 0.5 ? 'mid' : 'low');
  return '<span data-st-dot class="' + cls + '"></span>';
}

function errText(e) {
  if (e instanceof Error && e.message) return e.message;
  if (e && typeof e === 'object' && typeof e.message === 'string' && e.message) return e.message;
  return String(e);
}

async function copyText(text) {
  let reason = '';
  try {
    await navigator.clipboard.writeText(text);
    return { ok: true, error: '' };
  } catch (e) {
    reason = errText(e);
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return { ok, error: ok ? '' : reason || 'execCommand("copy") returned false' };
  } catch (e2) {
    return { ok: false, error: reason ? reason + '; ' + errText(e2) : errText(e2) };
  }
}

function renderResult(res) {
  lastResult = res;
  LIST.innerHTML = '';
  const items = res.result.found;
  if (items.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = window.__stT('none', lang);
    LIST.appendChild(li);
  } else {
    for (const it of items) {
      const li = document.createElement('li');
      li.className = 'item';
      li.innerHTML = '<span><span class="name">' + dot(it.confidence) + it.name + '</span> <span class="kind" data-i18n="' + it.kind + '">' + window.__stT(it.kind, lang) + '</span></span>' +
        '<span class="conf" title="' + window.__stT('evidence', lang) + ': ' + it.evidence + '">' + Math.round(it.confidence * 100) + '%</span>';
      LIST.appendChild(li);
    }
  }
  RESULTS.style.display = 'block';
}

async function runScan() {
  const btn = $('goBtn');
  btn.disabled = true;
  const original = btn.textContent;
  btn.textContent = window.__stT('scanning', lang) + '…';
  STATUS.textContent = '';
  RESULTS.style.display = 'none';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) {
      STATUS.textContent = window.__stT('noHost', lang);
      return;
    }
    const resp = await chrome.tabs.sendMessage(tab.id, { type: 'st:scan' });
    if (!resp) {
      STATUS.textContent = window.__stT('noHost', lang);
      return;
    }
    if (resp.error || !resp.result) {
      STATUS.textContent = resp.error ? String(resp.error) : 'st:scan returned no result';
      return;
    }
    lastResult = resp;
    window.__lastResult = resp;
    renderResult(resp);
  } catch (e) {
    const msg = errText(e);
    console.error('StackScope: scan failed', e);
    STATUS.textContent = /establish connection|Receiving end does not exist/i.test(msg)
      ? window.__stT('noHost', lang)
      : msg;
  } finally {
    btn.disabled = false;
    btn.textContent = original;
  }
}

(async () => {
  try {
    await window.__stApply(document);
    lang = await window.__stNow();
  } catch (e) {
    console.error('StackScope: localization failed', e);
    STATUS.textContent = errText(e);
  }

  $('goBtn').addEventListener('click', (evt) => {
    evt.preventDefault();
    runScan().catch((e) => {
      console.error('StackScope: scan failed', e);
      STATUS.textContent = errText(e);
    });
  });
  $('exportBtn').addEventListener('click', (evt) => {
    evt.preventDefault();
    if (!lastResult) return;
    copyText(JSON.stringify(lastResult.result, null, 2)).then(({ ok, error }) => {
      if (!ok) {
        console.error('StackScope: copy to clipboard failed: ' + error);
        STATUS.textContent = error;
      }
      $('exportBtn').textContent = ok ? '\u2713' : '!';
      setTimeout(() => { $('exportBtn').textContent = window.__stT('exportBtn', lang); }, 900);
    });
  });
})();