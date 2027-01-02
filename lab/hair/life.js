// What days and nights do to hair: every wash, every night and every touch as strokes.
//
// A stroke is one movement to and fro over one place. It is described by what matters to the hairs there: how often it
// comes, how hard it presses, how far it goes, how well the thing that moves grips the hair, and whether the hair is wet.
// Where the numbers come from: research 07 (docs/sources.md). None of them was measured on locs.
//
// Two ways to count days. A head that is D days old has lived through the days 0 to D - 1. What an event does "on day D" is done
// when the head is D days old, so it comes at the end of day D - 1. A night on day D is the night that ends then.
import {lasting} from './events.js'
import {bell,purposes as P} from './random.js'
import {angle,exp,pow,rise} from './mathx.js'
const {floor,max,min,sqrt}=Math

/** Days between two separations that are counted for somebody who separates every day. */
const weekly=7
/** Grip of a thing against hair, over the grip of hair against hair. Above about 1 it drags hairs along instead of sliding over them.
 * @source 07-D23, S15: cotton 1.7, silk 1.1 (a seller's test); a wet hand 1.6 is an assumption; a hand that only touches 1.3, assumption
 */
export const grips={cotton:1.7,satin:1.1,hand:1.6,touch:1.3,wool:2,foam:1.7,hair:1}
/** Share of a stroke that moves hairs against each other, for a grip.
 * @equation smooth step from 0 at 0.8 to 1 at 2.2
 * @source that there is a gate near 1: 04-FEL-004, 005 (wool); its width is an assumption
 */
export const gate=grip=>rise(grip,.8,2.2)

/** Pressure of a head on a pillow [kPa]. @source 07-S12 to S14 */
export const pillow=4.5
/** How much of the night one place carries: on the side it lies on, at the back, at the front, at the top.
 * @param {number[]} normal - direction out of the skin there, x to the side of the R locs, y to the back, z up @param {{sideShare:number}} v
 * @param {number} [lying] - a night that was mostly spent on the left side (0, that of the L locs), the right side (1), the back (2) or the front (3)
 * @equation share of a side x smooth step of the direction from 0.2 to 0.8; at least 0.02 everywhere, because the head turns 20 times a night
 * @source shares 07-S01 to S03: side 54 %, back 37 %, front 7 %; "mostly" = 80 % of the night, the rest as usual: assumption
 */
export function nightShare([x,y],v,lying){
 const side=v.sideShare,share=[side/2,side/2,max(0,.93-side),.07].map((s,i)=>lying>=0&&lying<4?.2*s+(i===lying?.8:0):s)
 return max(.02,share[0]*rise(-x,.2,.8)+share[1]*rise(x,.2,.8)+share[2]*rise(y,.2,.8)+share[3]*rise(-y,.2,.8))
}

/** The far part of a loc does not lie where it grows but where locs hang: at the sides and at the back. `share` = how much of a night it carries there, the mean of both sides and the back; `at` = way from the skin over which that changes [mm along the loc].
 * @source calculated from the shares above; 60 mm is an assumption: about the way from the top of the head to where it turns steep */
export const hanging={at:60,share:v=>(nightShare([1,0,0],v)+nightShare([-1,0,0],v)+nightShare([0,1,0],v))/3}
/** Strokes of one wash at one place: the fingers rub the scalp, then the lather is squeezed through the length.
 * @param {object} v - values of the person @param {{minutes?:number,pressure?:number}} [o] - rubbing [min], force of each hand [N]
 * @equation rubs = rubs of the usual wash x minutes / 3; pressure = 4.7 kPa x (force / 5 N)^0.82, because a pressed fingertip gets wider
 * @source rubs 07-D13; pressure 07-D14; stroke 07-X02
 */
export function washing(v,{minutes=3,pressure=v.washHand}={}){const rubs=v.washRubs*minutes/3,kPa=4.7*pow(pressure/5,.82);return [{kind:'wash',rubs,kPa,reach:30,grip:grips.hand,wet:true,deep:40},{kind:'squeeze',rubs:.3*rubs,kPa,reach:10,grip:grips.hand,wet:true,deep:Infinity}]}
/** Strokes of one night, for a place that carries all of it.
 * @param {object} v - values of the person @param {{cover?:number,hours?:number,luck?:number}} [o] - 0 cotton, 1 satin or silk, 2 satin bonnet; time in bed [h]; chance of this night
 * @source moves 07-D09, S06 for 7.5 h (S05); pressure S12 to S14; way D10; that a bonnet goes along with half of the moves is an assumption
 */
export function sleeping(v,{cover=v.nightCover,hours=7.5,luck=1}={}){return {kind:'night',rubs:v.nightMoves*v.nightSlip*hours/7.5*luck*(cover===2?.5:1),kPa:pillow,reach:13,grip:cover>0?grips.satin:grips.cotton,wet:false,deep:Infinity}}

