import fs from 'fs';

const ENV_FILE = '.env.local';
if (!fs.existsSync(ENV_FILE)) {
  console.error(ENV_FILE + ' not found — it must contain VERCEL_OIDC_TOKEN="…"');
  process.exit(2);
}
const m = fs.readFileSync(ENV_FILE, 'utf8').match(/VERCEL_OIDC_TOKEN="([^"]+)"/);
const tok = m && m[1];
if (!tok) {
  console.error('VERCEL_OIDC_TOKEN not found in ' + ENV_FILE);
  process.exit(2);
}

const data = JSON.stringify({ rootDirectory: 'landing' });
let r;
try {
  r = await fetch('https://api.vercel.com/v10/projects/prj_NRkZBKGAtPm3OteHuWFirNz3yaPob', {
    method: 'PATCH',
    headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
    body: data,
  });
} catch (e) {
  console.error('Vercel API request failed: ' + (e && e.message || e));
  process.exit(1);
}

const body = await r.text();
let j = null;
try {
  j = JSON.parse(body);
} catch (e) {
  console.error('Vercel API returned a non-JSON body (' + r.status + '): ' + body.slice(0, 200));
  process.exit(1);
}
if (!r.ok) {
  console.error('Vercel API error ' + r.status + ': ' + (j.error && j.error.message || body.slice(0, 200)));
  process.exit(1);
}
console.log(r.status, 'rootDirectory=' + j.rootDirectory);
if (j.rootDirectory !== 'landing') {
  console.error('rootDirectory was not applied (got ' + JSON.stringify(j.rootDirectory) + ')');
  process.exit(1);
}
