// What every event does to one loc: a wash, a hand that twists it, gel, bleach, a comb, scissors, a hat, an illness.
//
// Each function gets the loc, the event with its options (events.js) and the values of the person on that day. It works on the present
// day. The laws behind it are in days.c, the numbers in agents.js (what lies on hair and changes it), life.js (what moves it) and
// roots.js (what a hand draws apart). Where one of them takes a number of its own, it says where that comes from.
import {lengthen,mend} from './added.js'
import {conditioned,drying,heated,hotAir,lime,pool,products,rootPull,tension,treat,treatments,washes} from './agents.js'
import {strokesOf,styled,sweat,sweatMm,washing} from './life.js'
import {hookedPerMm} from './loc.js'
import {exp,pow} from './mathx.js'
import {draw,purposes as P} from './random.js'
import {slide,tools} from './roots.js'
import {looseTips,shapeOf,spotsOf} from './shape.js'
import {combing,scales} from './wear.js'
const {max,min}=Math

/** Before a retwist the roots are opened strand by strand, and afterwards every hair is turned to its own loc. The hair is damp then, as it is after a wash. @source 06-P01 to P04, S11, S16 */
export const forTwist={over:tools[1].over,damp:1,gathered:true}
/** Rain that wets hair for the most part [min]. @source calculated: moderate rain brings 5 mm an hour, in ten minutes 40 g on a head, about a third of the weight of its hair, which is what hair can take up */
const soaked=10
/** Loc that counts as new growth when somebody works on "the new growth", and the stretch that "the ends" means [mm]. @source free choice of words */
const fresh=40,ends=50
/** Pieces that an option `part` means: all of it, the new growth, all but the new growth, the ends. */
export function piecesOf(l,part=0){
 const near=()=>{let mm=0,i=l.size-1;for(;i>0&&mm<fresh;i--)mm+=l.longAt(i);return i+1}
 return part===1?[near(),l.size]:part===2?[0,near()]:part===3?[0,l.pieceAt(l.placeFromTip(ends))+1]:[0,l.size]
}
/** How much of the full hold so many grams of a product give. @equation 1 - e^(-3 grams / full), so the usual amount gives 95 % @source assumption */
const reached=(grams,full)=>1-exp(-3*grams/full)
/** Hours that this hair needs to dry: more when it takes up more water. */
export const hoursOf=(way,v,share=1)=>way.hours*(v.waterUptake??1)*share
/** A hand or a brush draws loose hair straight while it dries: so much of its coil goes until water comes again. Locked hair does not give. */
function stretch(l,share){for(let i=0;i<l.size;i++){const h=l.holds[i]*l.half,open=1/(1+h*h);l.contour[i]+=(1.1-l.contour[i])*share*open*(l.contour[i]>1.1?1:0)}}
/** What a blow dryer does besides drying. */
const blown=(l,way,share=1)=>{stretch(l,way.pulls*share);treat(l,hotAir(),0,l.size)}
/** The roots of this loc are pulled: see `tension` in agents.js. @param {number} load - against a usual retwist */
export function strain(l,load){if(!(load>0))return;l.clock.to(l.day);const now=l.get('tension')*exp(-(l.day-l.get('tensionAt'))/tension.fades)+load;l.set('tension',now);l.set('tensionAt',l.day);if(now>tension.least*(l.values.rootHold??1))l.clocked(l.clock.happen({kind:'tension',load:now}))}
/** Something pulls at the loc at the place x, and it has got hold of every hair that lies there. Where the loc bears less than that on the way to the skin it tears. Otherwise the roots take it: single hairs come out.
 * @equation hairs are not equally taut, so the pull on one is spread like e^(-pull n / force); it comes out when that is more than its root stands @source spread: assumption; roots: `rootPull` */
function tug(l,force,x){
 const bears=l.strength(x),top=l.skin;let at=-1,least=force;for(let i=l.pieceAt(x);i<l.size&&l.at(i)<top-2;i++)if(l.hairs[i]>.5&&bears[i]<least){least=bears[i];at=i}
 if(at>=0){l.rip(l.at(at)+1,x);return}
 const c=l.clock,standing=[];for(let k=0;k<l.count;k++)if(l.lengthOf(k)>0)standing.push(k)
 const out=standing.filter(k=>draw(l.seed,P.break,l.who[k],c.generation[k],l.day)<exp(-(c.stops[k]>l.day?rootPull.growing:c.ready[k]>l.day?rootPull.resting:rootPull.ready)*standing.length/force));if(out.length)l.pluck(out,2)
}

