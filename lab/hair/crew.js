// Locs of a head that grow side by side in several workers.
//
//   const {day, stopped} = await growTogether({items, settings, hands, whole, onRound, stopped})
//
// `items` are the locs that are still missing, see `ungrown` in lab/design.js. A hand is anything that answers a message;
// in every worker one `helper()` does the work. No loc looks at another one, so the result does not depend on how they are
// shared. All hands work in rounds of a month or more, and in a round each of them takes one loc after the other. Between two locs
// somebody can say stop: then the day is that of the last round that all of them have finished, and the locs that are further go back
// to it, which is quick because each leaves a mark there. The guides come back and are told to `guideFor`; the locs stay where they
// have grown, because the same workers draw their hairs afterwards.
//
// When the head is parted anew on the way (parting.js), growing has stages: first the locs of the old parts up to that day, then
// those of the new ones. A new loc is made of two to five old ones, and each of these is part of several new ones. So that no hand
// has to grow all of them, the new locs are made where the old ones have grown, a region of the head in each hand, and go from there
// to the hand that draws them.
import {beginWith,beginningOf,dayOf,growOn,guideFor,handOver,hasBegun,keepAtMost,markAfter,nameOf,takeOver,tell} from './grown.js'
import {insideFor} from './inside.js'
import {standingOn} from './parting.js'
import {valuesOf} from './settings.js'
import {readLoc} from './summary.js'
const {floor,max,min,round}=Math

/** The locs that stand on the head on the day on which growing ends. When it was stopped before a day on which the head was parted anew, those are the older ones. */
const lotOn=(items,day)=>items.flatMap(({h,whole})=>standingOn(h,day).map(x=>({h:x,whole})))

/** One worker's part. It keeps the locs it was given until it gets others.
 * @returns {(message:object)=>object} takes one of these:
 *  {settings, items: {h, whole?}[], room, until}: the locs of a stage; `until` = the day on which they end, because the head is parted anew; `room` = number of sections to keep
 *  {grow: number, day}: that one of them grows until then. Answer {day}: the day that it has reached, which can be later when it had grown before. One that is made later on this head, and is here already, waits for that day
 *  {last: true, day}: lays the hairs of that day for all of them. Answer {guides}, with the whole loc where it was asked for
 *  {settings, begun: h[]}: which of these has it made or been given already? Answer {begun: boolean[]}
 *  {settings, make: h, keep}: makes a loc out of those that it has grown, and keeps it only when it grows on here too. Answer {state}
 *  {settings, given: {h, state}}: keeps one that another hand has made
 *  {settings, read: h, days, frizz, room}: grows one loc and reads it on these days, for somebody who looks for a head (search.js). Answer {id, rows}, a promise when its frizz is asked for
 */
export function helper(){
 let settings=null,items=[],until=Infinity
 return ({settings:next,items:list,room,until:end=Infinity,grow,day,last,begun,make,keep,given,read,days,frizz})=>{
  if(next)settings=next
  if(read){keepAtMost(max(24,room));const ready=block=>({id:read.id,rows:readLoc(read,settings,days,{frizz,block})});return frizz?insideFor(valuesOf(settings)).then(ready):ready()}
  if(list){items=list;until=end;keepAtMost(room??max(24,2*list.length));return {}}
  if(begun)return {begun:begun.map(h=>hasBegun(h,settings))}
  if(make)return {state:beginningOf(make,settings,keep)}
  if(given){beginWith(given.h,settings,given.state);return {}}
  if(last){const s={...settings,ageDays:day};return {guides:lotOn(items,day).map(({h,whole})=>({name:nameOf(h,s),guide:guideFor(h,s),state:whole?handOver(h,s):null}))}}
  const {h}=items[grow];return {day:day<h.was?.day?day:growOn(h,settings,undefined,day,min(until,dayOf(settings)))}
 }
}

/** Regions of the head, as many as there are hands: first one side, then the other, each from the front to the back. @param {{h:object}[]} list @param {number} n @returns {number[]} the region of each section */
function regionsOf(list,n){const out=[];list.map(({h:{box:[u,v]}},i)=>({i,u,v})).sort((a,b)=>(a.u<0)-(b.u<0)||a.v-b.v||a.i-b.i).forEach(({i},q)=>{out[i]=Math.floor(q*n/list.length)});return out}
/** What grows where, from one parting of the head to the next, the first stage first.
 * @param {{h:object,place:number,begun:boolean}[]} items - locs of the last day; begun = its hand has made it already, so nothing is needed of those that it came from @param {object} settings @param {number} n - number of hands
 * @returns {{from:number,list:{h:object,at:number[],by:number[]}[]}[]} from = day on which a stage begins; at = hands in which a loc grows; by = hands that make it on that day out of older ones, none when it is there already
 */
