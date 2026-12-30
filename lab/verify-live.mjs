// Run after Vercel reports success. Optionally require the exact deployed SHA.
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const origin='https://loclab-iota.vercel.app'
async function get(path,type) {
  const response = await fetch(origin+path,{redirect:'error',signal:AbortSignal.timeout(90000)})
  assert.equal(response.status,200,path+' returned HTTP '+response.status)
  assert(response.headers.get('content-type')?.startsWith(type),'Unexpected content at '+path)
  return response
}
const release=await (await get('/release.json','application/json')).json()
if (process.argv[2]) assert.equal(release.commit,process.argv[2])
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
for (const [src,paths] of [['LocLab.html',['/','/head','/LocLab.html']],['TwoLocs.html',['/two-locs','/TwoLocs.html']]]) {
  const local = digest(readFileSync(src))
  assert.equal(local,release.sha256[src],'Build mismatch for '+src)
  for(const path of paths) {
    const body = await (await get(path,'text/html')).arrayBuffer()
    assert.equal(digest(new Uint8Array(body)),local,'Unexpected page at '+path)
    console.log(path,'matches',src,body.byteLength,'bytes')
  }
}
console.log('Live release verified',release.commit)
