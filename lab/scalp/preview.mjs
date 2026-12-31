// Builds the stand-alone test page of the skin and takes pictures of it.
//
//  node lab/scalp/preview.mjs                      all views into a temporary folder
//  node lab/scalp/preview.mjs near parts cut       only these views
//  node lab/scalp/preview.mjs --out some/folder    where the pictures go
//  node lab/scalp/preview.mjs --page some/file.html   write the page itself, one file, no server needed
//  node lab/scalp/preview.mjs --check              colour and movement checks on the graphics card
//  near:sun  picks another light, near:sun:900x600 another size
//
// Pictures need Playwright with Chromium, installed globally or in the project.
import {readFileSync,writeFileSync,mkdirSync,existsSync,mkdtempSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {dirname,join,resolve} from 'node:path'
import {createRequire} from 'node:module'
import {execSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {build} from 'esbuild'

/** What this tool decides on its own.
 * @returns {object[]} one entry per simplification [none]
 * @equation none, bookkeeping
 * @source written with the code
 * @limits a reviewer should find nothing missing here
 */
export const limits=[
 {id:'preview-playwright',where:'playwright, main',what:'Playwright is taken from the project, else from the global packages. Without --out the pictures go to a new temporary folder. Without a size they are 1200 x 900.',
  why:'The project does not install a browser.',effect:'Pictures need a machine with Playwright.',evidence:'derived'},
 {id:'preview-software',where:'main',what:'Pictures are drawn without a graphics card (SwiftShader).',
  why:'Test machines have none.',effect:'Drawing times printed here say nothing about a real screen.',evidence:'derived'}
]
/** Folder of this file.
 * @type {string} path [none]
 * @equation none, bookkeeping
 * @source none
 * @limits none
 */
const here=dirname(fileURLToPath(import.meta.url))

/** Pack preview.html and everything it imports into one page.
 * @param {object} standIn - optional replacement files by name, for modules that do not exist yet [none]
 * @returns {Promise<string>} HTML text [none]
 * @equation none, bookkeeping
 * @source esbuild
 * @limits none
 */
export async function page(standIn={}){
 const html=readFileSync(join(here,'preview.html'),'utf8'),open='<script type="module">',from=html.indexOf(open)+open.length,to=html.indexOf('</script>',from)
 const swap={name:'stand-in',
  /** Points missing modules to their replacement.
   * @param {object} tool - esbuild plugin tool [none]
   * @returns nothing
   * @equation none, bookkeeping
   * @source esbuild plugin interface
   * @limits a file that exists is never replaced
   */
  setup(tool){
  for(const [name,file] of Object.entries(standIn))tool.onResolve({filter:new RegExp('^\\./'+name.replace('.','\\.')+'$')},()=>existsSync(join(here,name))?null:{path:file})
 }}
 const out=await build({stdin:{contents:html.slice(from,to),resolveDir:here,sourcefile:'preview.html',loader:'js'},bundle:true,format:'esm',minify:true,write:false,plugins:[swap],nodePaths:[join(here,'../../node_modules')],logLevel:'error'})
 return html.slice(0,from)+out.outputFiles[0].text.replaceAll('</script','<\\/script')+html.slice(to)
}

/** Find Playwright in the project or among the global packages.
 * @returns {object} the Playwright module [none]
 * @equation none, bookkeeping
 * @source none
 * @limits throws when it is not installed
 */
function playwright(){
 const require=createRequire(import.meta.url)
 try{return require('playwright')}catch{return require(join(execSync('npm root -g').toString().trim(),'playwright'))}
}

/** Take the pictures asked for on the command line.
 * @param {string[]} words - command line words [none]
 * @returns {Promise<void>} nothing, prints one line per picture [none]
 * @equation none, bookkeeping
 * @source none
 * @limits one browser at a time
 */
async function main(words){
/** Takes an option and its value out of the command line.
 * @param {string} name - option such as --out [none]
 * @returns {string} the value, null when it is not given [none]
 * @equation none, bookkeeping
 * @source none
 * @limits none
 */
 const take=name=>{const k=words.indexOf(name);return k<0?null:words.splice(k,2)[1]}
 const target=take('--page'),out=resolve(take('--out')??mkdtempSync(join(tmpdir(),'scalp-preview-'))),stand=take('--stand-in'),extra=take('--change'),checks=words.includes('--check')
 const html=await page(stand?{'follicle.js':resolve(stand)}:{})
 if(target){writeFileSync(target,html);console.log('page',resolve(target),(html.length/1e6).toFixed(1)+' MB');return}
 mkdirSync(out,{recursive:true})
 const folder=mkdtempSync(join(tmpdir(),'scalp-page-')),file=join(folder,'page.html');writeFileSync(file,html)
 const browser=await playwright().chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 try{
  const tab=await browser.newPage({viewport:{width:1200,height:900}}),errors=[]
  tab.on('pageerror',e=>errors.push(String(e)));tab.on('console',m=>{if(m.type()==='error'||/THREE|WARNING: Shader|ERROR/.test(m.text()))errors.push(m.text().slice(0,1500))})
  await tab.goto(pathToFileURL(file).href+'#wait');await tab.waitForFunction('window.ready',null,{timeout:60000})
  if(checks){
   console.log('dome',JSON.stringify(await tab.evaluate('dome()')))
   console.log('parity',JSON.stringify(await tab.evaluate('parity(tent([-.2,.3]))')))
  }
  const names=words.filter(w=>!w.startsWith('--'))
  for(const word of names.length||checks?names:await tab.evaluate('Object.keys(views)')){
   const [name,light,size]=word.split(':'),[width,height]=(size??'1200x900').split('x').map(Number)
   await tab.setViewportSize({width,height})
   const report=await tab.evaluate(([name,light,extra])=>show(name,{...(light?{light}:{}),...(extra?new Function('return ('+extra+')')():{})}),[name,light,extra])
   const picture=join(out,name+(light?'-'+light:'')+'.png')
   await tab.evaluate(()=>document.body.classList.toggle('bare',!state.cut));await tab.evaluate(()=>{document.querySelector('nav').style.display='none'})
   await tab.screenshot({path:picture})
   console.log(picture,Object.entries(report).map(([k,v])=>k+' '+(typeof v==='number'?Math.round(v):v)).join(', '))
   if(errors.length)break
  }
  if(errors.length){console.error(errors.slice(0,4).join('\n---\n'));process.exitCode=1}
 }finally{await browser.close()}
}
if(process.argv[1]===fileURLToPath(import.meta.url))await main(process.argv.slice(2))
