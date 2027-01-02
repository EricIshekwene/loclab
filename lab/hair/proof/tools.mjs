// What the proof programs of this folder share. Each program shows one promise of the growth engine with numbers, and ends
// with exit code 1 when one of its marks is missed, so a script can run them all.
//
//   node lab/hair/proof/books.mjs      every hair of a head is accounted for
//   node lab/hair/proof/years.mjs      there is no last day
//   node lab/hair/proof/tomorrow.mjs   day by day, saved and opened, back and forth: the same head
//   node lab/hair/proof/measured.mjs   a hundred people, looked at the way the studies did
import {spawn} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,readdirSync,renameSync,writeFileSync} from 'node:fs'
import {cpus,tmpdir} from 'node:os'
import {sectionsOf} from '../../design.js'
import {drawScalp} from '../../scalp/settings.js'
import {base,hairBase,scalpBase} from '../../settings.js'
import {drawPerson} from '../person.js'
import {settingsOf} from '../settings.js'
const {abs,max,sqrt}=Math

const all={...base,...scalpBase,...hairBase,'hair.on':true,ageDays:0}
/** Settings of a grown case for the usual head (seed 2026, nothing drawn). */
export const usualCase=(more={})=>({...all,...more})
/** Settings of a grown case for a random person: hair, growth, life, care and scalp are drawn from the measured spreads.
 * @param {number} seed @param {{locked?:object,checking?:boolean}} [o] - `locked` = values of the person by name; `checking` = open the heads that are kept aside */
export function personCase(seed,{locked={},checking=false,...more}={}){
 const person=drawPerson(seed,{locked:{area:0,...locked},checking})
 return {...all,...drawScalp(all,new Set(),seed),...settingsOf(person),seed,...more}
}
/** All locs of a head, as the engine gets them. */
export const locsOf=(s,events=[])=>sectionsOf(s,{},events)

export const mean=list=>list.reduce((a,x)=>a+x,0)/list.length
export const spread=list=>{const m=mean(list);return sqrt(list.reduce((a,x)=>a+(x-m)*(x-m),0)/max(1,list.length-1))}
export const middle=(list,q=.5)=>{const l=[...list].sort((a,b)=>a-b),x=q*(l.length-1),i=Math.floor(x);return l[i]+(x-i)*((l[i+1]??l[i])-l[i])}

/** Prints rows of cells in columns. Numbers stand on the right. */
export function table(head,rows){
 const all=[head,...rows].map(r=>r.map(x=>typeof x==='number'?String(x):x??'')),wide=head.map((_,i)=>max(...all.map(r=>r[i].length)))
 const line=(r,given)=>r.map((x,i)=>typeof (given?.[i])==='number'||/^[-+]?[\d.,]+( ?%)?$/.test(x)?x.padStart(wide[i]):x.padEnd(wide[i])).join('  ').trimEnd()
 console.log(line(all[0]));console.log(wide.map(n=>'-'.repeat(n)).join('  '));rows.forEach((r,i)=>console.log(line(all[i+1],r)))
}
export const round=(x,n=2)=>Number(x.toFixed(n))

let missed=0
/** One mark: prints whether it is met. */
export function mark(ok,text){if(!ok)missed++;console.log(`${ok?'met   ':'MISSED'}  ${text}`)}
/** Is a value within so many per cent of another? */
export const within=(x,goal,percent)=>abs(x-goal)<=abs(goal)*percent/100+1e-12
/** To be called at the end of every program. */
export function finish(){console.log(missed?`\n${missed} mark${missed>1?'s':''} missed`:'\nall marks met');process.exitCode=missed?1:0}

/** Folder for the finished parts of a long run with the engine as it stands. A change anywhere in the engine or in the program itself gives another folder. */
function keptIn(file){
 const hash=createHash('sha256'),lab=new URL('../../',import.meta.url);for(const dir of ['','hair/','scalp/','hair/strands/'])for(const name of readdirSync(new URL(dir,lab)).filter(x=>/\.(js|c)$/.test(x)).sort())hash.update(dir+name).update(readFileSync(new URL(dir+name,lab)))
 const folder=`${tmpdir()}/loclab-${new URL(file).pathname.split('/').pop()}-${hash.update(readFileSync(new URL(file))).digest('hex').slice(0,16)}`;mkdirSync(folder,{recursive:true});return folder
}
/** Runs a program of this folder several times at once, each in a process of its own that remembers nothing of the others.
 * @param {string} file - url of the program @param {string[][]} lists - arguments of each run
 * @param {{cores?:number,keep?:boolean}} [o] - `keep` writes every finished run down, so that a long program that was cut off goes on where it was when it is started again
 * @returns {Promise<object[]>} what each run printed on its last line, read as JSON */
export async function apart(file,lists,{cores=cpus().length,keep=false}={}){
 const out=Array(lists.length),folder=keep?keptIn(file):'',kept=i=>`${folder}/${createHash('sha256').update(JSON.stringify(lists[i])).digest('hex').slice(0,24)}.json`;let next=0
 const one=i=>new Promise((done,fail)=>{
  if(keep&&existsSync(kept(i))){out[i]=JSON.parse(readFileSync(kept(i),'utf8'));return done()}
  const p=spawn(process.execPath,[new URL(file).pathname,...lists[i]],{stdio:['ignore','pipe','inherit']});let text='';p.stdout.on('data',d=>{text+=d})
  p.on('close',code=>{if(code)return fail(new Error(`${lists[i].join(' ').slice(0,200)} ended with ${code}`));const last=text.trim().split('\n').pop();out[i]=JSON.parse(last);if(keep){writeFileSync(kept(i)+'.new',last);renameSync(kept(i)+'.new',kept(i))}done()})
 })
 await Promise.all(Array.from({length:Math.min(cores,lists.length)},async()=>{while(next<lists.length)await one(next++)}));return out
}
