// How coiled hairs lie inside a loc: blocks of an endless loc that were solved hair by hair with the strand physics.
//
// A block was made once by strands/studies/inside.mjs: its borders join up on all six sides, every hair is elastic, touches and
// rubs its neighbours and passes none of them. It was pressed from loose to as dense as a felt, and its shape was kept at several
// steps on the way (`shares` = part of the space that is hair). Every row of the block is one endless hair.
//
// What is kept is how far each place of a hair is away from the straight line it would have as one of many even hairs: `along` the
// loc, and in two directions across it. A loc puts its own hairs on even places and adds these ways (shape.js).
import {insideList} from './insides/list.js'
const {abs,ceil,log,max,min,round,sqrt}=Math

/** Distance of the kept places along the hair [mm], size of one unit of the numbers in the files [mm]. */
export const step=.5,unit=1/400

/** Puts a solved block into a file: 'INS1', length of the text, text (JSON, filled up to 4 bytes), 16-bit numbers.
 * @param {object} about - turnMm, coilRise, flipChance, along (mm of hair per mm of loc), periodMm, rows, sites, places (per row), shares [part of the space] @param {Float32Array[]} shots - for every step: rows x places x 3 ways [mm]
 */
export function packInside(about,shots){
 const text=new TextEncoder().encode(JSON.stringify({...about,step,unit})),long=4*ceil(text.length/4),each=3*about.rows*about.places,out=new Uint8Array(8+long+2*each*shots.length),view=new DataView(out.buffer)
 out.set([73,78,83,49]);view.setUint32(4,text.length,true);out.fill(32,8,8+long);out.set(text,8);let at=8+long
 for(const s of shots){if(s.length!==each)throw new Error('A step of the block has the wrong number of places');for(const v of s){const n=round(v/unit);if(abs(n)>32767)throw new Error(`${v} mm does not fit into the file`);view.setInt16(at,n,true);at+=2}}
 return out
}
/** Reads such a file. @returns {{about:object,shares:number[],ways:Float32Array[],along2:number,across2:number}} `ways[q]` = along, across 1, across 2 [mm] of place p in row r at 3 (r places + p);
 * `along2`, `across2` = mean square of the part of the hair that runs along the loc and across it [mm^2 per mm^2 of hair], so that a loc with other hair per mm can stretch the ways and keep the length of the hair */
export function readInside(bytes){
 const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes),view=new DataView(b.buffer,b.byteOffset,b.byteLength);if(b[0]!==73||b[1]!==78||b[2]!==83||b[3]!==49)throw new Error('This is no solved block of a loc')
 const length=view.getUint32(4,true),about=JSON.parse(new TextDecoder().decode(b.subarray(8,8+length))),each=3*about.rows*about.places;let at=8+4*ceil(length/4)
 const ways=about.shares.map(()=>{const w=new Float32Array(each);for(let k=0;k<each;k++,at+=2)w[k]=view.getInt16(at,true)*about.unit;return w})
 let along2=0,across2=0;const {rows,places}=about,all=rows*places*ways.length;for(const w of ways)for(let r=0;r<rows;r++)for(let p=0;p<places;p++){
  const i=3*(r*places+p),j=3*(r*places+(p+1)%places),x=1/about.along+(w[j]-w[i])/about.step,y=(w[j+1]-w[i+1])/about.step,z=(w[j+2]-w[i+2])/about.step;along2+=x*x/all;across2+=(y*y+z*z)/all
 }
 return {about,shares:about.shares,ways,along2,across2}
}

/** The solved block nearest to a hair and to its length per mm of loc. */
export function nearestInside({turnMm,coilRise,flipChance,along},list=insideList){
 let best=null,least=Infinity
 for(const c of list){const d=(log(turnMm/c.turnMm)/log(1.2))**2+((coilRise-c.coilRise)/.05)**2+((flipChance-c.flipChance)/.2)**2+(log(along/c.along)/log(1.25))**2;if(d<least){least=d;best=c}}
 return {...best,away:sqrt(least)}
}
const loading=new Map(),ready=new Map(),filesFor=v=>{const {turnMm,coilRise}=nearestInside({along:1.5,...v});return insideList.filter(c=>c.turnMm===turnMm&&c.coilRise===coilRise).sort((a,b)=>a.along-b.along).map(c=>c.file)}
const load=file=>{if(!loading.has(file))loading.set(file,(async()=>{
 const url=new URL(`./insides/${file}`,import.meta.url),block=readInside(url.protocol==='file:'?await (await import(/* @vite-ignore */'node:fs/promises')).readFile(url):await (await fetch(url)).arrayBuffer());ready.set(file,block);return block
})().catch(e=>{loading.delete(file);throw e}));return loading.get(file)}
/** Loads the blocks that fit a person's hair, once: all lengths per mm that are there for the nearest coil. @returns {Promise<object[]>} ordered by `along` */
export const insideFor=v=>Promise.all(filesFor(v).map(load))
/** Loads every block once, for a program that has to answer for any hair without waiting: the simulator. */
export const insideAll=()=>Promise.all(insideList.map(c=>load(c.file)))
/** The same blocks, when `insideFor` or `insideAll` has loaded them before. */
export function loadedInside(v){
 return filesFor(v).map(f=>{const b=ready.get(f);if(!b)throw new Error('The solved blocks for this curl are not loaded yet: wait for insideFor(values) first');return b})
}
/** Two kept steps around a share of hair, and how far it is between them. */
export function between(shares,share){let q=0;while(q<shares.length-2&&share>shares[q+1])q++;const f=(log(share)-log(shares[q]))/(log(shares[q+1])-log(shares[q]));return [q,max(0,min(1,f))]}
