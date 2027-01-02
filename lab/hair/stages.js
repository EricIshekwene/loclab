// The five words that locticians have for how far a loc is, read off from its hairs.
//
// Nothing in the growth asks for them, and no day or month stands in here. A loc is what its hairs are, so it can also go back
// when somebody picks it open or cuts its end off. Young hair in long locs, a loc of a day that a hook closed, or hair that never
// locks: the same five rules are asked. What is judged is the loc without the stretch next to the skin, because "there will
// always be an inch or so of roots that are never loc'd at any one time" (05-R01).
//
//   Starter   No bud yet.
//   Budding   There is a bud: a first place, as long as a pea is wide, that would not come undone in the wash. It is at least half
//             locked, with a hold in every 10 mm, and the pattern that the hand laid is gone there for the most part.
//             "A pea shaped knot" (05-B03).
//   Teen      It does not come undone in the wash any more: nine tenths of it is at least half locked, a hold in every 10 mm.
//             "Shampooing your hair will no longer unlock or unravel" (05-T17).
//   Mature    Four fifths of it is locked, a hold in every 4 mm, and its end is closed: no coil is seen there, and it is locked
//             too. "Ends fully closed" (05-T19), "solid throughout" (05-T21).
//   Rooted    Mature, and firm: half of it has a hold in every 2 mm. "Will feel firm, be heavier and longer, yet slender"
//             (05-T16).
//
// The words are those of the trade, the shares are mine: no source gives a number that can be counted. The times at which the stages
// come out were compared with what professionals say only afterwards, see proof/stages.mjs.
import {stagesOf} from './laws.js'
const {max,min}=Math

/** The words, in their order. The older kind of locs takes them as a setting (`stages` in lab/settings.js), here they are a result. */
export const stageNames=Object.freeze(['Starter','Budding','Teen','Mature','Rooted'])
export const rules=Object.freeze({
 root:25,       // stretch next to the skin that is never locked [mm along the loc]; of a loc shorter than twice that its inner half
 few:.06,       // fewer of its hairs than this share are single ends that stand out beyond the loc
 along:8,       // the stretch over which it is asked whether new growth is still loose [mm along the loc], see `rootOf`
 bud:{order:.6,skin:12.7,long:5}, // what may be left of the pattern where hair is half locked, hair next to the skin where no bud is looked for [mm] (05-R01), and the least length of a bud [mm along the loc]: small peas are 5 to 6 mm wide
 teen:.9,       // share that is at least half locked
 mature:.8,     // share that is locked
 end:{pieces:3,order:.4}, // pieces of 2 mm of hair that are the end, and what may be left of the coil there
 rooted:{free:2,share:.5}, // free hair between two holds [mm], and the share of the loc that has no more
})

/** Can this piece of a loc be part of a bud? Loose hair that a start leaves under its coil (from `gathered` to 0) is none until a hand lays it, and neither is what has just grown.
 * @param {import('./loc.js').Loc} loc @param {object} p - one of its rows, `loc.body()` */
export const isBud=(loc,p)=>p.free<=stagesOf.halfLocked&&p.order<=rules.bud.order&&(p.place>=0||p.place<min(0,loc.gathered>-Infinity?loc.gathered:0))&&p.place<=loc.skin-rules.bud.skin
/** The longest bud of a loc, and of several that are equally long the one next to the tip: a stretch without a gap, see `isBud`. A single piece that holds is 1 mm long, and nobody would see or feel it.
 * @param {import('./loc.js').Loc} loc @param {object[]} rows - of the loc from its tip on, `loc.body()` @returns {{from:number,to:number,long:number}|null} its first and last row, and its length [mm]; null when none is long enough */
export function budOf(loc,rows){
 let best=null,from=0,long=0;rows.forEach((p,i)=>{if(!isBud(loc,p)){long=0;return}if(!long)from=i;long+=p.long;if(long>=rules.bud.long&&!(best?.long>=long))best={from,to:i,long}});return best
}
/** How much of a loc is not locked yet, from the skin on: the loose stretch, and after it the one that is half locked. What loose, half locked and locked mean stands in `stagesOf` of laws.js.
 * Single hairs hold here and there also in loose hair. So a stretch ends where the next 8 mm of the loc, about the width of a loc, hold on the mean as often as the next word asks for.
 * @param {object[]} body - rows of the loc from its tip on, `loc.body()` @returns {{loose:number,half:number}} [mm along the loc]; a loc that is loose all over gives its whole length */
export function rootOf(body){
 const n=body.length,z=new Float64Array(n+1),sum=new Float64Array(n+1);for(let i=0;i<n;i++){const p=body[n-1-i];z[i+1]=z[i]+p.long;sum[i+1]=sum[i]+p.holds*p.long}
 const all=z[n],from=least=>{for(let i=0,j=0;i<n;i++){const to=min(all,z[i]+rules.along);while(j<n-1&&z[j+1]<to)j++;const until=z[j+1]>z[j]?sum[j]+(to-z[j])/(z[j+1]-z[j])*(sum[j+1]-sum[j]):sum[j];if(until-sum[i]>=least*(to-z[i]))return z[i]}return all}
 const loose=from(1/stagesOf.halfLocked);return {loose,half:max(0,from(1/stagesOf.locked)-loose)}
}
/** How far is this loc today?
 * @param {import('./loc.js').Loc} loc @param {object[]} [body] - its rows, `loc.body()` @param {number} [standing] - its hairs in the scalp, when somebody has counted them already
 * @returns {{stage:number,name:string,bud:boolean,half:number,locked:number,firm:number,coil:number,closed:boolean}} stage = place in `stageNames`; half, locked, firm = shares of the judged part with a hold at least every 10, 4 and 2 mm; coil = the most that is left of the coil in the end (1 = all of it); closed = next to nothing is left of it, and most of the end is locked */
export function stageOf(loc,body=loc.body(),standing=loc.counts().standing){
 const {root,few,teen,mature,end,rooted}=rules,least=few*standing;let first=0;while(first<body.length-1&&body[first].hairs<least)first++
 const rows=body.slice(first),all=rows.reduce((s,p)=>s+p.long,0),inner=min(root,all/2);let far=all,half=0,locked=0,firm=0,long=0;const budded=budOf(loc,rows)!==null
 for(const p of rows){
  const inside=max(0,min(p.long,far-inner));far-=p.long;if(!inside)continue
  long+=inside;if(p.free<=stagesOf.halfLocked)half+=inside;if(p.free<=stagesOf.locked)locked+=inside;if(p.free<=rooted.free)firm+=inside
 }
 if(long){half/=long;locked/=long;firm/=long}
 const last=rows.slice(0,end.pieces),coil=last.reduce((most,p)=>max(most,p.order),0),closed=last.length>0&&coil<end.order&&last.filter(p=>p.free<=stagesOf.locked).length*2>last.length
 const stage=!budded?0:half<teen?1:locked<mature||!closed?2:firm<rooted.share?3:4
 return {stage,name:stageNames[stage],bud:budded,half,locked,firm,coil,closed}
}
