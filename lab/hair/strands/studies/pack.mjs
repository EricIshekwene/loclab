// Puts solved patches of the study "loose" into the app: lab/hair/crowds/NAME.bin and the list of them.
//
//   node lab/hair/strands/studies/pack.mjs FOLDER NAME [FOLDER NAME ...]
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {packCrowd,readCrowd,step} from '../../crowd.js'
import {strandSolver} from '../solver.js'
const at=new URL('../../crowds/',import.meta.url).pathname,round=(v,n)=>+v.toFixed(n),solver=await strandSolver()
for(let k=2;k+1<process.argv.length;k+=2){
 const folder=process.argv[k],name=process.argv[k+1],{list,seg,wrap,options:o}=JSON.parse(readFileSync(folder+'/hairs.json','utf8')),x=solver.reopen(new Uint8Array(readFileSync(folder+'/end.strands'))).x,every=Math.round(step/seg)
 if(!wrap||!o.turn)throw new Error(`${folder}: only patches with joined borders and a coil given by --turn and --rise can be packed`)
 const last=JSON.parse(readFileSync(folder+'/result.jsonl','utf8').trim().split('\n').at(-1))
 const lines=list.map(h=>{const p=[];for(let i=0;i<h.nodes;i+=every)for(let c=0;c<3;c++)p.push(x[3*(h.start+i)+c]-(c<2?h.pore[c]:0));return p})
 const about={turnMm:o.turn,coilRise:o.rise,flipChance:o.flip??.3,lengthMm:o.length,lean:o.lean??26,groups:o.groups??100,seed:o.seed,wrap,solvedSeconds:last.time,heightPerHair:last.heightPerHair}
 writeFileSync(`${at}${name}.bin`,packCrowd(about,list.map(h=>h.pore),list.map(h=>h.g),lines))
}
const files=readdirSync(at).filter(f=>f.endsWith('.bin')).sort(),rows=files.map(file=>{const {about:a,count}=readCrowd(readFileSync(at+file));return ` {file:'${file}',turnMm:${a.turnMm},coilRise:${a.coilRise},flipChance:${a.flipChance},lengthMm:${a.lengthMm},wrap:${round(a.wrap,3)},hairs:${count}},`})
writeFileSync(at+'list.js',`// Written by strands/studies/pack.mjs: the patches of solved loose hair in this folder.\nexport const crowdList=[\n${rows.join('\n')}\n]\n`)
console.log(files.map(f=>`${f} ${readFileSync(at+f).length} bytes`).join('\n'))
