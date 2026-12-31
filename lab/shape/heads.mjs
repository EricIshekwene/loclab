// Pictures of heads from the front, the side and above.
// Run: node lab/shape/heads.mjs <folder>     (needs `npm run` assets, see README.md, and a global Playwright)
import {execSync} from 'node:child_process'
import {createServer} from 'node:http'
import {createRequire} from 'node:module'
import {mkdirSync,readFileSync} from 'node:fs'
import {extname,join,normalize} from 'node:path'
import {fileURLToPath} from 'node:url'
import {drawHead,presets} from './population.js'
const folder=process.argv[2];if(!folder)throw Error('Say where the pictures go: node lab/shape/heads.mjs <folder>')
mkdirSync(folder,{recursive:true})
const root=fileURLToPath(new URL('../../',import.meta.url)),types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.json':'application/json'}
const server=createServer((ask,answer)=>{
 const path=normalize(decodeURIComponent(new URL(ask.url,'http://x').pathname));if(path.includes('..'))return answer.writeHead(403).end()
 try{const b=readFileSync(join(root,path));answer.writeHead(200,{'content-type':types[extname(path)]??'application/octet-stream'}).end(b)}catch{answer.writeHead(404).end()}
})
await new Promise(done=>server.listen(0,'127.0.0.1',done))
const {chromium}=createRequire(import.meta.url)(join(execSync('npm root -g').toString().trim(),'playwright'))
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:1680,height:640}}),faults=[];page.on('pageerror',e=>faults.push(e.message));page.on('console',m=>{if(m.type()==='error')faults.push(m.text())})
 await page.goto(`http://127.0.0.1:${server.address().port}/lab/shape/heads.html`);await page.waitForFunction(()=>window.ready,null,{timeout:60000}).catch(e=>{throw Error(faults.join('\n')||e.message)})
 const heads=[['Today\'s head',{}],...Object.entries(presets).map(([preset,p])=>[p.title,{preset}])]
 let n=0;for(const [title,settings] of heads){await page.evaluate(([a,b])=>{window.draw(a,b)},[title,settings]);await page.screenshot({path:join(folder,`${String(++n).padStart(2,'0')}-${settings.preset??'today'}.png`)})}
 // With shoulders, and six people drawn at random.
 for(const [name,title,settings] of [['body-man','Average man with shoulders',{preset:'average-man'}],['body-woman','Average woman with shoulders',{preset:'average-woman'}]]){await page.evaluate(([a,b])=>{window.draw(a,b,true)},[title,settings]);await page.screenshot({path:join(folder,name+'.png')})}
 for(let seed=1;seed<=6;seed++){await page.evaluate(([a,b])=>{window.draw(a,b)},[`Drawn at random, seed ${seed}`,drawHead(seed)]);await page.screenshot({path:join(folder,`random-${seed}.png`)})}
 if(faults.length)throw Error(faults.join('\n'));console.log('pictures in',folder)
}finally{await browser.close();server.close()}
