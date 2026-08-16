(() => {
  const META = [
    ['WordPress', /wordpress/i, 'meta'],
    ['Sitemap', /sitemap/i, 'meta'],
    ['Gatsby', /gatsby/i, 'meta'],
    ['Hugo', /\bhugo\b/i, 'meta'],
    ['Next.js', /next\.js|nextjs/i, 'meta'],
    ['Jekyll', /jekyll/i, 'meta'],
    ['Drupal', /drupal/i, 'meta'],
    ['Joomla', /joomla/i, 'meta'],
    ['VuePress', /vuepress/i, 'meta'],
    ['Blogger', /blogger/i, 'meta'],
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

  function __stScan() {
    const doc = document;
    const found = [];
    const seen = new Set();

    const gen = doc.querySelector('meta[name="generator"]');
    if (gen) {
      const content = (gen.getAttribute('content') || '').trim();
      if (content) {
        for (const [name, re] of META) {
          if (re.test(content) && !seen.has(name)) {
            seen.add(name);
            found.push({ name, kind: 'meta', slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), confidence: 1.0, evidence: 'meta[name=generator] content="' + content + '"' });
          }
        }
      }
    }

    const scripts = Array.from(doc.querySelectorAll('script[src]'));
    for (const s of scripts) {
      const src = s.getAttribute('src') || '';
      for (const [name, re, conf] of SCRIPT_SRC) {
        if (re.test(src) && !seen.has(name)) {
          seen.add(name);
          found.push({ name, kind: 'script', slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), confidence: conf, evidence: 'script[src] ' + src });
        }
      }
    }

    const inlines = Array.from(doc.querySelectorAll('script:not([src])'));
    for (const s of inlines) {
      const txt = s.textContent || '';
      if (!txt) continue;
      for (const [name, re, conf] of INLINE) {
        if (re.test(txt) && !seen.has(name)) {
          seen.add(name);
          found.push({ name, kind: 'inline', slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), confidence: conf, evidence: 'inline script marker' });
        }
      }
    }

    const ds = doc.documentElement.dataset;
    for (const key of Object.keys(ds)) {
      const slug = 'data-' + key;
      if (!seen.has(slug)) {
        seen.add(slug);
        found.push({ name: slug, kind: 'attribute', slug, confidence: 0.45, evidence: 'documentElement.dataset.' + key + '="' + ds[key] + '"' });
      }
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
        const detail = (e && e.message) || String(e);
        console.error('StackScope: scan of this page failed', e);
        sendResponse({ error: 'st:scan failed: ' + detail });
      }
      return false;
    }
    if (msg && typeof msg.type === 'string') {
      sendResponse({ error: 'st:unknown-message-type: ' + msg.type });
    }
    return false;
  });
})();