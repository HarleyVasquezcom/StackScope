import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const fromRoot = (...parts) => path.join(ROOT, ...parts);
export const SLUG = JSON.parse(fs.readFileSync(fromRoot('package.json'), 'utf8')).name;
