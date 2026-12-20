import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(await fs.readFile(path.join(root, 'assets', 'manifest.json'), 'utf8'));
let checked = 0;
for (const entry of manifest.files) {
  const bytes = await fs.readFile(path.join(root, 'assets', entry.path));
  const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
  const gitBlob = crypto
    .createHash('sha1')
    .update('blob ' + bytes.length + '\0')
    .update(bytes)
    .digest('hex');
  if (bytes.length !== entry.bytes || sha256 !== entry.sha256 || gitBlob !== entry.gitBlob) {
    throw new Error('Asset integrity mismatch: ' + entry.path);
  }
  checked += 1;
}
console.log('Verified ' + checked + ' original assets at commit ' + manifest.resourceCommit + '.');
