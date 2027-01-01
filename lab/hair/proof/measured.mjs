// A hundred people, each looked at in the way of the studies, against what the studies found.
//
//   node lab/hair/proof/measured.mjs [first seed, usual 1] [people, usual 100]
//
// Nothing here reads the values a person was drawn with. Three patches of 1 cm2 are marked on every head (crown, back at ear height, temple), as in the study of
// 427 people of African descent. Hairs in them are counted, photographed again two days later, and then followed for twelve years with one look a day.
import {holesAt} from '../grown.js'
import {Clock,month,phases,year} from '../clock.js'
import {speedsOf} from '../loose.js'
import {valuesOf} from '../settings.js'
import {scalpOf} from '../../scalp/settings.js'
import {surface} from '../../grid.js'
import {finish,mark,mean,personCase,round,spread,table,within} from './tools.mjs'
const first=Number(process.argv[2]??1),people=Number(process.argv[3]??100),{sqrt}=Math

const places={crown:[0,.35],back:[0,1.35],temple:[1.02,-.72]}
/** A patch of 1 cm2: its size in the two directions of the head map, and its true area on this head [cm2]. */
function patch([u,v],s){
 const at=(u,v)=>{const p=surface(u,v);return [p.x*s.width,8+(p.y-8)*s.depth,p.z]},way=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i])),e=.01
 const w=10*2*e/way(at(u+e,v),at(u-e,v)),h=10*2*e/way(at(u,v+e),at(u,v-e)),n=12;let area=0
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){const a=u+w*((i+.5)/n-.5),b=v+h*((j+.5)/n-.5),p=at(a+e,b),q=at(a-e,b),r=at(a,b+e),t=at(a,b-e),x=p.map((c,k)=>(c-q[k])/2/e),y=r.map((c,k)=>(c-t[k])/2/e);area+=Math.hypot(x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0])*w*h/n/n/100}
 return {box:[u,v,w,h],area}
}
const all=[]
for(let seed=first;seed<first+people;seed++){
 const s=personCase(seed,{checking:seed>=9001}),v=valuesOf(s),scalp=scalpOf(s),by={};let visible=0,resting=0,empty=0,holes=0,ready=0,cm2=0
 const grow=[],rest=[],gaps=[],wides=[],thins=[];let cycles=0,falls=0,seen=0
 for(const [name,at] of Object.entries(places)){
  const {box,area}=patch(at,s),r=holesAt(box,s),n=r.count,c=new Clock({seed,values:v,count:n,who:r.hole,...speedsOf(r,scalp,v,seed)}),kind=Array.from({length:n},(_,k)=>c.phase(k))
  const standing=kind.filter(x=>x!==phases.empty).length;holes+=n;visible+=standing;empty+=n-standing;resting+=kind.filter(x=>x===1||x===2||x===3).length;ready+=kind.filter(x=>x===3).length;cm2+=area
  for(let k=0;k<n;k++)if(kind[k]!==phases.empty){wides.push(r.wide[k]);thins.push(r.thin[k])}
  // The same hairs two days later: only those that grew all the time.
  const long=Array.from({length:n},(_,k)=>c.made(k));c.to(2);const speed=[];for(let k=0;k<n;k++)if(kind[k]===0&&c.generation[k]===0&&c.phase(k)===0)speed.push((c.made(k)-long[k])/2*1000)
  by[name]={density:standing/area,speed:mean(speed),cv:spread(speed)/mean(speed)}
  // Twelve years with every hole. Only hairs born in the first six years are timed, and all of them get the time to end, or long lives would be missing.
  for(let k=0;k<n;k++){const life=c.life(k,40*year);for(let i=0;i<life.length;i++){const h=life[i];if(h.generation>0&&h.born<6*year&&i+1<life.length){grow.push((h.stops-h.born)/month);rest.push((h.falls-h.stops)/month);const g=(life[i+1].born-h.falls)/month;cycles++;if(g>.02)gaps.push(g)}if(h.falls>0&&h.falls<=12*year)falls++}}
  for(let d=0;d<12;d++){c.to(d*year+180);for(let k=0;k<n;k++)if(c.phase(k)!==phases.empty)seen++}
 }
 const names=Object.keys(places);all.push({seed,speed:mean(names.map(x=>by[x].speed)),cv:mean(names.map(x=>by[x].cv)),density:mean(names.map(x=>by[x].density)),crown:by.crown.density/mean(names.map(x=>by[x].density)),temple:by.temple.density/mean(names.map(x=>by[x].density)),
  resting:100*resting/visible,empty:100*empty/holes,ready:ready/cm2,grow:mean(grow),rest:mean(rest),restSd:spread(rest),gap:mean(gaps),gapCv:spread(gaps)/mean(gaps),gapShare:gaps.length/cycles,shed:falls/seen,wide:mean(wides),thin:mean(thins)})
}
const of=key=>all.map(x=>x[key]),rows=[],marks=[]
/** One line: what, mean that was found in people, spread between people or null. */
const line=(what,key,unit,goal,sd,kind,n=1)=>{
 const m=mean(of(key)),z=spread(of(key));rows.push([what,unit,round(goal,n+1),round(m,n+1),sd?round(sd,n+1):'',round(z,n+1),kind]);marks.push([within(m,goal,5),`${what}: mean ${round(m,n+1)} ${unit}, measured ${goal} (${round(100*(m/goal-1),1)} %)`]);if(sd)marks.push([within(z,sd,15),`${what}: spread between people ${round(z,n+1)}, measured ${sd} (${round(100*(z/sd-1),1)} %)`])
}
line('Growth speed','speed','um/day',298,49,'427 people, 01-J01')
line('Hairs of one place differ in speed','cv','SD/mean',.103,null,'7 people, 01-A23',3)
line('Hairs per cm2','density','/cm2',167,41,'427 people, 01-A09 to A12')
line('Crown against the mean','crown','x',1.25,null,'427 people, 01-J04')
line('Temple against the mean','temple','x',.73,null,'427 people, 01-J04')
// Spread: 9, 7, 6 and 6 points in the four groups of 64, 97, 114 and 152 people, together 6.8.
line('Hairs at rest','resting','%',12.2,6.8,'427 people, 01-A05 to A08, J02')
line('Holes without a hair','empty','%',10,null,'01-C09, C11')
line('Rest until the hair falls','rest','months',2.5,null,'01-B03, B06, B09, C01')
line('Rest from hair to hair','restSd','SD, months',1.1,null,'01-B06, B09')
line('Cycles with an empty time','gapShare','share',.8,null,'01-C06',2)
line('Fallen hairs per visible hair','shed','a year',.585,null,'calculated, 01-J12',2)
line('Hair, long side','wide','um',98,11.8,'04-S01, S04')
line('Hair, short side','thin','um',58,7,'04-S01, S04')
console.log(`People ${first} to ${first+people-1}\n`);table(['What','Unit','Measured','Simulated','Spread measured','Spread simulated','Where from'],rows)
console.log(`\nNot measured in people of African descent, only shown: growing time ${round(mean(of('grow')),1)} months (SD between people ${round(spread(of('grow')),1)}), empty time ${round(mean(of('gap')),1)} months (from hole to hole ${round(mean(of('gapCv')),2)} of the mean), ready hairs ${round(mean(of('ready')),1)} per cm2\n`)
for(const m of marks)mark(...m);finish()