export const acts={
 // ---------------------------------------------------------------- water
 wash(l,e,v){
  const p=washes[e.product??1],way=drying.ways[v.dryHow??0],leaves=lime*(v.hardWater??0)+p.leaves,day={wet:1,soap:p.soap,lime:leaves,dries:hoursOf(way,v)}
  l.act({...day,strokes:washing(v,e)})
  // Conditioner is worked through the length after the shampoo: once more the squeezing, with hair that slides. A part of it stays and smooths the hair.
  if(e.product===2){l.act({...day,lime:0,slick:conditioned,strokes:washing(v,e).slice(1)});for(let i=0;i<l.size;i++)l.oil[i]=max(l.oil[i],p.oil)}
  if(way.pulls)blown(l,way)
  if(v.separateBy>1&&!e.habit)l.separate({damp:1})
 },
 rain(l,e,v){const wet=1-exp(-e.minutes*(v.waterUptake??1)/soaked);l.act({wet,dries:hoursOf(drying.ways[0],v,wet),strokes:[]})},
 /** What the last wash left wet dries in another way from now on, all of it or for so many minutes. */
 dry(l,e,v){
  const way=drying.ways[e.how],hours=hoursOf(way,v),share=e.minutes?min(1,e.minutes/60/hours):1,damp=l.get('damp')>0&&l.day-l.get('dampSince')<1
  if(damp)l.set('damp',share<1?hoursOf(drying.ways[0],v)*(1-share):hours)
  if(way.rubs)l.act({strokes:strokesOf.towel(way.rubs*share)})
  if(way.pulls){if(damp)stretch(l,way.pulls*share);treat(l,hotAir(),0,l.size)}
 },
 deepclean(l,e,v){
  const t=e.minutes/30;l.act({wet:1,soap:1,dries:hoursOf(drying.ways[0],v),strokes:washing(v,{minutes:3}).slice(1)})
  for(let i=0;i<l.size;i++){l.residue[i]*=pow(.2,t);l.lint[i]*=pow(.5,t);l.mould[i]*=pow(.1,t)}
 },
 swim(l,e,v){
  const hours=e.minutes/60;l.act({wet:1,soap:washes[0].soap,dries:hoursOf(drying.ways[0],v),strokes:strokesOf.swimming(e)})
  if(e.water===0)treat(l,pool(hours),0,l.size);else if(e.water===1)for(let i=0;i<l.size;i++)l.oil[i]=-.8 // salt stays on the hair until fresh water comes
 },
 // ---------------------------------------------------------------- products, chemicals, heat
 product(l,e,v){
  const p=products[e.what],[from,to]=piecesOf(l,e.part),share=l.shareOf(e.grams,from,to);if(p.wets)l.act({wet:p.wets*reached(e.grams,p.grams),strokes:[]})
  for(let i=from;i<to;i++){if(p.gel)l.gel[i]=max(l.gel[i],p.gel*reached(e.grams,p.grams));if(p.oil)l.oil[i]+=(1-l.oil[i])*(1-exp(-share*p.solid*p.oil/p.at));l.residue[i]+=share*p.solid*p.stays}
 },
 heat(l,e){const [from,to]=piecesOf(l,e.part);stretch(l,.8);treat(l,heated(e.degrees,e.seconds),from,to)},
 colour(l,e,v){const [from,to]=piecesOf(l,e.part),t=treatments[e.what](e.strength);l.act({wet:1,dries:hoursOf(drying.ways[0],v),strokes:[]});treat(l,t,from,to);if(t.tint)l.tint.fill(t.tint,from,to)},
 // ---------------------------------------------------------------- life
 sleep(){}, // the strokes of this night take the place of the usual ones, see `#days` in loc.js
 habits(){}, // life.js
 surroundings(){}, // life.js
 lice(){}, // life.js: weeks of scratching
 move(l,e){l.act({wet:sweat(e),seeps:sweatMm,strokes:strokesOf.moving(e)})},
 hat(l,e){l.act({strokes:strokesOf.covered(e)})},
 style(l,e){
  let long=0;for(let i=0;i<l.size;i++)long+=l.longAt(i)
  // A loc that is too short for the band stays out of the hairstyle.
  const hold=styled(e.what,l.normal,long);if(!hold)return
  l.act({strokes:strokesOf.tied({...e,...hold})});strain(l,e.tightness/tension.pull*min(1,e.hours/24))
  // A band holds the loc at one place, rubs the scales off there and presses it flat.
  const {band,pulls}=hold,rubs=60*e.hours;if(band){const i=l.pieceAt(l.placeFromSkin(band));for(let j=max(0,i-1);j<=min(l.size-1,i+1);j++){l.worn[j]+=scales.perStroke*rubs;l.flat[j]+=max(0,.4-l.flat[j])*(1-exp(-e.hours/48))}}
  tug(l,e.tightness,l.at(l.pieceAt(l.placeFromSkin(pulls))))
 },
 // ---------------------------------------------------------------- care
 separate(l,e,v){if(!e.after||v.separateBy>(e.after==='wash'?1:0)){const {over,cuts}=tools[e.tool??0];l.separate({force:e.force,lift:e.liftMm,over,cuts,damp:e.damp??0,speed:e.speed,from:e.from})}},
 retwist(l,e,v){if(v.separateBy>0)l.separate(forTwist);if(e.usual)l.retwist();else l.twist([0,1,3][e.how??0],e)},
 /** A fine hook pulls loose hair into the loc. Near the skin it now and then catches a hair of the next loc, and pulls at the root. */
 crochet(l,e,v){
  const [from,to]=piecesOf(l,e.part),roots=to===l.size;if(roots&&v.separateBy>0)l.separate(forTwist);l.hooks(e.passes,l.at(from),roots?l.skin:l.at(to),e.id??0);if(!roots)return
  l.plot.ids.forEach((_,i)=>l.hooks(caught*e.passes,l.placeFromSkin(fresh),l.skin,(e.id??0)+1000*(i+1),{side:i+1}));strain(l,1)
 },
 /** Scissors go along the loc and take what stands out from it, of every loose tip all but the last mm before its first tangle. They see what the drawing shows, see `tipsOf`. A cut hair lets go of others that were wound round it, so they go along again until nothing longer is left. New growth is left alone. */
 trimfuzz(l,e){
  const to=l.placeFromSkin(fresh/2);for(let pass=0;pass<trims;pass++){
   const far=l.aside(()=>looseTips(shapeOf(l,{at:spotsOf(l.plot)}))).filter(t=>t.tip<to&&(t.shows||t.over>0&&!t.turns)&&min(t.held,t.mm)>e.mm*(1+1e-6));if(!far.length)return
   l.work(p=>{for(const {h,tip,held,speed,mm} of far)p.snip(h,tip+(min(held,mm)-e.mm)/speed)})
  }
 },
 closetip(l,e){closed(l,e.id??0)},
 /** The loc is opened from its end on, wet and with conditioner. */
 combout(l,e){l.work(p=>p.combOut(l.placeFromTip(e.minutes*opened),20,slide.damp*conditioned));l.set('drawnIn',-Infinity)},
 brush(l,e){l.act({strokes:strokesOf.brushing(e)});l.work(p=>p.comb(e.strokes/combing.strokes))},
 /** Two or more locs become one body, from the skin on. The hook takes the hair of each of them in turn and draws it through the other, so each loc does its own half. */
 combine(l,e){const to=e.upToMm>0?l.placeFromSkin(e.upToMm):l.at(0);l.join(e.with,to);if(e.how!==1)for(const id of e.with){const i=l.plot.ids.indexOf(id);l.hooks(hooked,to,l.skin,(e.id??0)+1000*(i+1),{side:i+1,perMm:hookedPerMm,loops:hookedLoops})}},
 /** Locs that were made one come apart where they met. A loc that was always one is torn through its middle instead: that makes two locs of it, see `remade` in grown.js. */
 split(l,e){const {over,cuts}=tools[e.tool];l.part(e.with,{force:e.force,damp:e.damp,over,cuts,upTo:e.upToMm||Infinity})},
 start(l,e){l.begin(e.how,{gel:e.gel})},
 /** Beads, cuffs or rings hang on the hair where they were put, so they move away from the skin with it. Where they sit they rub. They come off again after `forDays`, see `Schedule` in care.js. */
 beads(l,e){
  const id=e.id??0,more=e.grams/1.3e-3,i=l.pieceAt(e.off?l.beads.get(id)??-1e9:l.placeFromTip(e.atMm));if(!e.off){l.beads.set(id,l.at(i)+1);l.hung[i]+=more;return}
  if(l.beads.delete(id)){l.hung[i]=max(0,l.hung[i]-more);l.worn[i]+=scales.perStroke*beadRubs*e.forDays}
 },
 interlock(l,e,v){if(v.separateBy>0)l.separate(forTwist);l.twist(2,e)},
 // ---------------------------------------------------------------- hair from outside, see added.js
 addhair(l,e){l.aside(()=>lengthen(l,e))},
 repair(l,e){l.aside(()=>mend(l,e))},
 // ---------------------------------------------------------------- scissors and combs
 cut(l,e){l.cut(e.fromTipMm)},
 shave(l,e){l.shave(e.leftMm)},
 /** The ends are closed with a flame: the last of them burns off, and what is left sticks together. The hair behind is weaker then. It keeps its curl, because the flame is gone before it is hot all through. */
 singe(l,e){l.cut(3,{keeps:false});treat(l,{...heated(230,5),curled:1},l.pieceAt(l.placeFromTip(0)),l.pieceAt(l.placeFromTip(tipMm))+1);closed(l,e.id??0)},
 /** Something sticks a stretch of the loc together. It rubs so much that nothing slides there any more, and it goes out as slowly as old product. */
 stuck(l,e){const a=l.pieceAt(l.placeFromTip(e.atMm+e.mm/2)),b=l.pieceAt(l.placeFromTip(max(0,e.atMm-e.mm/2)));for(let i=min(a,b);i<=max(a,b);i++){l.residue[i]+=.5;l.rough[i]*=3}},
 // ---------------------------------------------------------------- hair and body
 pluck(l,e){l.pluck(l.clock.pick(e),e.away??0)},
 shed(l,e){l.clocked(l.clock.happen(e))},
 childbirth(l,e){l.clocked(l.clock.happen(e))},
 medicine(l,e){l.clocked(l.clock.happen(e))},
 bald(l,e){l.clocked(l.clock.happen(e))},
 /** Ringworm: hair breaks off just over the skin, for weeks, until it is treated. */
 fungus(l,e){const hit=[];for(let k=0;k<l.count;k++)if(l.lengthOf(k)>stub&&draw(l.seed,P.pick,l.who[k],e.id??0,-1)<e.share/100)hit.push(k);l.snap(hit,()=>stub,0)},
 snap(l,e){const left=k=>Array.isArray(e.leftMm)?e.leftMm[e.holes.indexOf(k)]:e.leftMm;l.snap(l.clock.pick(e,k=>l.lengthOf(k)>left(k)+1e-6),left,e.away??0)},
 snag(l,e){tug(l,e.force,l.placeFromTip(e.atMm))},
}
/** Loc that counts as its tip when somebody closes it [mm]. @source assumption */
const tipMm=15
/** Passes of the hook through each mm of a loose end, until the end of a loc is round. @source assumption: then it takes every loose end close to its tip */
const passes=1
/** The end is hooked through itself until it is round: every loose end longer than a hook can take is wound in close to its tip, and hair that reaches further than the loc is drawn into it. */
const closed=(l,id)=>{l.hooks(1,l.at(0),l.placeFromTip(tipMm),id,{perMm:passes});l.set('drawnIn',l.placeFromTip(0))}
/** Loc that is combed out in a minute [mm]. @source 08-E01 to E05: a quarter of an hour to two hours for a loc; a loc of 20 cm in 25 minutes: assumption */
const opened=8
/** Windings with each neighbour that a pass of a hook makes by mistake, for each loose hair near the skin. @source a patent application on loc tools says that hooks catch hair of the next loc (06-J20); how often is an assumption */
const caught=.02
/** What a hook makes between two locs when it makes them one: windings for each loose part of a hair, and more for each mm of it, as many as in a loc that was started with a hook (`hookedPerMm` in loc.js); and loops of held hair that it draws through the other loc, one in so many mm of hair.
 * @source with a hook two locs are one at once (06-J14): one loop in 100 mm of hair is the assumption that gives this, more than a hand pulls with (6 N) everywhere along two locs that were locked before */
export const hooked=1,hookedLoops=.01
/** Strokes of a bead over the same place in a day (assumption), and how often scissors go along a loc at the most. */
const beadRubs=200,trims=6
/** What is left of a hair that a fungus breaks [mm]. @source "black dot" ringworm: hair breaks at the skin; the length is an assumption */
const stub=1