/** A place that leans on a headrest carries so much of it: only the back does. */
export const leans=([,y])=>rise(y,.2,.8)
/** How far a stroke bends a firm loc, against a roll between head and pillow: in proportion to its way, up to the way of such a roll. A loc that swings hangs free and is bent by its own weight alone, so much for each g of acceleration.
 * @equation A loc of 57 mm and .46 g with a stiffness of 8 to 13 N mm2 (bending.js), held at one end and moved with 1 g, is bent round 235 mm in the mean of its length: with its half width of 3.5 mm a shear of .015, .17 of the law `knead`. @source assumption; longer locs bend more near the skin and less further out
 */
export const bends={way:13,swings:.17},bendOf=s=>s.g?bends.swings*s.g:min(1,s.reach/bends.way)
/** Where the band of a ponytail or a bun sits: at the back of the head, a little over the middle, as a direction from the middle of the head. And the way to there. @source assumption: a ponytail can sit anywhere; the radius is the mean of half the width and half the length of a head (09) */
const tiedAt=[0,.8,.6],round=90,slack=10
/** How a hairstyle holds a loc, all in mm from the skin along the loc.
 * Ponytail          a band at the back of the head. The way to it goes round the head, so it is long for a loc at the forehead; beyond the band the locs hang side by side
 * Bun               the same band, and all that comes after it is wound up and pinned
 * Barrel twist      several locs rolled into one thick roll that lies on the scalp: pressed from the skin to the end, no band
 * Two strand twist  two locs wound round each other from a finger's width over the skin on, with a small band at the end
 * @param {number} what - number of the style in events.js @param {number[]} normal - direction out of the skin at the root @param {number} long - length of the loc [mm]
 * @returns {{from:number,to:number,pulls:number,band?:number}|null} from, to = stretch on which the locs lie pressed against each other; pulls = where the style takes hold of the loc and pulls at its root; band = where a band squeezes it. null when the loc is too short to be held
 * @source what the styles are: professional (un-ruly.com, "Barrel Twist Locs": "wrapping or twisting several smaller locs together", they "should hug your scalp"). All lengths are assumptions
 */
export function styled(what,[x,y,z],long){
 if(what===2)return {from:0,to:1e9,pulls:min(20,long/2)}
 if(what===3)return long>40?{from:15,to:1e9,pulls:20,band:long-15}:null
 const cos=max(-1,min(1,(x*tiedAt[0]+y*tiedAt[1]+z*tiedAt[2])/sqrt(x*x+y*y+z*z))),band=round*angle(cos,sqrt(1-cos*cos))+slack
 return band+10<long?{from:band-20,to:what===1?1e9:band+20,pulls:band,band}:null
}
/** Strokes of other things that happen to hair.
 * moving     sport or a walk: hanging locs swing with every step and knock against each other. Steps 07-M08, M10; `g` = acceleration (M09, M11). Each piece of a loc presses with its own weight times that, see step 1 in days.c
 * covered    a cap, a wool hat, a helmet or a scarf: it goes along with the head and drags over the hair when it is put on, pushed into place or taken off, and with a few of the turns of the head: 3 of 1,000 (07-M04: 1,640 an hour at work), which makes 5 an hour (assumption). Makers of locs name just these moments,
 *            and say that hours under a snug hat rather slow the matting of new locs down. Pressure: helmet 07-H01 (3 kPa), the others assumptions. It reaches what lies within 60 mm of the skin; a turban is wound round all of the hair
 * swimming   the water pulls hanging hair to and fro with every stroke of the arms, about 30 a minute (assumption); pressure between the locs: assumption
 * leaning    the back of the head against a headrest: as many small moves an hour as in bed (07-S06), and as many of them slip
 * scratching nails on the scalp: 10 rubs for each time (assumption), pressure of a hard hand (07-D14)
 * towel      a towel after a wash, pressed like a washing hand
 * brushing   a brush or a comb over the whole length, with the force of a washing hand
 * tied       locs are held together by a band or wound round each other: small moves under it, one a minute (assumption). Each counts for as much of a roll in bed as its way is long. They work where the style presses the locs against each other, see `styled`
 */
