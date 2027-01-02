// One loc: the hairs of one section, what holds them to each other, and the body they make.
//
// A loc is a row of pieces of 2 mm of hair. Which piece a place on a hair belongs to is fixed when that place leaves the skin:
// its number is the growth of an average hair up to that day, plus the way of the hair over the scalp to the middle of its
// section (`run`). So what lay side by side when the section was gathered stays side by side for ever, and the outer hairs
// reach less far into the loc. Pieces with a negative number hold the hair that stood on the head on day 0.
//
// Every hair is one of the clock: it grows, stops, and comes out of the skin. Its root end is then loose inside the loc.
// New hairs bring loose tips. Loose ends wind round their neighbours when something moves the hair, and coils hook into each other.
// Every such tangle is an entry of its own: which two hairs, where, since when. It slips open again when the loose side of one of
// its hairs is pulled through, and the more tangles that side has to pass, the less often that happens. Everything else about a loc
// is counted from that: length, width, weight, how far it is locked, which shed hair stays.
import {acts,forTwist,hoursOf,strain} from './acts.js'
import {gramsOf} from './bending.js'
import {Schedule} from './care.js'
import {airStiff,drying,earlier,filmOf,flaking,lime,loosens,products,sebum,surface,treat,washes} from './agents.js'
import {Clock} from './clock.js'
import {module} from './days.js'
import {laws as usualLaws,stagesOf} from './laws.js'
import {behind,ends,fallen,holes,isOutside,kinds,looks,more,noGuests,pathsAt,piece,pieces,settingRoom,settings,words} from './lists.js'
import {Life,bendOf,byHand,gate,hanging,leans,mist,nightShare,pillow,sleeping,sweatMm} from './life.js'
import {coil} from './fibre.js'
import {exp,pow,rise} from './mathx.js'
import {bell,draw,purposes as P} from './random.js'
import {breaks,cellsOf,drawApart,reach,rulerOf,slide,strewn} from './roots.js'
import {usual} from './variables.js'
import {combing,lint,loadOf,outside,pulls,scales,sunOf,wearOf,weight} from './wear.js'
const {PI,ceil,floor,max,min,round,sqrt}=Math
export {piece}

/** Stiffness of hair [MPa]: dry, and wet against dry. @source 04-FIB rows as used in strands/studies/hold.mjs */
const young=4000,wetYoung=.45
/** Loc along which chance stays alike [mm of hair]: about one coil turn. */
const alike=7
/** Days that are handed to the fast program (days.c) at once. */
const chunk=64
/** Days after which the chance of every place along a loc is worked out anew, see `luckAt`. */
const luckEvery=32
/** Share of the hairs that still counts as a loc at its tip. @source assumption: about a dozen hairs still hold together as a thin strand */
export const few=.02
/** Scalp with hair on it [cm2], to share out what somebody puts on the whole head. @source 09, scalp of an adult */
const scalpArea=650
/** Windings that a hook makes for each mm of hair it works in, see `starts`. The same number holds wherever a hook makes one body out of hair: a loc, two locs, or added hair. */
export const hookedPerMm=.35
/** How each start lays the hair. `order` 0 = loose crowd, 1 = every hair beside the same neighbours. `coil` = hair per mm of loc above 1, as a share of what the
 * free coil of the same hair has: 1 = as in its own coil, 0 = pulled straight. `pulled` = the hair was pulled out of its own coil for it, so its order is a twist that
 * water works on. `steady` and `opens` as in `retwists`. Two-strand twists stay in place in the rain but get almost half as long (05-D17), so nothing keeps the shortening away and hardly anything opens; a braid and an interlock are looped through themselves, so water does not open them, and they hold a part of the length (assumption).
 * `above` = share of `startAbove` that stays loose between the skin and the new loc: a comb, a finger or a sponge begins to turn the hair some way out, a braid, a hook and a needle work right at the skin (assumption, read off photos of comb coils of 3, 14 and 20 days and of interlocked starts).
 * `gel` = 1: usually done with gel (makers of locs name it for coils and twists, 05-T40; a hook, a comb that backcombs, a braid and a needle hold without it).
 * `path` = hair per mm of loc that strands need to cross each other: hair without a coil has no more than that. It is the way of a strand that comes back to its place after three widths of a twist, after three and a half of a braid (read off photos of box braids, where a strand comes to the edge every 1 to 1.3 widths). One single bundle that is turned has no such way: straight hair springs out of it.
 * `mm` = hair per mm of loc for hair that is caught as it lies, for a hair whose free coil has `rest`. `perMm` = windings that a comb or a hook makes for each mm of hair. Each hair winds round another and is wound round, so it gets twice as many holds.
 * @source assumption, read off photos of fresh starts of 4C hair (free coil 2.59 mm of hair per mm): a comb coil has about 2.1, two-strand twists 1.6, braids 1.35, palm rolled 1.7, interlocked 1.3. Finger coils and sponge coils are less even than comb coils (assumption).
 *  Backcombing takes a quarter of the length of the hair that is combed straight (05-L01: 20 to 30 %), a hook 15 % (05-L03: 10 to 20 % of the straightened length, Afro hair). How many windings they make is not measured and was set by what comes after:
 *  a loc made with a hook has "maybe even shrunk a bit" after half a year (05-T34) and has lost about 40 % of the length of its hair after the first one (05-L07); a backcombed one goes on shrinking for months, down to half the length of its hair or less (05-L02, L04, L06) */
export const starts=[{name:'Comb coils',order:.95,coil:.69,above:1,gel:1},{name:'Two-strand twists',order:.9,coil:.377,path:1.19,above:.3,pulled:1,steady:0,opens:.2,gel:1},{name:'Braids',order:.95,coil:.22,path:1.1,pulled:1,steady:.5,opens:0},{name:'Palm rolled',order:.8,coil:.44,above:.3,pulled:1,steady:0,opens:1,gel:1},{name:'Interlocked',order:.8,coil:.19,path:1.19,pulled:1,steady:.8,opens:0},{name:'Left alone',order:0,coil:.88},{name:'Finger coils',order:.8,coil:.69,above:1,gel:1},{name:'Sponge coils',order:.5,coil:.8,above:1,gel:1},{name:'Backcombed',order:0,mm:()=>1/.75,perMm:.05},{name:'Crocheted',order:0,mm:()=>1/.85,perMm:hookedPerMm}]
/** What a retwist makes of loose hair. `steady` = share of the shortening in a wash that it keeps away: an interlocked root is a knot, a rolled one is a single twist that nothing holds.
 * `opens` = share of the law `untwist` that acts on it: a wash opens a roll (06-P09), but the loops of an interlock only the way back through them opens; it stays neat 4 to 8 times longer (06-I11).
 * `reach` = loc below the new growth that is rolled with it [mm]: "the new growth plus about the first inch of mature loc" (06-P03, trade article); the comb is taken to do the same,
 * an interlock pulls the loc through its base and turns only the new growth. What is soft of the rest is squeezed on its way through that narrow opening, and `squeezes` = the part of it that stays (assumption: fibres that were pressed
 * together spring back in part; makers of locs say that an interlocked loc has a "tight, dense base" and gets more slender than a palm-rolled one, "thinner at the roots than at the ends" when somebody changes over to it). `comb` = combings that it equals for the loose hair: a comb twist is one, the others are parts of it (assumption). The first three are the choices of `retwistBy`; fingers twist like a comb, because no difference was found.
 * `round` = share of its flatness that a soft loc keeps: rolled between the palms it gets round again, pulled through its root it does not (assumption).
 * @source `order`, `coil` and `steady` are assumptions, read off photos of fresh retwists of 4C hair */
export const retwists=[{name:'Palm roll',order:.9,coil:.19,steady:0,opens:1,reach:25,comb:.3,round:.3},{name:'Comb twist',order:.9,coil:.25,steady:0,opens:1,reach:25,comb:1,round:.6},{name:'Interlock',order:.9,coil:.126,path:1.19,steady:.8,opens:0,reach:0,comb:.5,round:1,squeezes:.5},{name:'Finger twist',order:.9,coil:.25,steady:0,opens:1,reach:25,comb:.3,round:.6}]
/** Hair per mm of loc right after a start or a retwist, for hair whose free coil has `rest`. @param {object} way - one of `starts` or `retwists` @param {number} rest @equation the coil that is left, 1 + (rest - 1) coil, or the way of the strands round each other, whichever is longer */
export const laidAs=(way,rest)=>way.mm?.(rest)??max(way.path??1,1+(rest-1)*way.coil)

