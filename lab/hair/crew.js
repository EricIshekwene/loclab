// Locs of a head that grow side by side in several workers.
//
//   const {day, stopped} = await growTogether({items, settings, hands, whole, onRound, stopped})
//
// `items` are the locs that are still missing, see `ungrown` in lab/design.js. A hand is anything that answers a message;
// in every worker one `helper()` does the work. No loc looks at another one, so the result does not depend on how they are
// shared. All hands work in rounds that end on the same day: between two rounds the head can be shown, growing can go on
// or stop, and when it stops all locs are equally old. The guides come back and are told to `guideFor`; the locs stay
// where they have grown, because the same workers draw their hairs afterwards.
import {dayOf,growOn,guideFor,handOver,keepAtMost,nameOf,takeOver,tell} from './grown.js'
import {standingOn} from './parting.js'
const {max,min,round}=Math

/** Length of a round [ms]: short enough to stop at once, long enough that sending messages costs little. */
const beat=250
/** Days of the first round. The next ones follow from how long it took. */
const firstDays=30

/** How many sections a worker keeps for these locs, with all those that they were made of (parting.js). Room for a half more, for a look at another head. */
const roomFor=items=>{const all=new Set(),add=h=>{if(!all.has(h)){all.add(h);h.was?.from.forEach(add)}};items.forEach(({h})=>add(h));return max(24,round(1.5*all.size))}
/** The locs that stand on the head on the day on which growing ends. When it was stopped before a day on which the head was parted anew, those are the older ones. */
const lotOn=(items,day)=>items.flatMap(({h,whole})=>standingOn(h,day).map(x=>({h:x,whole})))

/** One worker's part. It keeps the locs it was given until it gets others.
 * @returns {(message:{settings?:object,items?:{h:object,whole?:boolean}[],day:number,last?:boolean})=>{day:number,ms:number,guides?:object[]}}
 *  `settings` and `items` come with the first message of a head; `day` = grow until then; `last` = lay the hairs of that day and give the guides, and the whole loc where it is asked for.
 *  Answer: the day that all these locs have reached, which can be later when they had grown before; time it took [ms]
 */
export function helper(now=()=>performance.now()){
 let settings=null,items=[]
 return message=>{
  if(message.items){({settings,items}=message);keepAtMost(roomFor(items))}
  const from=now(),{day,last}=message,s=last?{...settings,ageDays:day}:settings;let reached=dayOf(settings)
  for(const {h} of items)reached=min(reached,growOn(h,s,undefined,day))
  const guides=last?lotOn(items,day).map(({h,whole})=>({name:nameOf(h,s),guide:guideFor(h,s),state:whole?handOver(h,s):null})):undefined
  return {day:reached,ms:now()-from,guides}
 }
}

/** Grows locs to the day of their case.
 * @param {object} o
 * @param {{h:object,place:number}[]} o.items - locs to grow; `place` in the list of sections says which hand gets it, so that it is the one that draws it later @param {object} o.settings - settings of the case, with its day
 * @param {((message:object)=>Promise<object>)[]} o.hands - each sends a message to its `helper` @param {string[]} [o.whole] - names of locs that are needed here with all their hairs, not only as a guide
 * @param {(o:{day:number,from:number,to:number})=>void} [o.onRound] - after every round: day reached, first and last day @param {()=>boolean} [o.stopped] - asked after every round
 * @returns {Promise<{day:number,stopped:boolean}>} day that the head has reached; their guides are known from then on
 */
export async function growTogether({items,settings,hands,whole=[],onRound=()=>{},stopped=()=>false}){
 const to=dayOf(settings),lots=hands.map(()=>[]);items.forEach(x=>lots[x.place%hands.length].push(x))
 const busy=[...lots.keys()].filter(i=>lots[i].length),all=(more,given)=>Promise.all(busy.map(i=>hands[i]({...more,...(given?{settings,items:lots[i].map(({h})=>({h,whole:whole.includes(h.id)}))}:{})})))
 const take=(answers,day)=>answers.forEach((a,q)=>{const lot=lotOn(lots[busy[q]],day);a.guides.forEach(({name,guide,state},i)=>{tell(name,guide);if(state)takeOver(lot[i].h,{...settings,ageDays:day},undefined,state)})})
 let day=0,days=min(to,firstDays),from=-1
 for(let turn=0;busy.length;turn++){
  const next=min(to,day+days),answers=await all({day:next,last:next>=to},!turn)
  if(next>=to){take(answers,to);break}
  // Locs that had grown before are further than they were asked to be: the next round begins there.
  day=max(day,min(...answers.map(a=>a.day)));if(from<0)from=day>next?day:0
  if(stopped()){take(await all({day,last:true}),day);return {day,stopped:true}}
  onRound({day,from,to})
  const slowest=max(...answers.map(a=>a.ms));if(day<=next)days=max(1,round(days*min(4,max(.25,beat/max(1,slowest)))))
 }
 return {day:to,stopped:false}
}
