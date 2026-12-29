// The application loads its geometry and font from this one document.
import {build} from 'esbuild'
import {readFileSync, writeFileSync} from 'node:fs'
const read = name => readFileSync(name,'utf8')
const {outputFiles} = await build({entryPoints:['lab/app.js'],bundle:true,minify:true,write:false})
const code = [read('lab/skin.cjs'),read('sim-engine.js'),outputFiles[0].text].join('\n').replaceAll('</script','<\\/script')
const font = readFileSync('lab/dm-sans.woff2').toString('base64')
const notices = ['lab/THREE-LICENSE.txt','lab/DM-OFL.txt'].map(read).join('\n\n')
  .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const page = read('lab/shell.html')
 .replace('</dialog>',()=>'<details><summary>Third-party licenses</summary><p>Head model from Mint, CC0. Three.js and DM Sans notices follow.</p><pre style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px">'+notices+'</pre></details></dialog>')
 .replace('/*css*/',()=>read('lab/style.css'))
 .replace('__DM__',()=>font)
 .replace('/*javascript*/',()=>code)
writeFileSync('LocLab.html',page)
console.log('Built LocLab.html')