const fieldOf=Object.freeze(Object.fromEntries(fallen.map((name,i)=>[name,i])))
/** Hair between two places [mm] of a hair that grew `speed` mm per mm of the average hair. What stood on the head on day 0 (below `zero`) is counted as it is. @param {boolean} old - it stood on the head on day 0 @param {number} zero - where it left the skin on day 0, see `hairAt` */
export const mmBetween=(tip,root,speed,old,zero)=>old?max(0,min(zero,root)-tip)+speed*max(0,root-max(tip,zero)):speed*(root-tip)
/** How flat one half of a round loc is that was torn or cut through its middle: 1 - thickness / width. @equation half of a circle is as thick as its radius and as wide as its diameter */
const halfRound=.5
/** Length of the hair of every hole on day 0 [mm]: nothing is longer than `startMm`, many hairs are broken off below that, and a young hair is shorter still. @param {{seed:number,values:object,count:number,who:ArrayLike<number>}} o @param {Clock} clock - of these holes, on day 0 */
export const startsOf=({seed,values,count,who,long},clock)=>Float64Array.from({length:count},(_,k)=>clock.phase(k)===4?0:min(values.startMm*(long?long[k]:1)*pow(draw(seed,P.cut,who[k]),values.startUneven),clock.made(k)))
/** Hair between the skin and a new loc that stays loose [mm], at most a third of the hair that there is. @param {object} start - one of `starts` @param {object} values */
export const aboveOf=(start,values)=>piece*round((start.above??0)*min(values.startAbove,values.startMm/3)/piece)
const twists=e=>e.kind==='retwist'||e.kind==='interlock'
/** Gel on hair: nearly the full hold at 10 g for the head when 40 mm of hair get it, as with a retwist, and so much more for longer hair. `film` = what stays of it, see agents.js. @param {number} grams - for the whole head @param {number} density - hairs per cm2 @param {number} [mm] - hair that gets it */
const gelOf=(grams,density,mm=40)=>{const p=products[0];return grams>0?{gel:p.gel*(1-exp(-3*grams/(p.grams*mm/40))),film:p.solid*p.stays*filmOf(grams,mm,density)}:{}}
/** An interlock: the tip of the loc goes through its root again and again until the tool no longer passes. The loose hair is taut then, so each pass takes up so much of its hair, and so much stays loose [mm]. With five weeks of growth that makes 4 passes, with seven 6 (06-I01, I02: 3 to 5, 4 to 6).
 * `split` = how far the root splits into strands when every pass goes the same way ("2-point"), and when the ways change. @source passes and slack 06-D03, I06, I12; that the same way twice splits the root: I05, how far is an assumption */
const interlocking={perPass:2.4,slack:3.2,split:[.5,.05,.03]}
/** One of the ways of `retwists` with what somebody chose for it. `turns` = turns of a roll: five are the usual number, fewer leave it looser. `clips` = 0: nothing holds it while it dries.
 * @equation order x (1 - e^(-turns / 2)) / (1 - e^(-2.5)) @source assumption, also that a roll without clips keeps .8 of its order */
function twistOf(l,way,{turns=5,gel=0,clips=1,pattern=2,passes=0}){
 const r=retwists[way];if(way!==2)return {...r,...gelOf(gel,l.values.density),order:turns===5&&clips?r.order:r.order*(1-exp(-turns/2))/(1-exp(-2.5))*(clips?1:.8)}
 let share=1;if(passes){let loose=0;for(let i=l.size-1;i>=0&&l.holds[i]*l.half<1;i--)loose+=max(0,min(piece,l.skin-l.at(i)));share=min(1,passes/max(1,(loose-interlocking.slack)/interlocking.perPass))}
 return {...r,order:share===1?r.order:max(1e-6,r.order*share),gap:interlocking.split[pattern]*share,leaves:interlocking.slack}
}
const at=Object.freeze(Object.fromEntries(settings.map((name,i)=>[name,i]))),strokeSize=11,mostStrokes=8,dayStart=12,daySize=dayStart+mostStrokes*strokeSize,wayAt=140,wayRoom=12
/** Place in the list of ways behind those of `retwists`, for a start in the middle of a life. */
const begins=retwists.length

/** The fast program, one for all locs of a page or a worker: a browser keeps gigabytes of addresses free for each and allows about a hundred.
 * A loc has lists of its own and lends them to the program while it works, see `#with`. */
let program=null

/** The plan of a section together with the hair that lies in its loc without a hole there. The last one of every plan is kept. */
function planOf(plot,guests){
 if(!guests.count)return plot;let known=plans.get(plot);if(known?.guests!==guests){const n=plot.x.length,x=behind(plot.x,guests.x),y=behind(plot.y,guests.y),ones=new Float64Array(n).fill(1);plans.set(plot,known={guests,plan:{...plot,x,y,stretch:[0,1].map(i=>behind(plot.stretch?.[i]??ones,new Float64Array(guests.count).fill(1))),cells:cellsOf(x,y,plot.width,plot.depth)}})}
 return known.plan
}
const plans=new WeakMap()

