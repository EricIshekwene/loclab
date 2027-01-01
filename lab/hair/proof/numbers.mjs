// What every number of the engine that says something about hair does to a loc when it takes the lowest and the highest value that is possible.
// numbers.js says what those values are. The program reads the engine with one number changed, lets the same locs grow, and compares.
//
//   node lab/hair/proof/numbers.mjs                    all of them, about 40 minutes on four cores; writes numbers.json beside this file
//   node lab/hair/proof/numbers.mjs roots.js wear.js   only these files, printed and not written
//
// Two lives are looked at: two years of everyday life, and fourteen months in which every kind of event of the case file happens once. Numbers that only change the
// picture (shape.js, drawing.js, surface.js) do nothing here; they are listed with their range and called that.
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {numbers,physical} from '../numbers.js'
import {apart,finish,mark,table} from './tools.mjs'
const {abs,max}=Math,here=new URL('../',import.meta.url).href,pictures=['shape.js','drawing.js','surface.js'],heads=6,each=2

/** The engine with one number changed. Every version is read anew, so nothing that one of them kept is left for the next. */
let now={version:0,file:'',source:''}
function change(r,value){
 const path=fileURLToPath(here+r.file),text=readFileSync(path,'utf8'),at=text.indexOf(r.text)+r.at,[old]=/^(0x[0-9a-f]+|\d+\.?\d*(?:e[-+]?\d+)?|\.\d+(?:e[-+]?\d+)?)/i.exec(text.slice(at)),source=text.slice(0,at)+`(${value})`+text.slice(at+old.length)
 return r.file.endsWith('.c')?{file:'days.js',source:built(source.replace(`(${value})`,String(value).includes('.')||/e/.test(String(value))?String(value):/\./.test(old)?value+'.':String(value)))}:{file:r.file,source}
}
/** days.c as a program, the way build.mjs makes it. */
function built(source){
 const dir=mkdtempSync(tmpdir()+'/numbers-');try{
  writeFileSync(dir+'/days.c',source);const line=/execFileSync\('clang',\[([^\]]*)\]/.exec(readFileSync(fileURLToPath(here)+'build.mjs','utf8'))[1],flags=[...line.matchAll(/'([^']*)'/g)].map(m=>m[1]).filter(x=>!['-o','/days.wasm','days.c'].includes(x))
  execFileSync('clang',[...flags,'-o',dir+'/days.wasm',dir+'/days.c'],{stdio:'pipe'})
  return `const text='${readFileSync(dir+'/days.wasm').toString('base64')}'\nexport const module=new WebAssembly.Module(Uint8Array.from(atob(text),c=>c.charCodeAt(0)))\n`
 }finally{rmSync(dir,{recursive:true})}
}
registerHooks({
 resolve(name,context,next){const r=next(name,{...context,parentURL:context.parentURL?.replace(/\?v=\d+$/,'')});return now.version&&r.url.startsWith(here.replace(/hair\/$/,''))?{...r,url:r.url.replace(/\?v=\d+$/,'')+'?v='+now.version}:r},
 load(url,context,next){const plain=url.replace(/\?v=\d+$/,'');return now.version&&plain===here+now.file?{format:'module',source:now.source,shortCircuit:true}:next(plain===url?url:plain,context)},
})

/** Everything that the case file knows, once each, nine days apart, each with its usual options. */
const busy=(eventKinds,names)=>eventKinds.filter(k=>k.ready&&!['cutloose','newpart','shave','split'].includes(k.kind)).map((k,i)=>({kind:k.kind,...Object.fromEntries(k.options.filter(o=>o.ready&&!['every','times','count'].includes(o.key)).map(o=>[o.key,o.value])),day:12+9*i,...(['addhair','combine','snag','snap','repair','interlock','crochet'].includes(k.kind)&&{where:{locs:k.kind==='combine'?names.slice(0,2):names.slice(0,1)}})}))
/** What becomes of the same locs: means over all of them. */
async function results(){
 now.version++
 const load=file=>import(here+file+'?v='+now.version),[{sectionsOf},{grownTo},{personCase,usualCase},{eventKinds,checkEvents}]=await Promise.all(['../design.js','grown.js','proof/tools.mjs','events.js'].map(load)),out={},add=(name,x)=>(out[name]??=[]).push(x)
 const look=(l,name)=>{const c=l.counts(),bears=l.strength(),i=l.pieceAt(l.placeFromTip(c.length/2));add(`length, ${name}`,c.length);add(`width, ${name}`,c.width);add(`weight, ${name}`,c.grams);add(`locked share, ${name}`,c.locked);add(`hairs inside, ${name}`,c.held+c.standing);add(`hairs that fell out, ${name}`,l.lost);add(`pull it bears in the middle, ${name}`,bears[i]??0);add(`hairs that cross to a neighbour, ${name}`,l.crossers().length)}
 for(let q=0;q<heads;q++){
  const seed=201+q,s={...(q?personCase(seed):usualCase()),ageDays:0},plain=sectionsOf(s,{},[])
  for(let j=0;j<each;j++){const {h}=plain[(seed*37+j*61)%plain.length],g=grownTo(h,s);const l=g.loc.another({});for(const day of [90,365,730])look(l.to(day),`day ${day}`)}
  for(let j=0;j<each;j++){
   const {h:spot}=plain[(seed*53+j*47)%plain.length],events=checkEvents(busy(eventKinds,[spot.id,grownTo(spot,s).loc.plot.ids[0]])),{h}=sectionsOf(s,{},events).find(x=>x.h.id===spot.id),l=grownTo(h,s).loc.another({});look(l.to(430),'busy life')
  }
 }
 return Object.fromEntries(Object.entries(out).map(([k,l])=>[k,l.reduce((a,x)=>a+x,0)/l.length]))
}

