// What days and nights do to hair: every wash, every night and every touch as strokes.
//
// A stroke is one movement to and fro over one place. It is described by what matters to the hairs there: how often it
// comes, how hard it presses, how far it goes, how well the thing that moves grips the hair, and whether the hair is wet.
// Where the numbers come from: research 07 (docs/sources.md). None of them was measured on locs.
import {bell,draw,purposes as P} from './random.js'
import {exp,rise} from './mathx.js'
const {abs,max,min}=Math

/** Grip of a thing against hair, over the grip of hair against hair. Above about 1 it drags hairs along instead of sliding over them.
 * @source 07-D23, S15: cotton 1.7, silk 1.1 (a seller's test); a wet hand 1.6 is an assumption; a hand that only touches 1.3, assumption
 */
export const grips={cotton:1.7,satin:1.1,hand:1.6,touch:1.3}
/** Share of a stroke that moves hairs against each other, for a grip.
 * @equation smooth step from 0 at 0.8 to 1 at 2.2
 * @source that there is a gate near 1: 04-FEL-004, 005 (wool); its width is an assumption
 */
export const gate=grip=>rise(grip,.8,2.2)

/** How much of the night one place carries: on the side it lies on, at the back, at the front, at the top.
 * @param {number[]} normal - direction out of the skin there, x to the wearer's left, y to the back, z up @param {{sideShare:number}} v
 * @equation share of a side x smooth step of the direction from 0.2 to 0.8; at least 0.02 everywhere, because the head turns 20 times a night
 * @source shares 07-S01 to S03: side 54 %, back 37 %, front 7 %
 */
export function nightShare([x,y,z],v){
 const side=v.sideShare,back=max(0,.93-side),front=.07;void z
 return max(.02,side/2*rise(abs(x),.2,.8)+back*rise(y,.2,.8)+front*rise(-y,.2,.8))
}

/** The habits of a person, day by day. The days are drawn one after the other from the number of the head, so every day can be asked for again. */
export class Life{
 #wash=[];#twist=[]
 /** @param {{seed:number,values:object,events?:object[]}} o - `events` = checked list; a wash, a night or a retwist in it stands for itself and the habits go on */
 constructor({seed,values,events=[]}){this.seed=seed;this.values=values;this.byDay=new Map();for(const e of events){if(!this.byDay.has(e.day))this.byDay.set(e.day,[]);this.byDay.get(e.day).push(e)}}
 /** Days of a habit up to `day`: the first one, then one after every interval, which changes by 15 % from time to time (assumption). */
 #days(list,first,every,day,name){
  if(!(every>0))return list
  if(!list.length)list.push(max(1,Math.round(first)))
  while(list.at(-1)<=day)list.push(list.at(-1)+max(1,Math.round(every*(1+.15*bell(this.seed,P.day,name,list.length)))))
  return list
 }
 washed(day){const v=this.values;return this.#days(this.#wash,v.firstWash,v.washEvery,day,1).includes(day)}
 retwisted(day){const v=this.values;return this.#days(this.#twist,v.retwistEvery*7,v.retwistEvery*7,day,2).includes(day)}
 /** Days before `day` on which the hair was washed, and on which it was retwisted. */
 before(day){this.washed(day);this.retwisted(day);const past=list=>list.filter(d=>d<day);return {washes:past(this.#wash),retwists:past(this.#twist)}}
 /** Strokes of one day, the same list for every loc of the head. The night stroke still has to be multiplied by `nightShare` of the place. */
 on(day){let d=this.#days1.get(day);if(!d){d=this.day(day,1);this.#days1.set(day,d)}return d}
 #days1=new Map()
 /** Strokes of one day at one place.
  * @param {number} day @param {number} night - result of `nightShare`
  * @returns {{washed:boolean,retwisted:boolean,events:object[],strokes:{kind:string,rubs:number,kPa:number,reach:number,grip:number,wet:boolean,deep:number}[]}} rubs per place; `deep` [mm] = way from the skin along the hair over which it fades, Infinity = whole length
  * @source rubs 07-D13; pressure D14, S12 to S14; reach X02, D10; touches T01 spread over 650 cm2 with 20 cm2 per touch and two strokes each (assumption)
  */
 day(day,night){
  const v=this.values,washed=this.washed(day),retwisted=this.retwisted(day),strokes=[],luck=exp(.3*bell(this.seed,P.noise,1,0,day)-.045)
  if(washed)strokes.push({kind:'wash',rubs:v.washRubs,kPa:.94*v.washHand,reach:30,grip:grips.hand,wet:true,deep:40},{kind:'squeeze',rubs:.3*v.washRubs,kPa:.94*v.washHand,reach:10,grip:grips.hand,wet:true,deep:Infinity})
  const satin=v.nightCover>0;strokes.push({kind:'night',rubs:v.nightMoves*v.nightSlip*night*luck*(v.nightCover===2?.5:1),kPa:4.5,reach:13,grip:satin?grips.satin:grips.cotton,wet:false,deep:Infinity})
  strokes.push({kind:'touch',rubs:2*16*v.touches*20/650,kPa:1,reach:20,grip:grips.touch,wet:false,deep:Infinity})
  return {washed,retwisted,events:this.byDay.get(day)??[],strokes}
 }
}
void draw;void min
