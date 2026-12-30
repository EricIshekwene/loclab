// Run with Node 24 from the repository root. The two HTML files are self-contained.
import assert from 'node:assert/strict'
import {readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs'
import {gzipSync, gunzipSync} from 'node:zlib'
import {build} from 'esbuild'

const read = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n')
const encoded = path => readFileSync(path).toString('base64')
const safe = text => text.replaceAll('</script', '<\\/script')
const payload = (id, text) => `<script type="text/plain" id="${id}">${safe(text)}</script>`
const escapeHTML = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#x27;')

async function bundle(source) {
  const result = await build({
    absWorkingDir: process.cwd(), entryPoints: [source], bundle: true,
    minify: true, write: false, logLevel: 'error'
  })
  assert.equal(result.outputFiles.length, 1)
  return result.outputFiles[0].text
}

function surfaceLoader() {
  const source = read('lab/skin.cjs').split('const data=')[1].split('\n')[0]
  const {d, ...skin} = JSON.parse(source)
  const raw = Buffer.from(d, 'base64')
  assert.equal(raw.toString('base64'), d, 'Invalid scalp data')
  assert.equal(raw.length, skin.size[0] * skin.size[1] * skin.size[2])
  const packed = gzipSync(raw, {level: 6})
  packed[9] = 255 // Platform-neutral gzip header.
  assert.ok(gunzipSync(packed).equals(raw), 'Scalp compression failed')
  return `if(!globalThis.DecompressionStream)throw Error('Please open this offline file in a current WebGL 2 browser.')
msg.textContent='Preparing the head surface…'
const encoded=atob("${packed.toString('base64')}")
const bytes=new Uint8Array(encoded.length)
for(let i=0;i<bytes.length;i++)bytes[i]=encoded.charCodeAt(i)
const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
const d=new Int8Array(await new Response(stream).arrayBuffer())
if(d.length!==${raw.length})throw Error('Incomplete scalp data')
globalThis.LocLabSkin={...${JSON.stringify(skin)},d}
`
}

function boot(code, independent) {
  return `(async()=>{
const msg=document.getElementById('loadDetail')
${independent ? '' : surfaceLoader()}msg.textContent='Preparing the scene…'
${read('sim-engine.js')}
${safe(code)}
})().catch(e=>{
const box=document.getElementById('load')
box.dataset.fail='true'
document.getElementById('loadTitle').textContent='Could not open the model'
document.getElementById('loadDetail').textContent=e.message
const retry=document.getElementById('loadRetry')
retry.hidden=false;retry.onclick=()=>location.reload()
console.error(e)
})`
}

const app = await bundle('lab/app.js')
let feed = await bundle('lab/feed-worker.js')
let section = await bundle('lab/section-worker.js')
let field = await bundle('lab/field/worker.js')
let pair = app
const {raw} = JSON.parse(read('lab/data.js').split('export default ')[1].trim().replace(/;$/, ''))
for (const [i, entry] of raw.entries()) {
  if (typeof entry !== 'string' || entry.length <= 100) continue
  // Only the contact worker needs the mesh vertices and triangle indices.
  if (i !== 0 && i !== 3) field = field.replaceAll(entry, '')
  feed = feed.replaceAll(entry, '')
  section = section.replaceAll(entry, '')
  pair = pair.replaceAll(entry, '')
}
const workers = payload('bundleWorker', await bundle('lab/parting/worker.js'))
  + payload('sectionWorker', section)
  + payload('feedWorker', feed)
  + payload('fieldWorker', field)
  + payload('fieldWasm', encoded('lab/field/field.wasm'))

const notices = escapeHTML(read('lab/THREE-LICENSE.txt') + '\n\n' + read('lab/DM-OFL.txt') + '\n\n' + read('lab/REACT-LICENSE.txt'))
const licenses = '<details><summary>Third-party licenses</summary><p>Head model from Mint, CC0. Three.js, React and DM Sans notices follow.</p><pre style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px">' + notices + '</pre></details>'
const page = read('lab/shell.html')
  .replace('<script>/*javascript*/', () => workers + '<script>/*javascript*/')
  .replaceAll('<div id="fieldTray"></div>', () => '<div id="fieldTray">' + read('lab/field/tray.html') + '</div>')
  .replaceAll('/*css*/', () => read('lab/style.css') + '\n' + read('lab/loading.css'))
  .replaceAll('__DM__', () => encoded('lab/dm-sans.woff2'))
  .replaceAll('</dialog>', () => licenses + '</dialog>')
assert.ok(page.includes('/*javascript*/') && page.includes('id="fieldWasm"'), 'Missing script slots in lab/shell.html')

function write(dest, independent) {
  const body = independent ? page
    .replaceAll('<body class="loading">', '<body class="loading" data-workspace="pair">')
    .replaceAll('LocLab · Loc simulator', 'LocLab · Two locs')
    .replaceAll('Opening LocLab', 'Opening Two locs')
    .replaceAll('aria-label="Interactive head.', 'aria-label="Interactive two-loc patch.')
    .replaceAll('data-ico="head" class="on"', 'data-ico="head"')
    .replaceAll('data-ico="pair">Two locs', 'data-ico="pair" class="on">Two locs')
    : page.replaceAll('Opening LocLab', 'Opening Full head')
  if (independent) assert.ok(body.includes('data-workspace="pair"'), 'Missing pair workspace marker')
  const html = body.replace('/*javascript*/', () => boot(independent ? pair : app, independent))
  const tmp = `${dest}.${process.pid}.tmp`
  try {
    writeFileSync(tmp, html)
    renameSync(tmp, dest)
  } finally {
    rmSync(tmp, {force: true})
  }
  console.log(dest, Buffer.byteLength(html), 'bytes')
}

write('LocLab.html', false)
write('TwoLocs.html', true)
