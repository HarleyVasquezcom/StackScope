import fs from 'fs';
const m = fs.readFileSync('.env.local', 'utf8').match(/VERCEL_OIDC_TOKEN="([^"]+)"/);
const tok = m && m[1];
const data = JSON.stringify({ rootDirectory: 'landing' });
const r = await fetch('https://api.vercel.com/v10/projects/prj_NRkZBKGAtPm3OteHuWFirNz3yaPob', {
  method: 'PATCH',
  headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
  body: data,
});
const j = await r.json().catch(() => ({}));
console.log(r.status, 'rootDirectory=' + j.rootDirectory);