function stagesOf(items,settings,n){
 const stages=[];let list=items.map(({h,place,begun})=>({h,at:[place%n],by:[],begun}))
 for(;;){
  const made=x=>x.h.was&&!x.begun,from=list.reduce((day,x)=>made(x)?max(day,x.h.was.day):day,0),born=list.filter(x=>made(x)&&x.h.was.day===from);stages.unshift({from,list});if(!born.length)return stages
  // A few are made where they are needed. When it is a whole head, each region is made in one hand.
  const region=born.length>2*n?regionsOf(born,n):null;born.forEach((x,i)=>{x.by=region?[region[i]]:x.at})
  const older=new Map(list.filter(x=>!born.includes(x)).map(x=>[nameOf(x.h,settings),{...x,by:[]}]))
  for(const {h,by} of born)for(const p of h.was.from){const name=nameOf(p,settings),x=older.get(name);if(x)x.at=[...new Set([...x.at,...by])];else older.set(name,{h:p,at:by,by:[]})}
  list=[...older.values()]
 }
}

/** Grows locs to the day of their case.
 * @param {object} o
 * @param {{h:object,place:number}[]} o.items - locs to grow; `place` in the list of sections says which hand gets it, so that it is the one that draws it later @param {object} o.settings - settings of the case, with its day
 * @param {((message:object)=>Promise<object>)[]} o.hands - each sends a message to its `helper` @param {string[]} [o.whole] - names of locs that are needed here with all their hairs, not only as a guide
 * @param {(o:{day:number,from:number,to:number})=>void} [o.onRound] - whenever a loc has got further: the day on which the locs are, their mean, the first and the last day @param {()=>boolean} [o.stopped] - asked just as often, once the first round is over
 * @returns {Promise<{day:number,stopped:boolean}>} day that the head has reached; their guides are known from then on
 */
export async function growTogether({items,settings,hands:workers,whole=[],onRound=()=>{},stopped=()=>false}){
 const n=workers.length,to=dayOf(settings);if(!items.length)return {day:to,stopped:false}
 // When one hand fails, or whoever asked wants something else, all others stop after the loc that they are at.
 let stop=false;const give=f=>{try{return f()}catch(error){stop=true;throw error}},hands=workers.map(hand=>async message=>{try{return await hand(message)}catch(error){stop=true;throw error}}),asked=()=>stop||=give(stopped)
 const made=items.filter(({h})=>h.was),here=new Set();if(made.length)await Promise.all(hands.map(async(hand,i)=>{const own=made.filter(x=>x.place%n===i);if(own.length)(await hand({settings,begun:own.map(x=>x.h)})).begun.forEach((yes,q)=>{if(yes)here.add(own[q])})}))
 const stages=stagesOf(items.map(x=>({...x,begun:here.has(x)})),settings,n),grows=stages.map(({list})=>hands.map((_,i)=>list.filter(x=>x.at.includes(i)))),room=hands.map((_,i)=>max(24,2+round(1.25*grows.reduce((sum,lots)=>sum+lots[i].length,0))))
 let from=-1,said=-1
 for(let q=0;q<stages.length;q++){
  const until=stages[q+1]?.from??to,lots=grows[q],busy=[...lots.keys()].filter(i=>lots[i].length),each=work=>Promise.all(busy.map(i=>work(hands[i],lots[i],i)))
  const show=day=>each(async(hand,lot)=>{const {guides}=await hand({last:true,day}),stand=lotOn(lot.map(({h})=>({h,whole:whole.includes(h.id)})),day);guides.forEach(({name,guide,state},i)=>{tell(name,guide);if(state)takeOver(stand[i].h,{...settings,ageDays:day},undefined,state)})})
  // What another hand has made has to come here first, one after the other: together they can be more than there is room for.
  const moves=stages[q].list.filter(x=>x.by.length&&x.at.some(i=>!x.by.includes(i)));await Promise.all([...new Set(moves.map(x=>x.by[0]))].map(async i=>{for(const {h,at} of moves.filter(x=>x.by[0]===i)){const {state}=await hands[i]({settings,make:h,keep:at.includes(i)});await Promise.all(at.filter(j=>j!==i).map(j=>hands[j]({settings,given:{h,state}})))}}))
  // Where every loc is. Those that have grown before are further than the others; the first round begins with the one that is the least far.
  const days=lots.map(lot=>lot.map(()=>stages[q].from)),all=days.flat().length,least=()=>busy.reduce((day,i)=>min(day,...days[i]),Infinity)
  await each(async(hand,lot,i)=>{await hand({settings,until,room:room[i],items:lot.map(({h})=>({h,whole:whole.includes(h.id)}))});for(let k=0;k<lot.length;k++)days[i][k]=(await hand({grow:k,day:stages[q].from})).day})
  if(from<0)from=said=least()
  for(let day=least();day<until&&!stop;day=least()){
   const next=min(until,markAfter(day))
   await each(async(hand,lot,i)=>{for(let k=0;k<lot.length&&!stop;k++)if(days[i][k]<next){
    days[i][k]=(await hand({grow:k,day:next})).day;const mean=floor(days.flat().reduce((sum,d)=>sum+min(d,next),0)/all);if(mean<to&&mean-said>=max(1,(to-from)/100)){said=mean;give(()=>onRound({day:mean,from,to}))}
    if(day>0)asked()// The first round is always finished, otherwise next to nothing would stand on the head.
   }})
   if(next<to)asked()
  }
  // On the day on which the head is parted anew it has the new locs. So these are made first, also after a stop.
  const day=least();if(day>=to||stop&&day<until||stop&&q===stages.length-1){await show(day);return {day,stopped:day<to}}
 }
}
