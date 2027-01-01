// Run after a deployment: does the live site serve the build that it says it
// is, at every address? Give the expected commit to check that too.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

const origin = process.env.ORIGIN ?? 'https://loclab-iota.vercel.app'
async function get(path, type) {
  const response = await fetch(origin + path, {redirect: 'error', signal: AbortSignal.timeout(90000)})
  assert.equal(response.status, 200, path + ' returned HTTP ' + response.status)
  assert(response.headers.get('content-type')?.startsWith(type), 'Unexpected content at ' + path)
  return Buffer.from(await response.arrayBuffer())
}
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const release = JSON.parse(await get('/release.json', 'application/json'))
if (process.argv[2]) assert.equal(release.commit, process.argv[2])
// A mistyped address opens LocLab too.
for (const path of ['/', '/head', '/two-locs', '/scalp', '/LocLab.html', '/TwoLocs.html', '/no-such-page']) {
  assert.equal(digest(await get(path, 'text/html')), release.sha256['index.html'], 'Another page at ' + path)
  console.log(path, 'opens LocLab')
}
const files = Object.entries(release.sha256).filter(([name]) => name !== 'index.html')
await Promise.all(files.map(async ([name, hash]) => assert.equal(digest(await get('/' + name, '')), hash, 'Another file at /' + name)))
console.log(`${files.length} files match the manifest. Commit ${release.commit}.`)
