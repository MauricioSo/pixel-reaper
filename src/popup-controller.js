import {
  base64ToBytes,
  buildAvifConfig,
  buildOutputFilename,
  calculateTargetSize,
  clampQuality,
  getEncoderQuality,
  getMimeType,
  normalizeOutputFormat,
  parseJson
} from './popup-helpers.js';

function createPopupController({ browserApis, elements, wasmApi }) {
  let outputDirectory = null;
  let wasmReady = false;

  async function processFiles(files) {
    elements.results.replaceChildren();
    setStatus(`Reaping ${files.length} image(s)...`);

    for (const file of files) {
      try {
        setStatus(`Reaping ${file.name} into ${elements.formatSelect.value.toUpperCase()}...`);
        const input = new Uint8Array(await file.arrayBuffer());
        const dimensions = parseJson(wasmApi.getImageDimensions(input));

        if (dimensions.error) {
          throw new Error(dimensions.error);
        }

        const format = elements.formatSelect.value;
        const quality = clampQuality(Number(elements.qualityInput.value));
        const targetSize = getTargetSize(dimensions.width, dimensions.height);

        if (format !== 'avif') {
          const output = await convertInBrowser(file, format, quality, targetSize);
          await saveBlob(output.blob, output.filename);
          addResult(`${file.name} -> ${output.filename} | reaped`);
          continue;
        }

        const config = buildAvifConfig(file.name, dimensions, format, quality, targetSize);
        const result = parseJson(wasmApi.processImage(input, JSON.stringify(config)));

        if (!result.success) {
          throw new Error(result.error || 'Conversion failed');
        }

        for (const derivative of result.derivatives) {
          derivative.filename = buildOutputFilename(file.name, derivative.format);
          await saveDerivative(derivative);
          addResult(`${file.name} -> ${derivative.filename} | reaped`);
        }
      } catch (error) {
        addResult(`${file.name}: ${error.message}`, true);
      }
    }

    setStatus('Reaping complete.');
  }

  async function saveDerivative(derivative) {
    const bytes = base64ToBytes(derivative.data_base64);
    const blob = new browserApis.Blob([bytes], { type: `image/${derivative.format}` });

    await saveBlob(blob, derivative.filename);
  }

  async function saveBlob(blob, filename) {
    if (outputDirectory) {
      const handle = await outputDirectory.getFileHandle(filename, { create: true });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return;
    }

    await browserApis.chrome.downloads.download({
      url: await blobToDataUrl(blob),
      filename,
      saveAs: false
    });
  }

  async function convertInBrowser(file, format, quality, targetSize) {
    const bitmap = await browserApis.createImageBitmap(file);
    const canvas = browserApis.document.createElement('canvas');
    canvas.width = targetSize.width;
    canvas.height = targetSize.height;

    const context = canvas.getContext('2d');
    context.drawImage(bitmap, 0, 0, targetSize.width, targetSize.height);
    bitmap.close();

    const mime = getMimeType(format);
    const encoderQuality = getEncoderQuality(format, quality);

    const blob = await new Promise((resolve) => {
      canvas.toBlob(resolve, mime, encoderQuality);
    });

    if (!blob) {
      throw new Error(`Chrome could not encode ${format.toUpperCase()}`);
    }

    return {
      blob,
      filename: buildOutputFilename(file.name, normalizeOutputFormat(format))
    };
  }

  function getTargetSize(originalWidth, originalHeight) {
    return calculateTargetSize({
      originalWidth,
      originalHeight,
      resizeEnabled: elements.resizeCheckbox.checked,
      requestedWidth: Number(elements.resizeWidthInput.value),
      requestedHeight: Number(elements.resizeHeightInput.value)
    });
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new browserApis.FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  function setStatus(message) {
    elements.status.textContent = message;
  }

  function addResult(message, isError = false) {
    const item = browserApis.document.createElement('li');
    item.textContent = message;

    if (isError) {
      item.className = 'error';
    }

    elements.results.prepend(item);
  }

  async function initializeWasm() {
    try {
      await wasmApi.init();
      wasmReady = true;
      setStatus('Ready to reap bytes.');
    } catch (error) {
      setStatus(`WASM failed: ${error.message}`);
    }
  }

  async function chooseOutputFolder() {
    if (!browserApis.showDirectoryPicker) {
      setStatus('Folder picker unavailable. Downloads will be used.');
      return;
    }

    outputDirectory = await browserApis.showDirectoryPicker({ mode: 'readwrite' });
    setStatus('Output folder locked.');
  }

  async function handleDroppedFiles(event) {
    event.preventDefault();

    if (!wasmReady) {
      setStatus('Reaper engine still loading.');
      return;
    }

    const imageFiles = [...event.dataTransfer.files].filter((file) => file.type.startsWith('image/'));

    if (!imageFiles.length) {
      setStatus('No images found in the drop.');
      return;
    }

    await processFiles(imageFiles);
  }

  function updateQualityOutput() {
    elements.qualityOutput.value = `${clampQuality(Number(elements.qualityInput.value))}%`;
  }

  function updateResizeSectionVisibility() {
    elements.resizeSection.classList.toggle('is-open', elements.resizeCheckbox.checked);
  }

  function addPopupEventListeners() {
    elements.qualityInput.addEventListener('input', updateQualityOutput);
    elements.resizeCheckbox.addEventListener('change', updateResizeSectionVisibility);
    elements.outputFolderButton.addEventListener('click', chooseOutputFolder);

    ['dragenter', 'dragover'].forEach((eventName) => {
      elements.dropZone.addEventListener(eventName, (event) => {
        event.preventDefault();
        elements.dropZone.classList.add('is-over');
      });
    });

    ['dragleave', 'drop'].forEach((eventName) => {
      elements.dropZone.addEventListener(eventName, () => {
        elements.dropZone.classList.remove('is-over');
      });
    });

    elements.dropZone.addEventListener('drop', handleDroppedFiles);
  }

  function initializePopup() {
    addPopupEventListeners();
    updateQualityOutput();
    updateResizeSectionVisibility();
    initializeWasm();
  }

  return {
    chooseOutputFolder,
    handleDroppedFiles,
    initializePopup,
    initializeWasm,
    processFiles,
    updateQualityOutput,
    updateResizeSectionVisibility
  };
}

export { createPopupController };
