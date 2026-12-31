import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import {defineConfig, type Plugin} from 'vite'
import {viteSingleFile} from 'vite-plugin-singlefile'

const lab = path.resolve(import.meta.dirname, 'lab')

// The simulator's own files also run in Node tests, where they carry their
// data with them. In the app that data is loaded once, as separate files.
function sharedData(): Plugin {
  return {
    name: 'loclab-shared-data',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source.endsWith('lab/skin.cjs') && importer?.includes('sim-engine')) return '\0no-skin.cjs'
    },
    load(id) {
      if (id === '\0no-skin.cjs') return 'module.exports = {}'
    },
    transform(code, id) {
      if (id === path.join(lab, 'data.js')) {
        const {raw, ...rest} = JSON.parse(code.split('export default ')[1].trim().replace(/;$/, ''))
        return {code: 'export default ' + JSON.stringify({...rest, raw: []}), map: null}
      }
    },
  }
}

// Offline copies are one file each, so their workers are written into the page.
function inlineWorkers(): Plugin {
  return {
    name: 'loclab-inline-workers',
    enforce: 'pre',
    transform(code, id) {
      if (/src\/.*\.tsx?$/.test(id) && code.includes('?worker\'')) return {code: code.replaceAll('?worker\'', '?worker&inline\''), map: null}
    },
  }
}

export default defineConfig(({mode}) => {
  const offline = mode === 'offline'
  return {
    plugins: [sharedData(), ...(offline ? [inlineWorkers()] : []), react(), tailwindcss(), ...(offline ? [viteSingleFile()] : [])],
    resolve: {alias: {'@': path.resolve(import.meta.dirname, 'src'), '#lab': lab}},
    assetsInclude: ['**/*.bin', '**/*.wasm'],
    worker: {format: 'iife', plugins: () => [sharedData()]},
    define: {__OFFLINE__: JSON.stringify(offline)},
    build: {
      target: 'es2022',
      outDir: offline ? 'dist-offline' : 'dist',
      emptyOutDir: true,
      assetsInlineLimit: offline ? () => true : 4096,
      chunkSizeWarningLimit: 2000,
    },
  }
})
