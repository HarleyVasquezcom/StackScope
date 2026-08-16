const url = process.argv[2];
if (!url) {
  console.error('usage: node tools/verify-landing.mjs <url>');
  process.exit(2);
}

let res;
try {
  res = await fetch(url);
} catch (e) {
  console.error('fetch failed for ' + url + ': ' + (e && e.message || e));
  process.exit(1);
}
const txt = await res.text();
const title = /<title>([^<]*)<\/title>/i.exec(txt)?.[1];
const zip = /href="([^"]*stackscope\.zip)"/i.exec(txt)?.[1];
const tagEs = /data-i18n="tagline">([^<]*)</i.exec(txt)?.[1];
console.log('status', res.status);
console.log('title', title ?? '(missing)');
console.log('zip', zip ?? '(missing)');
console.log('tagline(es default?)', tagEs ?? '(missing)');
console.log('chars', txt.length);

const problems = [];
if (!res.ok) problems.push('HTTP ' + res.status);
if (!title) problems.push('no <title>');
if (!zip) problems.push('no stackscope.zip download link');
if (!tagEs) problems.push('no [data-i18n="tagline"] element');
if (problems.length > 0) {
  console.error('landing verification failed: ' + problems.join(', '));
  process.exit(1);
}
