// Loose hair as it really lies: patches of coils that were solved hair by hair with the strand physics, used again and again.
//
// A patch holds a few hundred hairs of 60 mm on a square of flat skin whose borders join up, so it can be laid side by
// side without a seam. It was made once by strands/studies/loose.mjs: every hair elastic, touching and rubbing its
// neighbours, under its own weight, from combed straight to rest. A head takes its hairs from there: each hole gets the
// nearest hair of the patch, cut to its length of today.
//
//   const near = await crowdFor({turnMm: 6.34, coilRise: .386, flipChance: .3})
//   near.wrap; near.pores; near.points; near.first      // see `readCrowd`
import {crowdList} from './crowds/list.js'
const {abs,floor,log,max,min,round,sqrt}=Math

/** Distance of the points along the hair in the files [mm], and size of one unit of their numbers [mm]. */
export const step=.5,unit=1/400

/** Puts a solved patch into a file: 'CRW1', length of the text, text (JSON, filled up to 4 bytes), then 16-bit numbers.
 * @param {object} about - what was solved: turnMm, coilRise, flipChance, wrap [mm], lean [deg], … @param {number[][]} pores - x y of every hole [mm] @param {number[]} group - number of the hair group of every hole
 * @param {ArrayLike<number>[]} lines - x y z of every hair from its hole on, every `step` mm, counted from its hole [mm]
 */
export function packCrowd(about,pores,group,lines){
 const text=new TextEncoder().encode(JSON.stringify({...about,step,unit,hairs:lines.length,group,places:lines.map(l=>l.length/3)})),long=4*Math.ceil(text.length/4),total=lines.reduce((n,l)=>n+l.length,0)
 const out=new Uint8Array(8+long+2*(2*pores.length+total)),view=new DataView(out.buffer);out.set([67,82,87,49]);view.setUint32(4,text.length,true);out.fill(32,8,8+long);out.set(text,8)
 let at=8+long;const put=v=>{const n=round(v/unit);if(abs(n)>32767)throw new Error(`${v} mm does not fit into the file`);view.setInt16(at,n,true);at+=2}
 for(const p of pores){put(p[0]);put(p[1])}for(const l of lines)for(const v of l)put(v)
 return out
}

/** Reads such a file.
 * @returns {{about:object,wrap:number,count:number,group:number[],pores:Float32Array,first:Int32Array,points:Float32Array}} hair j belongs to group[j] and has its hole at pores[2j], pores[2j+1]; its places are first[j] to first[j+1] - 1, x y z from the hole [mm], one every `about.step` mm of hair
 */
export function readCrowd(bytes){
 const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes),view=new DataView(b.buffer,b.byteOffset,b.byteLength);if(b[0]!==67||b[1]!==82||b[2]!==87||b[3]!==49)throw new Error('This is no patch of solved hair')
 const length=view.getUint32(4,true),about=JSON.parse(new TextDecoder().decode(b.subarray(8,8+length))),n=about.hairs,first=new Int32Array(n+1);for(let j=0;j<n;j++)first[j+1]=first[j]+about.places[j]
 let at=8+4*Math.ceil(length/4);const pores=new Float32Array(2*n),points=new Float32Array(3*first[n])
 for(let k=0;k<2*n;k++,at+=2)pores[k]=view.getInt16(at,true)*about.unit
 for(let k=0;k<3*first[n];k++,at+=2)points[k]=view.getInt16(at,true)*about.unit
 return {about,wrap:about.wrap,count:n,group:about.group,pores,first,points}
}

/** The solved patch that is nearest to the hair of a person. A factor of 1.2 in coil size counts as much as 0.05 in its height or 0.2 in the chance of a flip.
 * @param {{turnMm:number,coilRise:number,flipChance:number}} v
 */
export function nearestCrowd(v,list=crowdList){
 let best=null,least=Infinity
 for(const c of list){const d=(log(v.turnMm/c.turnMm)/log(1.2))**2+((v.coilRise-c.coilRise)/.05)**2+((v.flipChance-c.flipChance)/.2)**2;if(d<least){least=d;best=c}}
 return {...best,away:sqrt(least)}
}
const loading=new Map(),ready=new Map()
/** The patch for a person's hair, if `crowdFor` has loaded it before. */
export function loadedCrowd(v){const {file}=nearestCrowd(v),c=ready.get(file);if(!c)throw new Error('The patch of solved hair for this curl is not loaded yet: wait for readySquare(settings) first');return c}
/** Loads the patch for a person's hair, once. @returns {Promise<object>} result of `readCrowd` */
export function crowdFor(v){
 const {file}=nearestCrowd(v);if(!loading.has(file))loading.set(file,(async()=>{
  const url=new URL(`./crowds/${file}`,import.meta.url)
  const crowd=readCrowd(url.protocol==='file:'?await (await import(/* @vite-ignore */'node:fs/promises')).readFile(url):await (await fetch(url)).arrayBuffer());ready.set(file,crowd);return crowd
 })().catch(e=>{loading.delete(file);throw e}))
 return loading.get(file)
}

/** A solved hair fitted to a coil of another size and height: its middle line keeps its way, the turns round it are made wider or lower.
 * @param {object} crowd - result of `readCrowd` @param {number} j - hair @param {{turnMm:number,coilRise:number}} v - wanted coil
 * @returns {{points:Float32Array,step:number}} places from the hole on [mm] and their distance along the hair [mm]
 * @equation size = L / L0; middle line: height x r/r0; turns: x sqrt((1 - r^2)/(1 - r0^2)); both x size
 * @limits a change of r by more than a fifth is not checked against a solved patch
 */
export function fitted(crowd,j,v){
 const a=crowd.first[j],n=crowd.first[j+1]-a,p=crowd.points,size=v.turnMm/crowd.about.turnMm,up=v.coilRise/crowd.about.coilRise,wide=sqrt((1-v.coilRise**2)/(1-crowd.about.coilRise**2)),out=new Float32Array(3*n)
 if(abs(up-1)<.005){for(let i=0;i<3*n;i++)out[i]=p[3*a+i]*size;return {points:out,step:crowd.about.step*size}}
 const half=max(1,round(crowd.about.turnMm/crowd.about.step/2)),sum=new Float64Array(3*(n+1));for(let i=0;i<n;i++)for(let c=0;c<3;c++)sum[3*(i+1)+c]=sum[3*i+c]+p[3*(a+i)+c]
 const first=[0,0,0]
 for(let i=0;i<n;i++){const w=min(half,i,n-1-i);for(let c=0;c<3;c++){const middle=(sum[3*(i+w+1)+c]-sum[3*(i-w)+c])/(2*w+1),q=(middle*(c===2?up:1)+(p[3*(a+i)+c]-middle)*wide)*size;if(!i)first[c]=q;out[3*i+c]=q-first[c]}}
 return {points:out,step:crowd.about.step*size}
}