export const strokesOf={
 moving:({minutes,what})=>{const [hz,g]=[[1.86,.3],[2.7,1.35],[2,.6]][what]??[1.86,.3];return [{kind:'move',rubs:minutes*60*hz,g,reach:10,grip:grips.hair,wet:false,deep:Infinity}]},
 covered:({hours,what})=>{const [kPa,grip]=[[1,grips.cotton],[1.5,grips.wool],[3,grips.foam],[1,grips.satin],[1,grips.cotton]][what]??[1,grips.cotton];return [{kind:'cover',rubs:1640*.003*hours,kPa,reach:10,grip,wet:false,deep:what===4?Infinity:60}]},
 swimming:({minutes})=>[{kind:'swim',rubs:30*minutes,kPa:.3,reach:20,grip:grips.hair,wet:true,deep:Infinity}],
 leaning:(hours,v)=>[{kind:'lean',rubs:v.nightMoves*v.nightSlip*hours/7.5,kPa:3,reach:13,grip:grips.cotton,wet:false,deep:Infinity,at:'back'}],
 scratching:times=>[{kind:'scratch',rubs:10*times,kPa:8.2,reach:10,grip:grips.hand,wet:false,deep:10}],
 towel:rubs=>[{kind:'towel',rubs,kPa:4.7,reach:30,grip:grips.cotton,wet:true,deep:Infinity}],
 brushing:({strokes})=>[{kind:'brush',rubs:strokes,kPa:pillow,reach:50,grip:grips.hand,wet:false,deep:Infinity}],
 tied:({hours,from,to})=>[{kind:'tied',rubs:60*hours*3/bends.way,kPa:2,reach:3,grip:grips.touch,wet:false,deep:Infinity,from,to}]}
/** Sweat on the scalp after so many minutes of hard sport, as a share of what wets the roots through. @source 50 g in 45 minutes (07-D20), and 40 g are a third of the weight of the hair of a head, which is what hair can take up. Walking brings a tenth of it (assumption) */
export const sweat=({minutes,what})=>1-exp(-(what===0?.1:1)*50*minutes/45/40)
/** Way from the skin over which sweat wets a loc [mm along the loc]. @source assumption */
export const sweatMm=20
/** Damp air: how far it wets hair in a day, for a relative humidity in %. Dried-in shape fades within an hour at 90 % and hardly at 50 %. @source 03-FRI-093, 02-COI-081: half of a water set is gone after .72 h at 65 %, .07 h at 90 %, when the hair hangs free; how little of that a twist in a loc feels is an assumption */
export const mist=humidity=>.04*rise(humidity,60,95)

/** Is the usual wash of this person more than one act, so that it is done like one that somebody asked for: with conditioner, or dried with a blow dryer? */
export const byHand=v=>v.washWith===2||v.dryHow===3

