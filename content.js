(() => {
  const META = [
    ['WordPress', /wordpress/i, 1.0],
    ['Sitemap', /sitemap/i, 1.0],
    ['Gatsby', /gatsby/i, 1.0],
    ['Hugo', /\bhugo\b/i, 1.0],
    ['Next.js', /next\.js|nextjs/i, 1.0],
    ['Jekyll', /jekyll/i, 1.0],
    ['Drupal', /drupal/i, 1.0],
    ['Joomla', /joomla/i, 1.0],
    ['VuePress', /vuepress/i, 1.0],
    ['Blogger', /blogger/i, 1.0],
  ];
  const SCRIPT_SRC = [
    ['jQuery', /jquery/i, 0.85],
    ['Bootstrap', /bootstrap/i, 0.85],
    ['Tailwind CSS', /tailwind/i, 0.85],
    ['React', /react/i, 0.85],
    ['Vue', /(?:vue|vue\.js)/i, 0.85],
    ['Angular', /angular/i, 0.85],
    ['Webpack', /webpack/i, 0.85],
    ['Vite', /vite/i, 0.85],
    ['Axios', /axios/i, 0.85],
    ['Lodash', /lodash/i, 0.7],
  ];
  const INLINE = [
    ['Next.js', /__NEXT_DATA__/i, 0.9],
    ['Nuxt', /__NUXT__/i, 0.9],
    ['Vue', /Vue\.config|new Vue|defineComponent|createApp/i, 0.75],
    ['Angular', /\bangular\b|ng\.component|ng\.version/i, 0.75],
    ['React', /react-dom|ReactOnRoll|__REACT_DEVTOOLS_GLOBAL_HOOK__/i, 0.75],
    ['GTM', /GoogleAnalytics|gtm|dataLayer|gtag/i, 0.65],
    ['Stripe', /Stripe|@stripe/i, 0.65],
    ['Hotjar', /hotjar/i, 0.65],
    ['Font Awesome', /kit\.fontawesome|fontawesome/i, 0.65],
  ];
  const ATTRIBUTE_CONFIDENCE = 0.45;

  const slugify = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  function __stScan() {
    const doc = document;
    const found = [];
    const seen = new Set();

    const add = (name, kind, confidence, evidence) => {
      if (seen.has(name)) return;
      seen.add(name);
      found.push({ name, kind, slug: slugify(name), confidence, evidence });
    };
    const addMatches = (signatures, text, kind, evidence) => {
      for (const [name, re, conf] of signatures) {
        if (re.test(text)) add(name, kind, conf, evidence);
      }
    };

    const gen = doc.querySelector('meta[name="generator"]');
    if (gen) {
      const content = (gen.getAttribute('content') || '').trim();
      if (content) addMatches(META, content, 'meta', 'meta[name=generator] content="' + content + '"');
    }

    for (const s of doc.querySelectorAll('script[src]')) {
      const src = s.getAttribute('src') || '';
      addMatches(SCRIPT_SRC, src, 'script', 'script[src] ' + src);
    }

    for (const s of doc.querySelectorAll('script:not([src])')) {
      const txt = s.textContent || '';
      if (txt) addMatches(INLINE, txt, 'inline', 'inline script marker');
    }

    const ds = doc.documentElement.dataset;
    for (const key of Object.keys(ds)) {
      add('data-' + key, 'attribute', ATTRIBUTE_CONFIDENCE, 'documentElement.dataset.' + key + '="' + ds[key] + '"');
    }

    found.sort((a, b) => b.confidence - a.confidence || a.name.localeCompare(b.name));
    return { found, count: found.length };
  }

  window.__stScan = __stScan;
  window.__stDetected = __stScan;

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg && msg.type === 'st:scan') {
      try {
        sendResponse({ result: __stScan() });
      } catch (e) {
        sendResponse({ error: String(e && e.message || e) });
      }
      return false;
    }
    return false;
  });
})();