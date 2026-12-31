// Puts solved blocks of the study "inside" into the app: lab/hair/insides/NAME.bin and the list of them.
//
//   node lab/hair/strands/studies/pack-inside.mjs FOLDER NAME [FOLDER NAME ...]
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {packInside,readInside,step} from '../../inside.js'
const at=process.env.INSIDES??new URL('../../insides/',import.meta.url).pathname
for(let k=2;k+1<process.argv.length;k+=2){
 const folder=process.argv[k],name=process.argv[k+1],{list,seg,options:o}=JSON.parse(readFileSync(folder+'/hairs.json','utf8')),every=Math.round(step/seg),sites=o.sites??16,passes=o.passes??4,rows=o.rows??14
 const lines=readFileSync(folder+'/result.jsonl','utf8').trim().split('\n').map(l=>JSON.parse(l)),each=sites/passes,n=list[0].nodes,places=each*n/every,shots=[]
 for(const shot of lines){
  const b=readFileSync(`${folder}/shape-${shot.name}.bin`),x=new Float32Array(b.buffer,b.byteOffset,b.length/4),[P,Y,Z]=shot.size,gap=Y/sites,out=new Float32Array(3*rows*places)
  for(let row=0;row<rows;row++){
   const hairs=list.filter(h=>h.row===row),x0=x[3*hairs[0].start],y0=(row%2)/2*gap,z0=row*Z/rows
   hairs.forEach((h,k)=>{for(let i=0;i<n;i+=every){const p=(k*n+i)/every,f=k*passes+i*passes/n,a=3*(h.start+i),c=3*(row*places+p);out[c]=x[a]-x0-f*P;out[c+1]=x[a+1]-y0-f*gap;out[c+2]=x[a+2]-z0}})
  }
  shots.push(out)
 }
 writeFileSync(`${at}${name}.bin`,packInside({turnMm:o.turn??6.34,coilRise:o.rise??.386,flipChance:o.flip??.3,along:o.along??1.5,periodMm:lines.at(-1).size[0],rows,sites,places,seed:o.seed,shares:lines.map(l=>l.share)},shots))
}
const files=readdirSync(at).filter(f=>f.endsWith('.bin')).sort(),rows=files.map(file=>{const {about:a}=readInside(readFileSync(at+file));return ` {file:'${file}',turnMm:${a.turnMm},coilRise:${a.coilRise},flipChance:${a.flipChance},along:${a.along}},`})
writeFileSync(at+'list.js',`// Written by strands/studies/pack-inside.mjs: the solved blocks of locs in this folder.\nexport const insideList=[\n${rows.join('\n')}\n]\n`)
console.log(files.map(f=>`${f} ${readFileSync(at+f).length} bytes`).join('\n'))
