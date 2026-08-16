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

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e2) {
      return false;
    }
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

      const name = document.createElement('span');
      name.className = 'name';
      name.innerHTML = dot(it.confidence);
      name.appendChild(document.createTextNode(it.name));

      const kind = document.createElement('span');
      kind.className = 'kind';
      kind.setAttribute('data-i18n', it.kind);
      kind.textContent = window.__stT(it.kind, lang);

      const left = document.createElement('span');
      left.appendChild(name);
      left.appendChild(document.createTextNode(' '));
      left.appendChild(kind);

      const conf = document.createElement('span');
      conf.className = 'conf';
      conf.title = window.__stT('evidence', lang) + ': ' + it.evidence;
      conf.textContent = Math.round(it.confidence * 100) + '%';

      li.appendChild(left);
      li.appendChild(conf);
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
    if (!resp || resp.error || !resp.result) {
      STATUS.textContent = String(resp && (resp.error || 'st:error'));
      return;
    }
    lastResult = resp;
    window.__lastResult = resp;
    renderResult(resp);
  } catch (e) {
    STATUS.textContent = String(e && e.message || e);
  } finally {
    btn.disabled = false;
    btn.textContent = original;
  }
}

(async () => {
  await window.__stApply(document);
  lang = await window.__stNow();

  $('goBtn').addEventListener('click', (evt) => {
    evt.preventDefault();
    runScan();
  });
  $('exportBtn').addEventListener('click', async (evt) => {
    evt.preventDefault();
    if (!lastResult) return;
    const ok = await copyText(JSON.stringify(lastResult.result, null, 2));
    $('exportBtn').textContent = ok ? '\u2713' : '!';
    setTimeout(() => { $('exportBtn').textContent = window.__stT('exportBtn', lang); }, 900);
  });
})();