const list=numbers.filter(r=>physical.includes(r.evidence)&&r.low!==null)
if(process.argv[2]==='do'){
 const jobs=JSON.parse(readFileSync(process.argv[3],'utf8')),done=[]
 for(const [i,value] of jobs){
  // Number -1 stands for the engine as it is; -2 and below for one in which the fitting numbers are off by a millionth, to see what chance alone does.
  if(i===-1)now={...now,file:'',source:''};else if(i<-1){const text=readFileSync(new URL('laws.js',here),'utf8');now={...now,file:'laws.js',source:text.replace('l.value]))',`l.value*(1+${-i}e-6)]))`)}}else now={...now,...change(list[i],value)}
  try{done.push(await results())}catch(e){done.push({error:String(e?.stack??e).slice(0,300)})}
 }
 console.log(JSON.stringify(done))
}else{
 const only=process.argv.slice(2),chosen=list.map((r,i)=>({r,i})).filter(({r})=>!pictures.includes(r.file)&&(!only.length||only.includes(r.file))),controls=[-2,-3,-4,-5,-6,-7]
 const all=[[-1,0],...controls.map(c=>[c,0]),...chosen.flatMap(({r,i})=>[[i,r.low],[i,r.high]])],size=24,parts=[];for(let i=0;i<all.length;i+=size)parts.push(all.slice(i,i+size))
 const dir=mkdtempSync(tmpdir()+'/numbers-'),files=parts.map((p,i)=>{const f=`${dir}/${i}.json`;writeFileSync(f,JSON.stringify(p));return f});console.log(`${chosen.length} numbers, ${all.length} runs of ${heads*each*2} locs`)
 const got=(await apart(import.meta.url,files.map(f=>['do',f]),{cores:+process.env.CORES||4})).flat();rmSync(dir,{recursive:true})
 const base=got[0],names=Object.keys(base),moved=(x,n)=>abs(base[n])<(n.startsWith('locked')?.05:1e-9)?0:100*(x[n]/base[n]-1),noise=Object.fromEntries(names.map(n=>[n,max(...controls.map((_,i)=>abs(moved(got[1+i],n))))]))
 console.log('\nHow much chance alone moves a result when nothing but the last figures of the laws change');table(['result','today','by chance'],names.map(n=>[n,+base[n].toPrecision(3),`${noise[n].toFixed(1)} %`]))
 const rows=chosen.map(({r},j)=>{
  const [a,b]=[0,1].map(q=>got[1+controls.length+2*j+q]);if(a.error||b.error)return {r,error:a.error??b.error}
  // The result that moves most beyond what chance does; every change from today's value, downwards and upwards.
  let best={n:'',low:0,high:0,far:0};for(const n of names){const low=moved(a,n),high=moved(b,n),far=max(0,max(abs(low),abs(high))-noise[n]);if(far>best.far)best={n,low,high,far}}return {r,...best}
 }).sort((x,y)=>(y.far??0)-(x.far??0))
 console.log('\nLowest and highest value that is possible, and what moves most');table(['file','number','value','from','to','kind','changes','at the lowest','at the highest'],rows.filter(x=>!x.error).map(({r,n,low,high})=>[r.file,r.what.slice(0,70),r.value,r.low,r.high,r.evidence,n||'nothing beyond chance',n?`${low.toFixed(0)} %`:'',n?`${high.toFixed(0)} %`:'']))
 const broken=rows.filter(x=>x.error);for(const x of broken)console.log(x.r.file,x.r.text,x.error);mark(!broken.length,`the engine runs with every number at both ends of its range (${broken.length} do not)`)
 console.log('\nThe ten assumptions that matter most:');for(const {r,n,low,high} of rows.filter(x=>!x.error&&x.r.evidence==='assumption').slice(0,10))console.log(`  ${r.what} (${r.file}, ${r.value}, ${r.low} to ${r.high} ${r.unit}): ${n} ${low.toFixed(0)} % to ${high.toFixed(0)} %`)
 if(!only.length)writeFileSync(new URL('numbers.json',import.meta.url),JSON.stringify({made:'node lab/hair/proof/numbers.mjs',noise:Object.fromEntries(Object.entries(noise).map(([k,x])=>[k,+x.toFixed(1)])),rows:rows.map(({r,n,low,high,error})=>error?{file:r.file,text:r.text,error}:{file:r.file,text:r.text,moves:n,low:+low.toFixed(1),high:+high.toFixed(1)})},null,1)+'\n')
 finish()
}
