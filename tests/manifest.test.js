import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const testsDirectory = dirname(fileURLToPath(import.meta.url));
const extensionDirectory = resolve(testsDirectory, '..');

async function readJson(relativePath) {
  return JSON.parse(await readFile(resolve(extensionDirectory, relativePath), 'utf8'));
}

async function readText(relativePath) {
  return readFile(resolve(extensionDirectory, relativePath), 'utf8');
}

test('source manifest uses Manifest V3 and only required permissions', async () => {
  const manifest = await readJson('src/manifest.json');

  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.action.default_popup, 'popup.html');
  assert.deepEqual(manifest.permissions, ['downloads']);
  assert.match(manifest.content_security_policy.extension_pages, /'self'/);
  assert.match(manifest.content_security_policy.extension_pages, /'wasm-unsafe-eval'/);
});

test('root manifest points Chrome to the generated popup', async () => {
  const manifest = await readJson('manifest.json');

  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.action.default_popup, 'dist/popup.html');
  assert.deepEqual(manifest.permissions, ['downloads']);
});

test('popup html references descriptive source filenames', async () => {
  const html = await readText('src/popup.html');

  assert.match(html, /<link rel="stylesheet" href="popup\.css">/);
  assert.match(html, /<script type="module" src="popup\.js"><\/script>/);
});
