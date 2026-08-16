import fs from 'fs';

function readToken() {
  const fromEnv = process.env.VERCEL_TOKEN || process.env.VERCEL_OIDC_TOKEN;
  if (fromEnv) return fromEnv;
  if (fs.existsSync('.env.local')) {
    const m = fs.readFileSync('.env.local', 'utf8').match(/VERCEL_OIDC_TOKEN="?([^"\n]+)"?/);
    if (m) return m[1];
  }
  return null;
}

const projectId = process.env.VERCEL_PROJECT_ID;
const tok = readToken();
if (!tok) throw new Error('missing VERCEL_TOKEN (or VERCEL_OIDC_TOKEN) in the environment');
if (!projectId) throw new Error('missing VERCEL_PROJECT_ID in the environment');

const r = await fetch('https://api.vercel.com/v10/projects/' + encodeURIComponent(projectId), {
  method: 'PATCH',
  headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
  body: JSON.stringify({ rootDirectory: 'landing' }),
});
const j = await r.json().catch(() => ({}));
console.log(r.status, 'rootDirectory=' + j.rootDirectory);
