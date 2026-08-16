const I18N = {
  en: {
    name: 'StackScope',
    tagline: 'local technology detector — signatures in the DOM',
    analyze: 'Scan this page',
    scanning: 'Scanning…',
    results: 'Detected technologies',
    none: 'No known technology detected.',
    confidence: 'confidence',
    meta: 'meta generator',
    script: 'script src',
    inline: 'inline script marker',
    attribute: 'data-* attribute',
    evidence: 'evidence',
    exportBtn: 'Copy JSON',
    copied: 'Copied',
    honest: 'Honest note: detection is signature-based heuristics on the page DOM — it can miss things and can false-positive. Confidence never exceeds 1.00.',
    noHost: 'Open a local page first (http://127.0.0.1) and scan it there.',
    credit: 'Built by Harley Vásquez',
  },
  es: {
    name: 'StackScope',
    tagline: 'detector de tecnologías local — firmas en el DOM',
    analyze: 'Escanear esta página',
    scanning: 'Escaneando…',
    results: 'Tecnologías detectadas',
    none: 'No se detectó ninguna tecnología conocida.',
    confidence: 'confianza',
    meta: 'meta generator',
    script: 'src de script',
    inline: 'marcador en script inline',
    attribute: 'atributo data-*',
    evidence: 'evidencia',
    exportBtn: 'Copiar JSON',
    copied: 'Copiado',
    honest: 'Nota honesta: la detección se basa en heurísticas de firmas del DOM — puede no detectar cosas, y puede dar falsos positivos. La confianza nunca supera 1,00.',
    noHost: 'Abre primero una página local (http://127.0.0.1) y escanéala allí.',
    credit: 'Creado por Harley Vásquez',
  },
  fr: {
    name: 'StackScope',
    tagline: 'détecteur de technologies local — signatures dans le DOM',
    analyze: 'Analyser cette page',
    scanning: 'Analyse…',
    results: 'Technologies détectées',
    none: 'Aucune technologie connue détectée.',
    confidence: 'confiance',
    meta: 'méta generator',
    script: 'src du script',
    inline: 'marqueur de script en ligne',
    attribute: 'attribut data-*',
    evidence: 'preuve',
    exportBtn: 'Copier le JSON',
    copied: 'Copié',
    honest: 'Note honnête : la détection repose sur des heuristiques de signatures dans le DOM — elle peut manquer des choses et produire de faux positifs. La confiance n\u2019excède jamais 1,00.',
    noHost: 'Ouvrez d\u2019abord une page locale (http://127.0.0.1) et scannez-la.',
    credit: 'Créé par Harley Vásquez',
  },
  pt: {
    name: 'StackScope',
    tagline: 'detector de tecnologias local — assinaturas no DOM',
    analyze: 'Escanear esta página',
    scanning: 'Escaneando…',
    results: 'Tecnologias detectadas',
    none: 'Nenhuma tecnologia conhecida detectada.',
    confidence: 'confiança',
    meta: 'meta generator',
    script: 'src do script',
    inline: 'marcador de script inline',
    attribute: 'atributo data-*',
    evidence: 'evidência',
    exportBtn: 'Copiar JSON',
    copied: 'Copiado',
    honest: 'Nota honesta: detecção baseada em heurísticas de assinaturas no DOM — pode faltar coisas e ter falsos positivos. Confiança nunca ultrapassa 1,00.',
    noHost: 'Abra primeiro uma página local (http://127.0.0.1) e escaneie-a.',
    credit: 'Criado por Harley Vásquez',
  },
  it: {
    name: 'StackScope',
    tagline: 'rilevatore di tecnologie locale — firme nel DOM',
    analyze: 'Analizza questa pagina',
    scanning: 'Scansione…',
    results: 'Tecnologie rilevate',
    none: 'Nessuna tecnologia conosciuta rilevata.',
    confidence: 'fiducia',
    meta: 'meta generatore',
    script: 'src dello script',
    inline: 'marcatore script inline',
    attribute: 'attributo data-*',
    evidence: 'evidenza',
    exportBtn: 'Copia JSON',
    copied: 'Copiato',
    honest: 'Nota onesta: il rilevamento è un heuristica a firme nel DOM — può mancare cose e dare falsi positivi. La fiducia non supera mai 1,00.',
    noHost: 'Apri prima una pagina locale (http://127.0.0.1) e scansionala.',
    credit: 'Creato da Harley Vásquez',
  },
  de: {
    name: 'StackScope',
    tagline: 'lokaler Technologiedetektor — Signaturen im DOM',
    analyze: 'Diese Seite scannen',
    scanning: 'Scanne…',
    results: 'Erkannte Technologien',
    none: 'Keine bekannte Technologie erkannt.',
    confidence: 'Vertrauen',
    meta: 'Meta-Generator',
    script: 'Skript-Quelle',
    inline: 'Inline-Script-Marke',
    attribute: 'data-* Attribut',
    evidence: 'Beweis',
    exportBtn: 'JSON kopieren',
    copied: 'Kopiert',
    honest: 'Ehrlicher Hinweis: Erkennung ist eine heuristische Signaturanalyse im DOM — sie kann Dinge übersehen und Fehlalarme auslösen. Das Vertrauen überschreitet niemals 1,00.',
    noHost: 'Öffne zuerst eine lokale Seite (http://127.0.0.1) und scanne sie.',
    credit: 'Erstellt von Harley Vásquez',
  },
};