/** The habits of a person, day by day. The days are drawn one after the other from the number of the head, so every day can be asked for again. */
export class Life{
 #lists=[null,{days:[],n:0,given:[],g:0},{days:[],n:0,given:[],g:0}];#kept=new Map()
 /** @param {{seed:number,values:object,care?:object[]}} o - `care` = checked events of the whole head: after a wash or a retwist of the whole head the next one is counted from there; what `lasting` names changes values of the person from its day on */
 constructor({seed,values,care=[]}){
  this.seed=seed;this.values=values;this.spans=[{from:0,values}]
  /** Times in which something goes on every day: lice that itch, a cover that is worn. */
  this.spells=care.filter(e=>e.kind==='lice').map(e=>({from:e.day,to:e.day+7*e.weeks,scratches:20}))
  for(const e of care){
   if(lasting[e.kind]){const now={...this.spans.at(-1).values};for(const key of lasting[e.kind])if(e[key]!==undefined)now[key]=e[key];if(this.spans.at(-1).from===e.day)this.spans.pop();this.spans.push({from:e.day,values:now})}
   else if(e.kind==='wash')this.#lists[1].given.push(e.day-1);else if(e.kind==='retwist'||e.kind==='interlock')this.#lists[2].given.push(e.day-1)
  }
 }
 /** Values of the person on a day, with the habits and the surroundings of that time. */
 at(day){let i=this.spans.length-1;while(i&&this.spans[i].from>day)i--;return this.spans[i].values}
 /** Days of a habit up to `day`: the first one, then one after every interval, which changes by 15 % from time to time (assumption). `own` = it comes from the habit, not from an event.
  * When habits change, the interval that is running takes the new length; what is overdue then is done on that day.
  * Hair is washed before it is retwisted, on the same day, and the next wash is counted from there. @source "only the new growth on clean, damp hair" (06-P04 and the trade articles on retwisting); the same first day for both in the diary of 05-D23 */
 #to(which,day){
  const l=this.#lists[which],{days}=l
  while(!l.over&&!(days.length&&days.at(-1).day>day)){
   const last=days.at(-1)?.day;let due=Infinity
   for(let i=0;i<this.spans.length;i++){
    const {from,values:v}=this.spans[i],end=this.spans[i+1]?.from??Infinity,every=which===1?v.washEvery:7*v.retwistEvery;if(end<=(last??0)||!(every>0))continue
    const next=max(from,last===undefined?max(1,Math.round(which===1?v.firstWash:every)):last+max(1,Math.round(every*(1+.15*bell(this.seed,P.day,which,l.n)))));if(next<end){due=next;break}
   }
   if(which===1)due=min(due,this.#next(2,last??-1))
   const given=l.given[l.g]??Infinity
   if(given<=due&&given<Infinity){days.push({day:given,own:false});l.g++}else if(due<Infinity){days.push({day:due,own:true});l.n++}else l.over=true
  }
  return days
 }
 /** Life-day after `day` on which a habit comes next, Infinity when it never does. @param {1|2} which - wash, retwist */
 #next(which,day){for(let until=day+64;;until*=2){const list=this.#to(which,until),d=list.find(d=>d.day>day&&d.own);if(d)return d.day;if(this.#lists[which].over||until>1e7)return Infinity}}
 /** Next age of the head after `day` at which the roots may be separated by habit, see `separateBy` in variables.js: in the morning of a day with a retwist, after a wash, or once a week for somebody who does it every day (`weekly`). Days on which habits change are among them.
  * @source that a week is short enough is an assumption: what has crossed in seven days slides out as easily as what has crossed in one */
 nextParting(day){
  const by=this.at(day).separateBy,change=this.spans.find(s=>s.from>day)?.from??Infinity
  return min(change,by>0?this.#next(2,day):Infinity,by===2?this.#next(1,day-1)+1:by===3?(floor(day/weekly)+1)*weekly:Infinity)
 }
 /** Next age of the head after `day` at which a retwist by habit is over. Its pull on the roots is added up then. */
 nextStrain(day){return this.#next(2,day-1)+1}
 /** The same for a wash that is done like an event, see `byHand`. */
 nextHandWash(day){const change=this.spans.find(s=>s.from>day)?.from??Infinity;return byHand(this.at(day))?min(change,this.#next(1,day-1)+1):change}
 /** Are the roots separated by habit in the morning of this day, because it brings a retwist? */
 partedBefore(day){return this.at(day).separateBy>0&&this.retwisted(day)}
 /** Were the roots separated by habit in the evening before the head was so many days old: after a wash, or because somebody does it every day? */
 partedAfter(day){const by=day>0?this.at(day-1).separateBy:0;return by===2?this.washed(day-1):by===3&&day%weekly===0}
 washed(day){return this.#to(1,day).some(d=>d.day===day&&d.own)}
 retwisted(day){return this.#to(2,day).some(d=>d.day===day&&d.own)}
 /** Days before `day` on which the hair of the whole head was washed, and on which it was retwisted. `habits` = only those that no event asked for. */
 before(day,habits=false){const past=which=>this.#to(which,day).filter(d=>d.day<day&&(d.own||!habits)).map(d=>d.day);return {washes:past(1),retwists:past(2)}}
 /** Strokes of one day, the same list for every loc of the head. The night stroke still has to be multiplied by `nightShare` of the place. */
 on(day){let d=this.#kept.get(day);if(!d){d=this.day(day,1);this.#kept.set(day,d)}return d}
 /** Chance of one night: some are more restless than others. @source 30 % is an assumption */
 luck(day){return exp(.3*bell(this.seed,P.noise,1,0,day)-.045)}
 /** Strokes of one day at one place.
  * @param {number} day @param {number} night - result of `nightShare`
  * @returns {{washed:boolean,retwisted:boolean,by:number,strokes:{kind:string,rubs:number,kPa:number,reach:number,grip:number,wet:boolean,deep:number}[]}} rubs per place; `deep` [mm] = way from the skin along the hair over which it fades, Infinity = whole length; `by` = way of retwisting
  * @source touches 07-T01 spread over 650 cm2 with 20 cm2 per touch and two strokes each (assumption)
  */
 day(day,night){
  const v=this.at(day),washed=this.washed(day),strokes=washed&&!byHand(v)?washing(v):[];strokes.push(sleeping(v,{luck:night*this.luck(day)}))
  strokes.push({kind:'touch',rubs:2*16*v.touches*20/650,kPa:1,reach:20,grip:grips.touch,wet:false,deep:Infinity})
  const itches=(v.flakes??0)*.5+this.spells.reduce((n,s)=>n+(day>=s.from&&day<s.to?s.scratches:0),0),lean=v.headrest??0,sport=v.sportHours??0
  if(itches>0)strokes.push(...strokesOf.scratching(itches));if(lean>0)strokes.push(...strokesOf.leaning(lean,v))
  // Sport is spread over two days of the week, always the same ones.
  let sweaty=0;if(sport>0&&(day%7===2||day%7===5)){const o={minutes:30*sport,what:1};strokes.push(...strokesOf.moving(o));sweaty=sweat(o)}
  if(v.coverHours>0)strokes.push(...strokesOf.covered({hours:v.coverHours,what:v.coverWhat}))
  return {washed,retwisted:this.retwisted(day),by:v.retwistBy,strokes,sweat:sweaty,values:v}
 }
}
