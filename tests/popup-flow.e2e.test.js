import assert from 'node:assert/strict';
import test from 'node:test';

import { createPopupController } from '../src/popup-controller.js';

class FakeClassList {
  constructor() {
    this.values = new Set();
  }

  add(value) {
    this.values.add(value);
  }

  remove(value) {
    this.values.delete(value);
  }

  toggle(value, enabled) {
    if (enabled) {
      this.add(value);
      return true;
    }

    this.remove(value);
    return false;
  }

  contains(value) {
    return this.values.has(value);
  }
}

class FakeElement {
  constructor(value = '') {
    this.children = [];
    this.classList = new FakeClassList();
    this.listeners = new Map();
    this.textContent = '';
    this.value = value;
    this.checked = false;
  }

  addEventListener(eventName, listener) {
    this.listeners.set(eventName, listener);
  }

  prepend(item) {
    this.children.unshift(item);
  }

  replaceChildren() {
    this.children = [];
  }
}

class FakeFileReader {
  readAsDataURL(blob) {
    this.result = `data:${blob.type};base64,ZmFrZQ==`;
    this.onload();
  }
}

class FakeImageFile {
  constructor(name, type = 'image/png') {
    this.name = name;
    this.type = type;
  }

  async arrayBuffer() {
    return new Uint8Array([1, 2, 3, 4]).buffer;
  }
}

function createHarness(overrides = {}) {
  const downloads = [];
  const drawCalls = [];
  const elements = {
    dropZone: new FakeElement(),
    formatSelect: new FakeElement(overrides.format || 'webp'),
    outputFolderButton: new FakeElement(),
    qualityInput: new FakeElement(overrides.quality || '82'),
    qualityOutput: new FakeElement(),
    resizeCheckbox: new FakeElement(),
    resizeHeightInput: new FakeElement(overrides.resizeHeight || ''),
    resizeSection: new FakeElement(),
    resizeWidthInput: new FakeElement(overrides.resizeWidth || ''),
    results: new FakeElement(),
    status: new FakeElement()
  };

  elements.resizeCheckbox.checked = Boolean(overrides.resizeEnabled);

  const canvas = {
    height: 0,
    width: 0,
    getContext() {
      return {
        drawImage(bitmap, x, y, width, height) {
          drawCalls.push({ height, width, x, y });
        }
      };
    },
    toBlob(resolve, mime, quality) {
      resolve(new Blob(['encoded'], { type: mime || 'image/webp' }));
      canvas.lastEncoding = { mime, quality };
    }
  };

  const browserApis = {
    Blob,
    FileReader: FakeFileReader,
    chrome: {
      downloads: {
        async download(payload) {
          downloads.push(payload);
          return downloads.length;
        }
      }
    },
    async createImageBitmap(file) {
      return {
        close() {
          file.closed = true;
        }
      };
    },
    document: {
      createElement(tagName) {
        return tagName === 'canvas' ? canvas : new FakeElement();
      }
    },
    showDirectoryPicker: overrides.showDirectoryPicker
  };

  const wasmApi = {
    async init() {},
    getImageDimensions: overrides.getImageDimensions || (() => ({ width: 1600, height: 900 })),
    processImage: overrides.processImage || (() => ({ success: true, derivatives: [] }))
  };

  const controller = createPopupController({ browserApis, elements, wasmApi });

  return { browserApis, canvas, controller, downloads, drawCalls, elements, wasmApi };
}

function createDropEvent(files) {
  return {
    defaultPrevented: false,
    dataTransfer: { files },
    preventDefault() {
      this.defaultPrevented = true;
    }
  };
}

test('E2E: dropped image is resized, encoded in browser, and downloaded', async () => {
  const harness = createHarness({ format: 'webp', quality: '75', resizeEnabled: true, resizeWidth: '800' });
  const file = new FakeImageFile('hero:image.png');
  const event = createDropEvent([file]);

  await harness.controller.initializeWasm();
  await harness.controller.handleDroppedFiles(event);

  assert.equal(event.defaultPrevented, true);
  assert.equal(harness.elements.status.textContent, 'Reaping complete.');
  assert.equal(harness.elements.results.children[0].textContent, 'hero:image.png -> hero-image.webp | reaped');
  assert.deepEqual(harness.drawCalls[0], { x: 0, y: 0, width: 800, height: 450 });
  assert.deepEqual(harness.canvas.lastEncoding, { mime: 'image/webp', quality: 0.75 });
  assert.equal(harness.downloads[0].filename, 'hero-image.webp');
  assert.match(harness.downloads[0].url, /^data:image\/webp;base64,/);
});

test('E2E: AVIF path sends expected WASM config and downloads derivative', async () => {
  let receivedConfig = null;
  const harness = createHarness({
    format: 'avif',
    processImage(input, configJson) {
      receivedConfig = JSON.parse(configJson);
      return {
        success: true,
        derivatives: [{ data_base64: 'AQIDBA==', format: 'avif' }]
      };
    },
    quality: '88',
    resizeEnabled: true,
    resizeWidth: '700'
  });

  await harness.controller.initializeWasm();
  await harness.controller.handleDroppedFiles(createDropEvent([new FakeImageFile('photo.png')]));

  assert.deepEqual(receivedConfig, {
    breakpoints: { original: 700 },
    formats: ['avif'],
    quality: { avif: 88 },
    slug: 'photo',
    original_width: 1600,
    original_height: 900,
    preserve_original: true
  });
  assert.equal(harness.downloads[0].filename, 'photo.avif');
  assert.match(harness.downloads[0].url, /^data:image\/avif;base64,/);
});

test('integration: non-image drops are rejected before processing', async () => {
  const harness = createHarness();
  const event = createDropEvent([{ name: 'notes.txt', type: 'text/plain' }]);

  await harness.controller.initializeWasm();
  await harness.controller.handleDroppedFiles(event);

  assert.equal(harness.elements.status.textContent, 'No images found in the drop.');
  assert.equal(harness.downloads.length, 0);
});

test('integration: files are blocked while WASM is still loading', async () => {
  const harness = createHarness();

  await harness.controller.handleDroppedFiles(createDropEvent([new FakeImageFile('photo.png')]));

  assert.equal(harness.elements.status.textContent, 'Reaper engine still loading.');
  assert.equal(harness.downloads.length, 0);
});

test('integration: selected output directory receives converted files without downloads permission flow', async () => {
  const writtenFiles = [];
  const harness = createHarness({
    async showDirectoryPicker() {
      return {
        async getFileHandle(filename) {
          return {
            async createWritable() {
              return {
                async close() {},
                async write(blob) {
                  writtenFiles.push({ blob, filename });
                }
              };
            }
          };
        }
      };
    }
  });

  await harness.controller.initializeWasm();
  await harness.controller.chooseOutputFolder();
  await harness.controller.handleDroppedFiles(createDropEvent([new FakeImageFile('photo.png')]));

  assert.equal(harness.elements.status.textContent, 'Reaping complete.');
  assert.equal(writtenFiles[0].filename, 'photo.webp');
  assert.equal(harness.downloads.length, 0);
});