const KEY = 'st:lang';
const FALLBACK = 'en';
const SUPPORTED = Object.keys(I18N);

let CURRENT = null;

async function __stNow() {
  let lang;
  try {
    const s = await chrome.storage.local.get(KEY);
    lang = s[KEY];
  } catch (e) {
    console.warn('StackScope: reading ' + KEY + ' from storage failed, falling back to the browser language', e);
    lang = undefined;
  }
  if (typeof lang !== 'string' || !SUPPORTED.includes(lang)) {
    lang = (typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en').toLowerCase().split('-')[0];
    if (!SUPPORTED.includes(lang)) lang = FALLBACK;
  }
  return lang;
}

function __stDict(lang) {
  return I18N[lang] || I18N[FALLBACK];
}

function __stT(key, lang, params) {
  const d = __stDict(lang || CURRENT || FALLBACK);
  let v = d[key];
  if (typeof v !== 'string') v = I18N[FALLBACK][key] || key;
  if (params && typeof params === 'object') {
    for (const k of Object.keys(params)) v = v.split('{{' + k + '}}').join(String(params[k]));
  }
  return v;
}

async function __stApply(root) {
  CURRENT = await __stNow();
  const d = __stDict(CURRENT);
  root = root || document;
  for (const el of root.querySelectorAll('[data-i18n], [data-i18n-title]')) {
    const k = el.getAttribute('data-i18n') || el.getAttribute('data-i18n-title');
    let v = d[k];
    if (typeof v !== 'string') v = I18N[FALLBACK][k] || k;
    const t = el.tagName.toLowerCase();
    if (t === 'input' || t === 'textarea') el.placeholder = v;
    else if (el.hasAttribute('data-i18n-title')) el.title = v;
    else el.textContent = v;
  }
  const langSel = root.querySelector('[data-i18n-lang]');
  if (langSel) {
    langSel.value = CURRENT;
    if (!langSel.hasAttribute('data-i18n-bound')) {
      langSel.setAttribute('data-i18n-bound', '');
      langSel.addEventListener('change', () => {
        const picked = langSel.value;
        chrome.storage.local.set({ [KEY]: picked })
          .then(() => __stApply(root))
          .catch((e) => {
            console.error('StackScope: persisting the language selection failed', e);
            langSel.value = CURRENT;
          });
      });
    }
  }
  const title = root.querySelector('title');
  if (title && d.name) title.textContent = d.name;
  return d;
}

window.__stDict = __stDict;
window.__stT = __stT;
window.__stNow = __stNow;
window.__stApply = __stApply;