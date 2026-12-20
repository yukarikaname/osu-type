import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const extensionRoot = path.join(root, 'vscode');
const manifest = JSON.parse(await fs.readFile(path.join(extensionRoot, 'package.json'), 'utf8'));
execFileSync('npm', ['--prefix', extensionRoot, 'run', 'compile'], { stdio: 'inherit' });
await import('./sync-assets.mjs');
const staging = path.join(root, '.build', 'vsix');
await fs.rm(staging, { recursive: true, force: true });
await fs.mkdir(path.join(staging, 'extension'), { recursive: true });
for (const entry of ['package.json', 'dist', 'media']) {
  await fs.cp(path.join(extensionRoot, entry), path.join(staging, 'extension', entry), {
    recursive: true,
  });
}
for (const entry of ['node-web-audio-api', 'caller', 'webidl-conversions']) {
  await fs.cp(
    path.join(extensionRoot, 'node_modules', entry),
    path.join(staging, 'extension', 'node_modules', entry),
    { recursive: true },
  );
}
for (const entry of ['README.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md']) {
  await fs.cp(path.join(root, entry), path.join(staging, 'extension', entry));
}
await fs.cp(
  path.join(root, 'assets', 'OSU-LICENCE.md'),
  path.join(staging, 'extension', 'OSU-LICENCE.md'),
);
await fs.cp(
  path.join(root, 'assets', 'manifest.json'),
  path.join(staging, 'extension', 'asset-manifest.json'),
);
const packageManifest = `<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011">
  <Metadata>
    <Identity Language="en-US" Id="${manifest.name}" Version="${manifest.version}" Publisher="${manifest.publisher}" />
    <DisplayName>${manifest.displayName}</DisplayName>
    <Description>${manifest.description}</Description>
    <Tags>osu,typing,audio,animation</Tags>
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code" Version="[1.105.0,2.0.0)" />
  </Installation>
  <Dependencies />
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" />
  </Assets>
</PackageManifest>
`;
const contentTypes = `<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="json" ContentType="application/json" />
  <Default Extension="map" ContentType="application/json" />
  <Default Extension="js" ContentType="application/javascript" />
  <Default Extension="css" ContentType="text/css" />
  <Default Extension="html" ContentType="text/html" />
  <Default Extension="svg" ContentType="image/svg+xml" />
  <Default Extension="png" ContentType="image/png" />
  <Default Extension="wav" ContentType="audio/wav" />
  <Default Extension="mp3" ContentType="audio/mpeg" />
  <Default Extension="md" ContentType="text/markdown" />
  <Default Extension="node" ContentType="application/octet-stream" />
  <Default Extension="vsixmanifest" ContentType="text/xml" />
  <Default Extension="xml" ContentType="text/xml" />
</Types>
`;
await fs.writeFile(path.join(staging, 'extension.vsixmanifest'), packageManifest);
await fs.writeFile(path.join(staging, '[Content_Types].xml'), contentTypes);
await fs.mkdir(path.join(root, 'dist'), { recursive: true });
const output = path.join(root, 'dist', 'osu-type-vscode-' + manifest.version + '.vsix');
await fs.rm(output, { force: true });
execFileSync('zip', ['-q', '-r', '-X', output, '.'], { cwd: staging, stdio: 'inherit' });
console.log('Created ' + output);
