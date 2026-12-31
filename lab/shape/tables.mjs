// Makes the two generated files of this folder. Run it from the repository root with Node 24:
//
//  node lab/shape/tables.mjs                       template-data.js, from mint.glb and sim-engine.js
//  node lab/shape/tables.mjs PATH/heads-data       also population-data.js, from the summary files in that folder
//
// Only means, spreads and correlations of groups are read, never a row of a single person.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import data from '../data.js'
const {PI,abs,atan2,cos,floor,hypot,max,min,sin}=Math

/** What this script decides on its own.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source written with the code
 * @limits a reviewer should find nothing missing here
 */
export const limits=[
 {id:'table-ear-root',where:'earRoot',what:'The line where the ear grows out of the head was read by hand from cuts through mint.glb at eleven heights.',
  why:'The mesh has no names for its parts.',effect:'Off by about 2 mm.',evidence:'derived'},
 {id:'table-ear-bridge',where:'bridge',what:'Under the root of the ear the wide map is a smooth bridge between the skin around it.',
  why:'There is no scalp under an ear. A ray would end somewhere in the ear.',effect:'The map has a surface where no hair can grow. `lines.earBorder` marks it.',evidence:'assumption'}
]

const middle=[0,8,53],columns=135,perRadian=50,startU=-1.34
/** Rows of the wide map before and after today's 167 rows.
 * @type {object} front: down to v = -1.50; back: up to v = 2.54 [rows of 0.02 rad]
 * @equation -1.12 - 19 x 0.02 = -1.50; 2.20 + 17 x 0.02 = 2.54
 * @source a hairline 3 SD below the mean of Black men lies near v = -1.3 on this head; at v = 2.58 a ray runs along the neck and out through its cut end
 * @limits none
 */
const extra={front:19,back:17}

/** Root of the ear seen from the side, on the wearer's right. Left is taken as its mirror image.
 * @type {number[][]} closed list of [y, z] in head axes [mm]
 * @equation none, read from cuts at z = 44, 40, 36, 30, 24, 18, 10, 2, -6, -12, -16
 * @source mint.glb
 * @limits see limits: table-ear-root
 */
export const earRoot=[[15,41.5],[8,39],[3.5,33],[1,26],[-.5,18],[-.5,10],[-1,2],[.5,-6],[2.5,-12],[5,-15],[9,-14],[13.5,-8],[18,-3],[22.5,1],[28.5,9],[30.5,18],[30.5,25],[29.5,31],[26,37],[20,41]]

/** Today's mesh, turned and scaled as in lab/assets.mjs.
 * @returns {object} {positions, index} [mm]
 * @equation x, -z, y of the file times 155
 * @source lab/data.js `raw`, packed from mint.glb (CC0)
 * @limits none
 */
function mesh(){
 const bytes=i=>{const b=Buffer.from(data.raw[i],'base64');return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)}
 const a=new Float32Array(bytes(0)),positions=a.map((_,i)=>i%3===0?a[i]:i%3===1?-a[i+1]:a[i-1]).map(x=>x*155)
 return {positions,index:new Uint32Array(bytes(3))}
}

/** First crossing of a ray from the middle of the head with the mesh.
 * @param {object} head - {positions, index} [mm]
 * @returns {Function} (u, v) -> distance [mm]
 * @equation Moeller and Trumbore
 * @source `lookup` in LocLab.py did the same for today's map
 * @limits none
 */
function caster({positions:P,index:I}){
 return (u,v)=>{
  const d=[sin(u),sin(v)*cos(u),cos(v)*cos(u)];let best=Infinity
  for(let t=0;t<I.length;t+=3){
   const a=3*I[t],b=3*I[t+1],c=3*I[t+2],ax=P[b]-P[a],ay=P[b+1]-P[a+1],az=P[b+2]-P[a+2],bx=P[c]-P[a],by=P[c+1]-P[a+1],bz=P[c+2]-P[a+2]
   const px=d[1]*bz-d[2]*by,py=d[2]*bx-d[0]*bz,pz=d[0]*by-d[1]*bx,det=ax*px+ay*py+az*pz
   if(abs(det)<1e-12)continue
   const tx=middle[0]-P[a],ty=middle[1]-P[a+1],tz=middle[2]-P[a+2],s=(tx*px+ty*py+tz*pz)/det
   if(s<-1e-9||s>1+1e-9)continue
   const qx=ty*az-tz*ay,qy=tz*ax-tx*az,qz=tx*ay-ty*ax,r=(d[0]*qx+d[1]*qy+d[2]*qz)/det
   if(r<-1e-9||s+r>1+1e-9)continue
   const far=(bx*qx+by*qy+bz*qz)/det
   if(far>1&&far<best)best=far
  }
  return best
 }
}