export class Loc{
 #own=null;#lent=null;#memory=null;#s;#f;#g;#d;#room=0;#goneRoom=0;#new=[];#acts;#nights=new Map();#given;#known=null
 /**
  * @param {object} o
  * @param {number} o.seed - number of the head @param {number} [o.id] - number of the section @param {object} o.values - values of the person
  * @param {number} o.count - holes in the section @param {ArrayLike<number>} [o.who] - their numbers on the head @param {ArrayLike<number>} [o.wide] @param {ArrayLike<number>} [o.thin] - width and thickness of their hair [um]
  * @param {ArrayLike<number>} [o.run] - way of every hair over the scalp to its loc [mm] @param {ArrayLike<number>} [o.area] - speed of its place and colour @param {ArrayLike<number>} [o.thick] - thickness of its hair @param {ArrayLike<number>} [o.time] - growing time at its place, all against the mean of the head, see `speedsOf` in loose.js; without `thick` the mean of these holes counts
  * @param {object} [o.plot] - where its holes stand and which neighbour lies behind which border, `plotOf` in roots.js; without it they are strewn over a square, and there is no neighbour
  * @param {number} [o.stiff] - bending stiffness of its hair against that of the studied hair, `slide.bend` in roots.js @param {number} [o.firm] - how well a tangle of it stands up to a squeeze, against usual hair @param {number[]} [o.normal] - direction out of the skin @param {Life} [o.life] - habits, shared by all locs of a head @param {object[]} [o.care] - what happens to this loc on certain days, see care.js @param {object} [o.laws] - other free numbers @param {object} [o.growth] - growth of the average hair, shared by all locs
  * @param {Loc} [o.same] - the same section on day 0, made before without any care: its hairs are copied instead of being drawn again (for other habits or other laws)
  * @param {Loc} [o.from] - the same loc on a later day: everything is copied as it is. What both lists of care have up to that day must be the same
  * @param {object} [o.state] - `state` of the same loc, grown somewhere else; what holds for `from` holds here too. Hair without a hole in this section comes with it (`guests`, see lists.js), the end that came off last (`off`), and what came of every act that brought hair from outside (`worked`, see added.js)
  */
 constructor(o){
  const {seed,id=0,values,count,who,wide,thin,run,area,thick,time,long,plot,stiff=1,firm=1,normal=[0,0,1],life,care=[],laws={},growth,same,from:past,state=past?.state}=o
  this.seed=seed;this.id=id;this.values=values;this.stiff=stiff;this.firm=firm;this.long=long;
  /** Holes of its section. In the lists the hair that has no hole here comes behind them, so they have `count` rows. */
  this.holes=this.count=count;this.normal=normal;this.care=care;this.laws={...usualLaws,...laws};this.life=life??new Life({seed,values,care:care.filter(e=>e.head)});this.start=starts[values.start]??starts[0];this.#given={...o,from:undefined,state:undefined}
  /** Place of every bead that hangs on it, by the number of its event. */
  this.beads=new Map(state?.beads);this.#acts=new Schedule(care);for(const e of care)if(e.kind==='sleep')this.#nights.set(e.day,e)
  /** Where the holes stand and which neighbours there are, see `plotOf` in roots.js. */
  this.plot=plot??same?.plot??past?.plan;this.who=who??Int32Array.from({length:count},(_,k)=>k);this.plot??=strewn({count,seed,who:this.who,perCm2:values.density});this.plan=this.plot
  if(state){this.#restore(state);return}
  const w=k=>(wide?wide[k]:98)/1000,t=k=>(thin?thin[k]:58)/1000,section=Float64Array.from({length:count},(_,k)=>PI/4*w(k)*t(k));let mean=0;for(const a of section)mean+=a/count
  this.guests=noGuests;this.off=null;this.worked=[];this.clock=new Clock({seed,values,count,who:this.who,area,thick:thick??Float64Array.from(section,a=>sqrt(a/mean)),time,growth,same:same?.clock})
  const first=same?same.first:startsOf(this,this.clock)
  let low=0,high=0;for(let k=0;k<count;k++){const r=run?run[k]:0;low=min(low,r-first[k]);high=max(high,r)}
  const from=floor(low/piece)-1,L=this.laws,rest=max(1.02,1/values.coilRise),begun=laidAs(this.start,rest),now={day:0,size:ceil(high/piece)+1-from,from,farthest:high,night:nightShare(normal,values),own:exp(L.luckLoc*bell(seed,P.loc,id)),wide:2*sqrt(mean/PI),rest,newHair:values.newHairMm,half:stagesOf.halfLocked,seed,loc:id>>>0,broad:this.plot.width,long:this.plot.depth,reachTips:reach.tips,reachRoots:reach.roots,reachHooks:reach.hooks,scalesWith:slide.friction.young,scalesAgainst:slide.friction.fallen,drag:slide.drag,dragAt:slide.at,dragPower:slide.power,wetter:slide.wet,friction:values.friction??1,...L}
  this.#fit(now.size,64)
  for(const name of settings)this.#s[at[name]]=now[name]??0
  retwists.forEach((r,i)=>this.#way(i,{...r,...this.#habit(i)}))
  this.#s.fill(1,pathsAt,settingRoom);[[0,this.start],...retwists.map((r,i)=>[i+1,r]),...starts.map((r,i)=>[looks+i,r])].forEach(([style,r])=>{this.#s[pathsAt+style]=r.path??1})
  const wear={outer:outside.share,wearIn:outside.inside,wearOff:scales.perStroke,bare:scales.start-scales.bare,lints:lint.perStroke,lintOut:lint.washedOut,catches:combing.catches,catchAt:combing.at,holdsWith:slide.tangle*(values.friction??1)*stiff,breaksAt:breaks.hair,together:pulls.together,pulls:pulls.mean,hangs:hanging.share(values),hangAt:hanging.at,load:loadOf(values,mean,stiff)*(values.gravity??1),slideWet:L.bundleWet/max(1e-9,L.bundleDry),kneads:L.knead,thins:values.thinning??0,newton:weight.newton*(values.gravity??1),soaks:weight.wet,softer:drying.soft,awake:drying.bed,grease:sebum.perDay,oiled:(values.oilWeekly??0)/7*this.plot.width*this.plot.depth/100/scalpArea/1.3e-3/products[1].at,oilStays:products[1].at*products[1].stays,greaseAt:sebum.reach,flakes:flaking*(values.flakes??0),...surface,curly:coil(values).curvature/coil(usual).curvature,...o.wear};for(const name in wear)this.#s[more[name]]=wear[name]
  this.run.set(run??new Float64Array(count));this.runNext.set(this.run);this.area.set(section);this.first.set(first);this.named.set(this.who);this.sound.fill(1);this.soundIn.fill(1);this.rough.fill(1);this.curled.fill(1);this.dark.fill(1);this.across.set(this.plot.x);this.along.set(this.plot.y);if(this.plot.stretch){this.stretchX.set(this.plot.stretch[0]);this.stretchY.set(this.plot.stretch[1])}else{this.stretchX.fill(1);this.stretchY.fill(1)}this.cutAt.fill(-1e18);this.#lucky(0);for(let k=0;k<count;k++)this.#hole(k)
  const above=aboveOf(this.start,values),laid=this.start.gel?gelOf(values.startGel??0,values.density,max(1,first.reduce((a,b)=>a+b,0)/count-above)):{};this.#s[more.drawnIn]=-Infinity;this.#s[more.gathered]=this.start===starts[5]?-Infinity:-above
  for(let i=0;i<now.size;i++){
   // Hair of day 0 that the start laid. What stays loose right over the skin lies in its own coil.
   const old=(from+i+1)*piece<=-above+1e-9,o=old?this.start.order:0,twisted=old&&this.start.pulled,own=old&&!twisted&&!this.start.mm?begun:rest;this.order[i]=o;this.packing[i]=L.packLoose+(L.packCoil-L.packLoose)*o;this.contour[i]=old?begun:rest;this.ownCoil[i]=own
   if(twisted){this.added[i]=o;this.steady[i]=this.start.steady;this.opens[i]=this.start.opens}
   if(old&&laid.gel){this.gel[i]=laid.gel;this.residue[i]=laid.film}
  }
  if(values.before>0)treat(this,earlier[values.before](),0,max(0,min(now.size,floor(-values.beforeMm/piece)-from)))
  this.#with(x=>{for(let k=0;k<count;k++)if(first[k]>0)x.first(k,this.clock.made(k)>first[k]+1e-9?1:0)});if(this.start.perMm)this.hooks(0,this.at(0),this.skin,0,{perMm:this.start.perMm});this.#today()
 }
 /** Becomes what the lists of a loc of this section say, see `state`. */
 #restore({room,goneRoom,own,clock,beads,guests=noGuests,off=null,worked=[]}){
  const {seed,values,count,who,growth}=this.#given;this.guests=guests;this.count=count+guests.count;const mine=who??this.who.subarray(0,count);this.who=guests.count?behind(mine,guests.who,Float64Array):mine;this.plot=planOf(this.plan,guests)
  /** The end that came off last, when it was cut or torn off: day, its length along the loc [mm], place, whether it was torn, `whole` = it was all of the loc, whose roots no longer bore it, and the loc as it was right before. */
  this.off=off;this.beads=new Map(beads);this.worked=worked
  this.clock=new Clock({seed,values,count:this.count,who:this.who,growth:this.clock?.growth??growth,same:clock})
  this.#own=null;this.#room=this.#goneRoom=0;this.#fit(room,goneRoom);own.forEach((l,i)=>{if(i<5)this.#own[i].set(l)});this.#own[5]=own[5].slice()
 }
 /** Brings the lists home while something is done that looks at them there, or that needs the fast program for other locs. */
 aside(work){if(!this.#lent)return work();this.#shut(true);try{return work()}finally{this.#open()}}
 /** Takes over what another loc of the same section is on this day, for acts that make one loc out of two (added.js). @param {object} state */
 become(state){return this.aside(()=>{this.#restore(state);return this})}
 /** All that the constructor asks for about this section. */
 get given(){return {...this.#given,life:this.life,plot:this.plan,who:this.guests.count?this.who.slice(0,this.holes):this.who}}
 /** Another loc of this section. @param {object} o - what is different, as for the constructor */
 another(o){return new Loc({...this.given,...o})}
 /** Everything this loc is today, as plain lists. They are the ones it works with, so copy them or send them to another worker. */
 get state(){return {room:this.#room,goneRoom:this.#goneRoom,own:this.#own,clock:this.clock.state,beads:[...this.beads],guests:this.guests,off:this.off,worked:this.worked}}
 /** The same for later: copied, and without spare room. Give it to `new Loc({...same options, state})` to come back to this day. */
 copy(){
  const n=this.#s[at.fallen],room=this.size,goneRoom=max(64,n+1),own=this.#resized(room,goneRoom,room,n)
  const {factor,time,touched,...lists}=this.clock.state;for(const name of Object.keys(lists))if(name!=='day')lists[name]=lists[name].slice()
  return {room,goneRoom,own,beads:[...this.beads],guests:this.guests,off:this.off,worked:this.worked,clock:{...lists,factor,time,touched:touched.map(([who,list])=>[who,[...list]])}}
 }
 /** Lays its hairs into the pieces once more: for a `state` that was put together from other locs. */
 relay(){this.#with(x=>x.relay());return this}
 /** The same loc on the same day with other things to come. @param {{life:Life,care:object[]}} o - both must be the same as before up to this day */
 with({life,care}){return new Loc({...this.#given,life,care,from:this})}
 /** The lists of this loc with room for so many pieces and fallen hairs, as copies. The first `n` pieces and `m` fallen hairs are taken along. */
 #resized(room,goneRoom,n,m){
  const old=this.#own,was=this.#room,gone=this.#goneRoom,c=this.count,own=[settingRoom,holes.length*c,pieces.length*room,fallen.length*goneRoom,ends*(c+goneRoom)].map(l=>new Float64Array(l));if(!old)return [...own,new Uint32Array(0)]
  own[0].set(old[0]);own[1].set(old[1]);for(let i=0;i<pieces.length;i++)own[2].set(old[2].subarray(i*was,i*was+n),i*room);for(let i=0;i<fallen.length;i++)own[3].set(old[3].subarray(i*gone,i*gone+m),i*goneRoom)
  for(let i=0;i<ends;i++)own[4].set(old[4].subarray(i*(c+gone),i*(c+gone)+c+m),i*(c+goneRoom));return [...own,old[5].slice()]
 }
 /** Makes the lists longer when more pieces or more fallen hairs need room. */
 #fit(room,goneRoom){
  const open=this.#lent;if(open)this.#shut(true)
  const old=this.#own,was=this.#room,own=this.#resized(room,goneRoom,was,this.#goneRoom);this.#own=own;this.#room=room;this.#goneRoom=goneRoom;this.#name(own);if(old)this.#lucky(was)
  if(open)this.#open()
 }
 /** Gives every part of the lists its name. */
 #name([settings,ofHoles,ofPieces,ofFallen]){
  const n=this.count,m=this.#room;this.#s=settings;this.#f=ofFallen;holes.forEach((name,i)=>{this[name]=ofHoles.subarray(i*n,(i+1)*n)});pieces.forEach((name,i)=>{this[name]=ofPieces.subarray(i*m,(i+1)*m)})
 }
 /** Does something with the lists in the memory of the fast program, and brings them back. Inside of it the same may be asked for again. @param {(x:object)=>any} work - gets the functions of days.c @param {boolean} [look] - nothing is changed, so nothing has to come back */
 #with(work,look=false){
  if(this.#lent)return work(this.#calls);
  this.#open();try{return work(this.#calls)}finally{this.#shut(!look)}
 }
 /** Lends the lists to the fast program. */
 #open(){
  const x=program??=new WebAssembly.Instance(module,{}).exports,own=this.#own,{sides,cells}=this.plot,n=own[5].length/words;x.place(this.count,this.#room,this.#goneRoom,chunk,sides.length,cells.length,n);this.#lend();for(let i=0;i<5;i++)this.#lent[i].set(own[i])
  this.#there(5,4*sides.length).set(sides.flatMap(([side,from,to,,many=1])=>[side,from,to,many]));this.#there(6,cells.length).set(cells);new Uint32Array(x.memory.buffer,x.where(9),own[5].length).set(own[5]);this.#s[at.since]=this.day;this.#s[at.skin]=this.skin;this.#calls.enter(n)
 }
 #there(which,length){return new Float64Array(program.memory.buffer,program.where(which),length)}
 /** Finds the lists in the memory of the fast program: at the beginning, and whenever that memory has become larger. */
 #lend(){this.#memory=program.memory.buffer;this.#lent=this.#own.slice(0,5).map((l,i)=>this.#there(i,l.length));this.#g=this.#there(7,chunk+2);this.#d=this.#there(8,chunk*daySize);this.#name(this.#lent)}
 /** The functions of the fast program. The lists may lie somewhere else after each of them. */
 #calls=new Proxy({},{get:(_,name)=>(...o)=>{const r=program[name](...o);if(program.memory.buffer!==this.#memory)this.#lend();return r}})
 /** Takes the lists back. @param {boolean} changed - otherwise the own ones are still right */
 #shut(changed){
  if(changed){const n=this.#calls.leave();this.#own.forEach((l,i)=>{if(i<5)l.set(this.#lent[i])});this.#own[5]=new Uint32Array(program.memory.buffer,program.where(10),words*n).slice()}
  this.#lent=this.#memory=this.#g=this.#d=null;this.#name(this.#own)
 }
 /** Chance of every place along the loc, from piece `i` on. */
 #lucky(i){for(const known=new Map();i<this.#room;i++)this.luck[i]=this.luckAt(this.at(i),known)}
 /** Chance of the piece of this loc that begins at the place x: how much more or less than the mean happens there. It does not stay so: another place lies in the fold of a pillow or under a hand some months
  * later, so after `luckLasts` days the chance of a place is another one, with all steps between. It is a matter of place and day alone and is worked out anew every `luckEvery` days of the head.
  * @param {Map<number,number>} known - what was drawn for other places of the same day */
 luckAt(x,known=new Map()){
  const L=this.laws,t=floor(this.day/luckEvery)*luckEvery/L.luckLasts,j=floor(t),g=rise(t-j,0,1),n=sqrt((1-g)*(1-g)+g*g),q=(x+1)/alike,a=floor(q),f=rise(q-a,0,1)
  const at=c=>{let z=known.get(c);if(z===undefined){const of=i=>bell(this.seed,P.place,this.id,c,i&&1000+i);known.set(c,z=g?((1-g)*of(j)+g*of(j+1))/n:of(j))}return z}
  return exp(L.luckPiece*((1-f)*at(a)+f*at(a+1))/sqrt((1-f)*(1-f)+f*f)-L.luckPiece*L.luckPiece/2)
 }
 /** Hands the present hair of hole k to the fast program. `moved` = how far its places have gone along with the skin since it rests, see `hang` in days.c. */
 #hole(k){
  const c=this.clock,g=c.growth;if(this.generation[k]!==c.generation[k]||this.born[k]!==c.born[k])this.moved[k]=0;for(const name of ['born','stops','falls','next','speed','generation'])this[name][k]=c[name][k]
  this.bornAt[k]=g.at(c.born[k])+this.moved[k];this.stopAt[k]=g.at(c.stops[k])+this.moved[k];this.full[k]=0;this.ageing[k]=c.ageing(k);if(c.generation[k]===0)this.madeAt[k]=max(0,c.made(k,0))
 }
 /** Writes one day for the fast program: see `A day` in days.c. Up to eight kinds of strokes.
  * Hairs in a coil or twist lie side by side. What rubs over it shears them against each other, in proportion to its pressure; the laws `bundleDry` and `bundleWet` say how much of a stroke that is at the pressure of a pillow. Loose hair gives way, see step 1 in days.c.
  * Locs that swing press with their own weight: then the program gets what 1 kPa for each g would do. `dust` = how much lint there is, `air` = how stiff the air of the day makes dry hair, `eases` = how fast dry strokes open a twist in it, all against the usual. */
 #write(q,{wet=0,twist=0,slick=1,sun=0,dries=0,soap=0,mist=0,lime=0,seeps=0,tugs=0,dust=1,air=1,eases=1,strokes}){
  const L=this.laws,d=this.#d,end=q+daySize;d.fill(0,q,end);[wet,twist,slick,sun,dries,soap,mist,lime,seeps,tugs,dust,eases].forEach((x,i)=>{d[q+i]=x});q+=dayStart
  for(const s of strokes){const rubs=s.rubs*gate(s.grip)*(s.at==='back'?leans(this.normal):1),load=s.g??s.kPa;if(!(rubs>0))continue;if(q>=end)throw new Error('More kinds of strokes on one day than the fast program has room for');d[q]=rubs;d[q+1]=load/1000/(L.soft*.1*young*this.firm*(s.wet?wetYoung:air));d[q+2]=(s.wet?L.bundleWet:L.bundleDry)*(s.g?load/pillow:min(1,load/pillow));d[q+3]=s.deep===Infinity?0:s.deep;d[q+4]=s.kind==='night'?1:0;d[q+5]=s.wet?1:0;d[q+6]=wearOf(s);d[q+7]=s.g?1:0;d[q+8]=bendOf(s)**2;d[q+9]=s.from??0;d[q+10]=s.to??0;q+=strokeSize}
 }
 /** Tells the fast program what one way of twisting does, see `A way of twisting` in days.c. */
 #way(i,r){const rest=this.#s[at.rest];[r.order,laidAs(r,rest),r.steady,r.opens,r.reach,r.comb,r.round??1,r.gap??0,r.gel??0,r.film??0,r.leaves??0,r.squeezes??0].forEach((x,j)=>{this.#s[wayAt+wayRoom*i+j]=x})}
 /** Hands growth and strokes of these days to the fast program. An act on a certain day takes the place of the same habit on that day. */
 #days(from,end){
  const g=this.clock.growth;this.#s[at.g0]=from;for(let i=0;i<=end-from+1;i++)this.#g[i]=g.at(from+i)
  for(let i=0;i<end-from;i++){
   const day=from+i,todo=this.#acts.on(day+1),night=this.#nights.get(day+1);let {washed,retwisted,by,strokes,sweat}=this.life.on(day)
   if(washed&&todo.some(e=>e.kind==='wash')){washed=false;strokes=strokes.filter(s=>s.deep===Infinity&&s.kind!=='squeeze')}
   if(retwisted&&todo.some(twists))retwisted=false
   if(night){const v=this.life.at(day),share=nightShare(this.normal,v,night.side);strokes=strokes.map(s=>s.kind==='night'?{...sleeping(v,{cover:night.cover,hours:night.hours,luck:this.life.luck(day)*share}),kind:'this night'}:s)}
   const v=this.life.at(day),p=washes[v.washWith??1],damp=(v.waterUptake??1)*mist(v.humidity??50);if(byHand(v))washed=false
   this.#write(i*daySize,{wet:washed?1:sweat,twist:retwisted?by+1:0,sun:sunOf(v.sunHours??0),mist:damp,...this.#air(v),tugs:(v.touches??pulls.touches)/pulls.touches,...(washed?{soap:p.soap,lime:lime*(v.hardWater??0)+p.leaves,dries:hoursOf(drying.ways[v.dryHow??0],v)}:{seeps:sweatMm}),strokes})
  }
 }
 /** Goes to a later day. What was asked for on a day is done at its end, in the order of the list. */
 to(day){if(this.day<day)this.#with(x=>this.#on(x,day));this.clock.to(this.day);return this}
 #on(x,day){
  const parts=this.plot.ids.length>0
  while(this.day<day){
   const c=this.clock,g=c.growth
   if(parts&&this.life.partedBefore(this.day))this.separate(forTwist)
   const from=this.day;if(from%luckEvery===0)this.#lucky(0)
   const end=min(day,from+chunk,(floor(from/luckEvery)+1)*luckEvery,parts?this.life.nextParting(from):Infinity,this.life.nextStrain(from),this.life.nextHandWash(from),this.#acts.next(from)),need=ceil((g.at(end)+this.#s[at.farthest])/piece)+2-this.#s[at.from];if(need>this.#room)this.#fit(2*need,this.#goneRoom)
   this.#days(from,end);let full=false
   for(let done=0,r;(r=x.go(end,done));){
    if(r===2){full=true;break}
    if(r===4||r===5){if(r===4)this.rip(this.get('tearAt'));else this.#comesOff();this.#days(this.day,end);done=0;continue}
    if(r!==1)throw new Error('The loc has outgrown its pieces')
    c.to(this.day+1,k=>{x.last(k);this.#new.push(k)});for(const k of this.#new)this.#hole(k);this.#new.length=0;done=1
   }
   if(full)this.#fit(this.#room,2*this.#goneRoom);else{this.#habits();if(parts&&this.life.partedAfter(this.day))this.separate({damp:this.life.washed(this.day-1)?1:0});this.#today()}
  }
 }
 /** What the day that is just over brought by habit and that is more than the fast program does by itself: the pull of a retwist on the roots, and a wash that takes more than one act. Something of the same kind that somebody asked for takes its place. */
 #habits(){
  const d=this.day-1,v=this.life.at(d),todo=this.#acts.on(this.day);if(d<0)return
  if(this.life.retwisted(d)&&!todo.some(twists))strain(this,v.retwistPull??0)
  if(byHand(v)&&this.life.washed(d)&&!todo.some(e=>e.kind==='wash')){this.clock.to(this.day);acts.wash(this,{habit:true,product:v.washWith},v)}
 }
 /** What the usual retwist of this person brings along: gel, but not with an interlock. */
 #habit(way){return twistOf(this,way,{gel:this.values.retwistGel})}
 /** What was asked for on the present day. */
 #today(){for(const e of this.#acts.on(this.day))this.happen(e)}
 /** Strokes now, on the present day. @param {{wet?:number,slick?:number,strokes:object[]}} o - how far the hair is wet, 0 to 1; friction of hair on hair against the usual one; strokes as in life.js */
 act(o){this.#spare();this.#with(x=>{this.#write(0,{...this.#air(this.life.at(this.day)),...o});x.act()});return this}
 #air(v){const h=v.humidity??50;return {dust:v.dust??1,air:airStiff(h),eases:loosens(h)}}
 /** Room for hairs that break while something is done: one from each hole, as in `go` of days.c. */
 #spare(n=0){const need=this.#s[at.fallen]+n+this.count+64;if(need>=this.#goneRoom)this.#fit(this.#room,2*need)}
 /** Does one act now, on the present day. @param {object} e - event as in events.js: kind and options; `hairs` counts the hairs of this loc, `holes` names them */
 happen(e){
  const act=acts[e.kind];if(!act)throw new Error(`A loc does not know what "${e.kind}" is.`)
  this.clock.to(this.day);act(this,e,this.life.at(this.day));return this
 }
 // ---- what acts.js needs
 /** Does something with the lists in the fast program, with room for the hairs that it may break. @param {(x:object)=>any} work - gets the functions of days.c */
 work(work){this.#spare();return this.#with(x=>{this.#s[at.since]=this.day;return work(x)})}
 /** One number of the list `more`: what has happened so far, and the numbers of wear and of what lies on the hair. */
 get(name){return this.#s[more[name]]}
 set(name,x){this.#s[more[name]]=x}
 /** Holds for each mm of hair from which on a piece counts as half locked, turned round [mm]. */
 get half(){return this.#s[at.half]}
 /** Length of piece i along the loc [mm], 0 where no hair lies and for what has not left the skin. */
 longAt(i){return this.hairs[i]>.5?max(0,min(piece,this.skin-this.at(i)))/this.contour[i]:0}
 /** Piece in which a place lies. */
 pieceAt(x){return max(0,min(this.size-1,floor(x/piece+1e-12)-this.#s[at.from]))}
 /** Place from which on the hair is at least half locked, seen from the skin; -Infinity when it is nowhere. */
 get lockedFrom(){let i=this.size-1;while(i>=0&&!(this.holds[i]*this.half>=1))i--;return i<0?-Infinity:min(this.skin,this.at(i+1))}
 /** Place that lies so far from the skin [mm along the loc]. */
 placeFromSkin(mm){let i=this.size-1;for(;i>0;i--){const l=this.longAt(i);if(l>=mm)return min(this.skin,this.at(i+1))-mm*this.contour[i];mm-=l}return this.at(0)}
 /** Weight of a product against the weight of the hair that gets it, when so many grams are spread over the whole head and this loc takes what belongs to its piece of scalp. @param {number} grams @param {number} from @param {number} to - pieces */
 shareOf(grams,from,to){let mm3=0;for(let i=from;i<to;i++)mm3+=this.volume[i];return grams/scalpArea*this.plot.width*this.plot.depth/100/max(1e-3,1.3e-3*mm3)}
 /** The clock has changed the lives of these holes. */
 clocked(hit){this.#spare();for(const k of hit)this.#hole(k)}
 /** The hairs of these holes come out with their roots. `away` as in `handled` of days.c: 0 = what nothing holds is gone, 1 = all of it is gone, 2 = it lies in the loc. */
 pluck(holes,away=0){const hit=this.clock.happen({kind:'pluck',holes});this.clocked(hit);this.#with(x=>{for(const k of hit)x.pluck(k,away)})}
 /** They break. @param {number[]} holes @param {(k:number)=>number} left - what is left on the scalp [mm] */
 snap(holes,left,away=0){this.#spare();this.#with(x=>{for(const k of holes)x.snap(k,this.placeOn(k,left(k)),away)})}
 /** The new growth is turned into the loc in one of the ways of `retwists`, today. @param {number} way @param {object} [o] - what somebody chose for it: turns, gel, clips; pattern, passes */
 twist(way,o={}){const r=retwists[way],now=twistOf(this,way,o);this.work(x=>{this.#way(way,now);x.retwist(way,0);this.#way(way,{...r,...this.#habit(way)})});strain(this,this.life.at(this.day).retwistPull??0)}
 /** Cuts so much off the end, measured along the loc [mm]. More than the loc is long leaves only what stands on the skin. @param {{keeps?:boolean}} [o] - does anybody keep the end? */
 cut(mm,{keeps=true}={}){
  const x=this.placeFromTip(mm),g=this.clock.growth;if(keeps)this.off={day:this.day,mm:min(mm,this.tipTo(this.skin)),at:x,torn:false,was:this.#kept()};this.#bare(x);this.#with(p=>{this.#s[at.g0]=this.day;this.#g[0]=g.at(this.day);p.cut(x)});return this.#stands()
 }
 /** It tears at a place. @param {number} x @param {number} [grip] - from this place outwards something holds every hair, see `strength` */
 rip(x,grip=-1e300){const off={day:this.day,mm:this.tipTo(x),at:x,torn:true,grip,was:this.#kept()},before=this.#s[at.cutMm];this.work(p=>p.rip(x,grip));if(this.#s[at.cutMm]>before){this.off=off;this.#bare(x)}return this}
 /** Its roots no longer bear it: all that lies in it without a root falls off at the skin, and with it what hangs on it. */
 #comesOff(){const off={day:this.day,mm:this.tipTo(this.skin),at:this.skin,torn:true,whole:true,grip:-1e300,was:this.#kept()},lay=this.fallenCount;this.work(p=>p.comeOff());if(lay-this.fallenCount>few*this.holes)this.off=off;this.#bare(Infinity)}
 /** What hung on the part below a place is gone with it. */
 #bare(x){for(const [id,at] of this.beads)if(at<x)this.beads.delete(id);for(let i=0;i<this.size&&this.at(i)+1<x;i++)this.hung[i]=0}
 /** What it is now, without the end that came off earlier. */
 #kept(){return this.aside(()=>({...this.copy(),off:null}))}
 /** The end that came off last, as a loc without roots, or null. Every hair of it is a fallen one. */
 get lastEnd(){const {off}=this;if(!off)return null;const l=this.another({care:[],state:off.was});l.#spare(l.fallenCount);l.#with(p=>p.outer(off.at,off.torn?1:0,off.grip??-1e300));return l.relay()}
 /** Clippers: every hair that stands in the skin keeps so many mm, and what was a loc is gone with all that hung on it. */
 shave(mm){this.off=null;this.#bare(Infinity);this.#with(p=>p.cut(0,mm));return this.#stands()}
 /** Hair that is now shorter than its way to the middle of the section stands above its own hole again, whatever a hand had gathered. */
 #stands(){if(this.skin-this.at(this.end)<this.wayIn)this.#s[more.gathered]=-Infinity;return this}
 /** Mean way of its holes to the middle of the section [mm]. */
 get wayIn(){const {x,y}=this.plot,n=this.holes;let way=0;for(let k=0;k<n;k++)way+=sqrt(x[k]*x[k]+y[k]*y[k])/n;return way}
 /** Loose hair is made into a loc, today, in one of the ways of `starts`: what is loose along all of its length, and the looser the more. What is locked stays as it is. @param {number} way @param {{gel?:number}} [o] - gel for the whole head [g], for the ways that take some */
 begin(way,{gel=this.values.startGel??0}={}){
  const s=starts[way],mm=max(1,this.hair.subarray(0,this.size).reduce((a,b)=>a+b,0)/this.holes);if(s.order>0)this.work(x=>{this.#way(begins,{order:s.order,coil:s.coil,path:s.path,steady:s.pulled?s.steady:0,opens:s.pulled?s.opens:0,reach:1e9,comb:1,round:0,...(s.gel?gelOf(gel,this.values.density,mm):{})});x.retwist(begins,aboveOf(s,this.values))})
  else if(way!==5)this.#s[more.gathered]=this.skin
  // Only the contour is laid by a hook or a comb that is pushed up through the hair; what that makes hold comes below.
  const c=s.mm?.(this.#s[at.rest]);for(let i=0;i<this.size;i++){if(s.order>0){if(this.style[i]===begins+1)this.style[i]=looks+way;continue}const h=this.holds[i]*this.half,open=1/(1+h*h);if(c)this.contour[i]+=(c-this.contour[i])*open;if(this.hair[i]>0&&open>.5)this.style[i]=looks+way}
  if(s.perMm)this.hooks(0,this.at(0),this.skin,0,{perMm:s.perMm});return this
 }
 /** A hook draws loose hair through the loc between two places, see `stitch` in days.c. What it pulls in lies as dense at once as its holds allow. @param {number} passes - windings for each loose part of a hair @param {number} id - tells two such acts of one day apart @param {{side?:number,perMm?:number,loops?:number}} [o] - number of the neighbour + 1 whose hair it takes; windings more for each mm of a loose part; loops of held hair that it draws through the other loc for each mm of hair */
 hooks(passes,from,to,id,{side=0,perMm=0,loops=0}={}){
  this.work(x=>x.stitch(from,to,passes,perMm,loops,side,id));const L=this.laws,a=this.pieceAt(from),b=this.pieceAt(to-1e-9)
  for(let i=a;i<=b;i++)if(this.hair[i]>0){const h=this.holds[i]=2*this.tangled[i]/this.hair[i],close=h*h/(h*h+L.packHold*L.packHold),puff=L.packLoose+(L.packCoil-L.packLoose)*this.order[i];if(!side)this.packing[i]=max(this.packing[i],puff+(L.packLocked-puff)*close)}
 }
 /** This loc and some of its neighbours are one body from today on, as far from the skin as `to` says, and all that grows from now on belongs to it. A loose end then winds round hairs of any of them, as often as they have hairs; nothing else holds them together yet. @param {string[]} ids @param {number} [to] - place, the end of the loc when it is left out */
 join(ids,to=-Infinity){const bits=ids.reduce((b,id)=>{const i=this.plot.ids.indexOf(id);if(i<0)throw new Error(`${id} does not stand beside this loc.`);return (b|1<<i)>>>0},0);this.set('one',(this.get('one')|bits)>>>0);for(let i=this.pieceAt(to);i<this.size;i++)this.joins[i]=(this.joins[i]|bits)>>>0}
 /** Names of the locs that are one body with this one. */
 get one(){const bits=this.get('one');return this.plot.ids.filter((_,i)=>bits>>>i&1)}
 /** A hand separates this loc from its neighbours, today: see `drawApart` in roots.js. A hair of this loc that breaks leaves a stub, and what came off stays with the neighbour.
  * @param {{force?:number,lift?:number,over?:number,damp?:number,from?:string[],gathered?:boolean}} [o] @returns {{slid:object[],broke:object[],left:object[],open:number[]}} what became of every hair that crossed, and how far from the skin it was opened towards each neighbour, see `drawApart`
  */
 separate(o){
  const one=this.one;if(one.length)o={...o,from:(o?.from??this.plot.ids).filter(id=>!one.includes(id)),leave:one} // nobody parts what was made one loc
  if(!(o?.from??this.plot.ids).length)return {slid:[],broke:[],left:[],open:[]}
  return this.#with(x=>{
   const all={slid:[],broke:[],left:[],open:[]}
   // Once more after hairs broke: one with a knot on either side of the neighbour's hairs has to break twice.
   for(let round=0;round<4;round++){
    const {slid,broke,left,closed,open}=drawApart(this,o);this.#spare(broke.length);all.open=open
    // A hair that is drawn out of the neighbour is this loc's own again, and that end of it is loose. One that is drawn out of this loc stays with the neighbour.
    // One that breaks leaves what lies beyond the break with the neighbour; one with a knot breaks at the knot, and the rest of it slides out.
    const gone=new Map(),goes=h=>h.q>=0&&h.ownForce<=h.force,take=(h,from,to)=>gone.set(h.q,[...gone.get(h.q)??[],[from,to,h.to+1]]);let parts=0
    for(const h of slid)if(goes(h))take(h,-Infinity,Infinity);else x.release(h.hair,h.to+1)
    for(const h of broke)if(h.q<0){parts+=x.snap(h.hole,h.at,1);x.release(h.hole,h.to+1)}else take(h,...h.outward?[-Infinity,h.at]:[h.at,Infinity])
    // From the end of their list on, because a fallen hair that goes gives its number to the last one.
    for(const [q,pieces] of [...gone].sort((a,b)=>b[0]-a[0]))for(const [from,to,into] of pieces){const was=x.clip(q,from,to);if(was===2)break;parts+=was;x.release(this.count+q,into)}
    for(const [to,low,high] of closed)for(let i=low;i<=high;i++)if(this.at(i)>=0)this.closed[i]=(this.closed[i]|1<<to)>>>0
    this.#s[more.slid]+=slid.length;this.#s[more.broke]+=parts;all.slid.push(...slid);all.broke.push(...broke);all.left=left;if(!parts)break
   }
   const s=this.#s,again=s[more.openAt]===this.day;s[more.openSlid]=all.slid.length+(again?s[more.openSlid]:0);s[more.openBroke]=all.broke.length+(again?s[more.openBroke]:0);s[more.openLeft]=all.left.length;s[more.openAt]=this.day;return all
  })
 }
 /** This loc comes apart from neighbours that were one body with it, from the skin on and as far as the hand gets. Beyond that they stay one: a fork. @param {string[]} ids @param {object} [o] - hand as in `separate`; `torn` = it was one loc that is torn through its middle, so the side where it was torn is flat */
 part(ids,{torn=false,...o}={}){
  const bits=ids.reduce((b,id)=>(b|1<<this.plot.ids.indexOf(id))>>>0,0);this.set('one',(this.get('one')&~bits)>>>0);const {open}=this.separate({...o,from:ids,lift:0}),R=rulerOf(this)
  for(const id of ids){const to=this.plot.ids.indexOf(id),far=open[to],low=far===Infinity?0:R.piece(R.at(far));if(!(far>0))continue;for(let i=low;i<this.size;i++){this.joins[i]=(this.joins[i]&~(1<<to))>>>0;if(torn)this.flat[i]=max(this.flat[i],halfRound)}}
  return this
 }
 /** Hairs that a hand drew out of a neighbour, and hairs that broke while it did, since day 0. */
 get parted(){return {slid:this.#s[more.slid],broke:this.#s[more.broke]}}
 /** What the last hand that separated this loc from its neighbours did: day, hairs that slid out whole, hairs that broke or were cut, and hairs that still cross to those neighbours. Nobody did so far: null. */
 get opening(){const s=this.#s;return s[more.openAt]?{day:s[more.openAt],slid:s[more.openSlid],broke:s[more.openBroke],left:s[more.openLeft]}:null}
 /** What years did so far: hairs that broke under a comb, hairs that wore through at the surface, how often the loc tore at a strong pull, and hair that went with the torn ends [mm], which is part of `cutMm`. */
 get wear(){const s=this.#s;return {combed:s[more.combed],wornOff:s[more.wornOff],tears:s[more.tears],tornMm:s[more.torn]}}
 /** Pull that the loc bears at every piece today [N], see `strength` in days.c. @param {number} [grip] - place from which outwards something has got hold of every hair, so that none slips out of it @returns {Float64Array} */
 strength(grip=-1e300){return this.#with(x=>{x.bears(grip);return this.#there(11,this.size).slice()},true)}
 /** First piece of the loc: where at least a few hairs lie beside each other. What is longer stands alone. */
 get end(){let most=0,i=0;for(let j=0;j<this.size;j++)most=max(most,this.hairs[j]);while(i<this.size-1&&this.hairs[i]<max(4,few*most))i++;return i}
 /** Place that lies so far from the end of the loc [mm along the loc]. */
 placeFromTip(mm){
  const top=this.skin;for(let i=this.end,left=mm;i<this.size;i++){const from=this.at(i),part=min(piece,top-from);if(part<=0)break;const long=part/this.contour[i];if(left<long)return from+left*this.contour[i];left-=long}
  return top
 }
 /** Length of the loc from its end to a place [mm]: the way back of `placeFromTip`. */
 tipTo(x){let mm=0;const top=min(x,this.skin);for(let i=this.end;i<this.size;i++){const part=min(piece,top-this.at(i));if(part<=0)break;mm+=part/this.contour[i]}return mm}
 /** The new growth is combed together, stretched and turned into the loc, today, in the usual way of this person. */
 retwist(){this.twist(this.life.at(this.day).retwistBy,{gel:this.values.retwistGel});return this}
 /** Ages of the head [days] at which this loc was washed and retwisted so far, by habit or because somebody asked for it. */
 get past(){
  const day=this.day,b=this.life.before(day,true),done=(list,is)=>{const asked=this.care.filter(e=>e.day<=day&&is(e)).map(e=>e.day);return [...list.map(d=>d+1).filter(d=>!asked.includes(d)),...asked].sort((x,y)=>x-y)}
  return {washes:done(b.washes,e=>e.kind==='wash'),retwists:done(b.retwists,twists)}
 }
 /** Place down to which a hand last laid the hair: with the last retwist or the start, -Infinity when none ever did. */
 get gathered(){return this.#s[more.gathered]}
 get day(){return this.#s[at.day]}
 get size(){return this.#s[at.size]}
 /** Hairs of this head that came out or were cut off whole, and the length of those that came out [mm]. Hair from outside is not in these numbers. */
 get lost(){return this.#s[at.lost]-this.#strange('lostHairs')}
 get lostMm(){return this.#s[at.lostMm]-this.#strange('gone')}
 /** Hair of this head that was cut off [mm]. */
 get cutMm(){return this.#s[at.cutMm]-this.#strange('cutOff')}
 /** Sum of one list over the rows with hair from outside. */
 #strange(name){let sum=0;for(let k=this.holes;k<this.count;k++)if(isOutside(this.who[k]))sum+=this[name][k];return sum}
 /** Number of the hole on the head in which the hair of a row grew, -1 for hair that somebody bought. */
 grewIn(k){return k<this.holes?this.who[k]:this.guests.from[k-this.holes]}
 /** Place of the tip of the hair that stands in hole k, and of the place where it leaves the skin. */
 tipOf(k){return max((this.#old(k)?this.moved[k]-this.first[k]:max(0,this.bornAt[k]))+this.run[k],this.cutAt[k])}
 rootOf(k){const c=this.clock;return max((c.stops[k]<=0?0:c.growth.at(min(this.day,c.stops[k])))+this.moved[k]+this.run[k],this.tipOf(k))}
 /** Width and thickness of the hair of a row [um]. */
 hairOf(k){const {wide,thin}=this.#given,g=this.guests,q=k-this.holes;return q<0?[wide?.[k]??98,thin?.[k]??58]:[g.wide[q],g.thin[q]]}
 #old(k){const c=this.clock;return c.generation[k]===0&&this.first[k]>0&&c.born[k]<0}
 /** Length of the hair that stands in hole k today [mm], 0 for an empty hole. */
 lengthOf(k){const c=this.clock;return this.out[k]||c.generation[k]<0||c.born[k]>this.day?0:mmBetween(this.tipOf(k),this.rootOf(k),c.speed[k],this.#old(k),this.run[k]+this.moved[k])}
 /** Place on hair h that lies so far from its root end, or from the skin where it stands in one [mm along the hair]. */
 placeOn(h,mm){const {tip,root,speed,old,zero:r}=this.hairAt(h),x=root-mm/speed;return max(tip,old&&x<r?min(root,r)-(mm-speed*max(0,root-r)):x)}
 /** Place where piece i begins, tip side [mm]. */
 at(i){return (this.#s[at.from]+i)*piece}
 /** Hairs that came out of the skin and are still in the loc: hole, generation, places of tip and root end, speed; `old` = it stood on the head on day 0, `zero` = the place where it left the skin then; `age` = days for which nothing holds it; `broken` = only its outer part, the rest still stands. */
 get fallen(){const n=this.#s[at.fallen],m=this.#goneRoom,f=this.#f;return Array.from({length:n},(_,q)=>{const o={};fallen.forEach((name,i)=>{o[name]=f[i*m+q]});o.old=o.old>0;o.broken=o.broken>0;o.zero=this.run[o.k]+(o.old?o.born:0);return o})}
 /** How many fallen hairs are still in the loc, and one number of the list `fallen` for hair q of it. */
 get fallenCount(){return this.#s[at.fallen]}
 fallenAt(q,name){return this.#f[fieldOf[name]*this.#goneRoom+q]}
 /** A hair by its number: 0 to count - 1 = the one that stands in this hole, from there on the fallen ones. @returns {{k:number,gen:number,tip:number,root:number,speed:number,old:boolean,zero:number,stands:boolean,part:number}} hole, generation, places of its tip and of its root end; `zero` = for a hair that stood on the head on day 0 (`old`) the place where it left the skin then; part = how often this hair had broken before, so it tells the pieces of one hair apart */
 hairAt(h){
  if(h<this.count)return {k:h,gen:this.clock.generation[h],tip:this.tipOf(h),root:this.rootOf(h),speed:this.clock.speed[h],old:this.#old(h),zero:this.run[h]+this.moved[h],stands:true,part:this.breaks[h]}
  const q=h-this.count,f=name=>this.fallenAt(q,name),k=f('k'),old=f('old')>0;return {k,gen:f('gen'),tip:f('tip'),root:f('root'),speed:f('speed'),old,zero:this.run[k]+(old?f('born'):0),stands:false,part:f('part')}
 }
 /** Hair of hair h between two places [mm]. */
 mmOn(h,a,b){const {tip,root,speed,old,zero}=this.hairAt(h),from=max(a,tip),to=min(b,root);return to>from?mmBetween(from,to,speed,old,zero):0}
 /** Hairs that are tangled with hairs of a neighbour, one row for each hair and neighbour: see `crossers` in days.c. */
 crossers(){
  return this.#with(x=>{const n=x.crossers(),row=this.#there(10,10*n);return Array.from({length:n},(_,i)=>{const [hair,to,there,here,turns,others,crosses,stays,knot,hooks]=row.subarray(10*i,10*i+10);return {hair,to,there,here,turns,others,crosses,stays,knot,hooks}})},true)
 }
 /** What draws parts of hairs out of everything that holds them here, counted in tangles: `slides` in roots.js makes a force of it.
  * @param {number[][]} list - hair, place on it, and 0 for what lies from there to its tip, 1 for what lies from there to its root end @returns {Float64Array} Infinity where it does not come out: a knot, or the root in the skin */
 grips(list){return this.#with(x=>{x.ready();return Float64Array.from(list,([h,place,end])=>{const r=x.gripOf(h,place,end);return r>=1e300?Infinity:r})},true)}
 /** How many tangles hold the hairs of this loc to each other and to the neighbours. */
 get tangles(){return this.#tied.length/words}
 /** The list of tangles. While the fast program has the lists, in the middle of an act, the own one is as old as the last time they came home: who needs it then has to ask `aside`. */
 get #tied(){if(this.#lent)throw new Error('The list of tangles is with the fast program: read it in aside().');return this.#own[5]}
 /** Tangles of every hair in the order from its tip to its root: those of hair h stand in `list` from `start[h]` to `start[h + 1]` - 1, as numbers for `tangle`. */
 get #lists(){
  const w=this.#tied;if(this.#known?.of===w)return this.#known
  const n=w.length/words,start=new Int32Array(this.count+this.fallenCount+2);for(let j=0;j<n;j++){start[(w[words*j]&0xffffff)+2]++;start[w[words*j+1]+2]++}
  for(let h=2;h<start.length;h++)start[h]+=start[h-1];const list=new Int32Array(2*n);for(let j=0;j<n;j++){list[start[(w[words*j]&0xffffff)+1]++]=j;list[start[w[words*j+1]+1]++]=j}
  return this.#known={of:w,start,list,places:new Float32Array(w.buffer,w.byteOffset,w.length)}
 }
 /** One tangle. @returns {{a:number,b:number,kind:'tip'|'root'|'hook',to:number,knot:boolean,place:number,since:number}} a = number of the hair that made it, with its tip, its root end or a coil; b = hair it holds on to; to = number of the neighbour in `plot.ids` that it reaches into, -1 = none: then b stands for a hair of that neighbour; since = age of the head when it was there first [days] */
 tangle(j){const w=this.#tied,i=words*j,a=w[i],{places}=this.#lists;return {a:a&0xffffff,b:w[i+1],kind:kinds[a>>>24&3],to:(a>>>26&31)-1,knot:a>>>31>0,place:places[i+3],since:places[i+4]}}
 /** All tangles of hair h in the order from its tip to its root. */
 tanglesOn(h){const {start,list}=this.#lists;return Array.from(list.subarray(start[h],start[h+1]),j=>this.tangle(j))}
 /** Place of the first tangle of hair h as seen from its tip, Infinity when it has none: up to there its tip is free. */
 firstHold(h){const {start,list,places}=this.#lists;return start[h+1]>start[h]?places[words*list[start[h]]+3]:Infinity}
 /** Places of the last windings of hair h before the skin, the nearest one first. Hooks give way, so they do not count. */
 lastWindings(h,n){const {of,start,list,places}=this.#lists,out=[];for(let i=start[h+1]-1;i>=start[h]&&out.length<n;i--){const j=words*list[i];if((of[j]>>>24&3)!==2)out.push(places[j+3])}return out}
 /** Growth of the average hair since day 0: place of the skin in the numbers of the pieces [mm]. */
 get skin(){return this.clock.growth.at(this.day)}
 /** Body of every piece from the tip to the skin: length along the loc and width [mm], free length of a hair between two holds [mm]. What lies on the scalp on its way to the loc (places above `skin`) is no part of it. */
 body(){
  const out=[],top=this.skin;for(let i=0;i<this.size;i++){const x=this.at(i),part=min(1,(top-x)/piece);if(!(this.hairs[i]>.5)||part<=0)continue;const long=piece*part/this.contour[i],wide=sqrt(4*this.volume[i]/(PI*this.packing[i]*piece/this.contour[i]));out.push({i,place:x,long,wide,free:1/max(1e-9,this.holds[i]),holds:this.holds[i],order:this.order[i],packing:this.packing[i],contour:this.contour[i],hairs:this.hairs[i]})}
  return out
 }
 /** Numbers of the loc, counted from its hairs. `grams` = dry, with residue and beads; `held` = hairs that came out of the skin and are still in the loc; `parts` = outer ends of hairs that broke, which lie in it too and are no hairs of their own; `added` = hairs from outside. */
 counts(){
  let parts=0,added=0;for(let q=0;q<this.fallenCount;q++)if(isOutside(this.who[this.fallenAt(q,'k')]))added++;else if(this.fallenAt(q,'broken')>0)parts++
  const b=this.body(),held=this.fallenCount-parts-added,length=b.reduce((s,p)=>s+p.long,0),c=this.clock;let standing=0,growing=0
  for(let k=0;k<this.count;k++)if(!this.out[k]&&c.generation[k]>=0&&c.born[k]<=this.day){standing++;if(this.day<c.stops[k])growing++}
  const per=sum=>length>0?sum/length:0,share=test=>per(b.reduce((s,p)=>s+(test(p)?p.long:0),0)) // of a place without any hair everything is 0
  return {day:this.day,length,width:sqrt(4*per(b.reduce((s,p)=>s+p.wide*p.wide*PI/4*p.long,0))/PI),grams:gramsOf(this),hairs:standing+held+added,standing,growing,held,parts,added,lost:this.lost,
   loose:share(p=>p.free>stagesOf.halfLocked),half:share(p=>p.free<=stagesOf.halfLocked&&p.free>stagesOf.locked),locked:share(p=>p.free<=stagesOf.locked)}
 }
}
