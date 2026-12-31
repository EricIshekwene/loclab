// Runs many settings of the study "hold" side by side, one processor core each.
//
//   node lab/hair/strands/studies/many.mjs FOLDER [--at-once 13] [--list hold] [--only name,name]
//
// Every run gets its own folder with result.jsonl and log.txt. A run that has its last moment is skipped, and one that
// was cut off goes on from its last saved patch, so the same command goes on after a stop. While the file FOLDER/PAUSE
// exists, or from a battery below 25 % until it is above 30 % again, all runs stand still (they are stopped, not ended)
// and go on afterwards. "Charging" is not asked: with a weak charger macOS says so while the battery runs empty.
import {execFileSync,spawn} from 'node:child_process'
import {appendFileSync,existsSync,mkdirSync,openSync,readFileSync} from 'node:fs'
const study=new URL('./hold.mjs',import.meta.url).pathname

/** The runs, most important first: name -> options of hold.mjs. */
export const lists={hold:{
 '4C-held-1':{free:0,seed:1},'4C-loose-1':{free:.3,seed:1},'4C-held-2':{free:0,seed:2},'4C-loose-2':{free:.3,seed:2},'4C-loose-3':{free:.3,seed:3},'4C-held-3':{free:0,seed:3},
 '4A-loose-1':{curl:'4A',seed:1},'3C-loose-1':{curl:'3C',seed:1},'straight-loose-1':{curl:'straight',seed:1},'4C-wide-loose-1':{curl:'4C wide',seed:1},
 '4C-all-loose-1':{free:1,seed:1},'4C-dry-1':{water:0,seed:1},'4C-rough-1':{friction:.36,seed:1},
 '4C-slippery-1':{friction:.06,seed:1},'4B-loose-1':{curl:'4B',seed:1},'4C-small-moves-1':{reach:1,seed:1},'4A-held-1':{curl:'4A',free:0,seed:1}}}
const common={side:8,rubs:300,pulls:5,jobs:1}

const [folder,...rest]=process.argv.slice(2),o={'at-once':13,list:'hold'};for(let k=0;k+1<rest.length;k+=2)o[rest[k].slice(2)]=rest[k+1]
mkdirSync(folder,{recursive:true})
const say=text=>{const line=`${new Date().toISOString().slice(0,19)}Z ${text}`;console.log(line);appendFileSync(folder+'/many.txt',line+'\n')}
const wanted=o.only?.split(','),runs=Object.entries(lists[o.list]).filter(([name])=>!wanted||wanted.includes(name)),going=new Map()
const over=(name,rubs)=>{try{return readFileSync(`${folder}/${name}/result.jsonl`,'utf8').trim().split('\n').some(l=>JSON.parse(l).rubs===rubs)}catch{return false}}
/** Level of the battery [%], 100 without one (macOS only). */
const battery=()=>{if(process.platform!=='darwin')return 100;try{return +(execFileSync('pmset',['-g','batt'],{encoding:'utf8'}).match(/(\d+)%/)?.[1]??100)}catch{return 100}}
let low=false
let still=false
const look=()=>{const level=battery();low=low?level<=30:level<25;const stop=existsSync(folder+'/PAUSE')||low;if(stop!==still){still=stop;for(const p of going.values())try{process.kill(-p.pid,stop?'SIGSTOP':'SIGCONT')}catch{}say(stop?'all runs stand still':'all runs go on')}}
const timer=setInterval(look,2000)
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{for(const p of going.values())try{process.kill(-p.pid,'SIGCONT');process.kill(-p.pid,'SIGTERM')}catch{}process.exit(1)})
/** Starts one run in a process group of its own, so that it can be stopped together with its solver. */
const one=(name,options)=>new Promise(done=>{
 const place=`${folder}/${name}`,all={...common,...options};if(over(name,all.rubs)){say(`${name}: already there`);return done()}
 mkdirSync(place,{recursive:true});const book=openSync(place+'/log.txt','w'),began=Date.now()
 const p=spawn(process.execPath,[study,'--out',place,'--resume','1',...Object.entries(all).flatMap(([k,v])=>['--'+k,String(v)])],{detached:true,stdio:['ignore',book,book]})
 going.set(name,p);say(`${name}: started`);if(still)process.kill(-p.pid,'SIGSTOP')
 p.on('close',code=>{going.delete(name);say(`${name}: ${code===0&&over(name,all.rubs)?'finished':'FAILED, code '+code} after ${((Date.now()-began)/6e4).toFixed(1)} min`);done()})
})
let next=0;await Promise.all(Array.from({length:Math.min(+o['at-once'],runs.length)},async()=>{while(next<runs.length){const [name,options]=runs[next++];await one(name,options)}}))
clearInterval(timer);say(`all ${runs.length} runs are over`)
