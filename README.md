# Chrome Extension

Extensión simple para convertir imágenes en el navegador usando el mismo core Rust/WASM del plugin.

## Desarrollo

```bash
cd image-optimizer-wasm
wasm-pack build --target web --out-dir ../wasm

cd ../chrome-extension
npm run build
npm test
```

Después carga `chrome-extension` como extensión sin empaquetar en `chrome://extensions`.

También puedes cargar directamente `chrome-extension/dist` si prefieres usar solo la carpeta generada.

## Tests

`npm test` genera `dist` y ejecuta pruebas con `node:test` para validar helpers del popup, flujos de integración/E2E simulados, manifest, referencias HTML, controles de seguridad y archivos requeridos por Chrome.

## Guardado

Chrome no permite escribir automáticamente en la carpeta original de archivos arrastrados. Para guardar junto a los originales, el usuario debe elegir esa carpeta como carpeta de salida. Si la File System Access API no está disponible, la extensión descarga los archivos mediante el gestor de descargas del navegador.
