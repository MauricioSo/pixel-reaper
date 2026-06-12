import initWasm, { get_image_dimensions, process_image } from './wasm/image_optimizer_wasm.js';
import { createPopupController } from './popup-controller.js';

const popupController = createPopupController({
  browserApis: {
    Blob,
    FileReader,
    chrome,
    createImageBitmap,
    document,
    showDirectoryPicker: window.showDirectoryPicker?.bind(window)
  },
  elements: {
    dropZone: document.querySelector('#drop-zone'),
    formatSelect: document.querySelector('#format'),
    outputFolderButton: document.querySelector('#pick-folder'),
    qualityInput: document.querySelector('#quality'),
    qualityOutput: document.querySelector('#quality-output'),
    resizeCheckbox: document.querySelector('#resize-enabled'),
    resizeHeightInput: document.querySelector('#resize-height'),
    resizeSection: document.querySelector('.resize'),
    resizeWidthInput: document.querySelector('#resize-width'),
    results: document.querySelector('#results'),
    status: document.querySelector('#status')
  },
  wasmApi: {
    getImageDimensions: get_image_dimensions,
    init: initWasm,
    processImage: process_image
  }
});

popupController.initializePopup();
