import { cp, mkdir, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptsDirectory = dirname(fileURLToPath(import.meta.url));
const extensionDirectory = resolve(scriptsDirectory, '..');
const repositoryDirectory = resolve(extensionDirectory, '..');
const distributionDirectory = resolve(extensionDirectory, 'dist');

await rm(distributionDirectory, { recursive: true, force: true });
await mkdir(distributionDirectory, { recursive: true });
await cp(resolve(extensionDirectory, 'src'), distributionDirectory, { recursive: true });
await mkdir(resolve(distributionDirectory, 'wasm'), { recursive: true });
await cp(resolve(repositoryDirectory, 'wasm', 'image_optimizer_wasm.js'), resolve(distributionDirectory, 'wasm', 'image_optimizer_wasm.js'));
await cp(resolve(repositoryDirectory, 'wasm', 'image_optimizer_wasm_bg.wasm'), resolve(distributionDirectory, 'wasm', 'image_optimizer_wasm_bg.wasm'));

console.log('Chrome extension built in chrome-extension/dist');
