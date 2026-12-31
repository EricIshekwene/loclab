// Checks the website after a build and writes its manifest: the commit and the
// SHA-256 of every file, for lab/verify-live.mjs.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {join, relative} from 'node:path'
import {fileURLToPath} from 'node:url'

const dist = new URL('../dist/', import.meta.url), commit = process.env.VERCEL_GIT_COMMIT_SHA
const files = readdirSync(dist, {recursive: true, withFileTypes: true}).filter(f => f.isFile()).map(f => relative(fileURLToPath(dist), join(f.parentPath, f.name)).replaceAll('\\', '/')).filter(f => f !== 'release.json').sort()
const page = readFileSync(new URL('index.html', dist), 'utf8')
assert(page.includes('id="root"') && page.includes('/assets/'), 'dist/index.html is not the app')
// Everything that the app loads on its own while it starts.
for (const [what, name] of [['the head', /^assets\/head-.*\.bin$/], ['the scalp', /^assets\/scalp-.*\.bin$/], ['the simulator', /^assets\/sim\.worker-.*\.js$/], ['the hair workers', /^assets\/builder\.worker-.*\.js$/]]) {
  assert(files.some(f => name.test(f)), `${what} is missing from dist/assets`)
}
// Nothing else may be published by accident.
const stray = files.filter(f => !/^(index\.html|licences\.txt|assets\/[\w.-]+-[\w-]{6,}\.(js|css|bin|wasm|webp|woff2|json|png|svg))$/.test(f))
assert.deepEqual(stray, [], 'Unexpected files in dist')
const sha256 = Object.fromEntries(files.map(f => [f, createHash('sha256').update(readFileSync(new URL(f, dist))).digest('hex')]))
writeFileSync(new URL('release.json', dist), JSON.stringify({commit: /^[a-f0-9]{40}$/.test(commit) ? commit : null, sha256}, null, 2) + '\n')
console.log(`The website has ${files.length} files. Manifest written.`)
