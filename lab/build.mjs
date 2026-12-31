// Builds LocLab. Run with Node 24 from the repository root.
//
//   node lab/build.mjs            the website, into dist/
//   node lab/build.mjs --offline  also LocLab.html and TwoLocs.html, which work without internet
import {execFileSync} from 'node:child_process'
import {readFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const root = new URL('..', import.meta.url)
const run = (...args) => execFileSync(process.execPath, args, {cwd: fileURLToPath(root), stdio: 'inherit'})

run('lab/assets.mjs')
run('node_modules/vite/bin/vite.js', 'build')
run('lab/site.mjs')
if (process.argv.includes('--offline')) {
  run('node_modules/vite/bin/vite.js', 'build', '--mode', 'offline')
  // The same app twice. The name of a file can change, so each says inside
  // which view it opens.
  const licences = readFileSync(new URL('dist-offline/licences.txt', root), 'utf8').replaceAll('</script', '<\\/script')
  const page = readFileSync(new URL('dist-offline/index.html', root), 'utf8').replace(/<\/body>\s*<\/html>\s*$/, () => `  <script type="text/plain" id="licences">${licences}</script>\n  </body>\n</html>\n`), mark = '<html lang="en">'
  if (!page.includes(mark) || !page.includes('id="licences"')) throw Error('The offline page has no <html> tag to mark or no end')
  for (const [name, view] of [['LocLab.html', 'head'], ['TwoLocs.html', 'pair']]) {
    writeFileSync(new URL(name, root), page.replace(mark, `<html lang="en" data-view="${view}">`))
    console.log(name, (page.length / 1e6).toFixed(1), 'MB')
  }
}
