// Builds the app. Run with Node 24 from the repository root.
//
//   node lab/build.mjs            the website, into dist/
//   node lab/build.mjs --offline  also the two offline files, LocLab.html and TwoLocs.html
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const run = (...args) => execFileSync(process.execPath, args, {cwd: root, stdio: 'inherit'})

run('lab/assets.mjs')
run('node_modules/vite/bin/vite.js', 'build')
if (process.argv.includes('--offline')) run('node_modules/vite/bin/vite.js', 'build', '--mode', 'offline')
