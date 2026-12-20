import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function copy(source, destination) {
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.cp(source, destination, { recursive: true, force: true });
}

await copy(
  path.join(root, 'assets', 'Samples'),
  path.join(root, 'vscode', 'media', 'audio', 'Samples'),
);
await copy(path.join(root, 'assets', 'Textures'), path.join(root, 'vscode', 'media', 'Textures'));
await copy(
  path.join(root, 'assets', 'Samples'),
  path.join(root, 'idea', 'src', 'main', 'resources', 'audio', 'Samples'),
);
await copy(
  path.join(root, 'assets', 'OSU-LICENCE.md'),
  path.join(root, 'vscode', 'media', 'OSU-LICENCE.md'),
);
await copy(
  path.join(root, 'assets', 'OSU-LICENCE.md'),
  path.join(root, 'idea', 'src', 'main', 'resources', 'OSU-LICENCE.md'),
);
await copy(
  path.join(root, 'assets', 'manifest.json'),
  path.join(root, 'vscode', 'media', 'asset-manifest.json'),
);
await copy(
  path.join(root, 'assets', 'manifest.json'),
  path.join(root, 'idea', 'src', 'main', 'resources', 'asset-manifest.json'),
);
console.log('Synced pinned osu! samples and textures to both IDE plugins.');
