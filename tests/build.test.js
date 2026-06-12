import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const testsDirectory = dirname(fileURLToPath(import.meta.url));
const extensionDirectory = resolve(testsDirectory, '..');
const requiredDistributionFiles = [
  'dist/manifest.json',
  'dist/popup-controller.js',
  'dist/popup.html',
  'dist/popup.css',
  'dist/popup.js',
  'dist/popup-helpers.js',
  'dist/wasm/image_optimizer_wasm.js',
  'dist/wasm/image_optimizer_wasm_bg.wasm'
];

test('build output contains every file Chrome needs to load the extension', async () => {
  await Promise.all(requiredDistributionFiles.map((file) => access(resolve(extensionDirectory, file))));
});

test('dist manifest and popup references are self-contained', async () => {
  const manifest = JSON.parse(await readFile(resolve(extensionDirectory, 'dist/manifest.json'), 'utf8'));
  const popupHtml = await readFile(resolve(extensionDirectory, 'dist/popup.html'), 'utf8');
  const popupControllerJs = await readFile(resolve(extensionDirectory, 'dist/popup-controller.js'), 'utf8');
  const popupJs = await readFile(resolve(extensionDirectory, 'dist/popup.js'), 'utf8');

  assert.equal(manifest.action.default_popup, 'popup.html');
  assert.match(popupHtml, /href="popup\.css"/);
  assert.match(popupHtml, /src="popup\.js"/);
  assert.match(popupJs, /from '\.\/popup-controller\.js'/);
  assert.match(popupJs, /from '\.\/wasm\/image_optimizer_wasm\.js'/);
  assert.match(popupControllerJs, /from '\.\/popup-helpers\.js'/);
});