/** Tells whether a point of the side of the head lies in the root of the ear.
 * @param {number} y - to the back [mm]
 * @param {number} z - up [mm]
 * @param {number} margin - width added around the root [mm]
 * @returns {boolean} true inside [none]
 * @equation even and odd crossings, or closer to an edge than the margin
 * @source none, geometry
 * @limits none
 */
export function inEar(y,z,margin=0){
 let inside=false,near=Infinity
 for(let i=0,j=earRoot.length-1;i<earRoot.length;j=i++){
  const [a,b]=earRoot[i],[c,d]=earRoot[j],s=min(1,max(0,((y-a)*(c-a)+(z-b)*(d-b))/((c-a)**2+(d-b)**2)))
  near=min(near,hypot(a+s*(c-a)-y,b+s*(d-b)-z))
  if((b>z)!==(d>z)&&y<(c-a)*(z-b)/(d-b)+a)inside=!inside
 }
 return inside||near<margin
}

/** Lays a smooth bridge over the marked cells of the map.
 * @param {Float64Array} map - radii, changed in place [mm]
 * @param {Uint8Array} hole - 1 where the bridge goes [none]
 * @param {number} rows - rows of the map [none]
 * @returns {number} largest last change [mm]
 * @equation every marked cell is the mean of its four neighbours, repeated
 * @source none, geometry
 * @limits see limits: table-ear-bridge
 */
function bridge(map,hole,rows){
 let last=0
 for(let n=0;n<4000;n++){
  last=0
  for(let k=0;k<map.length;k++)if(hole[k]){
   const i=k%columns,j=floor(k/columns);let sum=0,count=0
   if(i){sum+=map[k-1];count++}if(i<columns-1){sum+=map[k+1];count++}if(j){sum+=map[k-columns];count++}if(j<rows-1){sum+=map[k+columns];count++}
   last=max(last,abs(sum/count-map[k]));map[k]=sum/count
  }
  if(last<1e-5)break
 }
 return last
}

/** Writes template-data.js.
 * @returns nothing, prints what it did
 * @equation none, bookkeeping
 * @source mint.glb by lab/data.js; sim-engine.js
 * @limits none
 */
function template(){
 const cast=caster(mesh()),today=data.shell,rows=extra.front+167+extra.back,map=new Float64Array(columns*rows),hole=new Uint8Array(columns*rows)
 // The same rays inside today's map show that this caster and the old one agree.
 let worst=0;for(let k=0;k<today.length;k+=97)worst=max(worst,abs(cast(startU+(k%columns)/perRadian,-1.12+floor(k/columns)/perRadian)-today[k]))
 console.log('largest difference from today\'s map',worst.toFixed(4),'mm')
 for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
  const k=j*columns+i,row=j-extra.front
  if(row>=0&&row<167){map[k]=today[row*columns+i];continue}
  const u=startU+i/perRadian,v=-1.12+row/perRadian,r=map[k]=cast(u,v)
  hole[k]=abs(u)>.6&&inEar(middle[1]+r*sin(v)*cos(u),middle[2]+r*cos(v)*cos(u),3)?1:0
 }
 console.log('cells under the ear',hole.reduce((a,b)=>a+b),'last change',bridge(map,hole,rows).toExponential(1))
 let jump=0;for(let k=0;k<map.length;k++){const j=floor(k/columns)-extra.front;if(k%columns&&(j<0||j>=167))jump=max(jump,abs(map[k]-map[k-1]))}
 console.log('largest step between two neighbours in the new part',jump.toFixed(2),'mm')
 // The bare border: from the middle of the ear outwards until the root and its 5 mm are left, on the skin itself.
 const {positions:P,index:I}=mesh(),skin=(y,z)=>{let best=Infinity
  for(let t=0;t<I.length;t+=3){const [a,b,c]=[I[t],I[t+1],I[t+2]].map(i=>[P[3*i],P[3*i+1],P[3*i+2]]);if(min(a[0],b[0],c[0])>-30)continue
   const d=(b[1]-a[1])*(c[2]-a[2])-(c[1]-a[1])*(b[2]-a[2]);if(abs(d)<1e-9)continue
   const s=((y-a[1])*(c[2]-a[2])-(c[1]-a[1])*(z-a[2]))/d,r=((b[1]-a[1])*(z-a[2])-(y-a[1])*(b[2]-a[2]))/d;if(s<-1e-9||r<-1e-9||s+r>1+1e-9)continue
   const x=-(a[0]+s*(b[0]-a[0])+r*(c[0]-a[0]));if(x>35&&x<best)best=x}
  return best}
 const ear=Array.from({length:36},(_,k)=>{
  const turn=2*PI*k/36;let r=2;while(inEar(14+r*sin(turn),13+r*cos(turn),5))r+=.1
  const y=14+r*sin(turn),z=13+r*cos(turn),x=skin(y,z),v=atan2(y-middle[1],z-middle[2])
  return [+atan2(x,hypot(y-middle[1],z-middle[2])).toFixed(4),+(v<0?v+2*PI:v).toFixed(4)]})
 console.log('border of the ear: u',min(...ear.map(p=>p[0])),'to',max(...ear.map(p=>p[0])),'v',min(...ear.map(p=>p[1])),'to',max(...ear.map(p=>p[1])))
 const text=readFileSync(new URL('../../sim-engine.js',import.meta.url),'utf8'),ring=text.match(/const shell = new Uint16Array\(\[([\d,]+)\]\)/)[1].split(',').map(Number)
 if(ring.length!==80*41)throw Error('The coarse shell of sim-engine.js has another size.')
 const cut=(from,to)=>JSON.stringify(Array.from(map.subarray(from*columns,to*columns),r=>+r.toFixed(4)))
 writeFileSync(new URL('template-data.js',import.meta.url),`// Generated by lab/shape/tables.mjs from mint.glb (CC0) and sim-engine.js. Do not edit.
// front, back: rows of radii before and after lab/data.js \`shell\`, mm. ring: the coarse shell of sim-engine.js, quarter mm. ear: bare border round the ear, [u, v] in rad.
export default {columns:${columns},front:${cut(0,extra.front)},
back:${cut(extra.front+167,rows)},
ring:${JSON.stringify(ring)},
ear:${JSON.stringify(ear)}}
`)
}

