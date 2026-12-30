// Deploy only the two standalone documents. Keep the links used by offline
// cases working on the website, including direct links with URL fragments.
import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const pages = {'index.html':'LocLab.html','LocLab.html':'LocLab.html','TwoLocs.html':'TwoLocs.html'}
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const commit = process.env.VERCEL_GIT_COMMIT_SHA
const release = {commit:/^[a-f0-9]{40}$/.test(commit) ? commit : null,sha256:{}}
mkdirSync('dist',{recursive:true})
for (const [dest,src] of Object.entries(pages)) {
  const doc = readFileSync(src)
  assert.equal(doc.includes('data-workspace="pair"'),src==='TwoLocs.html')
  for (const id of ['sectionWorker','bundleWorker','fieldWorker','fieldWasm']) {
    assert(doc.includes('id="'+id+'"'),src+' is missing '+id)
  }
  writeFileSync('dist/'+dest,doc)
  release.sha256[dest]=digest(doc)
  assert.equal(digest(readFileSync('dist/'+dest)),release.sha256[dest])
}
writeFileSync('dist/release.json',JSON.stringify(release,null,2)+'\n')
// Refuse to upload a stray file accidentally placed in the publish directory.
assert.deepEqual(readdirSync('dist').sort(),[...Object.keys(pages),'release.json'].sort())
console.log('Verified Full head, Two locs and the release manifest.')
