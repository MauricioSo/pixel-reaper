const DEFAULT_QUALITY = 82;
const MAX_DIMENSION = 10000;

function clampQuality(value) {
  if (!Number.isFinite(value)) {
    return DEFAULT_QUALITY;
  }

  return Math.min(100, Math.max(1, Math.round(value)));
}

function clampDimension(value) {
  return Math.min(MAX_DIMENSION, Math.max(1, Math.round(value)));
}

function calculateTargetSize({ originalWidth, originalHeight, resizeEnabled, requestedWidth, requestedHeight }) {
  if (!resizeEnabled) {
    return { width: originalWidth, height: originalHeight };
  }

  const hasWidth = Number.isFinite(requestedWidth) && requestedWidth > 0;
  const hasHeight = Number.isFinite(requestedHeight) && requestedHeight > 0;

  if (!hasWidth && !hasHeight) {
    return { width: originalWidth, height: originalHeight };
  }

  if (hasWidth && hasHeight) {
    return { width: clampDimension(requestedWidth), height: clampDimension(requestedHeight) };
  }

  if (hasWidth) {
    const width = clampDimension(requestedWidth);
    return { width, height: Math.max(1, Math.round(width * originalHeight / originalWidth)) };
  }

  const height = clampDimension(requestedHeight);
  return { width: Math.max(1, Math.round(height * originalWidth / originalHeight)), height };
}

function getProportionalSize(originalWidth, originalHeight, targetWidth) {
  const width = Math.min(originalWidth, clampDimension(targetWidth));
  return { width, height: Math.max(1, Math.round(width * originalHeight / originalWidth)) };
}

function buildOutputFilename(filename, format) {
  const basename = filename.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]+/g, '-');
  return `${basename}.${format}`;
}

function normalizeOutputFormat(format) {
  return format === 'jpeg' ? 'jpg' : format;
}

function getMimeType(format) {
  return format === 'jpg' || format === 'jpeg' ? 'image/jpeg' : `image/${format}`;
}

function getEncoderQuality(format, quality) {
  return format === 'png' ? undefined : clampQuality(quality) / 100;
}

function buildAvifConfig(filename, dimensions, format, quality, targetSize) {
  const avifSize = getProportionalSize(dimensions.width, dimensions.height, targetSize.width);

  return {
    breakpoints: { original: avifSize.width },
    formats: [format],
    quality: { [format]: clampQuality(quality) },
    slug: filename.replace(/\.[^.]+$/, ''),
    original_width: dimensions.width,
    original_height: dimensions.height,
    preserve_original: true
  };
}

function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes;
}

function parseJson(value) {
  return typeof value === 'string' ? JSON.parse(value) : value;
}

export {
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
};