/** Writes population-data.js from the summary files.
 * @param {string} folder - path of `heads-data` [none]
 * @returns nothing, prints what it did
 * @equation none, bookkeeping
 * @source ansur2-model.json, ansur2-black-women-bare.json, ansur2-summary.csv (US Army survey 2010-2012, cleared for unlimited public release)
 * @limits none
 */
function population(folder){
 const read=name=>readFileSync(join(folder,name),'utf8'),model=JSON.parse(read('ansur2-model.json')),bare=JSON.parse(read('ansur2-black-women-bare.json'))
 const rows=read('ansur2-summary.csv').trim().split('\n').map(l=>l.trim().split(',')),column=name=>rows[0].indexOf(name)
 const upper=c=>c.flatMap((r,i)=>r.slice(i+1)),groups={}
 const add=(key,title,sex,g,evidence)=>{groups[key]={title,sex,n:g.n,evidence,mean:g.mean,sd:g.sd,upper:upper(g.corr)}}
 // For groups without a printed matrix: their own means and spreads, the correlations of everybody of that sex.
 const other=(key,title,sex,race)=>{const pick=what=>model.parameters.map(m=>+rows.find(r=>r[0]===race&&r[1]===sex&&r[2]===m)[column(what)]),n=+rows.find(r=>r[0]===race&&r[1]===sex)[column('n')]
  add(key,title,sex,{n,mean:pick('mean').map(x=>+x.toFixed(2)),sd:pick('sd'),corr:model.groups['all-'+sex].corr},'measured, correlations of all '+(sex==='male'?'men':'women'))}
 add('black men','Black men','male',model.groups['black-male'],'measured')
 add('black women','Black women, bare scalp estimate','female',bare,'derived')
 add('white men','White men','male',model.groups['white-male'],'measured')
 add('white women','White women','female',model.groups['white-female'],'measured, some hair under the tape')
 other('hispanic men','Hispanic men','male','hispanic');other('hispanic women','Hispanic women','female','hispanic')
 other('asian men','Asian men','male','asian');other('asian women','Asian women','female','asian')
 add('all men','All men','male',model.groups['all-male'],'measured');add('all women','All women','female',model.groups['all-female'],'measured, some hair under the tape')
 writeFileSync(new URL('population-data.js',import.meta.url),`// Generated by lab/shape/tables.mjs from summary tables of the US Army survey ANSUR II (2010-2012, public). Do not edit.
// Means and spreads between persons in mm, correlations as the upper triangle row by row. No row of a single person is in here.
export default {parameters:${JSON.stringify(model.parameters)},
groups:{
${Object.entries(groups).map(([k,g])=>JSON.stringify(k)+':'+JSON.stringify(g)).join(',\n')}}}
`)
 console.log('groups',Object.keys(groups).join(', '))
}

if(process.argv[1]===new URL(import.meta.url).pathname){
 template()
 if(process.argv[2])population(process.argv[2])
}
