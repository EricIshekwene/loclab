import {existsSync, readFileSync, readdirSync} from 'node:fs'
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
    transform(_code, id) {
      // The head itself comes as a file. What is left has one export per part.
      if (id === path.join(lab, 'data.js')) return {code: 'export default {raw: []}', map: null}
      if (id === path.join(lab, 'head-data.js')) {
        const {shell, slots} = JSON.parse(readFileSync(path.join(lab, 'data.js'), 'utf8').split('export default ')[1].trim().replace(/;$/, ''))
        return {code: `export const shell = ${JSON.stringify(shell)}\nexport const slots = ${JSON.stringify(slots)}`, map: null}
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

// The licences of all packages whose code or fonts are in the app, in one file.
// Style sheets don't name their packages, so those four are listed here.
function licences(): Plugin {
  const styles = ['@fontsource-variable/figtree', 'tailwindcss', 'tw-animate-css', 'shadcn'], root = path.resolve(import.meta.dirname, 'node_modules')
  return {
    name: 'loclab-licences',
    apply: 'build',
    generateBundle(_, bundle) {
      const used = new Set(styles)
      for (const part of Object.values(bundle)) if (part.type === 'chunk') {
        for (const id of Object.keys(part.modules)) {
          const name = id.split('/node_modules/').at(-1)
          if (name && name !== id) used.add(name.split('/').slice(0, name.startsWith('@') ? 2 : 1).join('/'))
        }
      }
      const texts = [...used].sort().flatMap(name => {
        const folder = path.join(root, name)
        if (!existsSync(path.join(folder, 'package.json'))) return []
        const about = JSON.parse(readFileSync(path.join(folder, 'package.json'), 'utf8')), file = readdirSync(folder).find(f => /^(licen[cs]e|copying|ofl)/i.test(f))
        return [`${name} ${about.version}, ${about.license ?? 'see below'}\n${about.homepage ?? ''}\n\n${file ? readFileSync(path.join(folder, file), 'utf8').trim() : ''}`]
      })
      this.emitFile({type: 'asset', fileName: 'licences.txt', source: ['LocLab contains the work of others. Thank you.', 'Head model: Mint African Man Head, CC0\nhttps://mint.gg/free-3d-models/african-man-head', ...texts].join(`\n\n${'-'.repeat(72)}\n\n`) + '\n'})
    },
  }
}

export default defineConfig(({mode}) => {
  const offline = mode === 'offline'
  return {
    plugins: [sharedData(), ...(offline ? [inlineWorkers()] : []), react(), tailwindcss(), licences(), ...(offline ? [viteSingleFile()] : [])],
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
