import assert from 'node:assert/strict';
import { readdir, readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const testsDirectory = dirname(fileURLToPath(import.meta.url));
const extensionDirectory = resolve(testsDirectory, '..');
const textExtensions = new Set(['.css', '.html', '.js', '.json', '.md', '.mjs', '.txt']);
const blockedDirectories = new Set(['.git', 'node_modules']);

async function collectTextFiles(directory) {
  const entries = await readdir(directory);
  const files = [];

  for (const entry of entries) {
    if (blockedDirectories.has(entry)) {
      continue;
    }

    const path = join(directory, entry);
    const entryStat = await stat(path);

    if (entryStat.isDirectory()) {
      files.push(...await collectTextFiles(path));
      continue;
    }

    if (textExtensions.has(extname(entry))) {
      files.push(path);
    }
  }

  return files;
}

test('public files do not contain local paths, credentials, or private identity markers', async () => {
  const files = await collectTextFiles(extensionDirectory);
  const forbiddenPatterns = [
    { label: 'Windows user path', pattern: new RegExp('C:' + '\\\\Users', 'i') },
    { label: 'workspace folder', pattern: new RegExp('plugin-image' + '-wordpress', 'i') },
    { label: 'temporary ecommerce path', pattern: new RegExp('Documents' + '\\\\ecommerce', 'i') },
    { label: 'private key', pattern: /BEGIN [A-Z ]*PRIVATE KEY/ },
    { label: 'token assignment', pattern: /(?:token|secret|api[_-]?key|password)\s*[:=]\s*['"][^'"]{8,}/i }
  ];

  for (const file of files) {
    const contents = await readFile(file, 'utf8');

    for (const forbiddenPattern of forbiddenPatterns) {
      assert.doesNotMatch(contents, forbiddenPattern.pattern, `${forbiddenPattern.label} found in ${file}`);
    }
  }
});

test('manifest keeps least-privilege permissions and no remote code execution', async () => {
  const manifest = JSON.parse(await readFile(resolve(extensionDirectory, 'src/manifest.json'), 'utf8'));

  assert.deepEqual(manifest.permissions, ['downloads']);
  assert.equal(manifest.host_permissions, undefined);
  assert.doesNotMatch(manifest.content_security_policy.extension_pages, /https?:|\*/);
});

test('source and generated extension do not reference remote executable code', async () => {
  const files = await collectTextFiles(extensionDirectory);
  const executableFiles = files.filter((file) => /[\\/](src|dist|scripts)[\\/]/.test(file));

  for (const file of executableFiles) {
    const contents = await readFile(file, 'utf8');
    assert.doesNotMatch(contents, /https?:\/\//i, `remote URL found in ${file}`);
  }
});
