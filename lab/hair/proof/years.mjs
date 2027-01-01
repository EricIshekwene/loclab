// There is no last day, and no limit on hair.
//
//   node lab/hair/proof/years.mjs head [days ...]      a full head, usual days 1 90 730 3650
//   node lab/hair/proof/years.mjs locs [count, usual 4] [days ...]      some locs for a life and longer, usual days 18263 73050 (50 and 200 years)
//
// Nothing in the engine knows a last day: every day is made from the one before. This runs it there and looks whether the books still agree.
import {cpus} from 'node:os'
import {books} from '../test-tools.mjs'
import {grownTo} from '../grown.js'
import {locsOf,apart,finish,mark,middle,round,table,usualCase} from './tools.mjs'

const [what='head',...rest]=process.argv.slice(2)
if(what==='part'){
 const [from,step,some,day]=rest.map(Number),s=usualCase({ageDays:day}),all=locsOf(s),pick=some?Array.from({length:some},(_,i)=>all[Math.floor((i+.5)*all.length/some)]):all,out=[],begin=performance.now()
 pick.forEach(({h,count},i)=>{if(i%step!==from)return;const t=performance.now(),{loc:l}=grownTo(h,s,count),seconds=(performance.now()-t)/1000,c=l.counts(),b=books(l);out.push({id:h.id,seconds,length:c.length,width:c.width,hairs:c.hairs,held:c.held,lost:c.lost,made:b.made,far:b.far,most:Math.max(...l.clock.generation)+1,skin:l.skin})})
 console.log(JSON.stringify({out,seconds:(performance.now()-begin)/1000,mb:process.memoryUsage().rss/1048576}))
}else{
 const some=what==='locs'?Number(rest.shift()??4):0,days=rest.length?rest.map(Number):some?[18263,73050]:[1,90,730,3650],n=Math.min(cpus().length,some||Infinity),rows=[],marks=[];let before=0
 for(const day of days){
  const all=await apart(import.meta.url,Array.from({length:n},(_,i)=>['part',i,n,some,day].map(String))),locs=all.flatMap(x=>x.out),sum=k=>locs.reduce((a,l)=>a+l[k],0),far=Math.max(...locs.map(l=>l.far)),length=middle(locs.map(l=>l.length)),name=day<60?`${day} day${day>1?'s':''}`:day<700?`${round(day/30.4375,0)} months`:`${round(day/365.25,0)} years`
  rows.push([name,locs.length,sum('hairs'),sum('lost'),Math.max(...locs.map(l=>l.most)),round(sum('made')/1e6,2),round(length,0),round(middle(locs.map(l=>l.width)),1),far.toExponential(0),round(sum('seconds'),1),round(Math.max(...all.map(x=>x.mb)),0)])
  marks.push([locs.every(l=>Number.isFinite(l.length+l.width))&&length>before,`${name}: runs through, locs of ${round(length,0)} mm in the middle`],[far<.01,`${name}: no hair is lost in the books (largest difference of one hole ${far.toExponential(1)} mm)`]);before=length
 }
 console.log(`The usual head, usual care, ${some?some+' locs from front to back':'all locs'}.\n`);table(['Age','Locs','Hairs in them','Fallen out','Hairs of one hole, most','Hair made, km','Length, mm','Width, mm','Books, mm','Seconds on one core','Memory, MB'],rows);console.log();for(const m of marks)mark(...m);finish()
}
