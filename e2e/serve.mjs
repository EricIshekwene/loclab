// Serves the built website the way the host does: with the addresses and
// headers of vercel.json, compressed, and with files loaded from memory.
//   node e2e/serve.mjs [port] [folder]
import {createServer} from 'node:http'
import {readFile, stat} from 'node:fs/promises'
import {gzipSync} from 'node:zlib'
import path from 'node:path'

const [port = '5300', folder = 'dist'] = process.argv.slice(2), root = path.resolve(import.meta.dirname, '..', folder)
const {rewrites, headers} = JSON.parse(await readFile(path.join(import.meta.dirname, '../vercel.json'), 'utf8'))
const types = {html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', webp: 'image/webp', bin: 'application/octet-stream', wasm: 'application/wasm', woff2: 'font/woff2',
  json: 'application/json', svg: 'image/svg+xml', png: 'image/png', txt: 'text/plain; charset=utf-8'}
const ready = new Map()

createServer(async (request, response) => {
  const asked = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
  const name = rewrites.find(r => new RegExp('^' + r.source + '$').test(asked))?.destination ?? (asked.endsWith('/') ? asked + 'index.html' : asked), file = path.join(root, name)
  if (!file.startsWith(root)) { response.writeHead(403).end(); return }
  try {
    // A new build replaces what is kept.
    const {mtimeMs: made} = await stat(file)
    if (ready.get(file)?.made !== made) {
      const body = await readFile(file), type = types[path.extname(file).slice(1)] ?? 'application/octet-stream', packed = !/image|woff2/.test(type)
      ready.set(file, {made, type, packed, body: packed ? gzipSync(body) : body})
    }
    const {type, packed, body} = ready.get(file), own = headers.filter(h => new RegExp('^' + h.source + '$').test(asked)).flatMap(h => h.headers.map(({key, value}) => [key, value]))
    response.writeHead(200, {'Content-Type': type, ...(packed ? {'Content-Encoding': 'gzip'} : {}), ...Object.fromEntries(own)}).end(body)
  } catch { response.writeHead(404, {'Content-Type': 'text/plain'}).end('Not found') }
}).listen(Number(port), () => console.log(`LocLab is at http://localhost:${port}/`))
