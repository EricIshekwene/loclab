// Tomorrow comes from today: however the days are cut, the head is the same, bit by bit.
//
//   node lab/hair/proof/tomorrow.mjs [day, usual 230]
//
// Every way to the day runs in a process of its own, which remembers nothing of the others, through the same simulation that the app uses (full head, all locs).
// A checksum takes in every bit of every loc: pieces, holes, clock, each hair it still holds, and the line in which it hangs.
import {cpus} from 'node:os'
import {loadEngine} from '../../engine.js'
import {Simulation} from '../../simulation.js'
import {headSum} from '../checksum.js'
import {insideFor} from '../inside.js'
import {valuesOf} from '../settings.js'
import {hairBase} from '../../settings.js'
import {apart,finish,mark,table} from './tools.mjs'

const care=cutMm=>[{kind:'wash',day:12,product:2},{kind:'snap',day:40,hairs:3000,leftMm:12},{kind:'pluck',day:60,hairs:5000},{kind:'interlock',day:75,where:{region:'back'}},{kind:'separate',day:80,force:15},{kind:'cut',day:85,fromTipMm:cutMm},
 {kind:'shed',day:120,share:30},{kind:'habits',day:150,washEvery:7,retwistEvery:8,retwistBy:2,nightCover:0,separateBy:2},{kind:'wash',day:210},{kind:'retwist',day:220,where:{region:'front'}},{kind:'pluck',day:225,hairs:400}]
const ways={
 'The day is opened at once':(sim,day)=>sim.grow({ageDays:day}),
 'One step of 30 days':(sim,day)=>{sim.grow({ageDays:day-30});sim.grow({ageDays:day})},
 'Thirty single days':(sim,day)=>{for(let d=day-30;d<=day;d++)sim.grow({ageDays:d})},
 'Saved and opened after 15 of them':(sim,day,fresh)=>{sim.grow({ageDays:day-30});for(let d=day-29;d<=day-15;d++)sim.grow({ageDays:d});const other=fresh();other.restore(JSON.parse(JSON.stringify(sim.snapshot({camera:{center:[0,0,0],height:200,pitch:0,yaw:0}}))));for(let d=day-14;d<=day;d++)other.grow({ageDays:d});return other},
 'Half a year further, then back':(sim,day)=>{sim.grow({ageDays:day+180});sim.grow({ageDays:day})},
 'An old cut was changed and changed back':(sim,day)=>{sim.grow({ageDays:day});sim.setEvents(care(40));sim.setEvents(care(10))},
 'An old cut was changed (40 mm)':(sim,day)=>{sim.grow({ageDays:day});sim.setEvents(care(40))},
 'The other cut from the beginning':(sim,day)=>{sim.setEvents(care(40));sim.grow({ageDays:day})},
}
async function run(name,day){
 await insideFor(valuesOf(hairBase));const engine=await loadEngine(),fresh=()=>new Simulation(engine,'head').open({...hairBase,'hair.on':true,ageDays:0});let sim=fresh();sim.setEvents(care(10));const from=performance.now(),other=ways[name](sim,day,fresh);if(other instanceof Simulation)sim=other
 const sum=headSum(sim.strands,sim.settings);return {day:sim.settings.ageDays,seconds:(performance.now()-from)/1000,...sum}
}
if(process.argv[2]==='run')console.log(JSON.stringify(await run(process.argv[3],Number(process.argv[4]))))
else{
 const day=Number(process.argv[2]??230),names=Object.keys(ways),all=await apart(import.meta.url,names.map(n=>['run',n,String(day)]),{cores:Math.max(1,cpus().length-1)}),same=(a,b)=>Object.keys(a.locs).filter(id=>a.locs[id]===b.locs[id]).length,n=Object.keys(all[0].locs).length
 console.log(`The usual head, ${n} locs, 11 events, day ${day}. Each way in a process of its own.\n`);table(['Way to the day','Checksum of the head','Locs like the first line'],names.map((name,i)=>[name,all[i].all,`${same(all[0],all[i])} of ${n}`]));console.log()
 for(let i=1;i<6;i++)mark(all[i].all===all[0].all&&all[i].day===day,`${names[i]}: the same head, bit by bit`)
 mark(all[6].all===all[7].all&&all[6].all!==all[0].all,'A changed old event gives the head that would have lived with it from the beginning, and another one than before');finish()
}
