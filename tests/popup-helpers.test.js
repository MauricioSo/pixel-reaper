import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DEFAULT_QUALITY,
  MAX_DIMENSION,
  base64ToBytes,
  buildAvifConfig,
  buildOutputFilename,
  calculateTargetSize,
  clampDimension,
  clampQuality,
  getEncoderQuality,
  getMimeType,
  getProportionalSize,
  normalizeOutputFormat,
  parseJson
} from '../src/popup-helpers.js';

test('clampQuality keeps quality inside Chrome encoder limits', () => {
  assert.equal(clampQuality(Number.NaN), DEFAULT_QUALITY);
  assert.equal(clampQuality(-10), 1);
  assert.equal(clampQuality(45.6), 46);
  assert.equal(clampQuality(120), 100);
});

test('clampDimension keeps dimensions safe for canvas encoding', () => {
  assert.equal(clampDimension(0), 1);
  assert.equal(clampDimension(123.4), 123);
  assert.equal(clampDimension(20000), MAX_DIMENSION);
});

test('calculateTargetSize returns the original size when resize is disabled or empty', () => {
  assert.deepEqual(calculateTargetSize({
    originalWidth: 1600,
    originalHeight: 900,
    resizeEnabled: false,
    requestedWidth: 500,
    requestedHeight: 500
  }), { width: 1600, height: 900 });

  assert.deepEqual(calculateTargetSize({
    originalWidth: 1600,
    originalHeight: 900,
    resizeEnabled: true,
    requestedWidth: 0,
    requestedHeight: Number.NaN
  }), { width: 1600, height: 900 });
});

test('calculateTargetSize preserves aspect ratio when one dimension is provided', () => {
  assert.deepEqual(calculateTargetSize({
    originalWidth: 1600,
    originalHeight: 900,
    resizeEnabled: true,
    requestedWidth: 800,
    requestedHeight: 0
  }), { width: 800, height: 450 });

  assert.deepEqual(calculateTargetSize({
    originalWidth: 1600,
    originalHeight: 900,
    resizeEnabled: true,
    requestedWidth: 0,
    requestedHeight: 450
  }), { width: 800, height: 450 });
});

test('calculateTargetSize uses explicit dimensions when both are provided', () => {
  assert.deepEqual(calculateTargetSize({
    originalWidth: 1600,
    originalHeight: 900,
    resizeEnabled: true,
    requestedWidth: 300,
    requestedHeight: 200
  }), { width: 300, height: 200 });
});

test('getProportionalSize never upscales beyond the original width', () => {
  assert.deepEqual(getProportionalSize(1600, 900, 800), { width: 800, height: 450 });
  assert.deepEqual(getProportionalSize(1600, 900, 2400), { width: 1600, height: 900 });
});

test('buildOutputFilename removes unsafe path characters', () => {
  assert.equal(buildOutputFilename('my:image?.png', 'webp'), 'my-image-.webp');
  assert.equal(buildOutputFilename('folder\\photo.name.jpg', 'avif'), 'folder-photo.name.avif');
});

test('format helpers normalize browser encoder values', () => {
  assert.equal(normalizeOutputFormat('jpeg'), 'jpg');
  assert.equal(normalizeOutputFormat('webp'), 'webp');
  assert.equal(getMimeType('jpeg'), 'image/jpeg');
  assert.equal(getMimeType('webp'), 'image/webp');
  assert.equal(getEncoderQuality('webp', 75), 0.75);
  assert.equal(getEncoderQuality('png', 75), undefined);
});

test('buildAvifConfig maps popup values to WASM configuration', () => {
  assert.deepEqual(buildAvifConfig(
    'sample.photo.png',
    { width: 1600, height: 900 },
    'avif',
    80,
    { width: 800, height: 450 }
  ), {
    breakpoints: { original: 800 },
    formats: ['avif'],
    quality: { avif: 80 },
    slug: 'sample.photo',
    original_width: 1600,
    original_height: 900,
    preserve_original: true
  });
});

test('parseJson preserves objects and parses strings', () => {
  const value = { success: true };

  assert.equal(parseJson(value), value);
  assert.deepEqual(parseJson('{"success":true}'), value);
});

test('base64ToBytes decodes WASM derivative payloads', () => {
  assert.deepEqual([...base64ToBytes('AQIDBA==')], [1, 2, 3, 4]);
});
